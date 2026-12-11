<script>
  import { getRuntimeApi } from "../../../lib/runtime-api.js";
  import { SvelteSet } from "svelte/reactivity";
  import { proyekShell } from "../shell.svelte.js";
  import { api } from "../../../lib/app.js";
  import { muatUtama } from "../aksi-tugas.svelte.js";
  import { lihatDiTabel } from "./tugas-state.svelte.js";
  import {
    STATUS_TUGAS,
    formatTanggal,
    inisial,
    labelTahap,
    ringkasDeskripsiTugas,
    terlambat,
  } from "./tugas-util.js";
  import Ikon from "./Ikon.svelte";
  import Progres from "./Progres.svelte";

  let { tugas } = $props();

  const KOLOM = [
    { kunci: "belum_dimulai", label: "Belum dimulai", kelas: "", next: "sedang_dikerjakan", nextLabel: "Mulai →" },
    { kunci: "sedang_dikerjakan", label: "Sedang dikerjakan", kelas: "badge-info", next: "selesai", nextLabel: "Selesai ✓" },
    { kunci: "selesai", label: "Selesai", kelas: "badge-success", next: "sedang_dikerjakan", nextLabel: "Buka lagi" },
  ];

  const arsip = $derived(proyekShell.project?.status === "arsip");
  const user = $derived(proyekShell.user);
  const punyaTugasSendiri = $derived(
    !arsip && proyekShell.action !== "resources" && user.role === "mahasiswa" &&
    tugas.some((t) => t.pic_id === user.id)
  );
  const kolom = $derived(
    KOLOM.map((k) => ({ ...k, items: tugas.filter((t) => (t.status || "belum_dimulai") === k.kunci) }))
  );

  // Tugas yang sedang disimpan ke server. Dipakai untuk status kartu dan mencegah dua pindahan sekaligus.
  const sedangSimpan = new SvelteSet();
  let justDroppedId = $state(null);
  let boardEl = null;

  const milikSendiri = (t) =>
    !arsip && proyekShell.action !== "resources" && user.role === "mahasiswa" && user.id === t.pic_id;
  const avatarTone = (nama) => (typeof getRuntimeApi("UI").avatarTone === "function" ? getRuntimeApi("UI").avatarTone(nama) : "");
  const labelTahapTeks = (t) => labelTahap(t);

  function kelasKartu(t) {
    return [
      "kanban-card",
      terlambat(t, proyekShell.hariIni) ? "is-late" : "",
      milikSendiri(t) ? "is-draggable" : "",
      sedangSimpan.has(t.id) ? "is-saving" : "",
      justDroppedId === t.id ? "is-just-dropped" : "",
    ].filter(Boolean).join(" ");
  }

  // Memindahkan status tugas. Perubahan tampil lebih dulu, lalu dikembalikan bila server menolak.
  async function pindahStatus(t, targetStatus) {
    const curStatus = t.status || "belum_dimulai";
    if (curStatus === targetStatus || sedangSimpan.has(t.id)) return;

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
    sedangSimpan.add(t.id);
    justDroppedId = t.id;
    setTimeout(() => {
      if (justDroppedId === t.id) justDroppedId = null;
    }, 450);

    try {
      await api(`/api/projects/${proyekShell.id}/tasks/${t.id}/progress`, {
        method: "POST",
        body: { persen: nextPersen, status: targetStatus, catatan },
      });
      sedangSimpan.delete(t.id);
      if (targetStatus === "selesai" && prevPersen < 100 && typeof getRuntimeApi("UI").selebrasi === "function") {
        getRuntimeApi("UI").selebrasi("Selamat! Tugas selesai 100%.");
      } else {
        const labelTujuan = (STATUS_TUGAS[targetStatus] && STATUS_TUGAS[targetStatus].label) || targetStatus;
        getRuntimeApi("UI").toast(`Status "${t.judul}" diubah ke ${labelTujuan} (${nextPersen}%).`, "success");
      }
      await muatUtama();
    } catch (err) {
      t.status = prevStatus;
      t.persen = prevPersen;
      sedangSimpan.delete(t.id);
      justDroppedId = null;
      getRuntimeApi("UI").toast(err.message || "Gagal memperbarui status tugas.", "error");
    }
  }

  function buatPlaceholder(tinggiKartu) {
    const ph = document.createElement("div");
    ph.className = "kanban-drop-placeholder";
    ph.setAttribute("aria-hidden", "true");
    const span = document.createElement("span");
    span.textContent = "Lepas di sini";
    ph.append(span);
    ph.style.minHeight = `${Math.max(84, Math.min(tinggiKartu, 140))}px`;
    return ph;
  }

  // Seret kartu milik sendiri ke kolom lain. Mouse dimulai dari seluruh kartu, layar sentuh dari ikon grip.
  function mulaiSeret(e, t) {
    const card = e.currentTarget;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (sedangSimpan.has(t.id)) return;
    if (e.target && e.target.closest && e.target.closest("button, a, input, select, textarea")) return;
    if (e.pointerType === "touch" && (!e.target || !e.target.closest || !e.target.closest(".kanban-grip"))) return;

    const board = boardEl;
    const reducedMotion = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const startX = e.clientX;
    const startY = e.clientY;
    let lastX = startX;
    let dragging = false;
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
      for (const col of board.querySelectorAll(".kanban-col[data-status]")) {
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
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      if (!dragging) {
        if (Math.hypot(dx, dy) < 6) return;
        dragging = true;
        const cardRect = card.getBoundingClientRect();
        offsetX = startX - cardRect.left;
        offsetY = startY - cardRect.top;

        ghost = card.cloneNode(true);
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

        placeholder = buatPlaceholder(cardRect.height);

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

    function selesaiDrag(ev) {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", selesaiDrag);
      window.removeEventListener("pointercancel", selesaiDrag);
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (!dragging) return;

      document.body.classList.remove("is-kanban-dragging");
      board.classList.remove("is-dragging-active");

      const targetStatus = ev.type === "pointerup" && activeCol ? activeCol.dataset.status : null;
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
        if (pindahValid) pindahStatus(t, targetStatus);
      };

      if (settleMs === 0) cleanupAndApply();
      else setTimeout(cleanupAndApply, settleMs);
    }

    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", selesaiDrag);
    window.addEventListener("pointercancel", selesaiDrag);
  }
</script>

{#snippet papan()}
  <div class="kanban-board" bind:this={boardEl}>
    {#each kolom as kol (kol.kunci)}
      <section class="kanban-col" data-status={kol.kunci} aria-label={kol.label}>
        <div class="kanban-col-head">
          <span class={("badge " + kol.kelas).trim()}>{kol.label}</span>
          <span class="tab-count">{kol.items.length}</span>
        </div>
        <div class="kanban-col-body">
          {#each kol.items as t (t.id)}
            <article class={kelasKartu(t)} data-task-id={String(t.id)}
              onpointerdown={milikSendiri(t) && !sedangSimpan.has(t.id) ? (e) => mulaiSeret(e, t) : undefined}>
              <div class="kanban-card-bar">
                {#if milikSendiri(t)}
                  <span class="kanban-grip" title="Seret untuk pindah status" aria-hidden="true"><Ikon nama="grip-vertical" /></span>
                {/if}
                {#if labelTahapTeks(t)}<span class="ai-tahap-badge task-stage-pill">{labelTahapTeks(t)}</span>{/if}
                {#if milikSendiri(t)}<span class="kanban-own-tag">Tugasmu</span>{/if}
              </div>
              <div class="kanban-card-top">
                <strong>{t.judul}</strong>
                <span class="badge">Bobot {t.bobot}</span>
              </div>
              {#if t.deskripsi}<p class="kanban-desc">{ringkasDeskripsiTugas(t.deskripsi)}</p>{/if}
              <Progres persen={t.persen} nama={t.judul} />
              <div class="kanban-meta">
                <span class="kanban-pic">
                  <span class={("avatar avatar-xs " + avatarTone(t.pic_nama)).trim()} aria-hidden="true">{inisial(t.pic_nama || "?")}</span>
                  {t.pic_nama || "—"}
                </span>
                <span class={"due" + (terlambat(t, proyekShell.hariIni) ? " late" : "")}>
                  <Ikon nama={terlambat(t, proyekShell.hariIni) ? "alert-triangle" : "clock"} />{formatTanggal(t.deadline)}
                </span>
              </div>
              <div class="kanban-foot">
                {#if milikSendiri(t)}
                  <button type="button" class="btn btn-quiet btn-sm kanban-quick-btn"
                    aria-label={kol.nextLabel + " untuk " + t.judul}
                    disabled={sedangSimpan.has(t.id)}
                    onclick={() => pindahStatus(t, kol.next)}>{kol.nextLabel}</button>
                {/if}
                <button type="button" class="btn btn-quiet btn-sm" onclick={() => lihatDiTabel(t.id)}>
                  Detail &amp; Progres<Ikon nama="arrow-right" />
                </button>
              </div>
            </article>
          {:else}
            <p class="kanban-empty">Belum ada tugas di kolom ini.</p>
          {/each}
        </div>
      </section>
    {/each}
  </div>
{/snippet}

{#if punyaTugasSendiri}
  <div class="kanban-wrap">
    <p class="kanban-drag-hint">
      <Ikon nama="grip-vertical" />Seret kartu bertanda "Tugasmu" ke kolom lain untuk memperbarui status secara instan (masuk Selesai otomatis 100%).
    </p>
    {@render papan()}
  </div>
{:else}
  {@render papan()}
{/if}
