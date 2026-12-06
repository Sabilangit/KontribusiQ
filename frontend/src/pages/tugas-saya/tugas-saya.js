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
  const { STATUS_TUGAS, badge, tgl, progres, skeleton, kosong, alertGalat, terlambatSaya, pill } = K;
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
              href: `/proyek.html?id=${t.project_id}#tugas`,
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
      bangunPil();
      render();
    } else {
      daftar.replaceChildren(el("div", { class: "panel-body" }, skeleton(4)));
    }
    try {
      const d = await Topbar.dashboard(paksa);
      semua = d.tugas_saya;
      renderKalender();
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
}
// @kq-page-end
