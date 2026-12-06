// @kq-page-start
export default async function jalankan() {
(async () => {
  const user = await Topbar.pasang({ aktif: "dashboard" });
  if (window.Tour) window.Tour.otomatis(user);
  if (user.role === "dosen") return window.DashboardDosen(user);
  if (user.role === "admin") return window.DashboardAdmin(user);

  const $ = (id) => document.getElementById(id);
  const statusMuat = $("statusMuat");
  const dashOnboarding = $("dashOnboarding");
  const btnOnboardProyek = $("btnOnboardProyek");
  const kpis = $("kpis");
  const dashCols = $("dashCols");
  const filterFokus = $("filterFokus");
  const daftarTugasSaya = $("daftarTugasSaya");
  const daftarIndividuDash = $("daftarIndividuDash");
  const daftarPerhatian = $("daftarPerhatian");
  const jumlahPerhatian = $("jumlahPerhatian");
  const daftarProyek = $("daftarProyek");
  const btnProyekBaru = $("btnProyekBaru");
  const btnGabungKodeDash = $("btnGabungKodeDash");
  const dlg = $("dlgProyek");
  const formProyek = $("formProyek");
  const pesanProyek = $("pesanProyek");

  const BATAS_FOKUS = 6;
  const BATAS_PROYEK = 4;
  const BATAS_PERHATIAN = 3;
  const STATUS_TUGAS = {
    belum_dimulai: { label: "Belum dimulai", kelas: "" },
    sedang_dikerjakan: { label: "Sedang dikerjakan", kelas: "badge-info" },
    selesai: { label: "Selesai", kelas: "badge-success" },
  };
  const JENIS_NOTIF = {
    terlambat: { label: "Terlambat", kelas: "badge-error", ikon: "alert-triangle" },
    segera: { label: "Segera", kelas: "badge-warning", ikon: "clock" },
    tanpa_pembaruan: { label: "Perlu update", kelas: "", ikon: "info" },
  };
  const PETA_GALAT_PROYEK = {
    "Nama proyek wajib diisi.": "nama",
    "Nama proyek maksimal 100 karakter.": "nama",
    "Deadline harus berformat YYYY-MM-DD.": "deadline",
  };

  // ---------- Judul halaman ----------
  const namaDepan = String(user.nama || "Teman").trim().split(/\s+/)[0];
  const jam = new Date().getHours();
  const sapaWaktu = jam < 11 ? "Selamat pagi" : jam < 15 ? "Selamat siang" : jam < 18 ? "Selamat sore" : "Selamat malam";
  $("judul").textContent = `${sapaWaktu}, ${namaDepan}.`;
  $("sapaan").textContent = "Ringkasan proyek kelompok dan tugasmu hari ini.";
  if (btnProyekBaru) btnProyekBaru.hidden = false;
  if (btnGabungKodeDash) btnGabungKodeDash.hidden = false;

  // ---------- Komponen kecil ----------
  const badge = (label, kelas, namaIkon) =>
    el("span", { class: ("badge " + (kelas || "")).trim() }, namaIkon ? UI.ikon(namaIkon) : null, label);

  const tgl = (s) =>
    s
      ? new Date(s + "T00:00:00Z").toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" })
      : "Tanpa deadline";

  function progres(persen, nama) {
    const p = Math.max(0, Math.min(100, Number(persen) || 0));
    const fill = el("span", { class: "progress-fill" + (p >= 100 ? " done" : "") });
    fill.style.width = p + "%";
    return el("div", { class: "progress" },
      el("div", {
        class: "progress-track", role: "progressbar", "aria-label": "Progres " + nama,
        "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(p),
      }, fill),
      el("span", { class: "progress-val" }, p + "%"));
  }

  function skeleton(jumlah) {
    return el("div", { class: "skeleton-list", "aria-hidden": "true" },
      ...Array.from({ length: jumlah }, () => el("span", { class: "skeleton" })));
  }

  function kosong(namaIkon, teks, aksi) {
    return el("div", { class: "empty" }, UI.ikon(namaIkon), el("p", {}, teks), aksi || null);
  }

  function tampilAlert(wadah, teks, aksi) {
    const kotak = el("div", { class: "alert alert-error" }, UI.ikon("alert-circle"), el("p", {}, teks));
    if (aksi) kotak.append(aksi);
    wadah.replaceChildren(kotak);
  }

  function isiLipat(wadah, items, buatBaris, batas = BATAS_FOKUS) {
    let terbuka = false;
    function gambar() {
      const tampil = terbuka ? items : items.slice(0, batas);
      wadah.replaceChildren(...tampil.map(buatBaris));
      if (items.length > batas) {
        const t = el("button", { type: "button", class: "btn btn-quiet btn-sm lipat" },
          terbuka ? "Tampilkan lebih sedikit" : `Tampilkan semua (${items.length})`);
        t.setAttribute("aria-expanded", String(terbuka));
        t.addEventListener("click", () => {
          terbuka = !terbuka;
          gambar();
          const btn = wadah.querySelector(".lipat");
          if (btn && typeof btn.focus === "function") btn.focus();
        });
        wadah.append(t);
      }
    }
    gambar();
  }

  // ---------- Kartu angka (KPI dapat diklik) ----------
  let kpiSudahAnimasi = false;
  function kpiLink({ label, nilai, sub, ikon, href, tone = "" }) {
    const valEl = el("div", { class: "kpi-val" }, String(nilai));
    if (!kpiSudahAnimasi && typeof UI.hitungAngka === "function" && Number.isInteger(Number(nilai))) {
      UI.hitungAngka(valEl, Number(nilai));
    }
    return el("a", { class: ("kpi kpi-link" + (tone ? " kpi-" + tone : "")).trim(), href },
      el("div", { class: "kpi-top" },
        el("span", { class: "kpi-label" }, label),
        el("span", { class: "kpi-ico", "aria-hidden": "true" }, UI.ikon(ikon))),
      valEl,
      sub ? el("span", { class: "kpi-sub" }, sub) : null);
  }

  const terlambatSaya = (t) => t.persen < 100 && t.sisa_hari !== null && t.sisa_hari < 0;

  function kpiProgresCard(tugas) {
    const totalBobot = tugas.reduce((s, t) => s + (Number(t.bobot) || 0), 0);
    const pct = totalBobot
      ? Math.round((tugas.reduce((s, t) => s + (Number(t.bobot) || 0) * (Number(t.persen) || 0), 0) / totalBobot) * 10) / 10
      : null;
    const fill = el("span", { class: "progress-fill" + (pct !== null && pct >= 100 ? " done" : "") });
    fill.style.width = (pct === null ? 0 : pct) + "%";
    return el("div", { class: "kpi kpi-progress", id: "progresSaya" },
      el("div", { class: "kpi-top" },
        el("span", { class: "kpi-label" }, "Progres pekerjaanmu"),
        el("span", { class: "kpi-ico", "aria-hidden": "true" }, UI.ikon("bar-chart-2"))),
      el("div", { class: "kpi-val" }, pct === null ? "—" : `${pct}%`),
      el("div", {
        class: "progress-track kpi-track",
        role: "progressbar",
        "aria-label": "Rata-rata progres tugas kelompok",
        "aria-valuemin": "0",
        "aria-valuemax": "100",
        "aria-valuenow": String(pct === null ? 0 : pct),
      }, fill),
      el("span", {
        class: "kpi-sub kpi-note-hint",
        title: "Progres menunjukkan kemajuan pekerjaanmu. Skor kontribusi 40/20/40 dihitung terpisah sebagai rekomendasi.",
      }, UI.ikon("info"), "Bukan skor kontribusi 40/20/40"));
  }

  function tampilKpiSaya(d) {
    const proyek = Array.isArray(d.proyek) ? d.proyek : [];
    const tugas = Array.isArray(d.tugas_saya) ? d.tugas_saya : [];
    const tugasAktif = tugas.filter((t) => t.project_status !== "arsip");
    const belumSelesai = tugasAktif.filter((t) => t.persen < 100).length;
    const selesai = tugas.filter((t) => t.persen >= 100).length;
    const aktif = proyek.filter((p) => p.status !== "arsip" && (p.jumlah_tugas === 0 || p.tugas_selesai < p.jumlah_tugas)).length;

    const ringkasanInd = d.tugas_individu_ringkasan || null;
    const individuSegera = Array.isArray(d.tugas_individu_segera) ? d.tugas_individu_segera : [];
    const telatKelompok = tugasAktif.filter(terlambatSaya).length;
    const telatIndividu = ringkasanInd && typeof ringkasanInd.terlambat === "number"
      ? ringkasanInd.terlambat
      : individuSegera.filter((t) => t.is_terlambat).length;
    const totalTelat = telatKelompok + telatIndividu;

    const hrefTelat = telatKelompok > 0
      ? "/tugas-saya.html?filter=terlambat"
      : telatIndividu > 0
        ? "/tugas-individu.html?status=terlambat"
        : "/tugas-saya.html";

    kpis.replaceChildren(
      kpiLink({
        label: "Proyek aktif",
        nilai: aktif,
        sub: `${proyek.length} total proyek`,
        ikon: "folder",
        href: "/proyek-saya.html?status=berjalan",
      }),
      kpiLink({
        label: "Tugas kelompok",
        nilai: belumSelesai,
        sub: tugas.length ? `${selesai} dari ${tugas.length} selesai` : "Belum ada tugas",
        ikon: "clipboard-list",
        href: "/tugas-saya.html",
      }),
      kpiLink({
        label: "Terlambat",
        nilai: totalTelat,
        sub: totalTelat > 0 ? "Segera tindak lanjuti" : "Semua tepat waktu",
        ikon: "alert-triangle",
        href: hrefTelat,
        tone: totalTelat > 0 ? "alert" : "",
      }),
      kpiProgresCard(tugas)
    );
  }

  // ---------- Panel Fokus Terpadu (Kelompok + Individu) ----------
  let tabFokus = "semua";
  let dataTerakhir = null;

  function normalisasiTugasKelompok(t) {
    const s = STATUS_TUGAS[t.status] || STATUS_TUGAS.belum_dimulai;
    return {
      sumber: "kelompok",
      judul: t.judul,
      href: `/proyek.html?id=${t.project_id}#tugas`,
      sourceLabel: t.project_nama || "Proyek kelompok",
      metaExtra: t.persen >= 100 ? "Selesai" : `${s.label} · ${t.persen}%`,
      deadlineStr: t.deadline || "",
      waktu: "",
      sisaHari: typeof t.sisa_hari === "number" ? t.sisa_hari : null,
      terlambat: t.project_status !== "arsip" && terlambatSaya(t),
      hariIni: t.sisa_hari === 0 && t.persen < 100,
      selesai: t.persen >= 100,
    };
  }

  function normalisasiTugasIndividu(t) {
    const subtugasKet = t.subtugas_total > 0 ? `${t.subtugas_selesai}/${t.subtugas_total} langkah` : "";
    return {
      sumber: "individu",
      judul: t.judul,
      href: "/tugas-individu.html",
      sourceLabel: t.mata_kuliah ? `Individu · ${t.mata_kuliah}` : "Tugas Individu",
      metaExtra: subtugasKet,
      deadlineStr: t.deadline_tanggal || "",
      waktu: t.deadline_waktu || "",
      sisaHari: typeof t.sisa_hari === "number" ? t.sisa_hari : null,
      terlambat: Boolean(t.is_terlambat),
      hariIni: Boolean(t.is_hari_ini),
      selesai: t.status === "selesai",
    };
  }

  function bandingUrgensi(a, b) {
    if (a.terlambat !== b.terlambat) return a.terlambat ? -1 : 1;
    if (a.terlambat && b.terlambat) {
      const sa = a.sisaHari !== null ? a.sisaHari : 0;
      const sb = b.sisaHari !== null ? b.sisaHari : 0;
      if (sa !== sb) return sa - sb;
    }
    const hasA = Boolean(a.deadlineStr);
    const hasB = Boolean(b.deadlineStr);
    if (hasA !== hasB) return hasA ? -1 : 1;
    if (a.deadlineStr !== b.deadlineStr) return a.deadlineStr.localeCompare(b.deadlineStr);
    return String(a.judul || "").localeCompare(String(b.judul || ""));
  }

  function badgeDeadlineFokus(item) {
    if (item.selesai) return badge("Selesai", "badge-success", "check");
    if (item.terlambat) {
      const ket = item.sisaHari !== null && item.sisaHari < 0 ? `Terlambat ${-item.sisaHari} hr` : "Terlambat";
      return badge(ket, "badge-error", "alert-triangle");
    }
    if (item.hariIni) {
      return badge(item.waktu ? `Hari ini · ${item.waktu}` : "Hari ini", "badge-warning", "clock");
    }
    if (item.sisaHari !== null && item.sisaHari === 1) {
      return badge(item.waktu ? `Besok · ${item.waktu}` : "Besok", "badge-warning", "clock");
    }
    if (item.sisaHari !== null && item.sisaHari <= 3) {
      return badge(`${item.sisaHari} hr lagi`, "badge-warning");
    }
    return el("span", { class: "focus-due" }, item.deadlineStr ? tgl(item.deadlineStr) : "Tanpa deadline");
  }

  function itemFokus(item) {
    return el("a", { class: "focus-item", href: item.href },
      el("div", { class: "focus-item-main" },
        el("strong", {}, item.judul),
        el("div", { class: "focus-item-meta" },
          el("span", { class: "focus-source " + (item.sumber === "individu" ? "is-individu" : "is-kelompok") }, item.sourceLabel),
          item.metaExtra ? el("span", {}, item.metaExtra) : null,
          item.deadlineStr ? el("span", {}, item.waktu ? `${tgl(item.deadlineStr)} · ${item.waktu}` : tgl(item.deadlineStr)) : null)),
      el("div", { class: "focus-item-end" }, badgeDeadlineFokus(item)));
  }

  function tampilTugasIndividu(items, ringkasan) {
    if (!daftarIndividuDash) return;
    const daftar = Array.isArray(items) ? items : [];
    if (!daftar.length) {
      const btn = el("a", { class: "btn btn-secondary btn-sm", href: "/tugas-individu.html?action=add" }, UI.ikon("plus"), "Tambah tugas individu");
      daftarIndividuDash.replaceChildren(
        kosong("check-square", ringkasan && ringkasan.selesai > 0 ? "Semua tugas individumu sudah selesai." : "Belum ada tugas individu aktif.", btn)
      );
      return;
    }
    isiLipat(daftarIndividuDash, daftar.map(normalisasiTugasIndividu), itemFokus, BATAS_FOKUS);
  }

  function renderFokusPanel() {
    if (!dataTerakhir) return;
    const kelompokRaw = Array.isArray(dataTerakhir.tugas_saya) ? dataTerakhir.tugas_saya : [];
    const individuRaw = Array.isArray(dataTerakhir.tugas_individu_segera) ? dataTerakhir.tugas_individu_segera : [];

    if (tabFokus === "individu") {
      daftarTugasSaya.hidden = true;
      if (daftarIndividuDash) daftarIndividuDash.hidden = false;
      return;
    }

    daftarTugasSaya.hidden = false;
    if (daftarIndividuDash) daftarIndividuDash.hidden = true;

    if (tabFokus === "kelompok") {
      const kelompokItems = kelompokRaw
        .filter((t) => t.project_status !== "arsip")
        .map(normalisasiTugasKelompok);
      if (!kelompokItems.length) {
        daftarTugasSaya.replaceChildren(kosong("file-text", "Belum ada tugas kelompok yang diberikan kepadamu."));
        return;
      }
      isiLipat(daftarTugasSaya, kelompokItems, itemFokus, BATAS_FOKUS);
      return;
    }

    // Tab "semua": gabungkan tugas kelompok belum selesai + tugas individu aktif, urutkan paling mendesak.
    const gabungan = [
      ...kelompokRaw.filter((t) => t.project_status !== "arsip" && t.persen < 100).map(normalisasiTugasKelompok),
      ...individuRaw.map(normalisasiTugasIndividu),
    ].sort(bandingUrgensi);

    if (!gabungan.length) {
      const btn = el("a", { class: "btn btn-secondary btn-sm", href: "/tugas-individu.html?action=add" }, UI.ikon("plus"), "Tambah tugas individu");
      const pesan = kelompokRaw.length
        ? "Semua tugas aktif sudah selesai."
        : "Belum ada tugas aktif untuk dikerjakan.";
      daftarTugasSaya.replaceChildren(kosong("check-circle", pesan, btn));
      return;
    }
    isiLipat(daftarTugasSaya, gabungan, itemFokus, BATAS_FOKUS);
  }

  if (filterFokus && typeof filterFokus.addEventListener === "function") {
    filterFokus.addEventListener("click", (e) => {
      const btn = e.target && e.target.closest ? e.target.closest("[data-tab]") : null;
      if (!btn) return;
      const tabBaru = btn.getAttribute("data-tab");
      if (!tabBaru || tabBaru === tabFokus) return;
      tabFokus = tabBaru;
      if (typeof filterFokus.querySelectorAll === "function") {
        filterFokus.querySelectorAll("[data-tab]").forEach((elBtn) => {
          elBtn.setAttribute("aria-selected", String(elBtn === btn));
        });
      }
      renderFokusPanel();
    });
  }

  // ---------- Pengingat ringkas ----------
  function itemPengingat(n) {
    const j = JENIS_NOTIF[n.jenis] || JENIS_NOTIF.tanpa_pembaruan;
    const href =
      typeof n.href === "string" && n.href.startsWith("/") && !n.href.startsWith("//")
        ? n.href
        : "/proyek.html?id=" + n.project_id;
    return el("a", { class: "rem-item rem-" + (n.jenis || "tanpa_pembaruan"), href },
      badge(j.label, j.kelas, j.ikon),
      el("span", { class: "rem-text" }, n.pesan));
  }

  function tampilPerhatian(daftar) {
    const items = Array.isArray(daftar) ? daftar : [];
    if (items.length) {
      jumlahPerhatian.textContent = items.length + " pengingat";
      jumlahPerhatian.hidden = false;
      const blok = items.slice(0, BATAS_PERHATIAN).map(itemPengingat);
      if (items.length > BATAS_PERHATIAN) {
        blok.push(el("a", { class: "btn btn-quiet btn-sm lipat", href: "/notifikasi.html" }, `Lihat semua (${items.length} pengingat)`));
      }
      daftarPerhatian.replaceChildren(...blok);
    } else {
      jumlahPerhatian.hidden = true;
      daftarPerhatian.replaceChildren(
        el("div", { class: "rem-ok" },
          UI.ikon("check-circle"),
          el("span", {}, "Semua tugas aman — tidak ada pengingat mendesak."))
      );
    }
  }

  // ---------- Daftar proyek ringkas ----------
  function statusProyek(p) {
    if (p && p.status === "arsip") return { label: "Diarsipkan", kelas: "badge-warning", ikon: "folder", skorUrut: 4 };
    if (p.jumlah_tugas === 0) return { label: "Belum ada tugas", kelas: "", ikon: null, skorUrut: 2 };
    if (p.tugas_terlambat > 0) return { label: "Ada keterlambatan", kelas: "badge-warning", ikon: "alert-triangle", skorUrut: 0 };
    if (p.tugas_selesai === p.jumlah_tugas) return { label: "Selesai", kelas: "badge-success", ikon: "check", skorUrut: 3 };
    return { label: "Berjalan", kelas: "badge-info", ikon: null, skorUrut: 1 };
  }

  function tampilProyek(proyek) {
    const daftar = Array.isArray(proyek) ? proyek : [];
    if (!daftar.length) {
      const aksi = el("button", { type: "button", class: "btn btn-primary btn-sm" }, UI.ikon("plus"), "Buat proyek pertama");
      aksi.addEventListener("click", bukaDialog);
      daftarProyek.replaceChildren(
        kosong("folder", "Belum ada proyek kelompok.", aksi));
      return;
    }

    const urut = [...daftar].sort((a, b) => statusProyek(a).skorUrut - statusProyek(b).skorUrut);
    const kartu = urut.slice(0, BATAS_PROYEK).map((p) => {
      const s = statusProyek(p);
      return el("a", { class: "proj-card" + (p.status === "arsip" ? " is-archived" : ""), href: "/proyek.html?id=" + p.id },
        el("div", { class: "proj-card-top" },
          el("strong", {}, p.nama),
          el("div", { class: "proj-card-badges" },
            p.peran_proyek === "ketua" ? badge("Ketua", "badge-primary") : null,
            badge(s.label, s.kelas, s.ikon))),
        p.progres_persen === null
          ? el("p", { class: "proj-card-empty" }, "Belum ada tugas")
          : progres(p.progres_persen, p.nama),
        el("div", { class: "proj-card-meta" },
          el("span", {}, `${p.tugas_selesai}/${p.jumlah_tugas} tugas · ${p.jumlah_anggota} anggota`),
          el("span", {}, tgl(p.deadline))));
    });

    if (daftar.length > BATAS_PROYEK) {
      kartu.push(el("a", { class: "btn btn-quiet btn-sm lipat", href: "/proyek-saya.html" }, `Lihat semua (${daftar.length} proyek)`));
    }
    daftarProyek.replaceChildren(...kartu);
  }

  // ---------- Muat data ----------
  function tampilMuat() {
    statusMuat.replaceChildren();
    if (dashOnboarding) dashOnboarding.hidden = true;
    kpis.hidden = false;
    dashCols.hidden = false;
    kpis.replaceChildren(
      ...["Proyek aktif", "Tugas kelompok", "Terlambat", "Progres pekerjaanmu"]
        .map((label) => el("div", { class: "kpi" },
          el("div", { class: "kpi-top" }, el("span", { class: "kpi-label" }, label)),
          el("div", { class: "kpi-val" }, "–"))));
    daftarTugasSaya.replaceChildren(skeleton(3));
    daftarPerhatian.replaceChildren(skeleton(2));
    if (daftarIndividuDash) daftarIndividuDash.replaceChildren(skeleton(2));
    daftarProyek.replaceChildren(skeleton(3));
  }

  function terapkanData(d) {
    statusMuat.replaceChildren();
    dataTerakhir = d;
    const proyek = Array.isArray(d.proyek) ? d.proyek : [];
    const tugasKelompok = Array.isArray(d.tugas_saya) ? d.tugas_saya : [];
    const tugasIndividu = Array.isArray(d.tugas_individu_segera) ? d.tugas_individu_segera : [];
    const ringkasanInd = d.tugas_individu_ringkasan || null;

    if (typeof Topbar.setPengingat === "function") {
      Topbar.setPengingat(
        typeof Topbar.hitungBelumDibaca === "function" ? Topbar.hitungBelumDibaca(d.notifikasi, user.id) : (d.notifikasi || []).length
      );
    }

    const belumAdaApaApa = !proyek.length && !tugasKelompok.length && !tugasIndividu.length && !(ringkasanInd && ringkasanInd.total > 0);
    if (dashOnboarding) dashOnboarding.hidden = !belumAdaApaApa;
    kpis.hidden = belumAdaApaApa;
    dashCols.hidden = belumAdaApaApa;

    if (belumAdaApaApa) {
      kpiSudahAnimasi = true;
      return;
    }

    tampilKpiSaya(d);
    tampilTugasIndividu(tugasIndividu, ringkasanInd);
    renderFokusPanel();
    tampilPerhatian(d.notifikasi);
    tampilProyek(proyek);
    kpiSudahAnimasi = true;
  }

  async function muat(paksa = false) {
    const cached = !paksa && typeof Topbar.dashboardCache === "function" ? Topbar.dashboardCache() : null;
    if (cached) terapkanData(cached);
    try {
      const d = await Topbar.dashboard(paksa);
      terapkanData(d);
    } catch (e) {
      if (cached) return;
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Coba lagi");
      ulang.addEventListener("click", () => {
        tampilMuat();
        muat(true);
      });
      tampilAlert(statusMuat, "Dashboard gagal dimuat: " + e.message, ulang);
      kpis.replaceChildren();
      daftarTugasSaya.replaceChildren();
      daftarPerhatian.replaceChildren();
      if (daftarIndividuDash) daftarIndividuDash.replaceChildren();
      daftarProyek.replaceChildren();
    }
  }

  // ---------- Dialog proyek baru ----------
  async function muatOpsiMataKuliah() {
    const select = $("proyekCourse");
    if (!select) return;
    try {
      const { courses } = await api("/api/projects/courses");
      select.replaceChildren(
        el("option", { value: "" }, "Belum dipilih"),
        ...courses.map((c) => el("option", { value: String(c.id) }, `${c.kode} — ${c.nama}`))
      );
    } catch {
      // Tetap biarkan pilihan default bila daftar mata kuliah gagal dimuat.
    }
  }

  function bukaDialog() {
    formProyek.reset();
    UI.bersihkanGalat(formProyek);
    pesanProyek.replaceChildren();
    muatOpsiMataKuliah();
    dlg.showModal();
    formProyek.elements.nama.focus();
  }

  UI.pasangDialog(dlg);
  if (btnProyekBaru) btnProyekBaru.addEventListener("click", bukaDialog);
  if (btnOnboardProyek) btnOnboardProyek.addEventListener("click", bukaDialog);
  $("batalProyek").addEventListener("click", () => dlg.close());
  $("tutupProyek").addEventListener("click", () => dlg.close());

  formProyek.addEventListener("submit", async (e) => {
    e.preventDefault();
    UI.bersihkanGalat(formProyek);
    pesanProyek.replaceChildren();

    const data = Object.fromEntries(new FormData(formProyek));
    if (!data.nama.trim()) {
      UI.tampilGalat(formProyek, { nama: "Nama proyek wajib diisi." });
      return;
    }

    const kirim = formProyek.querySelector("button[type=submit]");
    UI.sibuk(kirim, true);
    try {
      const hasil = await api("/api/projects", { method: "POST", body: data });
      dlg.close();
      formProyek.reset();
      UI.toast(`Proyek "${hasil.project.nama}" berhasil dibuat.`, "success");
      if (user.role === "mahasiswa" && user.peranNavigasi !== "ketua") {
        setTimeout(() => location.reload(), 600);
        return;
      }
      await muat(true);
    } catch (err) {
      const kolom = PETA_GALAT_PROYEK[err.message];
      if (kolom) UI.tampilGalat(formProyek, { [kolom]: err.message });
      else tampilAlert(pesanProyek, err.message);
    } finally {
      UI.sibuk(kirim, false);
    }
  });

  if (location.hash === "#proyek-baru") bukaDialog();

  if (!Topbar.dashboardCache || !Topbar.dashboardCache()) tampilMuat();
  muat();
})();
}
// @kq-page-end
