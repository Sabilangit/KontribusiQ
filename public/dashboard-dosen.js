/* Dashboard dosen. Dipanggil dari dashboard.js bila peran = dosen. */
window.DashboardDosen = async (user) => {
  const { badge, progres, skeleton, kosong, alertGalat, statusProyek, tgl } = K;
  const main = document.getElementById("konten");
  let hari = new Date().toISOString().slice(0, 10);
  const BATAS_KELOMPOK = 3;
  const BATAS_PROYEK_RINGKAS = 5;
  const BATAS_AKTIVITAS = 5;

  function waktuPendek(s) {
    return new Date(s.replace(" ", "T") + "Z").toLocaleString("id-ID", {
      day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
    });
  }

  const statusMuat = el("div", { role: "status" });
  const kpis = el("div", { class: "kpis", "aria-label": "Ringkasan pengampuan" });
  const isiKelompok = el("div", { class: "panel-body" });
  const isiAktivitas = el("div", { class: "panel-body" });
  const jumlahBadge = el("span", { class: "badge badge-error", hidden: "" });

  main.replaceChildren(
    el("div", { class: "dash-head" },
      el("div", {},
        el("h1", { class: "dash-title" }, "Dashboard Dosen"),
        el("p", { class: "dash-lead" }, "Pantau progres kelompok di mata kuliah Anda. Skor 40/20/40 hanya rekomendasi — keputusan nilai tetap pada dosen.")),
      el("div", { class: "dash-head-actions" },
        el("a", { class: "btn btn-secondary", href: "/laporan.html" }, "Laporan kontribusi"),
        el("a", { class: "btn btn-primary", href: "/daftar-proyek.html" }, "Semua proyek"))),
    statusMuat,
    kpis,
    el("div", { class: "dash-cols" },
      el("section", { class: "panel", "aria-labelledby": "hKelompok" },
        el("div", { class: "panel-head" },
          el("div", { class: "panel-head-title" },
            el("h2", { id: "hKelompok" }, "Kelompok & status proyek"),
            jumlahBadge),
          el("a", { class: "btn btn-quiet btn-sm", href: "/daftar-proyek.html" }, "Semua")),
        isiKelompok),
      el("section", { class: "panel", "aria-labelledby": "hAktivitas" },
        el("div", { class: "panel-head" }, el("h2", { id: "hAktivitas" }, "Aktivitas terbaru")),
        isiAktivitas)));

  const kpiLink = ({ label, nilai, sub, ikon, href, tone = "" }) =>
    el("a", { class: ("kpi kpi-link" + (tone ? " kpi-" + tone : "")).trim(), href },
      el("div", { class: "kpi-top" },
        el("span", { class: "kpi-label" }, label),
        el("span", { class: "kpi-ico", "aria-hidden": "true" }, UI.ikon(ikon))),
      el("div", { class: "kpi-val" }, String(nilai)),
      sub ? el("span", { class: "kpi-sub" }, sub) : null);

  function tampilKpi(r, perhatian) {
    kpis.replaceChildren(
      kpiLink({ label: "Proyek", nilai: r.proyek, sub: r.proyek ? "Total proyek terpantau" : "Belum ada proyek", ikon: "folder", href: "/daftar-proyek.html" }),
      kpiLink({ label: "Tugas", nilai: r.tugas, sub: `${r.tugas_selesai} tugas selesai`, ikon: "clipboard-list", href: "/daftar-proyek.html" }),
      kpiLink({ label: "Selesai", nilai: r.tugas_selesai, sub: "Tugas tuntas 100%", ikon: "check-circle", href: "/daftar-proyek.html?status=selesai", tone: "success" }),
      kpiLink({
        label: "Perlu perhatian",
        nilai: perhatian,
        sub: perhatian > 0 ? "Melewati deadline" : "Semua sesuai jadwal",
        ikon: "alert-triangle",
        href: "/daftar-proyek.html?status=telat",
        tone: perhatian > 0 ? "alert" : "",
      }));
  }

  function kartuProyekRingkas(p) {
    const s = statusProyek(p);
    return el("a", { class: "proj-card" + (p.status === "arsip" ? " is-archived" : ""), href: "/proyek.html?id=" + p.id },
      el("div", { class: "proj-card-top" },
        el("strong", {}, p.nama),
        badge(s.label, s.kelas, s.ikon)),
      p.progres_persen === null
        ? el("p", { class: "proj-card-empty" }, "Belum ada tugas")
        : progres(p.progres_persen, p.nama),
      el("div", { class: "proj-card-meta" },
        el("span", {}, `${p.tugas_selesai}/${p.jumlah_tugas} tugas · ${p.jumlah_anggota} anggota`),
        el("span", {}, tgl(p.deadline))));
  }

  function tampilKelompok(semuaProyek, flagged, reportMap) {
    jumlahBadge.hidden = !flagged.length;
    jumlahBadge.textContent = flagged.length + " perlu perhatian";

    if (!semuaProyek.length) {
      isiKelompok.replaceChildren(kosong("folder", "Belum ada proyek pada mata kuliah yang Anda ampu."));
      return;
    }

    if (!flagged.length) {
      const aktif = semuaProyek.filter((p) => p.status !== "arsip");
      const sumberKartu = aktif.length ? aktif : semuaProyek;
      const blok = [
        el("div", { class: "rem-ok" },
          UI.ikon("check-circle"),
          el("span", {}, "Semua kelompok sesuai jadwal — tidak ada tugas terlambat.")),
        ...sumberKartu.slice(0, BATAS_PROYEK_RINGKAS).map(kartuProyekRingkas),
      ];
      if (semuaProyek.length > BATAS_PROYEK_RINGKAS) {
        blok.push(el("a", { class: "btn btn-quiet btn-sm lipat", href: "/daftar-proyek.html" },
          `Lihat semua (${semuaProyek.length} proyek)`, UI.ikon("arrow-right")));
      }
      isiKelompok.replaceChildren(...blok);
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

    const lainnya = semuaProyek.filter((p) => !atas.includes(p) && p.status !== "arsip").slice(0, 3);
    if (lainnya.length) {
      blok.push(el("h3", { class: "dash-sub-h" }, "Proyek berjalan lainnya"), ...lainnya.map(kartuProyekRingkas));
    }

    if (flagged.length > BATAS_KELOMPOK) {
      blok.push(el("a", { class: "btn btn-quiet btn-sm lipat", href: "/daftar-proyek.html?status=telat" },
        `Lihat semua (${flagged.length} perlu perhatian)`, UI.ikon("arrow-right")));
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
      ...["Proyek", "Tugas", "Selesai", "Perlu perhatian"]
        .map((label) => el("div", { class: "kpi" },
          el("div", { class: "kpi-top" }, el("span", { class: "kpi-label" }, label)),
          el("div", { class: "kpi-val" }, "–"))));
    isiKelompok.replaceChildren(skeleton(3));
    isiAktivitas.replaceChildren(skeleton(3));
  }

  async function muat(paksa = false) {
    try {
      const d = await Topbar.dashboard(paksa);
      if (d.hari_ini) hari = d.hari_ini;
      if (Array.isArray(d.notifikasi) && typeof Topbar.setPengingat === "function") {
        const belum =
          typeof Topbar.hitungBelumDibaca === "function"
            ? Topbar.hitungBelumDibaca(d.notifikasi, user && user.id)
            : d.notifikasi.length;
        Topbar.setPengingat(belum);
      }
      statusMuat.replaceChildren();
      const semuaProyek = Array.isArray(d.proyek) ? d.proyek : [];
      const flagged = semuaProyek.filter((p) => p.tugas_terlambat > 0).sort((a, b) => b.tugas_terlambat - a.tugas_terlambat);
      tampilKpi(d.ringkasan, flagged.length);
      const dipilih = flagged.slice(0, BATAS_KELOMPOK);
      const kandidat = [...dipilih, ...semuaProyek.filter((p) => !dipilih.includes(p))].slice(0, 3);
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
      tampilKelompok(semuaProyek, flagged, reportMap);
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
