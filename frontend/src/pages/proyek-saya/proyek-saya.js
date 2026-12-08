// @kq-page-start
export default async function jalankan() {
(async () => {
  const user = await Topbar.pasang({ aktif: "proyek" });
  if (user.role !== "mahasiswa") {
    location.href = "/dashboard.html";
    return;
  }
  if (user.peranNavigasi === "ketua") {
    document.querySelector(".crumbs span").textContent = "Ruang Ketua / Mahasiswa";
  }

  const $ = (id) => document.getElementById(id);
  const { LABEL_PERAN, badge, tgl, progres, skeleton, kosong, alertGalat, statusProyek, pill } = K;
  const daftar = $("daftar");
  const hasil = $("hasil");
  const statusMuat = $("statusMuat");

  const PERAN = [["semua", "Semua"], ["ketua", "Sebagai ketua"], ["anggota", "Sebagai anggota"]];
  const params = new URLSearchParams(location.search);
  const filterPeran = PERAN.some(([key]) => key === params.get("peran")) ? params.get("peran") : "semua";
  const filterStatus = ["semua", "berjalan", "telat", "selesai", "kosong", "arsip"].includes(params.get("status"))
    ? params.get("status")
    : "semua";
  const fokus = ["tugas", "anggota", "penilaian", "kontribusi", "aktivitas"].includes(params.get("focus"))
    ? params.get("focus")
    : "";
  const action = ["progress", "logs", "resources", "history", "invite", "add-task"].includes(params.get("action"))
    ? params.get("action")
    : "";
  const filterTugas = ["belum_dimulai", "sedang_dikerjakan", "selesai", "terlambat"].includes(params.get("filter"))
    ? params.get("filter")
    : "";
  const state = { peran: filterPeran, status: filterStatus, urut: "deadline", q: "" };
  let semua = [];
  let tombolPil = [];

  function detailHref(projectId) {
    const query = new URLSearchParams({ id: String(projectId) });
    if (action) query.set("action", action);
    if (filterTugas) query.set("filter", filterTugas);
    return `/proyek.html?${query.toString()}${fokus ? "#" + fokus : ""}`;
  }

  function urutkan(a) {
    return [...a].sort((x, y) => {
      if (state.urut === "nama") return x.nama.localeCompare(y.nama, "id");
      if (state.urut === "progres") {
        return (x.progres_persen ?? 101) - (y.progres_persen ?? 101) || x.nama.localeCompare(y.nama, "id");
      }
      const dx = x.deadline || "9999-12-31";
      const dy = y.deadline || "9999-12-31";
      return dx.localeCompare(dy) || x.nama.localeCompare(y.nama, "id");
    });
  }

  function tabel(items) {
    const baris = items.map((p) => {
      const s = statusProyek(p);
      return el("tr", {},
        el("th", { scope: "row", class: "cell-nama" },
          el("a", { href: detailHref(p.id) }, p.nama),
          el("small", {}, `${p.jumlah_anggota} anggota`)),
        el("td", { "data-label": "Progres" },
          p.progres_persen === null ? el("span", { class: "muted" }, "Belum ada tugas") : progres(p.progres_persen, p.nama)),
        el("td", { "data-label": "Deadline" }, tgl(p.deadline)),
        el("td", { "data-label": "Status" }, badge(s.label, s.kelas, s.ikon)),
        el("td", { "data-label": "Peran" },
          badge(LABEL_PERAN[p.peran_proyek] || p.peran_proyek, p.peran_proyek === "ketua" ? "badge-primary" : "")),
        el("td", { "data-label": "Aksi" },
          el("a", { class: "btn btn-quiet btn-sm", href: detailHref(p.id), "aria-label": "Detail proyek " + p.nama },
            "Detail", UI.ikon("arrow-right"))));
    });
    return el("table", { class: "table" },
      el("thead", {}, el("tr", {},
        el("th", { scope: "col" }, "Proyek"),
        el("th", { scope: "col", class: "col-progres" }, "Progres"),
        el("th", { scope: "col" }, "Deadline"),
        el("th", { scope: "col" }, "Status"),
        el("th", { scope: "col" }, "Peran"),
        el("th", { scope: "col" }, "Aksi"))),
      el("tbody", {}, ...baris));
  }

  function reset() {
    state.peran = "semua";
    state.status = "semua";
    state.urut = "deadline";
    state.q = "";
    $("cari").value = "";
    $("filterStatus").value = "semua";
    $("urut").value = "deadline";
    render();
  }

  function render() {
    tombolPil.forEach(([k, b]) => b.setAttribute("aria-pressed", String(state.peran === k)));

    if (!semua.length) {
      const buat = el("button", { class: "btn btn-primary btn-sm", type: "button" }, UI.ikon("plus"), "Buat proyek pertama");
      buat.addEventListener("click", bukaDialogProyek);
      daftar.replaceChildren(kosong("folder", "Belum ada proyek. Buat proyek pertamamu untuk mulai mencatat tugas.", buat));
      hasil.textContent = "";
      return;
    }

    const q = state.q;
    const items = urutkan(semua.filter((p) =>
      (state.peran === "semua" || p.peran_proyek === state.peran) &&
      (state.status === "semua" || statusProyek(p).kunci === state.status) &&
      (!q || p.nama.toLowerCase().includes(q))));

    if (!items.length) {
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Reset filter");
      ulang.addEventListener("click", reset);
      daftar.replaceChildren(kosong("search", "Tidak ada proyek yang cocok dengan filter atau kata kunci.", ulang));
    } else {
      daftar.replaceChildren(tabel(items));
    }
    hasil.textContent = `Menampilkan ${items.length} dari ${semua.length} proyek`;
  }

  function bangunPil() {
    const n = (k) => (k === "semua" ? semua.length : semua.filter((p) => p.peran_proyek === k).length);
    tombolPil = PERAN.map(([k, label]) => {
      const b = pill(`${label} (${n(k)})`, state.peran === k);
      b.addEventListener("click", () => {
        state.peran = k;
        render();
      });
      return [k, b];
    });
    $("pillsPeran").replaceChildren(...tombolPil.map(([, b]) => b));
  }

  $("cari").addEventListener("input", (e) => {
    state.q = e.target.value.trim().toLowerCase();
    render();
  });
  $("filterStatus").addEventListener("change", (e) => {
    state.status = e.target.value;
    render();
  });
  $("urut").addEventListener("change", (e) => {
    state.urut = e.target.value;
    render();
  });
  $("filterStatus").value = state.status;

  async function muat(paksa = false) {
    statusMuat.replaceChildren();
    const cached = !paksa && typeof Topbar.dashboardCache === "function" ? Topbar.dashboardCache() : null;
    if (cached && Array.isArray(cached.proyek)) {
      semua = cached.proyek;
      bangunPil();
      render();
    } else {
      daftar.replaceChildren(el("div", { class: "panel-body" }, skeleton(4)));
    }
    try {
      const d = await Topbar.dashboard(paksa);
      semua = d.proyek;
      bangunPil();
      render();
    } catch (e) {
      if (cached) return;
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Coba lagi");
      ulang.addEventListener("click", () => muat(true));
      statusMuat.replaceChildren(alertGalat("Proyek gagal dimuat: " + e.message, ulang));
      daftar.replaceChildren();
      hasil.textContent = "";
    }
  }

  const btnGabung = $("btnGabungKode");
  const btnProyekBaru = $("btnProyekBaru");

  function bukaDialogProyek() {
    window.dispatchEvent(new Event("kontribusiq:buka-dialog-proyek"));
  }

  if (btnProyekBaru) btnProyekBaru.addEventListener("click", bukaDialogProyek);
  if (btnGabung) btnGabung.addEventListener("click", () => window.dispatchEvent(new Event("kontribusiq:buka-dialog-gabung")));
  window.addEventListener("kontribusiq:proyek-dibuat", () => muat(true));
  window.addEventListener("kontribusiq:proyek-digabung", () => muat(true));

  const kodeParam = params.get("kode");
  if (kodeParam || params.get("gabung") === "1") {
    window.dispatchEvent(new CustomEvent("kontribusiq:buka-dialog-gabung", { detail: { code: kodeParam || "" } }));
    history.replaceState({}, "", "/proyek-saya.html");
  }

  muat();
})();
}
// @kq-page-end
