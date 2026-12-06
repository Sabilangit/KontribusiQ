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
  $("crumbRuang").textContent = user.role === "admin" ? "Administrasi" : "Ruang dosen";

  let semua = [];
  let daftarCourse = [];
  let q = "";

  function renderRekapMk() {
    if (!panelRekapMk || !daftarMk) return;
    if (!daftarCourse.length) {
      panelRekapMk.hidden = true;
      return;
    }
    panelRekapMk.hidden = false;
    const baris = daftarCourse.map((c) => {
      const sub = [c.semester, c.tahun].filter(Boolean).join(" ") || "Semester tidak diisi";
      return el("tr", {},
        el("th", { scope: "row", class: "cell-nama" },
          el("strong", {}, `${c.kode} — ${c.nama}`),
          el("small", {}, `${sub} · ${c.jumlah_proyek} proyek`)),
        el("td", { "data-label": "Status" }, badge(c.aktif ? "Aktif" : "Nonaktif", c.aktif ? "badge-success" : "")),
        el("td", { "data-label": "Rekap Excel" },
          c.jumlah_proyek > 0
            ? el("a", {
                class: "btn btn-primary btn-sm",
                href: `/api/courses/${c.id}/report/excel`,
                "aria-label": `Unduh rekap Excel mata kuliah ${c.kode} ${c.nama}`,
              }, UI.ikon("download"), "Unduh Rekap MK (Excel)")
            : el("span", { class: "muted" }, "Belum ada proyek")));
    });
    daftarMk.replaceChildren(
      el("table", { class: "table" },
        el("thead", {}, el("tr", {},
          el("th", { scope: "col" }, "Mata kuliah"),
          el("th", { scope: "col" }, "Status"),
          el("th", { scope: "col" }, "Ekspor gabungan"))),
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
    try {
      const [d, courseRes] = await Promise.all([
        Topbar.dashboard(paksa),
        api("/api/courses/mine").catch(() => ({ courses: [] })),
      ]);
      semua = d.proyek;
      daftarCourse = Array.isArray(courseRes.courses) ? courseRes.courses : [];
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