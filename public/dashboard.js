(async () => {
  const user = await Topbar.pasang({ aktif: "dashboard" });
  if (window.Tour) window.Tour.otomatis(user);
  if (user.role === "dosen") return window.DashboardDosen(user);
  if (user.role === "admin") return window.DashboardAdmin(user);
  const lihatSemua = user.role !== "mahasiswa";

  const $ = (id) => document.getElementById(id);
  const statusMuat = $("statusMuat");
  const kpis = $("kpis");
  const daftarTugasSaya = $("daftarTugasSaya");
  const daftarPerhatian = $("daftarPerhatian");
  const progresSaya = $("progresSaya");
  const daftarProyek = $("daftarProyek");
  const btnProyekBaru = $("btnProyekBaru");
  const dlg = $("dlgProyek");
  const formProyek = $("formProyek");
  const pesanProyek = $("pesanProyek");

  const BATAS = 5;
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
  const LABEL_PERAN = { ketua: "Ketua", anggota: "Anggota" };
  const PETA_GALAT_PROYEK = {
    "Nama proyek wajib diisi.": "nama",
    "Nama proyek maksimal 100 karakter.": "nama",
    "Deadline harus berformat YYYY-MM-DD.": "deadline",
  };

  // ---------- Judul halaman ----------
  if (lihatSemua) {
    $("crumbRuang").textContent = user.role === "admin" ? "Administrasi" : "Ruang dosen";
    $("sapaan").textContent = `Halo, ${user.nama}. Pantau progres semua proyek kelompok mahasiswa.`;
    $("pills").hidden = true;
    $("dashCols").hidden = true;
    $("catatan").hidden = true;
  } else {
    if (user.peranNavigasi === "ketua") $("crumbRuang").textContent = "Ruang Ketua / Mahasiswa";
    const namaDepan = user.nama.trim().split(/\s+/)[0];
    const jam = new Date().getHours();
    const sapaWaktu = jam < 11 ? "Selamat pagi" : jam < 15 ? "Selamat siang" : jam < 18 ? "Selamat sore" : "Selamat malam";
    $("judul").textContent = `${sapaWaktu}, ${namaDepan}.`;
    $("sapaan").textContent = "Pantau pekerjaanmu, catat progres, dan lihat tugas yang perlu perhatian.";
    btnProyekBaru.hidden = false;
    const btnGabungKodeDash = $("btnGabungKodeDash");
    if (btnGabungKodeDash) btnGabungKodeDash.hidden = false;
  }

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

  function isiLipat(wadah, items, buatBaris) {
    let terbuka = false;
    function gambar() {
      const tampil = terbuka ? items : items.slice(0, BATAS);
      wadah.replaceChildren(...tampil.map(buatBaris));
      if (items.length > BATAS) {
        const t = el("button", { type: "button", class: "btn btn-quiet btn-sm lipat" },
          terbuka ? "Tampilkan lebih sedikit" : `Tampilkan semua (${items.length})`);
        t.setAttribute("aria-expanded", String(terbuka));
        t.addEventListener("click", () => {
          terbuka = !terbuka;
          gambar();
          wadah.querySelector(".lipat").focus();
        });
        wadah.append(t);
      }
    }
    gambar();
  }

  // ---------- Kartu angka ----------
  let kpiSudahAnimasi = false;
  function kpi(label, nilai, ikon, tone = "") {
    const dd = el("dd", {}, String(nilai));
    if (!kpiSudahAnimasi && typeof UI.hitungAngka === "function" && Number.isInteger(Number(nilai))) {
      UI.hitungAngka(dd, Number(nilai));
    }
    return el("div", { class: "kpi" + (tone ? " kpi-" + tone : "") },
      el("div", { class: "kpi-top" },
        el("dt", {}, label),
        el("span", { class: "kpi-ico", "aria-hidden": "true" }, UI.ikon(ikon))),
      dd);
  }

  const terlambatSaya = (t) => t.persen < 100 && t.sisa_hari !== null && t.sisa_hari < 0;

  function tampilKpiSaya(d) {
    const tugas = d.tugas_saya;
    const telat = tugas.filter(terlambatSaya).length;
    const aktif = d.proyek.filter((p) => p.jumlah_tugas === 0 || p.tugas_selesai < p.jumlah_tugas).length;
    kpis.replaceChildren(
      kpi("Proyek aktif", aktif, "folder"),
      kpi("Tugas saya", tugas.length, "clipboard-list"),
      kpi("Selesai", tugas.filter((t) => t.persen >= 100).length, "check-circle", "success"),
      kpi("Terlambat", telat, "alert-triangle", telat > 0 ? "alert" : ""));
  }

  function tampilKpiSemua(r) {
    kpis.replaceChildren(
      kpi("Proyek", r.proyek, "folder"),
      kpi("Tugas", r.tugas, "clipboard-list"),
      kpi("Selesai", r.tugas_selesai, "check-circle", "success"),
      kpi("Terlambat", r.tugas_terlambat, "alert-triangle", r.tugas_terlambat > 0 ? "alert" : ""));
  }

  // ---------- Panel mahasiswa ----------
  function itemPrioritas(t) {
    const s = STATUS_TUGAS[t.status] || STATUS_TUGAS.belum_dimulai;
    const telat = terlambatSaya(t);
    return el("a", { class: "prio-item", href: `/proyek.html?id=${t.project_id}#tugas` },
      el("strong", {}, t.judul),
      el("div", { class: "prio-meta" },
        el("span", {}, tgl(t.deadline)),
        telat
          ? el("span", { class: "late" }, UI.ikon("alert-triangle"), `Terlambat ${-t.sisa_hari} hari`)
          : el("span", {}, t.persen >= 100 ? "Selesai" : s.label),
        el("span", {}, t.project_nama)));
  }

  function tampilPrioritas(tugas) {
    if (!tugas.length) {
      daftarTugasSaya.replaceChildren(kosong("file-text", "Belum ada tugas yang diberikan kepadamu."));
      return;
    }
    isiLipat(daftarTugasSaya, tugas, itemPrioritas);
  }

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
    const jumlah = $("jumlahPerhatian");
    if (daftar.length) {
      jumlah.textContent = daftar.length + " pengingat";
      jumlah.hidden = false;
      isiLipat(daftarPerhatian, daftar, itemPengingat);
    } else {
      jumlah.hidden = true;
      daftarPerhatian.replaceChildren(kosong("check-circle", "Tidak ada yang perlu diperhatikan. Semua tugas aman."));
    }
  }

  function tampilProgres(tugas) {
    const total = tugas.reduce((s, t) => s + t.bobot, 0);
    if (!total) {
      progresSaya.replaceChildren(kosong("file-text", "Belum ada tugas untukmu."));
      return;
    }
    const pct = Math.round((tugas.reduce((s, t) => s + t.bobot * t.persen, 0) / total) * 10) / 10;
    progresSaya.replaceChildren(
      progres(pct, "pekerjaanmu"),
      el("p", { class: "panel-sub mt-3" }, "Rata-rata kemajuan semua tugasmu, dihitung berbobot."));
  }

  // ---------- Tabel proyek ----------
  // Status proyek diturunkan dari data yang ada (bukan field baru di server).
  function statusProyek(p) {
    if (p.jumlah_tugas === 0) return { label: "Belum ada tugas", kelas: "", ikon: null };
    if (p.tugas_terlambat > 0) return { label: "Ada keterlambatan", kelas: "badge-warning", ikon: "alert-triangle" };
    if (p.tugas_selesai === p.jumlah_tugas) return { label: "Selesai", kelas: "badge-success", ikon: "check" };
    return { label: "Berjalan", kelas: "badge-info", ikon: null };
  }

  function tampilProyek(proyek) {
    if (!proyek.length) {
      const aksi = lihatSemua
        ? null
        : el("button", { type: "button", class: "btn btn-primary btn-sm" }, UI.ikon("plus"), "Buat proyek pertama");
      if (aksi) aksi.addEventListener("click", bukaDialog);
      daftarProyek.replaceChildren(
        kosong("folder", lihatSemua ? "Belum ada proyek dari mahasiswa." : "Belum ada proyek. Buat proyek pertamamu untuk mulai mencatat tugas.", aksi));
      return;
    }

    const baris = proyek.map((p) => {
      const s = statusProyek(p);
      return el("tr", {},
        el("th", { scope: "row", class: "cell-nama" },
          el("a", { href: "/proyek.html?id=" + p.id }, p.nama),
          p.peran_proyek ? badge(LABEL_PERAN[p.peran_proyek] || p.peran_proyek, p.peran_proyek === "ketua" ? "badge-primary" : "") : null,
          el("small", {}, `${p.jumlah_anggota} anggota`)),
        el("td", { "data-label": "Progres" },
          p.progres_persen === null ? el("span", { class: "muted" }, "Belum ada tugas") : progres(p.progres_persen, p.nama)),
        el("td", { "data-label": "Tugas" }, `${p.tugas_selesai} dari ${p.jumlah_tugas} selesai`),
        el("td", { "data-label": "Deadline" }, formatTanggal(p.deadline)),
        el("td", { "data-label": "Status" }, badge(s.label, s.kelas, s.ikon)));
    });

    daftarProyek.replaceChildren(
      el("table", { class: "table" },
        el("thead", {}, el("tr", {},
          el("th", { scope: "col" }, "Proyek"),
          el("th", { scope: "col", class: "col-progres" }, "Progres"),
          el("th", { scope: "col" }, "Tugas"),
          el("th", { scope: "col" }, "Deadline"),
          el("th", { scope: "col" }, "Status"))),
        el("tbody", {}, ...baris)));
  }

  // ---------- Muat data ----------
  function tampilMuat() {
    statusMuat.replaceChildren();
    kpis.replaceChildren(
      ...(lihatSemua ? ["Proyek", "Tugas", "Selesai", "Terlambat"] : ["Proyek aktif", "Tugas saya", "Selesai", "Terlambat"])
        .map((label) => el("div", { class: "kpi" }, el("dt", {}, label), el("dd", {}, "–"))));
    daftarTugasSaya.replaceChildren(skeleton(3));
    daftarPerhatian.replaceChildren(skeleton(3));
    progresSaya.replaceChildren(skeleton(2));
    if ($("daftarIndividuDash")) $("daftarIndividuDash").replaceChildren(skeleton(2));
    daftarProyek.replaceChildren(el("div", { class: "panel-body" }, skeleton(3)));
  }

  function tampilTugasIndividu(items, ringkasan) {
    const wadah = $("daftarIndividuDash");
    if (!wadah) return;
    const daftar = Array.isArray(items) ? items : [];
    if (!daftar.length) {
      const btn = el("a", { class: "btn btn-secondary btn-sm", href: "/tugas-individu.html?action=add" }, UI.ikon("plus"), "Tambah tugas individu");
      wadah.replaceChildren(
        kosong("check-square", ringkasan && ringkasan.selesai > 0 ? "Semua tugas individumu sudah selesai." : "Belum ada tugas individu aktif.", btn)
      );
      return;
    }
    const baris = daftar.slice(0, 4).map((t) => {
      const waktuTeks = t.deadline_waktu ? `${tgl(t.deadline_tanggal)} · ${t.deadline_waktu}` : tgl(t.deadline_tanggal);
      const metaStatus = t.is_terlambat
        ? el("span", { class: "late" }, UI.ikon("alert-triangle"), t.sisa_hari < 0 ? `Terlambat ${-t.sisa_hari} hari` : "Terlambat")
        : t.is_hari_ini
          ? el("span", {}, "Hari ini")
          : el("span", {}, `${t.sisa_hari} hari lagi`);
      return el("a", { class: "prio-item", href: "/tugas-individu.html" },
        el("strong", {}, t.judul),
        el("div", { class: "prio-meta" },
          el("span", {}, waktuTeks),
          metaStatus,
          t.mata_kuliah ? el("span", {}, t.mata_kuliah) : null));
    });
    wadah.replaceChildren(...baris);
  }

  function terapkanData(d) {
    statusMuat.replaceChildren();
    if (lihatSemua) {
      tampilKpiSemua(d.ringkasan);
    } else {
      tampilKpiSaya(d);
      tampilPrioritas(d.tugas_saya);
      tampilPerhatian(d.notifikasi);
      tampilProgres(d.tugas_saya);
      tampilTugasIndividu(d.tugas_individu_segera, d.tugas_individu_ringkasan);
      Topbar.setPengingat(
        typeof Topbar.hitungBelumDibaca === "function" ? Topbar.hitungBelumDibaca(d.notifikasi, user.id) : d.notifikasi.length
      );
    }
    tampilProyek(d.proyek);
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
      progresSaya.replaceChildren();
      if ($("daftarIndividuDash")) $("daftarIndividuDash").replaceChildren();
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
  btnProyekBaru.addEventListener("click", bukaDialog);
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

  if (!lihatSemua && location.hash === "#proyek-baru") bukaDialog();

  if (!Topbar.dashboardCache || !Topbar.dashboardCache()) tampilMuat();
  muat();
})();