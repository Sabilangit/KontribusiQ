/* Modul Papan Kanban & Drag-and-Drop Instan (diekstrak dari proyek.js). */
window.ProyekKanban = (() => {
  const TUGAS_VIEW_KEY = "kontribusiq-tugas-view";

  function bacaViewTugas() {
    try {
      const saved = localStorage.getItem(TUGAS_VIEW_KEY);
      return ["tabel", "kanban", "roadmap"].includes(saved) ? saved : "tabel";
    } catch {
      return "tabel";
    }
  }

  function simpanViewTugas(v) {
    try {
      localStorage.setItem(TUGAS_VIEW_KEY, v);
    } catch {
      // Abaikan bila storage tidak tersedia.
    }
  }

  function createController(h) {
    const {
      projectId,
      user,
      action,
      STATUS_TUGAS,
      badge,
      progres,
      inisial,
      isArchived,
      terlambat,
      ringkasDeskripsiTugas,
      rerenderTab,
      muatUtama,
      bukaDetailTugas,
    } = h;

    const kanbanBusyIds = new Set();
    let kanbanJustDroppedId = null;

    async function pindahStatusKanban(t, targetStatus, panel) {
      const curStatus = t.status || "belum_dimulai";
      if (curStatus === targetStatus || kanbanBusyIds.has(t.id)) return;

      const prevStatus = curStatus;
      const prevPersen = Number(t.persen) || 0;
      let nextPersen = prevPersen;
      let catatan = "";

      if (targetStatus === "belum_dimulai") {
        nextPersen = 0;
        catatan = "Memindahkan status tugas ke Belum dimulai melalui Kanban.";
      } else if (targetStatus === "sedang_dikerjakan") {
        if (prevPersen >= 100 || prevStatus === "selesai") {
          nextPersen = 50;
          catatan = "Membuka kembali tugas ke Sedang dikerjakan (50%) melalui Kanban.";
        } else {
          nextPersen = prevPersen;
          catatan = "Memulai pengerjaan tugas (Sedang dikerjakan) melalui Kanban.";
        }
      } else if (targetStatus === "selesai") {
        nextPersen = 100;
        catatan = "Menyelesaikan tugas (100%) melalui Kanban.";
      } else {
        return;
      }

      t.status = targetStatus;
      t.persen = nextPersen;
      kanbanBusyIds.add(t.id);
      kanbanJustDroppedId = t.id;
      rerenderTab(panel);
      setTimeout(() => {
        if (kanbanJustDroppedId === t.id) kanbanJustDroppedId = null;
      }, 450);

      try {
        await api(`/api/projects/${projectId}/tasks/${t.id}/progress`, {
          method: "POST",
          body: { persen: nextPersen, status: targetStatus, catatan },
        });
        kanbanBusyIds.delete(t.id);
        if (targetStatus === "selesai" && prevPersen < 100 && typeof UI.selebrasi === "function") {
          UI.selebrasi("Selamat! Tugas selesai 100%.");
        } else {
          const labelTujuan = (STATUS_TUGAS[targetStatus] && STATUS_TUGAS[targetStatus].label) || targetStatus;
          UI.toast(`Status "${t.judul}" diubah ke ${labelTujuan} (${nextPersen}%).`, "success");
        }
      } catch (err) {
        t.status = prevStatus;
        t.persen = prevPersen;
        kanbanBusyIds.delete(t.id);
        kanbanJustDroppedId = null;
        rerenderTab(panel);
        UI.toast(err.message || "Gagal memperbarui status tugas.", "error");
        return;
      }

      try {
        await muatUtama();
      } catch {
        // Progres sudah tersimpan di server; jangan rollback tampilan lokal jika sinkron ulang gagal sesaat.
      }
    }

    function pasangDragKanban(card, t, board, panel) {
      card.addEventListener("pointerdown", (e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        if (kanbanBusyIds.has(t.id)) return;
        if (e.target && e.target.closest("button, a, input, select, textarea")) return;
        if (e.pointerType === "touch" && (!e.target || !e.target.closest(".kanban-grip"))) return;

        const reducedMotion = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const pointerId = e.pointerId;
        const startX = e.clientX;
        const startY = e.clientY;
        let lastX = startX;
        let dragging = false;
        let finished = false;
        let ghost = null;
        let placeholder = null;
        let activeCol = null;
        let hiddenEmpty = null;
        let offsetX = 0;
        let offsetY = 0;
        let rafId = 0;
        let tiltDeg = 0;
        let latestGx = 0;
        let latestGy = 0;

        const curStatus = t.status || "belum_dimulai";

        function bersihkanPreviewKolom() {
          if (activeCol) activeCol.classList.remove("is-drop-target");
          activeCol = null;
          if (placeholder && placeholder.parentNode) placeholder.remove();
          if (hiddenEmpty) {
            hiddenEmpty.hidden = false;
            hiddenEmpty = null;
          }
        }

        function cariKolomDi(clientX, clientY) {
          const cols = board.querySelectorAll(".kanban-col[data-status]");
          for (const col of cols) {
            const r = col.getBoundingClientRect();
            if (clientX >= r.left - 8 && clientX <= r.right + 8 && clientY >= r.top - 12 && clientY <= r.bottom + 24) {
              return col;
            }
          }
          return null;
        }

        function perbaruiPosisiGhost() {
          rafId = 0;
          if (!ghost) return;
          const rot = reducedMotion ? 0 : tiltDeg;
          const scale = reducedMotion ? 1 : 1.035;
          ghost.style.transform = `translate3d(${latestGx.toFixed(1)}px, ${latestGy.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${scale})`;
        }

        function onMove(ev) {
          if (ev.pointerId !== pointerId) return;
          const dx = ev.clientX - startX;
          const dy = ev.clientY - startY;

          if (!dragging) {
            if (Math.hypot(dx, dy) < 6) return;
            dragging = true;
            const cardRect = card.getBoundingClientRect();
            offsetX = startX - cardRect.left;
            offsetY = startY - cardRect.top;

            const fillWidths = [...card.querySelectorAll(".progress-fill")].map((node) => node.style.width || "");
            ghost = card.cloneNode(true);
            // Hapus atribut inline style dari hasil cloneNode agar tidak memicu pelanggaran CSP style-src, lalu terapkan via CSSOM.
            ghost.querySelectorAll("[style]").forEach((node) => node.removeAttribute("style"));
            ghost.querySelectorAll(".progress-fill").forEach((node, idx) => {
              if (fillWidths[idx]) node.style.width = fillWidths[idx];
            });
            ghost.classList.add("kanban-drag-ghost");
            ghost.classList.remove("is-just-dropped");
            ghost.setAttribute("aria-hidden", "true");
            ghost.style.width = `${cardRect.width}px`;
            ghost.style.height = `${cardRect.height}px`;
            ghost.style.left = "0px";
            ghost.style.top = "0px";
            latestGx = cardRect.left;
            latestGy = cardRect.top;
            tiltDeg = reducedMotion ? 0 : 2.2;
            ghost.style.transform = `translate3d(${latestGx.toFixed(1)}px, ${latestGy.toFixed(1)}px, 0) rotate(0deg) scale(1)`;
            document.body.append(ghost);

            placeholder = el("div", { class: "kanban-drop-placeholder", "aria-hidden": "true" },
              el("span", {}, "Lepas di sini"));
            placeholder.style.minHeight = `${Math.max(84, Math.min(cardRect.height, 140))}px`;

            card.classList.add("is-drag-origin");
            document.body.classList.add("is-kanban-dragging");
            board.classList.add("is-dragging-active");

            requestAnimationFrame(() => {
              if (ghost) ghost.classList.add("is-lifted");
            });
          }

          if (ev.cancelable) ev.preventDefault();

          const vx = ev.clientX - lastX;
          lastX = ev.clientX;
          const targetTilt = reducedMotion ? 0 : Math.max(-5.5, Math.min(5.5, 2.0 + vx * 0.28));
          tiltDeg = tiltDeg * 0.72 + targetTilt * 0.28;
          latestGx = ev.clientX - offsetX;
          latestGy = ev.clientY - offsetY;
          if (!rafId) rafId = requestAnimationFrame(perbaruiPosisiGhost);

          const hovered = cariKolomDi(ev.clientX, ev.clientY);
          if (hovered !== activeCol) {
            bersihkanPreviewKolom();
            if (hovered) {
              activeCol = hovered;
              const targetSt = hovered.dataset.status;
              if (targetSt && targetSt !== curStatus) {
                hovered.classList.add("is-drop-target");
                const colBody = hovered.querySelector(".kanban-col-body");
                if (colBody) {
                  const emptyNote = colBody.querySelector(".kanban-empty");
                  if (emptyNote) {
                    emptyNote.hidden = true;
                    hiddenEmpty = emptyNote;
                  }
                  colBody.prepend(placeholder);
                }
              }
            }
          }
        }

        function onKeyCancel(ev) {
          if (ev.key === "Escape") selesaiDrag({ type: "cancel", pointerId });
        }
        function onBlurCancel() {
          selesaiDrag({ type: "cancel", pointerId });
        }

        function selesaiDrag(ev) {
          if (ev && ev.pointerId !== undefined && ev.pointerId !== pointerId) return;
          if (finished) return;
          finished = true;
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", selesaiDrag);
          window.removeEventListener("pointercancel", selesaiDrag);
          window.removeEventListener("blur", onBlurCancel);
          window.removeEventListener("keydown", onKeyCancel);
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
          if (!dragging) return;

          board.classList.remove("is-dragging-active");

          const targetStatus = ev && ev.type === "pointerup" && activeCol ? activeCol.dataset.status : null;
          const pindahValid = Boolean(targetStatus && targetStatus !== curStatus);

          let destRect;
          if (pindahValid && placeholder && placeholder.parentNode) {
            destRect = placeholder.getBoundingClientRect();
          } else if (pindahValid && activeCol) {
            const colBody = activeCol.querySelector(".kanban-col-body") || activeCol;
            destRect = colBody.getBoundingClientRect();
          } else {
            destRect = card.getBoundingClientRect();
          }

          const settleMs = reducedMotion ? 0 : (pindahValid ? 230 : 190);
          if (ghost) {
            ghost.classList.remove("is-lifted");
            ghost.classList.add("is-settling");
            ghost.style.width = `${destRect.width}px`;
            ghost.style.transform = `translate3d(${destRect.left.toFixed(1)}px, ${destRect.top.toFixed(1)}px, 0) rotate(0deg) scale(1)`;
          }

          const cleanupAndApply = () => {
            if (ghost) {
              ghost.remove();
              ghost = null;
            }
            bersihkanPreviewKolom();
            card.classList.remove("is-drag-origin");
            document.body.classList.remove("is-kanban-dragging");
            if (pindahValid) {
              pindahStatusKanban(t, targetStatus, panel);
            }
          };

          if (settleMs === 0) cleanupAndApply();
          else setTimeout(cleanupAndApply, settleMs);
        }

        window.addEventListener("pointermove", onMove, { passive: false });
        window.addEventListener("pointerup", selesaiDrag);
        window.addEventListener("pointercancel", selesaiDrag);
        window.addEventListener("blur", onBlurCancel);
        window.addEventListener("keydown", onKeyCancel);
      });
    }

    function papanKanban(tugasTampil, panel) {
      const kolomSpec = [
        { kunci: "belum_dimulai", label: "Belum dimulai", kelas: "", next: "sedang_dikerjakan", nextLabel: "Mulai →" },
        { kunci: "sedang_dikerjakan", label: "Sedang dikerjakan", kelas: "badge-info", next: "selesai", nextLabel: "Selesai ✓" },
        { kunci: "selesai", label: "Selesai", kelas: "badge-success", next: "sedang_dikerjakan", nextLabel: "Buka lagi" },
      ];
      const arsip = isArchived();
      const punyaTugasSendiri =
        !arsip &&
        action !== "resources" &&
        user.role === "mahasiswa" &&
        tugasTampil.some((t) => t.pic_id === user.id);

      const board = el("div", { class: "kanban-board" });

      const kolomEls = kolomSpec.map((kol) => {
        const items = tugasTampil.filter((t) => (t.status || "belum_dimulai") === kol.kunci);
        const cards = items.length
          ? items.map((t) => {
              const late = terlambat(t);
              const milikSendiri = !arsip && action !== "resources" && user.role === "mahasiswa" && user.id === t.pic_id;
              const sedangSimpan = kanbanBusyIds.has(t.id);

              const btnDetail = el("button", { type: "button", class: "btn btn-quiet btn-sm" }, "Detail & Progres", UI.ikon("arrow-right"));
              btnDetail.addEventListener("click", () => bukaDetailTugas(t.id, panel));

              let btnCepat = null;
              if (milikSendiri) {
                btnCepat = el("button", {
                  type: "button",
                  class: "btn btn-quiet btn-sm kanban-quick-btn",
                  "aria-label": `${kol.nextLabel} untuk ${t.judul}`,
                  ...(sedangSimpan ? { disabled: "" } : {}),
                }, kol.nextLabel);
                btnCepat.addEventListener("click", () => pindahStatusKanban(t, kol.next, panel));
              }

              const labelTahap = t.urutan_tahap && t.tahap
                ? `T${t.urutan_tahap} · ${t.tahap}`
                : t.tahap || (t.urutan_tahap ? `Tahap ${t.urutan_tahap}` : "");

              const gripEl = milikSendiri
                ? el("span", { class: "kanban-grip", title: "Seret untuk pindah status", "aria-hidden": "true" }, UI.ikon("grip-vertical"))
                : null;

              const cardCls = [
                "kanban-card",
                late ? "is-late" : "",
                milikSendiri ? "is-draggable" : "",
                sedangSimpan ? "is-saving" : "",
                kanbanJustDroppedId === t.id ? "is-just-dropped" : "",
              ].filter(Boolean).join(" ");

              const card = el("article", { class: cardCls, "data-task-id": String(t.id) },
                el("div", { class: "kanban-card-bar" },
                  gripEl,
                  labelTahap ? el("span", { class: "ai-tahap-badge task-stage-pill" }, labelTahap) : null,
                  milikSendiri ? el("span", { class: "kanban-own-tag" }, "Tugasmu") : null),
                el("div", { class: "kanban-card-top" },
                  el("strong", {}, t.judul),
                  badge("Bobot " + t.bobot)),
                t.deskripsi ? el("p", { class: "kanban-desc" }, ringkasDeskripsiTugas(t.deskripsi)) : null,
                progres(t.persen, t.judul),
                el("div", { class: "kanban-meta" },
                  el("span", { class: "kanban-pic" },
                    el("span", { class: ("avatar avatar-xs " + (typeof UI.avatarTone === "function" ? UI.avatarTone(t.pic_nama) : "")).trim(), "aria-hidden": "true" }, inisial(t.pic_nama || "?")),
                    t.pic_nama || "—"),
                  el("span", { class: "due" + (late ? " late" : "") },
                    late ? UI.ikon("alert-triangle") : UI.ikon("clock"),
                    formatTanggal(t.deadline))),
                el("div", { class: "kanban-foot" }, btnCepat, btnDetail));

              if (milikSendiri && !sedangSimpan) {
                pasangDragKanban(card, t, board, panel);
              }
              return card;
            })
          : [el("p", { class: "kanban-empty" }, "Belum ada tugas di kolom ini.")];

        return el("section", { class: "kanban-col", "data-status": kol.kunci, "aria-label": kol.label },
          el("div", { class: "kanban-col-head" },
            badge(kol.label, kol.kelas),
            el("span", { class: "tab-count" }, String(items.length))),
          el("div", { class: "kanban-col-body" }, ...cards));
      });

      board.append(...kolomEls);

      const mobPills = kolomSpec.map((kol, idx) => {
        const count = tugasTampil.filter((t) => (t.status || "belum_dimulai") === kol.kunci).length;
        const btn = el("button", {
          type: "button",
          class: "kanban-mob-pill",
          "aria-pressed": String(idx === 0),
        }, `${kol.label} (${count})`);
        btn.addEventListener("click", () => {
          const targetCol = kolomEls[idx];
          if (targetCol && typeof targetCol.scrollIntoView === "function") {
            targetCol.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
          }
          mobPills.forEach((p, i) => p.setAttribute("aria-pressed", String(i === idx)));
        });
        return btn;
      });
      const mobNav = el("nav", { class: "kanban-mob-nav", "aria-label": "Kolom Kanban" }, ...mobPills);

      let snapTimer = 0;
      board.addEventListener("scroll", () => {
        clearTimeout(snapTimer);
        snapTimer = setTimeout(() => {
          const rect = board.getBoundingClientRect();
          const midX = rect.left + rect.width / 2;
          let bestIdx = 0;
          let bestDist = Infinity;
          kolomEls.forEach((col, i) => {
            const r = col.getBoundingClientRect();
            const d = Math.abs(r.left + r.width / 2 - midX);
            if (d < bestDist) {
              bestDist = d;
              bestIdx = i;
            }
          });
          mobPills.forEach((p, i) => p.setAttribute("aria-pressed", String(i === bestIdx)));
        }, 60);
      }, { passive: true });

      const hint = punyaTugasSendiri
        ? el("p", { class: "kanban-drag-hint" },
            UI.ikon("grip-vertical"),
            "Seret kartu bertanda \"Tugasmu\" ke kolom lain untuk memperbarui status secara instan (masuk Selesai otomatis 100%).")
        : null;
      return el("div", { class: "kanban-wrap" }, hint, mobNav, board);
    }

    return { pindahStatusKanban, pasangDragKanban, papanKanban };
  }

  return { bacaViewTugas, simpanViewTugas, createController };
})();
