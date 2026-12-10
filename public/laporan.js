(async () => {
  const user = await Topbar.pasang({ aktif: "laporan" });
  if (user.role === "mahasiswa") {
    location.href = "/dashboard.html";
    return;
  }

  const $ = (id) => document.getElementById(id);
  const { badge, progres, skeleton, kosong, alertGalat, statusProyek, STATUS_TINJAUAN } = K;
  const daftar = $("daftar");
  const hasil = $("hasil");
  const statusMuat = $("statusMuat");
  const panelRekapMk = $("panelRekapMk");
  const daftarMk = $("daftarMk");
  const panelPreviewMk = $("panelPreviewMk");
  const hPreviewMk = $("hPreviewMk");
  const isiPreviewMk = $("isiPreviewMk");
  const btnTutupPreviewMk = $("btnTutupPreviewMk");
  $("crumbRuang").textContent = user.role === "admin" ? "Administrasi" : "Ruang dosen";

  let semua = [];
  let daftarCourse = [];
  let q = "";
  const cacheRekapMk = new Map();
  let previewMkId = null;

  function tutupPreviewMk() {
    previewMkId = null;
    if (panelPreviewMk) panelPreviewMk.hidden = true;
    if (isiPreviewMk) isiPreviewMk.replaceChildren();
    renderRekapMk();
  }

  function renderPreviewMk(rekap) {
    if (!isiPreviewMk) return;
    const r = (rekap && rekap.ringkasan) || {};
    const rows = Array.isArray(rekap && rekap.mahasiswa) ? rekap.mahasiswa : [];
    const kpis = el("dl", { class: "mk-preview-kpis" },
      el("div", { class: "mk-kpi" },
        el("dt", { class: "mk-kpi-label" }, "Proyek"),
        el("dd", { class: "mk-kpi-val" }, String(r.jumlah_proyek ?? 0))),
      el("div", { class: "mk-kpi" },
        el("dt", { class: "mk-kpi-label" }, "Mahasiswa"),
        el("dd", { class: "mk-kpi-val" }, String(r.jumlah_mahasiswa ?? 0))),
      el("div", { class: "mk-kpi" },
        el("dt", { class: "mk-kpi-label" }, "Rata-rata progres"),
        el("dd", { class: "mk-kpi-val" }, typeof r.rata_progres === "number" ? `${r.rata_progres}%` : "Belum ada")),
      el("div", { class: "mk-kpi" },
        el("dt", { class: "mk-kpi-label" }, "Disetujui dosen"),
        el("dd", { class: "mk-kpi-val" }, `${r.jumlah_disetujui ?? 0}/${r.jumlah_proyek ?? 0}`)));

    if (!rows.length) {
      isiPreviewMk.replaceChildren(
        kpis,
        kosong("users", "Belum ada mahasiswa yang tergabung pada proyek mata kuliah ini.")
      );
      return;
    }

    const tbodyRows = rows.map((m) => {
      const meta = [m.nim, m.peran_proyek === "ketua" ? "Ketua" : "Anggota"].filter(Boolean).join(" · ");
      const skorTeks = typeof m.skor_akhir === "number" ? m.skor_akhir.toFixed(1) : "Belum lengkap";
      const badgeKelas = m.perlu_diperiksa ? "badge-warning" : typeof m.skor_akhir === "number" ? "badge-success" : "";
      const catatan = m.perlu_diperiksa
        ? el("small", { class: "mk-note" }, "Perlu diperiksa")
        : m.tersembunyi_anonim
          ? el("small", { class: "mk-note" }, "Nilai rekan anonim")
          : null;

      return el("tr", {},
        el("th", { scope: "row", class: "cell-nama" },
          el("strong", {}, m.nama || "Tanpa nama"),
          meta ? el("small", {}, meta) : null),
        el("td", { "data-label": "Proyek" },
          el("a", { class: "mk-proj-link", href: `/proyek.html?id=${m.project_id}#kontribusi` }, m.project_nama || `Proyek #${m.project_id}`)),
        el("td", { "data-label": "Skor akhir", class: "mk-skor" }, skorTeks),
        el("td", { "data-label": "Status" },
          el("div", { class: "mk-status-cell" },
            badge(m.label || "Data belum lengkap", badgeKelas),
            catatan)));
    });

    const tabelPreview = el("div", { class: "mk-table-wrap" },
      el("table", { class: "table mk-preview-table" },
        el("thead", {}, el("tr", {},
          el("th", { scope: "col" }, "Mahasiswa"),
          el("th", { scope: "col" }, "Proyek"),
          el("th", { scope: "col" }, "Skor akhir"),
          el("th", { scope: "col" }, "Status"))),
        el("tbody", {}, ...tbodyRows)));

    isiPreviewMk.replaceChildren(kpis, tabelPreview);
  }

  async function muatPreviewMk(course, paksa = false) {
    if (!panelPreviewMk || !isiPreviewMk || !hPreviewMk) return;
    previewMkId = course.id;
    renderRekapMk();
    panelPreviewMk.hidden = false;
    hPreviewMk.textContent = `Pratinjau rekap · ${course.kode} ${course.nama}`;
    if (typeof panelPreviewMk.scrollIntoView === "function") {
      panelPreviewMk.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    if (!paksa && cacheRekapMk.has(course.id)) {
      renderPreviewMk(cacheRekapMk.get(course.id));
      return;
    }
    isiPreviewMk.replaceChildren(skeleton(3));
    try {
      const data = await api(`/api/courses/${course.id}/report`);
      cacheRekapMk.set(course.id, data);
      if (previewMkId !== course.id) return;
      renderPreviewMk(data);
    } catch (e) {
      if (previewMkId !== course.id) return;
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Coba lagi");
      ulang.addEventListener("click", () => muatPreviewMk(course, true));
      isiPreviewMk.replaceChildren(alertGalat("Pratinjau rekap gagal dimuat: " + e.message, ulang));
    }
  }

  if (btnTutupPreviewMk) {
    btnTutupPreviewMk.addEventListener("click", tutupPreviewMk);
  }

  function renderRekapMk() {
    if (!panelRekapMk || !daftarMk) return;
    if (!daftarCourse.length) {
      panelRekapMk.hidden = true;
      if (panelPreviewMk) panelPreviewMk.hidden = true;
      return;
    }
    panelRekapMk.hidden = false;
    const baris = daftarCourse.map((c) => {
      const sub = [c.semester, c.tahun].filter(Boolean).join(" ") || "Semester tidak diisi";
      const aktifPreview = previewMkId === c.id;
      let aksi = el("span", { class: "muted" }, "Belum ada proyek");
      if (c.jumlah_proyek > 0) {
        const btnPreview = el("button", {
          type: "button",
          class: "btn btn-secondary btn-sm",
          "aria-expanded": String(aktifPreview),
          "aria-label": `Lihat pratinjau rekap mata kuliah ${c.kode} ${c.nama}`,
        }, UI.ikon("bar-chart-2"), aktifPreview ? "Sembunyikan" : "Lihat rekap");
        btnPreview.addEventListener("click", () => {
          if (previewMkId === c.id) tutupPreviewMk();
          else muatPreviewMk(c);
        });
        const linkExcel = el("a", {
          class: "btn btn-primary btn-sm",
          href: `/api/courses/${c.id}/report/excel`,
          "aria-label": `Unduh rekap Excel mata kuliah ${c.kode} ${c.nama}`,
        }, UI.ikon("download"), "Unduh Excel");
        aksi = el("div", { class: "aksi-unduh" }, btnPreview, linkExcel);
      }
      return el("tr", {},
        el("th", { scope: "row", class: "cell-nama" },
          el("strong", {}, `${c.kode} · ${c.nama}`),
          el("small", {}, `${sub} · ${c.jumlah_proyek} proyek`)),
        el("td", { "data-label": "Status" }, badge(c.aktif ? "Aktif" : "Nonaktif", c.aktif ? "badge-success" : "")),
        el("td", { "data-label": "Rekap mata kuliah" }, aksi));
    });
    daftarMk.replaceChildren(
      el("table", { class: "table" },
        el("thead", {}, el("tr", {},
          el("th", { scope: "col" }, "Mata kuliah"),
          el("th", { scope: "col" }, "Status"),
          el("th", { scope: "col" }, "Aksi"))),
        el("tbody", {}, ...baris))
    );
  }

  function unduh(p, jenis, label) {
    return el("a", {
      class: "btn btn-secondary btn-sm", href: `/api/projects/${p.id}/report/${jenis}`,
      "aria-label": `Unduh laporan ${label} proyek ${p.nama}`,
    }, UI.ikon("download"), label);
  }

  function tabel(items) {
    const baris = items.map((p) => {
      const s = statusProyek(p);
      const rev = (STATUS_TINJAUAN && STATUS_TINJAUAN[p.review_status]) || { label: "Belum ditinjau", kelas: "", ikon: "clock" };
      return el("tr", {},
        el("th", { scope: "row", class: "cell-nama" },
          el("a", { href: "/proyek.html?id=" + p.id }, p.nama),
          el("small", {}, `${p.jumlah_anggota} anggota · ${p.jumlah_tugas} tugas`)),
        el("td", { "data-label": "Progres" },
          p.progres_persen === null ? el("span", { class: "muted" }, "Belum ada tugas") : progres(p.progres_persen, p.nama)),
        el("td", { "data-label": "Status" }, badge(s.label, s.kelas, s.ikon)),
        el("td", { "data-label": "Tinjauan" }, badge(rev.label, rev.kelas, rev.ikon)),
        el("td", { "data-label": "Unduh" }, el("div", { class: "aksi-unduh" }, unduh(p, "pdf", "PDF"), unduh(p, "excel", "Excel"))),
        el("td", { "data-label": "Skor" },
          el("a", { class: "btn btn-quiet btn-sm", href: `/proyek.html?id=${p.id}#kontribusi`, "aria-label": "Lihat skor proyek " + p.nama },
            "Lihat skor", UI.ikon("arrow-right"))));
    });
    return el("table", { class: "table" },
      el("thead", {}, el("tr", {},
        el("th", { scope: "col" }, "Proyek"),
        el("th", { scope: "col", class: "col-progres" }, "Progres"),
        el("th", { scope: "col" }, "Status"),
        el("th", { scope: "col" }, "Tinjauan"),
        el("th", { scope: "col" }, "Unduh laporan"),
        el("th", { scope: "col" }, "Skor"))),
      el("tbody", {}, ...baris));
  }

  function render() {
    if (!semua.length) {
      daftar.replaceChildren(kosong("file-text", "Belum ada proyek, jadi belum ada laporan."));
      hasil.textContent = "";
      return;
    }
    const items = semua.filter((p) => !q || p.nama.toLowerCase().includes(q));
    if (!items.length) {
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Reset pencarian");
      ulang.addEventListener("click", () => {
        q = "";
        $("cari").value = "";
        render();
      });
      daftar.replaceChildren(kosong("search", "Tidak ada proyek yang cocok dengan kata kunci.", ulang));
    } else {
      daftar.replaceChildren(tabel(items));
    }
    hasil.textContent = `Menampilkan ${items.length} dari ${semua.length} proyek`;
  }

  $("cari").addEventListener("input", (e) => {
    q = e.target.value.trim().toLowerCase();
    render();
  });

  async function muat(paksa = false) {
    statusMuat.replaceChildren();
    daftar.replaceChildren(el("div", { class: "panel-body" }, skeleton(4)));
    if (paksa) cacheRekapMk.clear();
    try {
      const [d, courseRes] = await Promise.all([
        Topbar.dashboard(paksa),
        api("/api/courses/mine").catch(() => ({ courses: [] })),
      ]);
      semua = d.proyek;
      daftarCourse = Array.isArray(courseRes.courses) ? courseRes.courses : [];
      if (previewMkId !== null) {
        const curPreview = daftarCourse.find((c) => c.id === previewMkId && c.jumlah_proyek > 0);
        if (!curPreview) {
          previewMkId = null;
          if (panelPreviewMk) panelPreviewMk.hidden = true;
        } else if (paksa) {
          muatPreviewMk(curPreview, true);
        }
      }
      renderRekapMk();
      render();
    } catch (e) {
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Coba lagi");
      ulang.addEventListener("click", () => muat(true));
      statusMuat.replaceChildren(alertGalat("Laporan gagal dimuat: " + e.message, ulang));
      daftar.replaceChildren();
      hasil.textContent = "";
    }
  }

  muat();
})();