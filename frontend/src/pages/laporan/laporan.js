// @kq-page-start
export default async function jalankan() {
(async () => {
  const user = await Topbar.pasang({ aktif: "laporan" });
  if (user.role === "mahasiswa") {
    location.href = "/dashboard.html";
    return;
  }

  const $ = (id) => document.getElementById(id);
  const { badge, progres, skeleton, kosong, alertGalat, statusProyek } = K;
  const daftar = $("daftar");
  const hasil = $("hasil");
  const statusMuat = $("statusMuat");
  $("crumbRuang").textContent = user.role === "admin" ? "Administrasi" : "Ruang dosen";

  let semua = [];
  let q = "";

  function unduh(p, jenis, label) {
    return el("a", {
      class: "btn btn-secondary btn-sm", href: `/api/projects/${p.id}/report/${jenis}`,
      "aria-label": `Unduh laporan ${label} proyek ${p.nama}`,
    }, UI.ikon("download"), label);
  }

  function tabel(items) {
    const baris = items.map((p) => {
      const s = statusProyek(p);
      return el("tr", {},
        el("th", { scope: "row", class: "cell-nama" },
          el("a", { href: "/proyek.html?id=" + p.id }, p.nama),
          el("small", {}, `${p.jumlah_anggota} anggota · ${p.jumlah_tugas} tugas`)),
        el("td", { "data-label": "Progres" },
          p.progres_persen === null ? el("span", { class: "muted" }, "Belum ada tugas") : progres(p.progres_persen, p.nama)),
        el("td", { "data-label": "Status" }, badge(s.label, s.kelas, s.ikon)),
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
      const d = await Topbar.dashboard(paksa);
      semua = d.proyek;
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
}
// @kq-page-end
