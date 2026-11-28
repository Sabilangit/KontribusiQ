/* Dashboard dosen (desain D01). Dipanggil dari dashboard.js bila peran = dosen. */
window.DashboardDosen = async (user) => {
  const { badge, progres, skeleton, kosong, alertGalat } = K;
  const main = document.getElementById("konten");
  let hari = new Date().toISOString().slice(0, 10);
  const BATAS_KELOMPOK = 3;
  const BATAS_AKTIVITAS = 5;

  function waktuPendek(s) {
    return new Date(s.replace(" ", "T") + "Z").toLocaleString("id-ID", {
      day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
    });
  }

  const statusMuat = el("div", { role: "status" });
  const kpis = el("dl", { class: "kpis" });
  const isiKelompok = el("div", { class: "panel-body" });
  const isiAktivitas = el("div", { class: "panel-body" });
  const jumlahBadge = el("span", { class: "badge badge-error", hidden: "" });

  main.replaceChildren(
    el("nav", { class: "crumbs", "aria-label": "Breadcrumb" },
      el("span", {}, "Ruang dosen"),
      el("span", { "aria-hidden": "true" }, "/"),
      el("span", { "aria-current": "page" }, "Dashboard")),
    el("h1", { class: "dash-title" }, "Kontribusi yang dapat ditelusuri."),
    el("p", { class: "dash-lead" }, "Pantau pekerjaan semua kelompok. Keputusan nilai tetap berada pada dosen."),
    el("nav", { class: "pills", "aria-label": "Pintasan" },
      el("a", { class: "pill pill-primary", href: "/daftar-proyek.html" }, "Daftar proyek"),
      el("a", { class: "pill", href: "#hKelompok" }, "Perlu perhatian"),
      el("a", { class: "pill", href: "/laporan.html" }, "Laporan kontribusi")),
    statusMuat,
    kpis,
    el("div", { class: "dash-cols" },
      el("section", { class: "panel", "aria-labelledby": "hKelompok" },
        el("div", { class: "panel-head" }, el("h2", { id: "hKelompok" }, "Kelompok yang perlu perhatian"), jumlahBadge),
        isiKelompok),
      el("section", { class: "panel", "aria-labelledby": "hAktivitas" },
        el("div", { class: "panel-head" }, el("h2", { id: "hAktivitas" }, "Aktivitas terbaru")),
        isiAktivitas)),
    el("section", { class: "panel note-card" },
      el("strong", {}, "Skor bukan nilai akhir."),
      el("p", {}, "Gunakan komponen dan bukti sebagai bahan pertimbangan. Pengawasan, bukan pengubahan pekerjaan.")));

  const kpi = (label, nilai, ikon, tone = "") =>
    el("div", { class: "kpi" + (tone ? " kpi-" + tone : "") },
      el("div", { class: "kpi-top" },
        el("dt", {}, label),
        el("span", { class: "kpi-ico", "aria-hidden": "true" }, UI.ikon(ikon))),
      el("dd", {}, String(nilai)));

  function tampilKpi(r, perhatian) {
    kpis.replaceChildren(
      kpi("Proyek", r.proyek, "folder"),
      kpi("Tugas", r.tugas, "clipboard-list"),
      kpi("Selesai", r.tugas_selesai, "check-circle", "success"),
      kpi("Perlu perhatian", perhatian, "alert-triangle", perhatian > 0 ? "alert" : ""));
  }

  function tampilKelompok(flagged, reportMap) {
    jumlahBadge.hidden = !flagged.length;
    jumlahBadge.textContent = flagged.length + " kelompok";
    if (!flagged.length) {
      isiKelompok.replaceChildren(kosong("check-circle", "Tidak ada kelompok yang perlu perhatian. Semua tugas masih sesuai jadwal."));
      return;
    }
    const atas = flagged.slice(0, BATAS_KELOMPOK);
    const blok = atas.map((p) => {
      const report = reportMap.get(p.id);
      const telat = report
        ? report.tugas
            .filter((t) => t.persen < 100 && t.deadline && t.deadline < hari)
            .sort((a, b) => a.deadline.localeCompare(b.deadline))
        : [];
      const ket = telat.length
        ? `${telat[0].judul} melewati deadline · PIC ${telat[0].pic_nama}` + (telat.length > 1 ? ` (dan ${telat.length - 1} tugas lain)` : "")
        : `${p.tugas_terlambat} tugas melewati deadline`;
      return el("div", { class: "grp" },
        el("h3", {}, el("a", { href: "/proyek.html?id=" + p.id }, p.nama)),
        el("p", { class: "late-text" }, UI.ikon("alert-triangle"), ket),
        el("a", { class: "btn btn-secondary btn-sm", href: `/proyek.html?id=${p.id}#kontribusi` }, "Tinjau kelompok"),
        el("div", { class: "grp-progres" },
          "Progres kelompok",
          p.progres_persen === null ? el("span", { class: "muted" }, "Belum ada tugas") : progres(p.progres_persen, p.nama)),
        el("p", { class: "grp-help" }, "Buka tab Aktivitas dan riwayat tugas untuk memahami konteks pekerjaan."));
    });

    if (flagged.length > BATAS_KELOMPOK) {
      blok.push(el("a", { class: "btn btn-quiet btn-sm", href: "/daftar-proyek.html#telat" },
        `Lihat semua (${flagged.length})`, UI.ikon("arrow-right")));
    }
    isiKelompok.replaceChildren(...blok);
  }

  function tampilAktivitas(kandidat, hasil) {
    if (!kandidat.length) {
      isiAktivitas.replaceChildren(kosong("clock", "Belum ada aktivitas."));
      return;
    }
    if (hasil.every((h) => h.status === "rejected")) {
      isiAktivitas.replaceChildren(alertGalat("Aktivitas gagal dimuat."));
      return;
    }

    const events = [];
    hasil.forEach((h, i) => {
      if (h.status !== "fulfilled") return;
      for (const a of h.value.aktivitas) {
        if (a.jenis !== "anggota") events.push({ ...a, proyek: kandidat[i].nama, id: kandidat[i].id });
      }
    });
    events.sort((a, b) => (a.waktu < b.waktu ? 1 : a.waktu > b.waktu ? -1 : 0));
    const tampil = events.slice(0, BATAS_AKTIVITAS);
    if (!tampil.length) {
      isiAktivitas.replaceChildren(kosong("clock", "Belum ada aktivitas."));
      return;
    }

    isiAktivitas.replaceChildren(
      ...tampil.map((a) =>
        el("a", { class: "act-item", href: `/proyek.html?id=${a.id}#aktivitas` },
          el("time", {}, waktuPendek(a.waktu)),
          el("span", { class: "act-text" }, a.jenis === "progres" ? `${a.oleh} mengirim progres ${a.ringkas}` : `${a.oleh} ${a.ringkas}`),
          el("span", { class: "act-meta" }, `${a.proyek} · ${a.tugas}`))),
      el("p", { class: "panel-sub mt-3" }, `Dari ${kandidat.length} proyek terbaru. Buka proyek untuk riwayat lengkap.`));
  }

  function tampilMuat() {
    statusMuat.replaceChildren();
    kpis.replaceChildren(
      kpi("Proyek", "–", "folder"),
      kpi("Tugas", "–", "clipboard-list"),
      kpi("Selesai", "–", "check-circle", "success"),
      kpi("Perlu perhatian", "–", "alert-triangle"));
    isiKelompok.replaceChildren(skeleton(3));
    isiAktivitas.replaceChildren(skeleton(3));
  }

  async function muat(paksa = false) {
    try {
      const d = await Topbar.dashboard(paksa);
      if (d.hari_ini) hari = d.hari_ini;
      if (Array.isArray(d.notifikasi)) Topbar.setPengingat(d.notifikasi.length);
      statusMuat.replaceChildren();
      const flagged = d.proyek.filter((p) => p.tugas_terlambat > 0).sort((a, b) => b.tugas_terlambat - a.tugas_terlambat);
      tampilKpi(d.ringkasan, flagged.length);
      const dipilih = flagged.slice(0, BATAS_KELOMPOK);
      const kandidat = [...dipilih, ...d.proyek.filter((p) => !dipilih.includes(p))].slice(0, 3);
      if (kandidat.length) {
        isiKelompok.replaceChildren(skeleton(3));
        isiAktivitas.replaceChildren(skeleton(4));
      }
      const hasil = kandidat.length
        ? await Promise.allSettled(kandidat.map((p) => api(`/api/projects/${p.id}/report`)))
        : [];
      const reportMap = new Map();
      hasil.forEach((h, i) => {
        if (h.status === "fulfilled") reportMap.set(kandidat[i].id, h.value);
      });
      tampilKelompok(flagged, reportMap);
      tampilAktivitas(kandidat, hasil);
    } catch (e) {
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Coba lagi");
      ulang.addEventListener("click", () => {
        tampilMuat();
        muat(true);
      });
      statusMuat.replaceChildren(el("div", { class: "alert alert-error" },
        UI.ikon("alert-circle"), el("p", {}, "Dashboard gagal dimuat: " + e.message), ulang));
      kpis.replaceChildren();
      isiKelompok.replaceChildren();
      isiAktivitas.replaceChildren();
    }
  }

  tampilMuat();
  muat();
};