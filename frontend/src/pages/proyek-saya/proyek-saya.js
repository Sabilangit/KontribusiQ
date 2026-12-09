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
  const PAGE_SIZE = 10;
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
  const state = { peran: filterPeran, status: filterStatus, urut: "deadline", q: "", halaman: 1 };
  let semua = [];
  let tombolPil = [];

  function detailHref(projectId) {
    const query = new URLSearchParams();
    if (action) query.set("action", action);
    if (filterTugas) query.set("filter", filterTugas);
    const qs = query.toString();
    return `/proyek/${projectId}${qs ? "?" + qs : ""}${fokus ? "#" + fokus : ""}`;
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
      const row = el("tr", { tabindex: "0", "aria-label": `Buka proyek ${p.nama}` },
        el("th", { scope: "row", class: "cell-nama" },
          el("a", { href: detailHref(p.id) }, p.nama),
          el("small", {}, `${p.jumlah_anggota} anggota`)),
        el("td", { "data-label": "Progres" },
          p.progres_persen === null ? el("span", { class: "muted" }, "Belum ada tugas") : progres(p.progres_persen, p.nama)),
        el("td", { "data-label": "Deadline" }, tgl(p.deadline)),
        el("td", { "data-label": "Status" }, badge(s.label, s.kelas, s.ikon)),
        el("td", { "data-label": "Peran saya" },
          badge(LABEL_PERAN[p.peran_proyek] || p.peran_proyek, p.peran_proyek === "ketua" ? "badge-primary" : "")));
      row.addEventListener("click", (event) => {
        if (!event.target.closest("a, button")) location.href = detailHref(p.id);
      });
      row.addEventListener("keydown", (event) => {
        if ((event.key === "Enter" || event.key === " ") && !event.target.closest("a, button")) {
          event.preventDefault();
          location.href = detailHref(p.id);
        }
      });
      return row;
    });
    return el("table", { class: "table" },
      el("thead", {}, el("tr", {},
        el("th", { scope: "col" }, "Proyek"),
        el("th", { scope: "col", class: "col-progres" }, "Progres"),
        el("th", { scope: "col" }, "Deadline"),
        el("th", { scope: "col" }, "Status"),
        el("th", { scope: "col" }, "Peran saya"))),
      el("tbody", {}, ...baris));
  }

  function reset() {
    state.peran = "semua";
    state.status = "semua";
    state.urut = "deadline";
    state.q = "";
    state.halaman = 1;
    $("cari").value = "";
    $("filterStatus").value = "semua";
    $("urut").value = "deadline";
    sinkronTombolFilter();
    render();
  }

  function sinkronTombolFilter() {
    const aktif = state.peran !== "semua" || state.status !== "semua" || state.urut !== "deadline";
    $("btnFilter").classList.toggle("is-active", aktif);
    $("btnFilter").setAttribute("aria-label", aktif ? "Filter proyek aktif" : "Buka filter proyek");
  }

  function render() {
    tombolPil.forEach(([k, b]) => b.setAttribute("aria-pressed", String(state.peran === k)));
    sinkronTombolFilter();
    const pagination = $("pagination");

    if (!semua.length) {
      const buat = el("button", { class: "btn btn-primary btn-sm", type: "button" }, UI.ikon("plus"), "Buat proyek pertama");
      buat.addEventListener("click", bukaDialogProyek);
      daftar.replaceChildren(kosong("folder", "Belum ada proyek. Buat proyek pertamamu untuk mulai mencatat tugas.", buat));
      pagination.hidden = true;
      pagination.replaceChildren();
      hasil.textContent = "";
      return;
    }

    const q = state.q;
    const items = urutkan(semua.filter((p) =>
      (state.peran === "semua" || p.peran_proyek === state.peran) &&
      (state.status === "semua" || statusProyek(p).kunci === state.status) &&
      (!q || p.nama.toLowerCase().includes(q))));

    if (!items.length) {
      state.halaman = 1;
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Reset filter");
      ulang.addEventListener("click", reset);
      daftar.replaceChildren(kosong("search", "Tidak ada proyek yang cocok dengan filter atau kata kunci.", ulang));
      pagination.hidden = true;
      pagination.replaceChildren();
      hasil.textContent = "Menampilkan 0 proyek";
    } else {
      const jumlahHalaman = Math.ceil(items.length / PAGE_SIZE);
      state.halaman = Math.min(state.halaman, jumlahHalaman);
      const mulai = (state.halaman - 1) * PAGE_SIZE;
      const tampil = items.slice(mulai, mulai + PAGE_SIZE);
      daftar.replaceChildren(tabel(tampil));
      hasil.textContent = `Menampilkan ${mulai + 1}–${mulai + tampil.length} dari ${items.length} proyek`;
      gambarPagination(jumlahHalaman);
    }
  }

  function gambarPagination(jumlahHalaman) {
    const pagination = $("pagination");
    if (jumlahHalaman < 2) {
      pagination.hidden = true;
      pagination.replaceChildren();
      return;
    }

    const sebelumnya = el("button", {
      id: "btnHalamanSebelumnya",
      type: "button",
      class: "btn btn-secondary btn-sm",
      "aria-label": "Halaman sebelumnya",
    }, UI.ikon("chevron-left"));
    sebelumnya.disabled = state.halaman === 1;
    sebelumnya.addEventListener("click", () => pindahHalaman(state.halaman - 1));

    const berikutnya = el("button", {
      id: "btnHalamanBerikutnya",
      type: "button",
      class: "btn btn-secondary btn-sm",
      "aria-label": "Halaman berikutnya",
    }, UI.ikon("chevron-right"));
    berikutnya.disabled = state.halaman === jumlahHalaman;
    berikutnya.addEventListener("click", () => pindahHalaman(state.halaman + 1));

    const halaman = new Set([1, jumlahHalaman]);
    for (let nomor = Math.max(2, state.halaman - 1); nomor <= Math.min(jumlahHalaman - 1, state.halaman + 1); nomor++) {
      halaman.add(nomor);
    }
    const nomorHalaman = [...halaman].sort((a, b) => a - b);
    const kontrolHalaman = [];
    let sebelumnyaNomor = 0;
    for (const nomor of nomorHalaman) {
      if (nomor - sebelumnyaNomor > 1) {
        kontrolHalaman.push(el("span", { class: "page-ellipsis", "aria-hidden": "true" }, "…"));
      }
      const tombol = el("button", {
        id: `btnHalaman${nomor}`,
        type: "button",
        class: `btn btn-sm pagination-page${nomor === state.halaman ? " btn-primary" : " btn-secondary"}`,
        "aria-label": `Halaman ${nomor}`,
        ...(nomor === state.halaman ? { "aria-current": "page" } : {}),
      }, String(nomor));
      tombol.addEventListener("click", () => pindahHalaman(nomor));
      kontrolHalaman.push(tombol);
      sebelumnyaNomor = nomor;
    }

    pagination.hidden = false;
    pagination.replaceChildren(sebelumnya, ...kontrolHalaman, berikutnya);
  }

  function pindahHalaman(halaman) {
    state.halaman = halaman;
    render();
    $(`btnHalaman${halaman}`).focus();
  }

  function bangunPil() {
    const n = (k) => (k === "semua" ? semua.length : semua.filter((p) => p.peran_proyek === k).length);
    tombolPil = PERAN.map(([k, label]) => {
      const b = pill(`${label} (${n(k)})`, state.peran === k);
      b.classList.add("project-role-option");
      b.replaceChildren(
        el("span", { class: "project-role-label" }, label),
        el("span", { class: "project-role-count" }, String(n(k))),
      );
      b.addEventListener("click", () => {
        state.peran = k;
        state.halaman = 1;
        render();
      });
      return [k, b];
    });
    $("pillsPeran").replaceChildren(...tombolPil.map(([, b]) => b));
  }

  $("cari").addEventListener("input", (e) => {
    state.q = e.target.value.trim().toLowerCase();
    state.halaman = 1;
    render();
  });
  $("urut").addEventListener("change", (e) => {
    state.urut = e.target.value;
    sinkronTombolFilter();
    render();
  });
  $("filterStatus").addEventListener("change", (e) => {
    state.status = e.target.value;
    state.halaman = 1;
    sinkronTombolFilter();
    render();
  });
  const btnFilter = $("btnFilter");
  const panelFilter = $("panelFilter");
  let filterCloseTimer = null;
  function tutupFilter(kembalikanFokus = false) {
    clearTimeout(filterCloseTimer);
    if (!panelFilter.hidden) {
      panelFilter.dataset.open = "false";
      panelFilter.setAttribute("aria-hidden", "true");
      panelFilter.inert = true;
      filterCloseTimer = setTimeout(() => {
        if (panelFilter.dataset.open !== "true") panelFilter.hidden = true;
      }, 180);
    }
    btnFilter.setAttribute("aria-expanded", "false");
    if (kembalikanFokus) btnFilter.focus();
  }
  btnFilter.addEventListener("click", () => {
    const buka = btnFilter.getAttribute("aria-expanded") !== "true";
    if (buka) {
      clearTimeout(filterCloseTimer);
      panelFilter.hidden = false;
      panelFilter.inert = false;
      panelFilter.setAttribute("aria-hidden", "false");
      panelFilter.dataset.open = "false";
      requestAnimationFrame(() => {
        if (!panelFilter.hidden) panelFilter.dataset.open = "true";
      });
    } else {
      tutupFilter();
    }
    btnFilter.setAttribute("aria-expanded", String(buka));
    if (buka) {
      requestAnimationFrame(() => {
        const pilihanPeran = panelFilter.querySelector("#pillsPeran button[aria-pressed='true']");
        (pilihanPeran || $("filterStatus")).focus();
      });
    }
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".project-filter")) tutupFilter();
  });
  panelFilter.addEventListener("keydown", (event) => {
    if (event.key === "Escape") tutupFilter(true);
  });
  $("filterStatus").value = state.status;
  sinkronTombolFilter();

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
    history.replaceState({}, "", "/proyek");
  }

  muat();
})();
}
// @kq-page-end
