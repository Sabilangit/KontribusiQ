// @kq-page-start
export default async function jalankan() {
/* Dashboard admin. Dipanggil dari dashboard.js bila peran = admin. */
window.DashboardAdmin = async (user) => {
  const { skeleton, kosong, alertGalat, tgl } = K;
  const main = document.getElementById("konten");
  const LABEL = { mahasiswa: "mahasiswa", dosen: "dosen", admin: "admin" };

  const statusMuat = el("div", { role: "status" });
  const kpis = el("div", { class: "kpis kpis-admin", "aria-label": "Ringkasan sistem" });
  const isiAktivitas = el("div", { class: "panel-body" });
  const isiProyek = el("div", { class: "panel-body" });

  main.replaceChildren(
    el("div", { class: "dash-head" },
      el("div", {},
        el("h1", { class: "dash-title" }, "Dashboard Admin"),
        el("p", { class: "dash-lead" }, "Kelola akun pengguna, mata kuliah, dan pantau ringkasan proyek secara hanya-baca.")),
      el("div", { class: "dash-head-actions" },
        el("a", { class: "btn btn-secondary", href: "/mata-kuliah.html" }, "Mata kuliah"),
        el("a", { class: "btn btn-primary", href: "/admin.html?action=add" }, UI.ikon("plus"), "Tambah dosen"))),
    statusMuat,
    kpis,
    el("div", { class: "dash-cols" },
      el("section", { class: "panel", "aria-labelledby": "hAktivitasSistem" },
        el("div", { class: "panel-head" },
          el("div", {},
            el("h2", { id: "hAktivitasSistem" }, "Aktivitas sistem terbaru"),
            el("p", { class: "panel-sub" }, "Akun yang baru dibuat"))),
        isiAktivitas),
      el("div", { class: "dash-side" },
        el("section", { class: "panel", "aria-labelledby": "hProyekAdmin" },
          el("div", { class: "panel-head" }, el("h2", { id: "hProyekAdmin" }, "Proyek")),
          isiProyek),
        el("section", { class: "panel", "aria-labelledby": "hBatas" },
          el("div", { class: "panel-head" }, el("h2", { id: "hBatas" }, "Batas akses")),
          el("div", { class: "panel-body" },
            el("p", { class: "grp-help my-3-2" },
              "Admin membuat akun dosen dan melihat data. Admin tidak mengedit log, rating, tugas, atau skor mahasiswa."))))));

  const kpiLink = (label, nilai, ikon, href) =>
    el("a", { class: "kpi kpi-link", href },
      el("div", { class: "kpi-top" },
        el("span", { class: "kpi-label" }, label),
        el("span", { class: "kpi-ico", "aria-hidden": "true" }, UI.ikon(ikon))),
      el("div", { class: "kpi-val" }, String(nilai)));

  function tampilKpi(counts) {
    kpis.replaceChildren(
      kpiLink("Total pengguna", counts.total, "users", "/admin.html"),
      kpiLink("Mahasiswa", counts.mahasiswa, "user", "/admin.html?role=mahasiswa"),
      kpiLink("Dosen", counts.dosen, "book-open", "/admin.html?role=dosen"),
      kpiLink("Admin", counts.admin, "shield", "/admin.html?role=admin"),
      kpiLink("Pengguna baru 7 hari", counts.baru_7_hari, "clock", "/admin.html"));
  }

  function tampilAktivitas(terbaru) {
    if (!terbaru || !terbaru.length) {
      isiAktivitas.replaceChildren(kosong("users", "Belum ada pengguna."));
      return;
    }
    isiAktivitas.replaceChildren(
      ...terbaru.map((u) =>
        el("div", { class: "act-item" },
          el("time", {}, u.created_at ? tgl(String(u.created_at).slice(0, 10)) : "-"),
          el("span", { class: "act-text" }, `Akun ${LABEL[u.role] || u.role} dibuat: ${u.nama}`))),
      el("a", { class: "btn btn-secondary btn-sm mt-3", href: "/admin.html" }, "Kelola pengguna"));
  }

  function tampilProyek(d) {
    const r = d.ringkasan;
    const bermasalah = d.proyek
      .filter((p) => p.tugas_terlambat > 0)
      .sort((a, b) => b.tugas_terlambat - a.tugas_terlambat);

    const ringkasan = el("div", { class: "grp" },
      el("div", { class: "angka-besar" }, String(r.proyek)),
      el("p", { class: "grp-help" }, `${r.tugas} tugas, ${r.tugas_selesai} selesai, ${r.tugas_terlambat} terlambat`),
      el("a", { class: "btn btn-secondary btn-sm mt-3", href: "/daftar-proyek.html" }, "Daftar proyek"));

    if (!bermasalah.length) {
      isiProyek.replaceChildren(
        ringkasan,
        el("p", { class: "grp-help mt-4" },
          "Tidak ada proyek dengan tugas terlambat."));
      return;
    }

    isiProyek.replaceChildren(
      ringkasan,
      el("h3", { class: "mt-4" }, `${bermasalah.length} proyek bermasalah`),
      ...bermasalah.slice(0, 5).map((p) =>
        el("a", { class: "task-row", href: "/proyek.html?id=" + p.id },
          el("div", { class: "task-top" },
            el("strong", {}, p.nama),
            el("span", { class: "badge badge-error" }, `${p.tugas_terlambat} terlambat`)))));
  }

  function tampilMuat() {
    statusMuat.replaceChildren();
    kpis.replaceChildren(
      ...["Total pengguna", "Mahasiswa", "Dosen", "Admin", "Pengguna baru 7 hari"]
        .map((l) => el("div", { class: "kpi" },
          el("div", { class: "kpi-top" }, el("span", { class: "kpi-label" }, l)),
          el("div", { class: "kpi-val" }, "–"))));
    isiAktivitas.replaceChildren(skeleton(4));
    isiProyek.replaceChildren(skeleton(2));
  }

  async function muat(paksa = false) {
    const [u, d] = await Promise.allSettled([api("/api/admin/users/summary"), Topbar.dashboard(paksa)]);
    if (u.status === "rejected") {
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Coba lagi");
      ulang.addEventListener("click", () => {
        tampilMuat();
        muat(true);
      });
      statusMuat.replaceChildren(el("div", { class: "alert alert-error" },
        UI.ikon("alert-circle"), el("p", {}, "Dashboard gagal dimuat: " + u.reason.message), ulang));
      kpis.replaceChildren();
      isiAktivitas.replaceChildren();
      isiProyek.replaceChildren();
      return;
    }
    statusMuat.replaceChildren();
    tampilKpi(u.value.counts);
    tampilAktivitas(u.value.terbaru);
    if (d.status === "fulfilled") tampilProyek(d.value);
    else isiProyek.replaceChildren(alertGalat("Data proyek gagal dimuat."));
  }

  tampilMuat();
  muat();
};
}
// @kq-page-end
