(async () => {
  const user = await Topbar.pasang({ aktif: "tugas" });
  if (user.role !== "mahasiswa") {
    location.href = "/dashboard.html";
    return;
  }
  if (user.peranNavigasi === "ketua") {
    document.querySelector(".crumbs span").textContent = "Ruang Ketua / Mahasiswa";
  }

  const $ = (id) => document.getElementById(id);
  const { STATUS_TUGAS, badge, tgl, progres, skeleton, kosong, alertGalat, terlambatSaya, pill } = K;
  const daftar = $("daftar");
  const hasil = $("hasil");
  const statusMuat = $("statusMuat");

  const FILTER = [
    ["semua", "Semua", () => true],
    ["belum_dimulai", "Belum dimulai", (t) => t.status === "belum_dimulai"],
    ["sedang_dikerjakan", "Sedang dikerjakan", (t) => t.status === "sedang_dikerjakan"],
    ["selesai", "Selesai", (t) => t.status === "selesai"],
    ["terlambat", "Terlambat", terlambatSaya],
  ];
  const filterAwal = new URLSearchParams(location.search).get("filter");
  const state = { filter: FILTER.some(([key]) => key === filterAwal) ? filterAwal : "semua", q: "" };
  let semua = [];
  let tombolPil = [];

  function tabel(items) {
    const baris = items.map((t) => {
      const s = STATUS_TUGAS[t.status] || STATUS_TUGAS.belum_dimulai;
      const telat = terlambatSaya(t);
      return el("tr", {},
        el("th", { scope: "row", class: "cell-nama" },
          el("strong", {}, t.judul),
          el("small", {}, t.project_nama)),
        el("td", { "data-label": "Bobot" }, String(t.bobot)),
        el("td", { "data-label": "Deadline" },
          el("div", {}, tgl(t.deadline)),
          telat ? el("span", { class: "due late" }, UI.ikon("alert-triangle"), `Terlambat ${-t.sisa_hari} hari`) : null),
        el("td", { "data-label": "Progres" }, progres(t.persen, t.judul)),
        el("td", { "data-label": "Status" }, badge(s.label, s.kelas, s.ikon)),
        el("td", { "data-label": "Aksi" },
          el("a", {
            class: "btn btn-quiet btn-sm", href: `/proyek.html?id=${t.project_id}#tugas`,
            "aria-label": "Buka tugas " + t.judul,
          }, "Buka tugas", UI.ikon("arrow-right"))));
    });
    return el("table", { class: "table" },
      el("thead", {}, el("tr", {},
        el("th", { scope: "col" }, "Tugas"),
        el("th", { scope: "col" }, "Bobot"),
        el("th", { scope: "col" }, "Deadline"),
        el("th", { scope: "col", class: "col-progres" }, "Progres"),
        el("th", { scope: "col" }, "Status"),
        el("th", { scope: "col" }, "Aksi"))),
      el("tbody", {}, ...baris));
  }

  function reset() {
    state.filter = "semua";
    state.q = "";
    $("cari").value = "";
    render();
  }

  function render() {
    tombolPil.forEach(([k, b]) => b.setAttribute("aria-pressed", String(state.filter === k)));

    if (!semua.length) {
      daftar.replaceChildren(kosong("file-text", "Belum ada tugas yang diberikan kepadamu."));
      hasil.textContent = "";
      return;
    }

    const uji = FILTER.find(([k]) => k === state.filter)[2];
    const q = state.q;
    const items = semua.filter((t) =>
      uji(t) && (!q || t.judul.toLowerCase().includes(q) || t.project_nama.toLowerCase().includes(q)));

    if (!items.length) {
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Reset filter");
      ulang.addEventListener("click", reset);
      daftar.replaceChildren(kosong("search", "Tidak ada tugas yang cocok dengan filter atau kata kunci.", ulang));
    } else {
      daftar.replaceChildren(tabel(items));
    }
    hasil.textContent = `Menampilkan ${items.length} dari ${semua.length} tugas`;
  }

  function bangunPil() {
    tombolPil = FILTER.map(([k, label, uji]) => {
      const b = pill(`${label} (${semua.filter(uji).length})`, state.filter === k);
      b.addEventListener("click", () => {
        state.filter = k;
        render();
      });
      return [k, b];
    });
    $("pillsStatus").replaceChildren(...tombolPil.map(([, b]) => b));
  }

  $("cari").addEventListener("input", (e) => {
    state.q = e.target.value.trim().toLowerCase();
    render();
  });

  async function muat(paksa = false) {
    statusMuat.replaceChildren();
    const cached = !paksa && typeof Topbar.dashboardCache === "function" ? Topbar.dashboardCache() : null;
    if (cached && Array.isArray(cached.tugas_saya)) {
      semua = cached.tugas_saya;
      bangunPil();
      render();
    } else {
      daftar.replaceChildren(el("div", { class: "panel-body" }, skeleton(4)));
    }
    try {
      const d = await Topbar.dashboard(paksa);
      semua = d.tugas_saya;
      bangunPil();
      render();
    } catch (e) {
      if (cached) return;
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Coba lagi");
      ulang.addEventListener("click", () => muat(true));
      statusMuat.replaceChildren(alertGalat("Tugas gagal dimuat: " + e.message, ulang));
      daftar.replaceChildren();
      hasil.textContent = "";
    }
  }

  muat();
})();