// @kq-page-start
export default async function jalankan() {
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
  const { STATUS_TUGAS, badge, tgl, progres, skeleton, kosong, alertGalat, terlambatSaya } = K;
  const daftar = $("daftar");
  const hasil = $("hasil");
  const statusMuat = $("statusMuat");
  const kalenderEl = $("kalenderDeadline");

  const nowDate = new Date();
  const calState = {
    tahun: nowDate.getFullYear(),
    bulan: nowDate.getMonth(),
    terpilih: null,
  };
  const NAMA_BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  const HARI_SINGKAT = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

  function statusDeadline(t) {
    if (t.persen >= 100 || t.status === "selesai") return "done";
    if (terlambatSaya(t)) return "late";
    if (t.sisa_hari !== null && t.sisa_hari <= 3) return "soon";
    return "ok";
  }

  function renderKalender() {
    if (!kalenderEl) return;
    const bertenggat = semua.filter((t) => Boolean(t.deadline));
    if (!bertenggat.length) {
      kalenderEl.hidden = true;
      return;
    }
    kalenderEl.hidden = false;

    const perTanggal = new Map();
    for (const t of bertenggat) {
      if (!perTanggal.has(t.deadline)) perTanggal.set(t.deadline, []);
      perTanggal.get(t.deadline).push(t);
    }

    const { tahun, bulan } = calState;
    const awalBulan = new Date(Date.UTC(tahun, bulan, 1));
    const offsetHari = (awalBulan.getUTCDay() + 6) % 7; // Senin = 0
    const jumlahHari = new Date(Date.UTC(tahun, bulan + 1, 0)).getUTCDate();
    const hariIniIso = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, "0")}-${String(nowDate.getDate()).padStart(2, "0")}`;

    const btnPrev = el("button", { type: "button", class: "icon-btn", "aria-label": "Bulan sebelumnya" }, UI.ikon("chevron-left"));
    const btnNext = el("button", { type: "button", class: "icon-btn", "aria-label": "Bulan berikutnya" }, UI.ikon("chevron-right"));
    const btnHariIni = el("button", { type: "button", class: "btn btn-quiet btn-sm" }, "Hari ini");
    btnPrev.addEventListener("click", () => {
      calState.bulan -= 1;
      if (calState.bulan < 0) { calState.bulan = 11; calState.tahun -= 1; }
      renderKalender();
    });
    btnNext.addEventListener("click", () => {
      calState.bulan += 1;
      if (calState.bulan > 11) { calState.bulan = 0; calState.tahun += 1; }
      renderKalender();
    });
    btnHariIni.addEventListener("click", () => {
      calState.tahun = nowDate.getFullYear();
      calState.bulan = nowDate.getMonth();
      calState.terpilih = null;
      renderKalender();
    });

    const gridHari = el("div", { class: "cal-days" });
    for (let i = 0; i < offsetHari; i++) {
      gridHari.append(el("span", { class: "cal-day is-empty", "aria-hidden": "true" }));
    }
    for (let d = 1; d <= jumlahHari; d++) {
      const iso = `${tahun}-${String(bulan + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const list = perTanggal.get(iso) || [];
      const kelas = ["cal-day"];
      if (iso === hariIniIso) kelas.push("is-today");
      if (calState.terpilih === iso) kelas.push("is-selected");
      const dots = el("span", { class: "cal-dots", "aria-hidden": "true" },
        ...list.slice(0, 3).map((t) => el("span", { class: "cal-dot cal-dot-" + statusDeadline(t) })));
      const btn = el("button", {
        type: "button",
        class: kelas.join(" "),
        "aria-label": `${d} ${NAMA_BULAN[bulan]} ${tahun}${list.length ? `, ${list.length} tugas` : ""}`,
        "aria-pressed": String(calState.terpilih === iso),
      }, String(d), dots);
      btn.addEventListener("click", () => {
        calState.terpilih = calState.terpilih === iso ? null : iso;
        renderKalender();
      });
      gridHari.append(btn);
    }

    const calBox = el("div", { class: "cal-box" },
      el("div", { class: "cal-head" },
        el("strong", {}, `${NAMA_BULAN[bulan]} ${tahun}`),
        el("div", { class: "cal-nav" }, btnHariIni, btnPrev, btnNext)),
      el("div", { class: "cal-weekdays", "aria-hidden": "true" }, ...HARI_SINGKAT.map((h) => el("span", {}, h))),
      gridHari,
      el("div", { class: "cal-legend" },
        el("span", { class: "cal-leg-item" }, el("span", { class: "cal-dot cal-dot-late" }), "Terlambat"),
        el("span", { class: "cal-leg-item" }, el("span", { class: "cal-dot cal-dot-soon" }), "Mepet (≤3 hari)"),
        el("span", { class: "cal-leg-item" }, el("span", { class: "cal-dot cal-dot-ok" }), "Terjadwal"),
        el("span", { class: "cal-leg-item" }, el("span", { class: "cal-dot cal-dot-done" }), "Selesai")));

    let judulAgenda = "Deadline terdekat (7 hari & terlambat)";
    let daftarAgenda = [];
    if (calState.terpilih) {
      judulAgenda = `Deadline ${tgl(calState.terpilih)}`;
      daftarAgenda = perTanggal.get(calState.terpilih) || [];
    } else {
      daftarAgenda = bertenggat
        .filter((t) => t.persen < 100 && t.sisa_hari !== null && t.sisa_hari <= 7)
        .sort((a, b) => a.deadline.localeCompare(b.deadline))
        .slice(0, 5);
    }

    const btnResetTgl = calState.terpilih
      ? (() => {
          const b = el("button", { type: "button", class: "btn btn-quiet btn-sm" }, "Lihat terdekat");
          b.addEventListener("click", () => { calState.terpilih = null; renderKalender(); });
          return b;
        })()
      : null;

    const isiAgenda = daftarAgenda.length
      ? el("div", { class: "cal-agenda-list" },
          ...daftarAgenda.map((t) => {
            const st = statusDeadline(t);
            const ket = st === "done"
              ? "Selesai"
              : st === "late"
                ? `Terlambat ${-t.sisa_hari} hari`
                : t.sisa_hari === 0
                  ? "Hari ini"
                  : `${t.sisa_hari} hari lagi`;
            return el("a", {
              class: `cal-task cal-task-${st}`,
              href: `/proyek/${t.project_id}#tugas`,
            },
              el("div", { class: "cal-task-info" },
                el("strong", {}, t.judul),
                el("small", {}, `${t.project_nama} · ${tgl(t.deadline)} · ${ket}`)),
              badge(`${t.persen}%`, st === "done" ? "badge-success" : st === "late" ? "badge-error" : st === "soon" ? "badge-warning" : ""));
          }))
      : el("p", { class: "muted" }, calState.terpilih
          ? "Tidak ada deadline tugas di tanggal ini."
          : "Tidak ada tugas yang terlambat atau jatuh tempo dalam 7 hari ke depan.");

    const agendaBox = el("div", { class: "cal-agenda" },
      el("div", { class: "cal-agenda-head" }, el("h2", {}, judulAgenda), btnResetTgl),
      isiAgenda);

    kalenderEl.replaceChildren(el("div", { class: "cal-grid-wrap" }, calBox, agendaBox));
  }

  const FILTER = [
    ["semua", "Semua", () => true],
    ["belum_dimulai", "Belum dimulai", (t) => t.status === "belum_dimulai"],
    ["sedang_dikerjakan", "Sedang dikerjakan", (t) => t.status === "sedang_dikerjakan"],
    ["selesai", "Selesai", (t) => t.status === "selesai"],
    ["terlambat", "Terlambat", terlambatSaya],
  ];
  const filterAwal = new URLSearchParams(location.search).get("filter");
  const PAGE_SIZE = 10;
  const state = { filter: FILTER.some(([key]) => key === filterAwal) ? filterAwal : "semua", q: "", halaman: 1 };
  let semua = [];

  function tabel(items) {
    const baris = items.map((t) => {
      const s = STATUS_TUGAS[t.status] || STATUS_TUGAS.belum_dimulai;
      const telat = terlambatSaya(t);
      const row = el("tr", {
        tabindex: "0",
        "aria-label": `Buka detail tugas ${t.judul}`,
      },
        el("th", { scope: "row", class: "cell-nama" },
          el("strong", {}, t.judul),
          el("small", {}, t.project_nama)),
        el("td", { "data-label": "Bobot" }, String(t.bobot)),
        el("td", { "data-label": "Deadline" },
          el("div", {}, tgl(t.deadline)),
          telat ? el("span", { class: "due late" }, UI.ikon("alert-triangle"), `Terlambat ${-t.sisa_hari} hari`) : null),
        el("td", { "data-label": "Progres" }, progres(t.persen, t.judul)),
        el("td", { "data-label": "Status" }, badge(s.label, s.kelas, s.ikon)));
      const bukaDetail = () => { location.href = `/proyek/${t.project_id}#tugas`; };
      row.addEventListener("click", bukaDetail);
      row.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          bukaDetail();
        }
      });
      return row;
    });
    return el("table", { class: "table" },
      el("thead", {}, el("tr", {},
        el("th", { scope: "col" }, "Tugas"),
        el("th", { scope: "col" }, "Bobot"),
        el("th", { scope: "col" }, "Deadline"),
        el("th", { scope: "col", class: "col-progres" }, "Progres"),
        el("th", { scope: "col" }, "Status"))),
      el("tbody", {}, ...baris));
  }

  function reset() {
    state.filter = "semua";
    state.q = "";
    state.halaman = 1;
    $("cari").value = "";
    $("filterStatus").value = "semua";
    render();
  }

  function sinkronTombolFilter() {
    const aktif = state.filter !== "semua";
    $("btnFilter").classList.toggle("is-active", aktif);
    $("btnFilter").setAttribute("aria-label", aktif ? "Filter tugas aktif" : "Buka filter tugas");
  }

  function render() {
    sinkronTombolFilter();
    const pagination = $("pagination");

    if (!semua.length) {
      daftar.replaceChildren(kosong("file-text", "Belum ada tugas yang diberikan kepadamu."));
      pagination.hidden = true;
      pagination.replaceChildren();
      hasil.textContent = "";
      return;
    }

    const uji = FILTER.find(([k]) => k === state.filter)[2];
    const q = state.q;
    const items = semua.filter((t) =>
      uji(t) && (!q || t.judul.toLowerCase().includes(q) || t.project_nama.toLowerCase().includes(q)));

    if (!items.length) {
      state.halaman = 1;
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Reset filter");
      ulang.addEventListener("click", reset);
      daftar.replaceChildren(kosong("search", "Tidak ada tugas yang cocok dengan filter atau kata kunci.", ulang));
      pagination.hidden = true;
      pagination.replaceChildren();
      hasil.textContent = "Menampilkan 0 tugas";
    } else {
      const jumlahHalaman = Math.ceil(items.length / PAGE_SIZE);
      state.halaman = Math.min(state.halaman, jumlahHalaman);
      const mulai = (state.halaman - 1) * PAGE_SIZE;
      const tampil = items.slice(mulai, mulai + PAGE_SIZE);
      daftar.replaceChildren(tabel(tampil));
      hasil.textContent = `Menampilkan ${mulai + 1}–${mulai + tampil.length} dari ${items.length} tugas`;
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

  $("cari").addEventListener("input", (e) => {
    state.q = e.target.value.trim().toLowerCase();
    state.halaman = 1;
    render();
  });

  $("filterStatus").value = state.filter;
  $("filterStatus").addEventListener("change", (e) => {
    state.filter = e.target.value;
    state.halaman = 1;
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
      btnFilter.setAttribute("aria-expanded", "true");
      requestAnimationFrame(() => $("filterStatus").focus());
    } else {
      tutupFilter();
    }
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".project-filter")) tutupFilter();
  });
  panelFilter.addEventListener("keydown", (event) => {
    if (event.key === "Escape") tutupFilter(true);
  });

  const btnEksporIcsSaya = $("btnEksporIcsSaya");
  if (btnEksporIcsSaya) {
    btnEksporIcsSaya.addEventListener("click", () => {
      const aktif = semua.filter((t) => t.persen < 100 && t.deadline);
      if (!aktif.length) {
        UI.toast("Tidak ada tugas proyek aktif dengan deadline untuk diekspor.", "info");
        return;
      }
      const events = aktif.map((t) => ({
        uid: `proj-task-${t.id}`,
        judul: `[${t.project_nama}] ${t.judul}`,
        tanggal: t.deadline,
        deskripsi: `Proyek: ${t.project_nama} · Bobot: ${t.bobot} · Progres: ${t.persen}%`,
      }));
      if (typeof K.eksporIcs === "function") {
        K.eksporIcs("tugas-proyek-kontribusiq.ics", events);
        UI.toast(`${events.length} jadwal tugas proyek diekspor ke file .ics.`, "success");
      }
    });
  }

  async function muat(paksa = false) {
    statusMuat.replaceChildren();
    const cached = !paksa && typeof Topbar.dashboardCache === "function" ? Topbar.dashboardCache() : null;
    if (cached && Array.isArray(cached.tugas_saya)) {
      semua = cached.tugas_saya;
      renderKalender();
      render();
    } else {
      daftar.replaceChildren(el("div", { class: "panel-body" }, skeleton(4)));
    }
    try {
      const d = await Topbar.dashboard(paksa);
      semua = d.tugas_saya;
      renderKalender();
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
}
// @kq-page-end
