(async () => {
  const user = await Topbar.pasang({ aktif: "notifikasi" });
  if (user.role !== "mahasiswa" && user.role !== "dosen") {
    location.href = "/dashboard.html";
    return;
  }
  if (user.peranNavigasi === "ketua") {
    document.querySelector(".crumbs span").textContent = "Ruang Ketua / Mahasiswa";
  } else if (user.role === "dosen") {
    document.querySelector(".crumbs span").textContent = "Dosen pengampu";
  }

  const $ = (id) => document.getElementById(id);
  const { JENIS_NOTIF, badge, skeleton, kosong, alertGalat, pill } = K;
  const daftar = $("daftar");
  const hasil = $("hasil");
  const statusMuat = $("statusMuat");

  const FILTER = [
    ["semua", "Semua"],
    ["terlambat", "Terlambat"],
    ["segera", "Segera"],
    ["tanpa_pembaruan", "Perlu update"],
  ];
  const state = { filter: "semua" };
  let semua = [];
  let tombolPil = [];

  function item(n) {
    const j = JENIS_NOTIF[n.jenis] || JENIS_NOTIF.tanpa_pembaruan;
    const href =
      typeof n.href === "string" && n.href.startsWith("/") && !n.href.startsWith("//")
        ? n.href
        : "/proyek.html?id=" + n.project_id;
    return el("a", { class: "rem-item rem-" + (n.jenis || "tanpa_pembaruan"), href },
      badge(j.label, j.kelas, j.ikon),
      el("span", { class: "rem-text" }, n.pesan));
  }

  function render() {
    tombolPil.forEach(([k, b]) => b.setAttribute("aria-pressed", String(state.filter === k)));

    if (!semua.length) {
      daftar.replaceChildren(kosong("check-circle", "Tidak ada pengingat. Semua tugas aman."));
      hasil.textContent = "";
      return;
    }
    const items = semua.filter((n) => state.filter === "semua" || n.jenis === state.filter);
    if (!items.length) {
      daftar.replaceChildren(kosong("check-circle", "Tidak ada pengingat untuk jenis ini."));
    } else {
      daftar.replaceChildren(...items.map(item));
    }
    hasil.textContent = `Menampilkan ${items.length} dari ${semua.length} pengingat`;
  }

  function bangunPil() {
    tombolPil = FILTER.map(([k, label]) => {
      const jumlah = k === "semua" ? semua.length : semua.filter((n) => n.jenis === k).length;
      const b = pill(`${label} (${jumlah})`, state.filter === k);
      b.addEventListener("click", () => {
        state.filter = k;
        render();
      });
      return [k, b];
    });
    $("pillsJenis").replaceChildren(...tombolPil.map(([, b]) => b));
  }

  async function muat(paksa = false) {
    statusMuat.replaceChildren();
    const cached = !paksa && typeof Topbar.dashboardCache === "function" ? Topbar.dashboardCache() : null;
    if (cached && Array.isArray(cached.notifikasi)) {
      semua = cached.notifikasi;
      Topbar.setPengingat(semua.length);
      bangunPil();
      render();
    } else {
      daftar.replaceChildren(skeleton(4));
    }
    try {
      const d = await Topbar.dashboard(paksa);
      semua = d.notifikasi;
      Topbar.setPengingat(semua.length);
      bangunPil();
      render();
    } catch (e) {
      if (cached) return;
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Coba lagi");
      ulang.addEventListener("click", () => muat(true));
      statusMuat.replaceChildren(alertGalat("Pengingat gagal dimuat: " + e.message, ulang));
      daftar.replaceChildren();
      hasil.textContent = "";
    }
  }

  muat();
})();