/* Dashboard admin (desain A01). Dipanggil dari dashboard.js bila peran = admin. */
window.DashboardAdmin = async (user) => {
  const { skeleton, kosong, alertGalat, tgl } = K;
  const main = document.getElementById("konten");
  const LABEL = { mahasiswa: "mahasiswa", dosen: "dosen", admin: "admin" };

  const statusMuat = el("div", { role: "status" });
  const kpis = el("dl", { class: "kpis kpis-admin" });
  const isiAktivitas = el("div", { class: "panel-body" });
  const isiProyek = el("div", { class: "panel-body" });

  main.replaceChildren(
    el("nav", { class: "crumbs", "aria-label": "Breadcrumb" },
      el("span", {}, "Administrasi"),
      el("span", { "aria-hidden": "true" }, "/"),
      el("span", { "aria-current": "page" }, "Dashboard Admin")),
    el("h1", { class: "dash-title" }, "Sistem yang tertata, akses yang terjaga."),
    el("p", { class: "dash-lead" }, "Kelola akun pengguna tanpa mengubah pekerjaan akademik."),
    el("nav", { class: "pills", "aria-label": "Pintasan" },
      el("a", { class: "pill pill-primary", href: "/admin.html" }, "Kelola pengguna"),
      el("a", { class: "pill", href: "/daftar-proyek.html" }, "Daftar proyek"),
      el("a", { class: "pill", href: "/laporan.html" }, "Laporan kontribusi")),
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
            el("p", { class: "grp-help", style: "margin:var(--s-3) 0 var(--s-2)" },
              "Admin membuat akun dosen dan melihat data. Admin tidak mengedit log, rating, tugas, atau skor mahasiswa."))))));

  const kpi = (label, nilai) =>
    el("div", { class: "kpi" }, el("dt", {}, label), el("dd", {}, String(nilai)));

  function tampilKpi(users) {
    const n = (r) => users.filter((u) => u.role === r).length;
    const batas = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const baru = users.filter((u) => {
      const dibuat = new Date(String(u.created_at).replace(" ", "T") + "Z");
      return !Number.isNaN(dibuat.getTime()) && dibuat.getTime() >= batas;
    }).length;
    kpis.replaceChildren(
      kpi("Total pengguna", users.length),
      kpi("Mahasiswa", n("mahasiswa")),
      kpi("Dosen", n("dosen")),
      kpi("Admin", n("admin")),
      kpi("Pengguna baru 7 hari", baru));
  }

  function tampilAktivitas(users) {
    if (!users.length) {
      isiAktivitas.replaceChildren(kosong("users", "Belum ada pengguna."));
      return;
    }
    const terbaru = [...users]
      .sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : b.id - a.id))
      .slice(0, 5);
    isiAktivitas.replaceChildren(
      ...terbaru.map((u) =>
        el("div", { class: "act-item" },
          el("time", {}, tgl(u.created_at.slice(0, 10))),
          el("span", { class: "act-text" }, `Akun ${LABEL[u.role] || u.role} dibuat: ${u.nama}`))),
      el("a", { class: "btn btn-secondary btn-sm", href: "/admin.html", style: "margin-top:var(--s-3)" }, "Kelola pengguna"));
  }

  function tampilProyek(d) {
    const r = d.ringkasan;
    const bermasalah = d.proyek
      .filter((p) => p.tugas_terlambat > 0)
      .sort((a, b) => b.tugas_terlambat - a.tugas_terlambat);

    const ringkasan = el("div", { class: "grp" },
      el("div", { class: "angka-besar" }, String(r.proyek)),
      el("p", { class: "grp-help" }, `${r.tugas} tugas, ${r.tugas_selesai} selesai, ${r.tugas_terlambat} terlambat`),
      el("a", { class: "btn btn-secondary btn-sm", href: "/daftar-proyek.html", style: "margin-top:var(--s-3)" }, "Daftar proyek"));

    if (!bermasalah.length) {
      isiProyek.replaceChildren(
        ringkasan,
        el("p", { class: "grp-help", style: "margin-top:var(--s-4)" },
          "Tidak ada proyek dengan tugas terlambat."));
      return;
    }

    isiProyek.replaceChildren(
      ringkasan,
      el("h3", { style: "margin-top:var(--s-4)" }, `${bermasalah.length} proyek bermasalah`),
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
        .map((l) => el("div", { class: "kpi" }, el("dt", {}, l), el("dd", {}, "–"))));
    isiAktivitas.replaceChildren(skeleton(4));
    isiProyek.replaceChildren(skeleton(2));
  }

  async function muat(paksa = false) {
    const [u, d] = await Promise.allSettled([api("/api/admin/users"), Topbar.dashboard(paksa)]);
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
    tampilKpi(u.value.users);
    tampilAktivitas(u.value.users);
    if (d.status === "fulfilled") tampilProyek(d.value);
    else isiProyek.replaceChildren(alertGalat("Data proyek gagal dimuat."));
  }

  tampilMuat();
  muat();
};