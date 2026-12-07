/* Modul Roadmap & Linimasa Proyek (diekstrak dari proyek.js).
   Dipakai oleh proyek.js untuk tampilan Roadmap proyek maupun preview draft AI. */
window.ProyekRoadmap = (() => {
  const BULAN_SINGKAT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const STATUS_TAHAP_META = {
    selesai: { label: "Selesai", kelas: "badge-success", ikon: "check" },
    terlambat: { label: "Terlambat", kelas: "badge-error", ikon: "alert-triangle" },
    sedang_dikerjakan: { label: "Sedang dikerjakan", kelas: "badge-info", ikon: null },
    menunggu: { label: "Menunggu prasyarat", kelas: "badge-warning", ikon: "clock" },
    belum_dimulai: { label: "Belum dimulai", kelas: "", ikon: null },
  };

  function inisialNama(nama) {
    const b = String(nama || "").trim().split(/\s+/).filter(Boolean);
    return ((b[0] || "?").charAt(0) + (b[1] || "").charAt(0)).toUpperCase();
  }

  function parseIsoMs(s) {
    if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return NaN;
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  }

  function selisihHariInklusif(mulai, selesai) {
    const a = parseIsoMs(mulai);
    const b = parseIsoMs(selesai);
    if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null;
    return Math.round((b - a) / 86400000) + 1;
  }

  function formatTanggalPendek(s) {
    if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return "";
    const [y, m, d] = s.split("-").map(Number);
    return `${d} ${BULAN_SINGKAT[m - 1] || m} ${y}`;
  }

  function formatRentangTanggal(mulai, selesai, { denganDurasi = false } = {}) {
    const hasStart = typeof mulai === "string" && /^\d{4}-\d{2}-\d{2}$/.test(mulai);
    const hasEnd = typeof selesai === "string" && /^\d{4}-\d{2}-\d{2}$/.test(selesai);
    if (!hasStart && !hasEnd) return "Jadwal belum diatur";
    if (hasStart && !hasEnd) return `Mulai ${formatTanggalPendek(mulai)}`;
    if (!hasStart && hasEnd) return `Deadline ${formatTanggalPendek(selesai)}`;
    const [y1, m1, d1] = mulai.split("-").map(Number);
    const [y2, m2, d2] = selesai.split("-").map(Number);
    const b1 = BULAN_SINGKAT[m1 - 1];
    const b2 = BULAN_SINGKAT[m2 - 1];
    if (!b1 || !b2) return `${mulai} – ${selesai}`;
    let label;
    if (mulai === selesai) {
      label = `${d1} ${b1} ${y1}`;
    } else if (y1 === y2 && m1 === m2) {
      label = `${d1}–${d2} ${b1} ${y1}`;
    } else if (y1 === y2) {
      label = `${d1} ${b1} – ${d2} ${b2} ${y1}`;
    } else {
      label = `${d1} ${b1} ${y1} – ${d2} ${b2} ${y2}`;
    }
    if (!denganDurasi) return label;
    const durasi = selisihHariInklusif(mulai, selesai);
    return durasi ? `${label} (${durasi} hari)` : label;
  }

  function parsePrasyaratTeks(raw) {
    if (Array.isArray(raw)) {
      return [...new Set(raw.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n >= 1 && n <= 15))].sort((a, b) => a - b);
    }
    const teks = String(raw || "").trim();
    if (!teks) return [];
    const parts = teks.split(",").map((s) => s.trim()).filter(Boolean);
    const out = [];
    for (const p of parts) {
      if (!/^\d+$/.test(p)) return null;
      const n = Number(p);
      if (n < 1 || n > 15) return null;
      if (!out.includes(n)) out.push(n);
    }
    return out.slice(0, 5).sort((a, b) => a - b);
  }

  function rentangTumpangTindih(aStart, aEnd, bStart, bEnd) {
    const s1 = parseIsoMs(aStart || aEnd);
    const e1 = parseIsoMs(aEnd || aStart);
    const s2 = parseIsoMs(bStart || bEnd);
    const e2 = parseIsoMs(bEnd || bStart);
    if (!Number.isFinite(s1) || !Number.isFinite(e1) || !Number.isFinite(s2) || !Number.isFinite(e2)) return false;
    return s1 <= e2 && s2 <= e1;
  }

  function kelompokkanTahapRoadmap(items, { hariIni = "", namaMap = null } = {}) {
    const groups = new Map();
    const unstaged = [];

    for (const item of items || []) {
      const hasOrder = Number.isInteger(Number(item.urutan_tahap)) && Number(item.urutan_tahap) >= 1;
      const order = hasOrder ? Number(item.urutan_tahap) : null;
      const stageName = String(item.tahap || "").trim();
      if (!order && !stageName) {
        unstaged.push(item);
        continue;
      }
      const key = order ? `ord:${order}` : `name:${stageName.toLowerCase()}`;
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          urutan: order,
          nama: stageName || `Tahap ${order}`,
          isUnstaged: false,
          tasks: [],
        });
      }
      const grp = groups.get(key);
      if (stageName && (!grp.nama || grp.nama === `Tahap ${order}`)) {
        grp.nama = stageName;
      }
      grp.tasks.push(item);
    }

    const stages = [...groups.values()].sort((a, b) => {
      const oa = a.urutan ?? 999;
      const ob = b.urutan ?? 999;
      if (oa !== ob) return oa - ob;
      const da = a.tasks[0]?.tanggal_mulai || a.tasks[0]?.deadline || "9999";
      const db = b.tasks[0]?.tanggal_mulai || b.tasks[0]?.deadline || "9999";
      return String(da).localeCompare(String(db)) || a.nama.localeCompare(b.nama, "id");
    });

    if (unstaged.length) {
      stages.push({
        key: "unstaged",
        urutan: null,
        nama: stages.length ? "Tugas Lainnya (Tanpa Tahap)" : "Daftar Tugas Proyek",
        isUnstaged: true,
        tasks: unstaged,
      });
    }

    const stageByOrder = new Map();
    for (const st of stages) {
      st.tasks.sort((a, b) =>
        String(a.tanggal_mulai || a.deadline || "9999").localeCompare(String(b.tanggal_mulai || b.deadline || "9999")) ||
        String(a.deadline || "9999").localeCompare(String(b.deadline || "9999")) ||
        (Number(a.id) || 0) - (Number(b.id) || 0)
      );

      let minStart = null;
      let maxEnd = null;
      const picMap = new Map();
      const depSet = new Set();
      let totalBobot = 0;
      let weightedPersen = 0;
      let adaTerlambat = false;
      let semuaSelesai = st.tasks.length > 0;
      let adaProgres = false;

      for (const t of st.tasks) {
        const sDate = t.tanggal_mulai || t.deadline || null;
        const eDate = t.deadline || t.tanggal_mulai || null;
        if (sDate && (!minStart || sDate < minStart)) minStart = sDate;
        if (eDate && (!maxEnd || eDate > maxEnd)) maxEnd = eDate;

        const pid = Number(t.pic_id);
        const pNama = t.pic_nama || (namaMap && namaMap.get(pid)) || "Anggota";
        if (pid && !picMap.has(pid)) picMap.set(pid, { id: pid, nama: pNama });
        else if (!pid && pNama && !picMap.has(pNama)) picMap.set(pNama, { id: null, nama: pNama });

        const rawDeps = Array.isArray(t.prasyarat_tahap) ? t.prasyarat_tahap : [];
        for (const d of rawDeps) {
          const n = Number(d);
          if (Number.isInteger(n) && n >= 1 && (!st.urutan || n < st.urutan)) depSet.add(n);
        }

        const bobot = Number.isFinite(Number(t.bobot)) ? Math.max(1, Number(t.bobot)) : 1;
        const persen = Math.max(0, Math.min(100, Number(t.persen) || 0));
        totalBobot += bobot;
        weightedPersen += bobot * persen;
        if (persen < 100) semuaSelesai = false;
        if (persen > 0) adaProgres = true;
        if (persen < 100 && t.deadline && hariIni && t.deadline < hariIni) adaTerlambat = true;
      }

      st.mulai = minStart;
      st.selesai = maxEnd;
      st.durasiHari = selisihHariInklusif(minStart, maxEnd);
      st.pics = [...picMap.values()];
      st.prasyarat = [...depSet].sort((a, b) => a - b);
      st.totalBobot = totalBobot;
      st.persen = totalBobot > 0 ? Math.round((weightedPersen / totalBobot) * 10) / 10 : 0;
      st.adaTerlambat = adaTerlambat;
      st.semuaSelesai = semuaSelesai;
      st.adaProgres = adaProgres;
      if (st.urutan) stageByOrder.set(st.urutan, st);
    }

    for (const st of stages) {
      st.prasyaratBelumSelesai = [];
      st.prasyaratTerlambat = [];
      for (const depOrd of st.prasyarat) {
        const depStage = stageByOrder.get(depOrd);
        if (!depStage) continue;
        if (!depStage.semuaSelesai) {
          st.prasyaratBelumSelesai.push({ urutan: depOrd, nama: depStage.nama, persen: depStage.persen });
        }
        if (depStage.adaTerlambat) {
          st.prasyaratTerlambat.push(depOrd);
        }
      }

      if (st.semuaSelesai) st.status = "selesai";
      else if (st.adaTerlambat) st.status = "terlambat";
      else if (st.adaProgres) st.status = "sedang_dikerjakan";
      else if (st.prasyaratBelumSelesai.length) st.status = "menunggu";
      else st.status = "belum_dimulai";

      st.paralelDengan = [];
      if (!st.isUnstaged && st.urutan) {
        for (const other of stages) {
          if (other === st || other.isUnstaged || !other.urutan) continue;
          const overlapDates = rentangTumpangTindih(st.mulai, st.selesai, other.mulai, other.selesai);
          if (overlapDates) {
            st.paralelDengan.push(other.urutan);
          }
        }
      }
    }

    let minDate = null;
    let maxDate = null;
    for (const st of stages) {
      if (st.mulai && (!minDate || st.mulai < minDate)) minDate = st.mulai;
      if (st.selesai && (!maxDate || st.selesai > maxDate)) maxDate = st.selesai;
    }
    const minMs = parseIsoMs(minDate);
    const maxMs = parseIsoMs(maxDate);
    const totalSpanDays = Number.isFinite(minMs) && Number.isFinite(maxMs) && maxMs >= minMs
      ? Math.round((maxMs - minMs) / 86400000) + 1
      : 0;
    const todayMs = parseIsoMs(hariIni);
    let todayRatio = null;
    if (totalSpanDays > 0 && Number.isFinite(todayMs) && todayMs >= minMs && todayMs <= maxMs) {
      const dayIdx = (todayMs - minMs) / 86400000;
      todayRatio = Math.max(0, Math.min(100, ((dayIdx + 0.5) / totalSpanDays) * 100));
    }

    return { stages, minDate, maxDate, totalSpanDays, todayRatio };
  }

  function buatMiniLinimasa(model, { prefixId = "rm-stage", modeDraft = false, hariIni = "" } = {}) {
    const datedStages = model.stages.filter((s) => s.mulai && s.selesai);
    if (!datedStages.length || !model.totalSpanDays) return null;

    const minMs = parseIsoMs(model.minDate);
    const total = model.totalSpanDays;

    const rows = datedStages.map((st, idx) => {
      const sMs = parseIsoMs(st.mulai);
      const eMs = parseIsoMs(st.selesai);
      const startDay = Math.max(0, Math.round((sMs - minMs) / 86400000));
      const durDays = Math.max(1, Math.round((eMs - sMs) / 86400000) + 1);
      const widthPct = Math.max(6, Math.min(100, (durDays / total) * 100));
      const leftPct = Math.min((startDay / total) * 100, 100 - widthPct);

      const bar = el("span", {
        class: `rm-gantt-bar is-${modeDraft ? "draft" : st.status}`,
        title: `${st.urutan ? `Tahap ${st.urutan} — ` : ""}${st.nama}: ${formatRentangTanggal(st.mulai, st.selesai, { denganDurasi: true })}`,
      });
      bar.style.left = leftPct.toFixed(2) + "%";
      bar.style.width = widthPct.toFixed(2) + "%";
      if (!modeDraft && st.persen > 0 && st.persen < 100) {
        const fill = el("span", { class: "rm-gantt-fill" });
        fill.style.width = Math.max(0, Math.min(100, st.persen)) + "%";
        bar.append(fill);
      }

      const track = el("div", { class: "rm-gantt-track" }, bar);
      if (!modeDraft && model.todayRatio !== null) {
        const todayLine = el("span", { class: "rm-today-line", "aria-hidden": "true" });
        todayLine.style.left = model.todayRatio.toFixed(2) + "%";
        track.append(todayLine);
      }

      const labelBtn = el("button", { type: "button", class: "rm-gantt-label" },
        el("span", { class: "rm-gantt-code tnum" }, st.urutan ? `T${st.urutan}` : `#${idx + 1}`),
        el("span", { class: "rm-gantt-name" }, st.nama));
      labelBtn.addEventListener("click", () => {
        const targetEl = document.getElementById(`${prefixId}-${st.key}`);
        if (targetEl && typeof targetEl.scrollIntoView === "function") {
          targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });

      const rightText = modeDraft ? formatRentangTanggal(st.mulai, st.selesai) : `${st.persen}%`;

      return el("div", { class: "rm-gantt-row" },
        labelBtn,
        track,
        el("span", { class: "rm-gantt-val tnum" }, rightText));
    });

    const headRight = !modeDraft && model.todayRatio !== null
      ? el("span", { class: "rm-today-legend" }, el("span", { class: "rm-today-dot", "aria-hidden": "true" }), `Hari ini: ${formatTanggalPendek(hariIni)}`)
      : el("span", { class: "rm-overview-span tnum" }, `${datedStages.length} tahap`);

    const overview = el("section", { class: "panel rm-overview", "aria-label": "Ringkasan linimasa proyek" },
      el("div", { class: "rm-overview-head" },
        el("div", { class: "rm-overview-title" },
          UI.ikon("calendar"),
          el("strong", {}, "Linimasa Pengerjaan"),
          el("span", { class: "rm-overview-dates tnum" }, formatRentangTanggal(model.minDate, model.maxDate, { denganDurasi: true }))),
        headRight),
      el("div", { class: "rm-gantt-grid" }, ...rows));

    const pills = model.stages.map((st, idx) => {
      const code = st.urutan ? `T${st.urutan}` : `#${idx + 1}`;
      const pillBtn = el("button", {
        type: "button",
        class: `rm-mob-pill is-${modeDraft ? "draft" : st.status}`,
      },
        el("span", { class: "rm-mob-dot", "aria-hidden": "true" }),
        el("span", {}, `${code} · ${st.nama}`),
        !modeDraft ? el("span", { class: "rm-mob-pct tnum" }, `${st.persen}%`) : null);
      pillBtn.addEventListener("click", () => {
        const targetEl = document.getElementById(`${prefixId}-${st.key}`);
        if (targetEl && typeof targetEl.scrollIntoView === "function") {
          targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
      return pillBtn;
    });
    const mobNav = el("nav", { class: "rm-mobile-nav", "aria-label": "Lompat ke tahap roadmap" }, ...pills);

    return el("div", { class: "rm-top-wrap" }, overview, mobNav);
  }

  function buatChipPic(pics) {
    if (!pics || !pics.length) return null;
    return el("div", { class: "rm-pic-group" },
      ...pics.map((p) => {
        const avTone = typeof UI.avatarTone === "function" ? UI.avatarTone(p.nama) : "";
        return el("span", { class: "rm-pic-chip" },
          el("span", { class: ("avatar avatar-xs " + avTone).trim(), "aria-hidden": "true" }, inisialNama(p.nama || "?")),
          p.nama);
      }));
  }

  function buatBadgeKeterkaitanTahap(st, { modeDraft = false } = {}) {
    const chips = [];
    if (!st.isUnstaged) {
      if (!modeDraft && st.prasyaratTerlambat.length) {
        chips.push(el("span", { class: "rm-dep-chip is-warn" },
          UI.ikon("alert-triangle"),
          `Terdampak keterlambatan Tahap ${st.prasyaratTerlambat.join(", ")}`));
      } else if (!modeDraft && st.prasyaratBelumSelesai.length) {
        const teks = st.prasyaratBelumSelesai.map((d) => `T${d.urutan} (${d.persen}%)`).join(", ");
        chips.push(el("span", { class: "rm-dep-chip is-wait" },
          UI.ikon("clock"),
          `Menunggu ${teks}`));
      } else if (st.prasyarat.length) {
        chips.push(el("span", { class: "rm-dep-chip" },
          UI.ikon("git-branch"),
          `Setelah Tahap ${st.prasyarat.join(" & ")}`));
      } else {
        chips.push(el("span", { class: "rm-dep-chip is-start" }, "Tahap awal"));
      }
      if (st.paralelDengan.length) {
        chips.push(el("span", { class: "rm-dep-chip is-parallel" },
          UI.ikon("layers"),
          `Paralel dgn Tahap ${st.paralelDengan.join(", ")}`));
      }
    }
    return chips.length ? el("div", { class: "rm-dep-row" }, ...chips) : null;
  }

  function tampilanRoadmap(tugasTampil, panel, h) {
    const {
      ctx,
      STATUS_TUGAS,
      badge,
      progres,
      terlambat,
      ringkasDeskripsiTugas,
      formatRingkasanWhatsapp,
      salinTeks,
      bukaDialogTugas,
      bukaDetailTugas,
    } = h;
    const ketua = ctx.project.peran_proyek === "ketua" && ctx.project.status !== "arsip";
    const namaMap = new Map(ctx.anggota.map((a) => [a.id, a.nama]));
    const model = kelompokkanTahapRoadmap(tugasTampil, { hariIni: ctx.hariIni, namaMap });

    const bagian = [];
    const ringkasanAlur = String(ctx.project.roadmap_ringkasan || "").trim();
    const btnSalinWa = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Salin roadmap WA");
    btnSalinWa.addEventListener("click", () => {
      const teks = formatRingkasanWhatsapp(tugasTampil, { ringkasanAlur, modeLive: true });
      salinTeks(teks, "Roadmap proyek disalin untuk WhatsApp.");
    });

    bagian.push(
      el("div", { class: "rm-head-strip" },
        ringkasanAlur
          ? el("p", { class: "ai-strategy-note rm-strategy" }, ringkasanAlur)
          : el("p", { class: "rm-strategy-empty" },
              model.stages.some((s) => !s.isUnstaged)
                ? "Urutan pengerjaan kronologis yang tersinkron langsung dengan progres tiap tugas."
                : "Tugas belum dikelompokkan ke tahap. Gunakan \"Bantu bagi tugas\" atau Ubah tugas untuk mengatur tahap roadmap."),
        btnSalinWa)
    );

    const mini = buatMiniLinimasa(model, { prefixId: "rm-stage", modeDraft: false, hariIni: ctx.hariIni });
    if (mini) bagian.push(mini);

    const stageNodes = model.stages.map((st, idx) => {
      const meta = STATUS_TAHAP_META[st.status] || STATUS_TAHAP_META.belum_dimulai;
      const isLast = idx === model.stages.length - 1;

      const taskEls = st.tasks.map((t) => {
        const late = terlambat(t);
        const sTugas = STATUS_TUGAS[t.status] || STATUS_TUGAS.belum_dimulai;
        const avTone = typeof UI.avatarTone === "function" ? UI.avatarTone(t.pic_nama) : "";
        const deskRingkas = ringkasDeskripsiTugas(t.deskripsi);
        const rentangTugas = formatRentangTanggal(t.tanggal_mulai, t.deadline);

        const btnDetail = el("button", { type: "button", class: "btn btn-quiet btn-sm" }, "Detail & Progres", UI.ikon("arrow-right"));
        btnDetail.addEventListener("click", () => bukaDetailTugas(t.id, panel));

        let btnUbah = null;
        if (ketua) {
          btnUbah = el("button", { type: "button", class: "btn btn-quiet btn-sm", "aria-label": "Ubah tugas " + t.judul }, "Ubah");
          btnUbah.addEventListener("click", () => bukaDialogTugas(t));
        }

        return el("article", { class: "rm-task-row" + (late ? " is-late" : "") + (t.persen >= 100 ? " is-done" : "") },
          el("div", { class: "rm-task-main" },
            el("div", { class: "rm-task-title-row" },
              el("strong", {}, t.judul),
              badge("Bobot " + t.bobot),
              late ? badge("Terlambat", "badge-error", "alert-triangle") : badge(sTugas.label, sTugas.kelas, sTugas.ikon)),
            deskRingkas ? el("p", { class: "rm-task-desc" }, deskRingkas) : null,
            el("div", { class: "rm-task-meta" },
              el("span", { class: "kanban-pic" },
                el("span", { class: ("avatar avatar-xs " + avTone).trim(), "aria-hidden": "true" }, inisialNama(t.pic_nama || "?")),
                t.pic_nama || "—"),
              el("span", { class: "due" + (late ? " late" : "") },
                late ? UI.ikon("alert-triangle") : UI.ikon("calendar"),
                rentangTugas))),
          el("div", { class: "rm-task-side" },
            progres(t.persen, t.judul),
            el("div", { class: "rm-task-actions" }, btnUbah, btnDetail)));
      });

      const safeStageId = String(st.key || idx).replace(/[^a-zA-Z0-9_-]+/g, "-");
      return el("li", { class: "rm-stage", id: `rm-stage-${safeStageId}` },
        el("div", { class: "rm-rail", "aria-hidden": "true" },
          el("span", { class: `rm-node-dot is-${st.status}` }, st.urutan ? String(st.urutan) : "•"),
          !isLast ? el("span", { class: "rm-node-line" }) : null),
        el("section", { class: `panel rm-stage-card is-${st.status}` },
          el("div", { class: "rm-stage-head" },
            el("div", { class: "rm-stage-title-wrap" },
              st.urutan ? el("span", { class: "rm-stage-num" }, `Tahap ${st.urutan}`) : null,
              el("h3", {}, st.nama),
              badge(meta.label, meta.kelas, meta.ikon)),
            el("div", { class: "rm-stage-prog" }, progres(st.persen, st.nama))),
          el("div", { class: "rm-stage-meta" },
            el("span", { class: "rm-stage-date tnum" },
              UI.ikon("calendar"),
              formatRentangTanggal(st.mulai, st.selesai, { denganDurasi: true })),
            buatChipPic(st.pics),
            el("span", { class: "rm-stage-count tnum" }, `${st.tasks.length} tugas · bobot ${st.totalBobot}`)),
          buatBadgeKeterkaitanTahap(st, { modeDraft: false }),
          el("div", { class: "rm-task-list" }, ...taskEls)));
    });

    bagian.push(el("ol", { class: "rm-timeline" }, ...stageNodes));
    return el("div", { class: "rm-wrap" }, ...bagian);
  }

  return {
    BULAN_SINGKAT,
    STATUS_TAHAP_META,
    parseIsoMs,
    selisihHariInklusif,
    formatTanggalPendek,
    formatRentangTanggal,
    parsePrasyaratTeks,
    rentangTumpangTindih,
    kelompokkanTahapRoadmap,
    buatMiniLinimasa,
    buatChipPic,
    buatBadgeKeterkaitanTahap,
    tampilanRoadmap,
  };
})();
