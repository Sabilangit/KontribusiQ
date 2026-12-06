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
      const buat = el("a", { class: "btn btn-primary btn-sm", href: "/dashboard.html#proyek-baru" }, UI.ikon("plus"), "Buat proyek pertama");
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

  const dlgGabung = $("dlgGabungKode");
  const formGabung = $("formGabungKode");
  const inputKode = $("inputKodeGabung");
  const pesanGabung = $("pesanGabungKode");
  const btnGabung = $("btnGabungKode");
  const btnTutupGabung = $("tutupGabungKode");
  const btnBatalGabung = $("batalGabungKode");

  if (dlgGabung && formGabung && btnGabung) {
    UI.pasangDialog(dlgGabung);

    function bukaDialogGabung(prefill = "") {
      UI.bersihkanGalat(formGabung);
      pesanGabung.replaceChildren();
      formGabung.reset();
      if (prefill && inputKode) {
        inputKode.value = String(prefill).trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
      }
      dlgGabung.showModal();
      if (inputKode) inputKode.focus();
    }

    function tutupDialogGabung() {
      UI.bersihkanGalat(formGabung);
      pesanGabung.replaceChildren();
      if (dlgGabung.open) dlgGabung.close();
    }

    btnGabung.addEventListener("click", () => bukaDialogGabung());
    if (btnTutupGabung) btnTutupGabung.addEventListener("click", tutupDialogGabung);
    if (btnBatalGabung) btnBatalGabung.addEventListener("click", tutupDialogGabung);

    formGabung.addEventListener("submit", async (event) => {
      event.preventDefault();
      UI.bersihkanGalat(formGabung);
      pesanGabung.replaceChildren();

      const kode = (inputKode ? inputKode.value : "").trim().toUpperCase().replace(/[\s-]+/g, "");
      if (!/^[A-Z0-9]{6}$/.test(kode)) {
        UI.tampilGalat(formGabung, { kode: "Kode undangan harus 6 karakter huruf atau angka." });
        return;
      }

      const tombol = formGabung.querySelector("button[type=submit]");
      UI.sibuk(tombol, true);
      try {
        const res = await api("/api/projects/join", { method: "POST", body: { kode } });
        if (typeof Topbar.hapusCacheSesi === "function") Topbar.hapusCacheSesi();
        tutupDialogGabung();
        UI.toast(res.message || "Berhasil bergabung ke proyek.", "success");
        if (res && res.project && res.project.id) {
          setTimeout(() => {
            location.href = `/proyek.html?id=${encodeURIComponent(String(res.project.id))}`;
          }, 450);
        } else {
          muat(true);
        }
      } catch (err) {
        pesanGabung.replaceChildren(
          el("div", { class: "alert alert-error" }, UI.ikon("alert-circle"), el("p", {}, err.message))
        );
      } finally {
        UI.sibuk(tombol, false);
      }
    });

    const kodeParam = params.get("kode");
    if (kodeParam || params.get("gabung") === "1") {
      bukaDialogGabung(kodeParam || "");
      history.replaceState({}, "", "/proyek-saya.html");
    }
  }

  muat();
})();
}
// @kq-page-end
