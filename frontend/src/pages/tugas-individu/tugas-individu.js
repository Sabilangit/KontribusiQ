// @kq-page-start
export default async function jalankan() {
(async () => {
  const user = await Topbar.pasang({ aktif: "tugas-individu" });
  if (user.role !== "mahasiswa") {
    location.href = "/dashboard.html";
    return;
  }
  if (user.peranNavigasi === "ketua") {
    const crumb = document.getElementById("crumbRuang");
    if (crumb) crumb.textContent = "Ruang Ketua / Mahasiswa";
  }

  const $ = (id) => document.getElementById(id);
  const { badge, tgl, skeleton, kosong, alertGalat, pill } = K;

  const kpisEl = $("kpis");
  const pillsEl = $("pillsStatus");
  const daftarEl = $("daftar");
  const hasilEl = $("hasil");
  const statusMuatEl = $("statusMuat");
  const kalenderEl = $("kalenderDeadline");
  const daftarMataKuliahEl = $("daftarMataKuliah");
  const cariInput = $("cari");
  const filterPrioritas = $("filterPrioritas");
  const urutkanSelect = $("urutkan");
  const btnFilter = $("btnFilter");
  const panelFilter = $("panelFilter");
  const btnTambah = $("btnTambahTugas");
  const btnEksporIcs = $("btnEksporIcs");
  const btnViewTabel = $("btnViewTabel");
  const btnViewKanban = $("btnViewKanban");

  const dlg = $("dlgTugas");
  const judulDlg = $("judulDlgTugas");
  const btnTutupDlg = $("tutupDlgTugas");
  const btnBatalDlg = $("batalDlgTugas");
  const btnSimpanDlg = $("simpanDlgTugas");
  const formTugas = $("formTugas");
  const pesanForm = $("pesanForm");
  const inputSubtugasBaru = $("inputSubtugasBaru");
  const btnTambahSubtugas = $("btnTambahSubtugas");
  const btnAiSubtugas = $("btnAiSubtugas");
  const daftarSubtugasForm = $("daftarSubtugasForm");

  UI.pasangDialog(dlg);

  const LABEL_PRIORITAS = {
    rendah: { label: "Rendah", kelas: "" },
    sedang: { label: "Sedang", kelas: "badge-warning" },
    tinggi: { label: "Tinggi", kelas: "badge-error" },
  };

  const LABEL_STATUS = {
    belum_dikerjakan: { label: "Belum dikerjakan", kelas: "", ikon: null },
    sedang_dikerjakan: { label: "Sedang dikerjakan", kelas: "badge-info", ikon: null },
    selesai: { label: "Selesai", kelas: "badge-success", ikon: "check" },
    terlambat: { label: "Terlambat", kelas: "badge-error", ikon: "alert-triangle" },
  };

  const FILTER = [
    ["semua", "Semua", () => true],
    ["belum_dikerjakan", "Belum Dikerjakan", (t) => t.status === "belum_dikerjakan"],
    ["sedang_dikerjakan", "Sedang Dikerjakan", (t) => t.status === "sedang_dikerjakan"],
    ["selesai", "Selesai", (t) => t.status === "selesai"],
    ["terlambat", "Terlambat", (t) => Boolean(t.is_terlambat)],
  ];

  const PETA_GALAT = {
    "Judul tugas wajib diisi.": "judul",
    "Judul tugas maksimal 150 karakter.": "judul",
    "Format judul tugas tidak valid.": "judul",
    "Nama mata kuliah maksimal 100 karakter.": "mata_kuliah",
    "Format nama mata kuliah tidak valid.": "mata_kuliah",
    "Tanggal deadline wajib diisi.": "deadline_tanggal",
    "Tanggal deadline harus berformat YYYY-MM-DD yang valid.": "deadline_tanggal",
    "Format tanggal deadline tidak valid.": "deadline_tanggal",
    "Waktu deadline harus berformat HH:mm (00:00 sampai 23:59).": "deadline_waktu",
    "Format waktu deadline tidak valid.": "deadline_waktu",
    "Prioritas harus rendah, sedang, atau tinggi.": "prioritas",
    "Status harus belum_dikerjakan, sedang_dikerjakan, atau selesai.": "status",
    "Deskripsi tugas maksimal 2000 karakter.": "deskripsi",
    "Tautan referensi harus diawali http:// atau https:// (maksimal 500 karakter).": "tautan_url",
    "Format tautan referensi tidak valid.": "tautan_url",
  };

  const LABEL_PENGULANGAN = {
    tidak: null,
    harian: "Harian",
    mingguan: "Mingguan",
    bulanan: "Bulanan",
  };

  const VIEW_KEY = "kontribusiq-individu-view";
  function bacaViewAwal() {
    try {
      return localStorage.getItem(VIEW_KEY) === "kanban" ? "kanban" : "tabel";
    } catch {
      return "tabel";
    }
  }

  const params = new URLSearchParams(location.search);
  const statusAwal = params.get("status");
  const state = {
    status: FILTER.some(([k]) => k === statusAwal) ? statusAwal : "semua",
    prioritas: "semua",
    urut: "deadline_asc",
    view: bacaViewAwal(),
    q: "",
  };

  let semua = [];
  let ringkasan = null;
  let tombolPil = [];
  let editId = null;
  let kpiSudahAnimasi = false;
  let hariIniServer = null;
  let formSubtugas = [];
  let filterCloseTimer = null;

  function sinkronTombolFilter() {
    const aktif = state.status !== "semua" || state.prioritas !== "semua" || state.urut !== "deadline_asc";
    btnFilter.classList.toggle("is-active", aktif);
    btnFilter.setAttribute("aria-label", aktif ? "Filter tugas aktif" : "Buka filter tugas");
  }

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
      requestAnimationFrame(() => {
        const pilihanStatus = panelFilter.querySelector("#pillsStatus button[aria-pressed='true']");
        (pilihanStatus || filterPrioritas).focus();
      });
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

  const nowDate = new Date();
  const calState = {
    tahun: nowDate.getFullYear(),
    bulan: nowDate.getMonth(),
    terpilih: null,
  };
  const NAMA_BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  const HARI_SINGKAT = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

  function statusKalender(t) {
    if (t.status === "selesai") return "done";
    if (t.is_terlambat) return "late";
    if (t.is_segera) return "soon";
    return "ok";
  }

  function renderKalender() {
    if (!kalenderEl) return;
    if (!semua.length) {
      kalenderEl.hidden = true;
      return;
    }
    kalenderEl.hidden = false;

    const perTanggal = new Map();
    for (const t of semua) {
      if (!t.deadline_tanggal) continue;
      if (!perTanggal.has(t.deadline_tanggal)) perTanggal.set(t.deadline_tanggal, []);
      perTanggal.get(t.deadline_tanggal).push(t);
    }

    const { tahun, bulan } = calState;
    const awalBulan = new Date(Date.UTC(tahun, bulan, 1));
    const offsetHari = (awalBulan.getUTCDay() + 6) % 7;
    const jumlahHari = new Date(Date.UTC(tahun, bulan + 1, 0)).getUTCDate();
    const hariIniIso =
      hariIniServer ||
      `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, "0")}-${String(nowDate.getDate()).padStart(2, "0")}`;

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
      const [y, m] = hariIniIso.split("-").map(Number);
      calState.tahun = y;
      calState.bulan = m - 1;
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
        ...list.slice(0, 3).map((t) => el("span", { class: "cal-dot cal-dot-" + statusKalender(t) })));
      const btn = el("button", {
        type: "button",
        class: kelas.join(" "),
        "aria-label": `${d} ${NAMA_BULAN[bulan]} ${tahun}${list.length ? `, ${list.length} tugas individu` : ""}`,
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
      daftarAgenda = semua
        .filter((t) => t.status !== "selesai" && (t.is_terlambat || t.sisa_hari <= 7))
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
            const st = statusKalender(t);
            const cd = formatCountdown(t);
            const prio = LABEL_PRIORITAS[t.prioritas] || LABEL_PRIORITAS.sedang;
            const sub = [t.mata_kuliah || null, tgl(t.deadline_tanggal) + (t.deadline_waktu ? ` · ${t.deadline_waktu}` : ""), cd.teks]
              .filter(Boolean)
              .join(" · ");
            const btnItem = el("button", {
              type: "button",
              class: `cal-task cal-task-${st}`,
              "aria-label": `Ubah tugas individu ${t.judul}`,
            },
              el("div", { class: "cal-task-info" },
                el("strong", {}, t.judul),
                el("small", {}, sub)),
              badge(prio.label, prio.kelas));
            btnItem.addEventListener("click", () => bukaDialogEdit(t));
            return btnItem;
          }))
      : el("p", { class: "muted" }, calState.terpilih
          ? "Tidak ada deadline tugas individu di tanggal ini."
          : "Tidak ada tugas individu yang terlambat atau jatuh tempo dalam 7 hari ke depan.");

    const agendaBox = el("div", { class: "cal-agenda" },
      el("div", { class: "cal-agenda-head" }, el("h2", {}, judulAgenda), btnResetTgl),
      isiAgenda);

    kalenderEl.replaceChildren(el("div", { class: "cal-grid-wrap" }, calBox, agendaBox));
  }

  async function muatSaranMataKuliah() {
    if (!daftarMataKuliahEl) return;
    try {
      const { courses } = await api("/api/projects/courses");
      if (!Array.isArray(courses)) return;
      daftarMataKuliahEl.replaceChildren(
        ...courses.map((c) => el("option", { value: c.nama }, `${c.kode} — ${c.nama}`))
      );
    } catch {
      // Tetap biarkan input mata kuliah berfungsi bebas bila daftar mata kuliah gagal dimuat.
    }
  }

  function formatCountdown(t) {
    if (t.status === "selesai") {
      return { teks: "Selesai", kelas: "done", ikon: "check" };
    }
    if (t.is_terlambat) {
      if (t.sisa_hari < 0) {
        return { teks: `Terlambat ${-t.sisa_hari} hari`, kelas: "late", ikon: "alert-triangle" };
      }
      const lewatMenit = Math.max(1, -Number(t.sisa_menit || 0));
      if (lewatMenit >= 60) {
        const jam = Math.floor(lewatMenit / 60);
        const mnt = lewatMenit % 60;
        return {
          teks: mnt > 0 ? `Terlambat ${jam} jam ${mnt} mnt` : `Terlambat ${jam} jam`,
          kelas: "late",
          ikon: "alert-triangle",
        };
      }
      return { teks: `Terlambat ${lewatMenit} menit`, kelas: "late", ikon: "alert-triangle" };
    }
    if (t.is_hari_ini) {
      if (t.deadline_waktu && typeof t.sisa_menit === "number" && t.sisa_menit > 0) {
        const jam = Math.floor(t.sisa_menit / 60);
        const mnt = t.sisa_menit % 60;
        const sisa = jam > 0 ? (mnt > 0 ? `${jam} jam ${mnt} mnt lagi` : `${jam} jam lagi`) : `${mnt} menit lagi`;
        return { teks: `Hari ini · ${sisa}`, kelas: "soon", ikon: "clock" };
      }
      return { teks: "Hari ini", kelas: "soon", ikon: "clock" };
    }
    if (t.sisa_hari === 1) {
      return { teks: "Besok", kelas: "soon", ikon: "clock" };
    }
    if (t.sisa_hari <= 3) {
      return { teks: `${t.sisa_hari} hari lagi`, kelas: "soon", ikon: "clock" };
    }
    return { teks: `${t.sisa_hari} hari lagi`, kelas: "", ikon: "clock" };
  }

  function buatKpi(label, nilai, ikon, tone = "") {
    const dd = el("dd", {}, String(nilai));
    if (!kpiSudahAnimasi && typeof UI.hitungAngka === "function" && Number.isInteger(Number(nilai))) {
      UI.hitungAngka(dd, Number(nilai));
    }
    return el("div", { class: "kpi" + (tone ? " kpi-" + tone : "") },
      el("div", { class: "kpi-top" },
        el("dt", {}, label),
        el("span", { class: "kpi-ico", "aria-hidden": "true" }, UI.ikon(ikon))),
      dd);
  }

  function renderKpis() {
    const r = ringkasan || {
      total: semua.length,
      belum_dikerjakan: semua.filter((t) => t.status === "belum_dikerjakan").length,
      sedang_dikerjakan: semua.filter((t) => t.status === "sedang_dikerjakan").length,
      selesai: semua.filter((t) => t.status === "selesai").length,
      terlambat: semua.filter((t) => t.is_terlambat).length,
      segera: semua.filter((t) => t.is_segera).length,
    };
    kpisEl.replaceChildren(
      buatKpi("Total tugas", r.total, "clipboard-list"),
      buatKpi("Belum dikerjakan", r.belum_dikerjakan, "clock"),
      buatKpi("Sedang dikerjakan", r.sedang_dikerjakan, "file-text"),
      buatKpi("Selesai", r.selesai, "check-circle", "success"),
      buatKpi("Terlambat", r.terlambat, "alert-triangle", r.terlambat > 0 ? "alert" : ""),
      buatKpi("Segera (≤3 hari)", r.segera, "bell", r.segera > 0 ? "warn" : "")
    );
    kpiSudahAnimasi = true;
  }

  function bangunPil() {
    tombolPil = FILTER.map(([k, label, uji]) => {
      const jumlah = semua.filter(uji).length;
      const b = pill(`${label} (${jumlah})`, state.status === k);
      b.classList.add("filter-choice");
      b.replaceChildren(
        el("span", { class: "filter-choice-label" }, label),
        el("span", { class: "filter-choice-count" }, String(jumlah)),
      );
      b.addEventListener("click", () => {
        state.status = k;
        sinkronTombolFilter();
        render();
      });
      return [k, b];
    });
    pillsEl.replaceChildren(...tombolPil.map(([, b]) => b));
  }

  function urutkanItems(items) {
    const salinan = [...items];
    if (state.urut === "created_desc") {
      return salinan.sort(
        (a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")) || b.id - a.id
      );
    }
    if (state.urut === "created_asc") {
      return salinan.sort(
        (a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")) || a.id - b.id
      );
    }
    return salinan.sort((a, b) => {
      const doneDiff = Number(a.status === "selesai") - Number(b.status === "selesai");
      if (doneDiff !== 0) return doneDiff;
      const dateDiff = String(a.deadline_tanggal || "").localeCompare(String(b.deadline_tanggal || ""));
      if (dateDiff !== 0) return dateDiff;
      const timeDiff = String(a.deadline_waktu || "23:59").localeCompare(String(b.deadline_waktu || "23:59"));
      if (timeDiff !== 0) return timeDiff;
      return a.id - b.id;
    });
  }

  function resetFilter() {
    state.status = "semua";
    state.prioritas = "semua";
    state.urut = "deadline_asc";
    state.q = "";
    cariInput.value = "";
    filterPrioritas.value = "semua";
    urutkanSelect.value = "deadline_asc";
    render();
  }

  async function ubahStatusTugas(tugas, statusBaru, tombol) {
    if (tugas.status === statusBaru) return;
    const selesaiBaru = statusBaru === "selesai";
    if (tombol) UI.sibuk(tombol, true);
    try {
      const res = await api(`/api/individual-tasks/${tugas.id}`, {
        method: "PATCH",
        body: { status: statusBaru },
      });
      if (selesaiBaru) {
        const pesanNext = res && res.tugas_berikutnya
          ? ` Jadwal berikutnya otomatis dibuat untuk ${tgl(res.tugas_berikutnya.deadline_tanggal)}.`
          : "";
        const teks = `Tugas "${tugas.judul}" ditandai selesai.${pesanNext}`;
        if (typeof UI.selebrasi === "function") UI.selebrasi(teks);
        else UI.toast(teks, "success");
      } else {
        const label = (LABEL_STATUS[statusBaru] && LABEL_STATUS[statusBaru].label) || statusBaru;
        UI.toast(`Status "${tugas.judul}" diubah ke ${label}.`, "info");
      }
      await muat();
    } catch (e) {
      UI.toast(e.message || "Gagal memperbarui status tugas.", "error");
    } finally {
      if (tombol) UI.sibuk(tombol, false);
    }
  }

  function toggleSelesai(tugas, tombol) {
    const statusBaru = tugas.status !== "selesai" ? "selesai" : "belum_dikerjakan";
    return ubahStatusTugas(tugas, statusBaru, tombol);
  }

  async function hapusTugas(tugas, tombol) {
    const setuju = await UI.konfirmasi({
      judul: "Hapus tugas individu?",
      pesan: `Tugas "${tugas.judul}" akan dihapus dari daftar pribadimu.`,
      catatan: "Tindakan ini permanen dan tidak dapat dibatalkan.",
      labelYa: "Hapus tugas",
      labelBatal: "Batal",
      bahaya: true,
    });
    if (!setuju) return;
    UI.sibuk(tombol, true);
    try {
      await api(`/api/individual-tasks/${tugas.id}`, { method: "DELETE" });
      UI.toast(`Tugas "${tugas.judul}" dihapus.`, "success");
      await muat();
    } catch (e) {
      UI.toast(e.message || "Gagal menghapus tugas.", "error");
      UI.sibuk(tombol, false);
    }
  }

  async function toggleSubtugasInline(tugas, subId, selesaiBaru, checkbox) {
    const salinan = (tugas.subtugas || []).map((s) =>
      s.id === subId ? { ...s, selesai: selesaiBaru } : s
    );
    checkbox.disabled = true;
    try {
      await api(`/api/individual-tasks/${tugas.id}`, {
        method: "PATCH",
        body: { subtugas: salinan },
      });
      await muat();
    } catch (e) {
      checkbox.checked = !selesaiBaru;
      UI.toast(e.message || "Gagal memperbarui sub-tugas.", "error");
    } finally {
      checkbox.disabled = false;
    }
  }

  function tutupMenuAksi(wadah, kembalikanFokus = false) {
    const tombol = wadah.querySelector(".task-action-trigger");
    const panel = wadah.querySelector(".action-menu-pop");
    clearTimeout(wadah.closeTimer);
    panel.dataset.open = "false";
    panel.setAttribute("aria-hidden", "true");
    panel.inert = true;
    wadah.closeTimer = setTimeout(() => {
      if (panel.dataset.open !== "true") panel.hidden = true;
    }, 160);
    tombol.setAttribute("aria-expanded", "false");
    if (kembalikanFokus) tombol.focus();
  }

  document.addEventListener("click", (event) => {
    if (event.target.closest(".task-action-menu")) return;
    document.querySelectorAll(".task-action-menu .action-menu-pop[data-open='true']")
      .forEach((panel) => tutupMenuAksi(panel.closest(".task-action-menu")));
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const panel = document.querySelector(".task-action-menu .action-menu-pop[data-open='true']");
    if (panel) tutupMenuAksi(panel.closest(".task-action-menu"), true);
  });

  function buatMenuAksi(tugas, aksi) {
    const id = `task-actions-${tugas.id}`;
    const tombol = el("button", {
      type: "button",
      id: `task-action-trigger-${tugas.id}`,
      class: "icon-btn task-action-trigger",
      "aria-label": `Aksi tugas ${tugas.judul}`,
      "aria-haspopup": "menu",
      "aria-expanded": "false",
      "aria-controls": id,
    }, UI.ikon("more-vertical"));
    const menuItems = aksi.map(([item, ikon, label]) => {
      const isDanger = item.classList.contains("btn-danger");
      item.className = "action-menu-item" + (isDanger ? " is-danger" : "");
      item.setAttribute("role", "menuitem");
      item.setAttribute("type", "button");
      item.replaceChildren(UI.ikon(ikon), el("span", { class: "action-menu-lbl" }, label));
      return item;
    });
    const panel = el("div", {
      id,
      class: "action-menu-pop",
      role: "menu",
      "aria-labelledby": tombol.id,
      "aria-hidden": "true",
      "data-open": "false",
      hidden: "",
      inert: "",
    }, ...menuItems);
    const wadah = el("div", { class: "action-menu task-action-menu" }, tombol, panel);

    tombol.addEventListener("click", () => {
      const buka = tombol.getAttribute("aria-expanded") !== "true";
      if (!buka) {
        tutupMenuAksi(wadah);
        return;
      }
      document.querySelectorAll(".task-action-menu .action-menu-pop[data-open='true']")
        .forEach((lain) => tutupMenuAksi(lain.closest(".task-action-menu")));
      clearTimeout(wadah.closeTimer);
      panel.hidden = false;
      panel.inert = false;
      panel.setAttribute("aria-hidden", "false");
      panel.dataset.open = "false";
      tombol.setAttribute("aria-expanded", "true");
      requestAnimationFrame(() => {
        if (!panel.hidden) panel.dataset.open = "true";
      });
      requestAnimationFrame(() => menuItems[0]?.focus());
    });
    menuItems.forEach((item) => item.addEventListener("click", () => tutupMenuAksi(wadah)));
    return wadah;
  }

  function buatTabel(items) {
    const baris = items.map((t) => {
      const prio = LABEL_PRIORITAS[t.prioritas] || LABEL_PRIORITAS.sedang;
      const stEfektif = LABEL_STATUS[t.status_efektif] || LABEL_STATUS.belum_dikerjakan;
      const stAsli = LABEL_STATUS[t.status] || LABEL_STATUS.belum_dikerjakan;
      const cd = formatCountdown(t);

      const rowClass = t.status === "selesai"
        ? "row-done"
        : t.is_terlambat
          ? "row-late"
          : t.is_segera
            ? "row-soon"
            : "";

      const btnToggle = el("button", {
        type: "button",
        class: "btn btn-quiet btn-sm",
        "aria-label": t.status === "selesai" ? `Buka kembali ${t.judul}` : `Tandai selesai ${t.judul}`,
      }, UI.ikon(t.status === "selesai" ? "history" : "check"), t.status === "selesai" ? "Buka lagi" : "Selesaikan");
      btnToggle.addEventListener("click", () => toggleSelesai(t, btnToggle));

      const btnUbah = el("button", {
        type: "button",
        class: "btn btn-quiet btn-sm",
        "aria-label": `Ubah ${t.judul}`,
      }, "Ubah");
      btnUbah.addEventListener("click", () => bukaDialogEdit(t));

      const btnHapus = el("button", {
        type: "button",
        class: "btn btn-quiet btn-danger btn-sm",
        "aria-label": `Hapus ${t.judul}`,
      }, "Hapus");
      btnHapus.addEventListener("click", () => hapusTugas(t, btnHapus));

      const statusCell = el("div", { class: "status-stack" },
        badge(stEfektif.label, stEfektif.kelas, stEfektif.ikon),
        t.is_terlambat ? el("span", { class: "status-sub" }, stAsli.label) : null
      );

      const safeLink =
        typeof t.tautan_url === "string" && /^https?:\/\//i.test(t.tautan_url)
          ? el("div", { class: "individu-extras" },
              el("a", {
                class: "individu-link",
                href: t.tautan_url,
                target: "_blank",
                rel: "noopener noreferrer",
              }, UI.ikon("arrow-right"), "Buka tautan referensi"))
          : null;

      const subList = Array.isArray(t.subtugas) ? t.subtugas : [];
      let subBox = null;
      if (subList.length) {
        const doneCount = subList.filter((s) => s.selesai).length;
        const allDone = doneCount === subList.length;
        const ul = el("ul", { class: "subtask-inline-list" },
          ...subList.map((s) => {
            const cb = el("input", { type: "checkbox", "aria-label": `Langkah ${s.teks}` });
            cb.checked = Boolean(s.selesai);
            cb.addEventListener("change", () => toggleSubtugasInline(t, s.id, cb.checked, cb));
            return el("li", { class: "subtask-inline-item" + (s.selesai ? " is-checked" : "") },
              cb,
              el("span", {}, s.teks));
          })
        );
        subBox = el("details", { class: "subtask-details" },
          el("summary", { class: allDone ? "is-complete" : "" },
            UI.ikon("check-square"),
            `${doneCount}/${subList.length} langkah`),
          ul);
      }

      return el("tr", { class: rowClass },
        el("th", { scope: "row", class: "cell-nama" },
          el("div", { class: "individu-title" },
            el("strong", {}, t.judul),
            t.mata_kuliah ? el("span", { class: "individu-course" }, t.mata_kuliah) : null,
            LABEL_PENGULANGAN[t.pengulangan] ? badge(LABEL_PENGULANGAN[t.pengulangan], "badge-primary", "history") : null),
          t.deskripsi ? el("p", { class: "individu-desc" }, t.deskripsi) : null,
          safeLink,
          subBox),
        el("td", { "data-label": "Deadline" },
          el("div", {},
            el("div", { class: "deadline-main" },
              tgl(t.deadline_tanggal),
              t.deadline_waktu ? el("span", { class: "deadline-time" }, ` · ${t.deadline_waktu}`) : null),
            el("span", { class: ("due " + cd.kelas).trim() }, UI.ikon(cd.ikon), cd.teks))),
        el("td", { "data-label": "Prioritas" }, badge(prio.label, prio.kelas)),
        el("td", { "data-label": "Status" }, statusCell),
        el("td", { class: "cell-aksi" },
          buatMenuAksi(t, [
            [btnToggle, t.status === "selesai" ? "history" : "check", t.status === "selesai" ? "Buka lagi" : "Selesaikan"],
            [btnUbah, "settings", "Ubah"],
            [btnHapus, "x", "Hapus"],
          ]))
      );
    });

    return el("table", { class: "table" },
      el("thead", {}, el("tr", {},
        el("th", { scope: "col" }, "Tugas"),
        el("th", { scope: "col" }, "Deadline"),
        el("th", { scope: "col" }, "Prioritas"),
        el("th", { scope: "col" }, "Status"),
        el("th", { scope: "col", "aria-label": "Tindakan" }))),
      el("tbody", {}, ...baris));
  }

  let dragTaskId = null;

  function buatKanban(items) {
    const kolomSpec = [
      { kunci: "belum_dikerjakan", judul: "Belum dikerjakan", next: "sedang_dikerjakan", nextLabel: "Mulai" },
      { kunci: "sedang_dikerjakan", judul: "Sedang dikerjakan", next: "selesai", nextLabel: "Selesaikan" },
      { kunci: "selesai", judul: "Selesai", next: "belum_dikerjakan", nextLabel: "Buka lagi" },
    ];

    const kolomNodes = kolomSpec.map((kol) => {
      const colItems = items.filter((t) => t.status === kol.kunci);
      const body = el("div", { class: "ind-kanban-body" });

      if (!colItems.length) {
        body.append(el("p", { class: "ind-kanban-empty" }, "Tarik kartu ke sini atau belum ada tugas."));
      } else {
        for (const t of colItems) {
          const prio = LABEL_PRIORITAS[t.prioritas] || LABEL_PRIORITAS.sedang;
          const cd = formatCountdown(t);
          const cardCls =
            "ind-card" +
            (t.status === "selesai" ? " is-done" : t.is_terlambat ? " is-late" : t.is_segera ? " is-soon" : "");

          const btnPindah = el("button", {
            type: "button",
            class: "btn btn-quiet btn-sm",
            "aria-label": `${kol.nextLabel} ${t.judul}`,
          }, kol.nextLabel);
          btnPindah.addEventListener("click", () => ubahStatusTugas(t, kol.next, btnPindah));

          const btnUbah = el("button", { type: "button", class: "btn btn-quiet btn-sm" }, "Ubah");
          btnUbah.addEventListener("click", () => bukaDialogEdit(t));

          const subList = Array.isArray(t.subtugas) ? t.subtugas : [];
          const subTag = subList.length
            ? badge(`${subList.filter((s) => s.selesai).length}/${subList.length} langkah`, "")
            : null;

          const card = el("article", { class: cardCls, draggable: "true", "data-task-id": String(t.id) },
            el("div", { class: "ind-card-top" },
              el("span", { class: "ind-card-title" }, t.judul),
              badge(prio.label, prio.kelas)),
            el("div", { class: "ind-card-tags" },
              t.mata_kuliah ? el("span", { class: "individu-course" }, t.mata_kuliah) : null,
              LABEL_PENGULANGAN[t.pengulangan] ? badge(LABEL_PENGULANGAN[t.pengulangan], "badge-primary", "history") : null,
              subTag),
            el("div", {},
              el("div", { class: "deadline-main" },
                tgl(t.deadline_tanggal),
                t.deadline_waktu ? el("span", { class: "deadline-time" }, ` · ${t.deadline_waktu}`) : null),
              el("span", { class: ("due " + cd.kelas).trim() }, UI.ikon(cd.ikon), cd.teks)),
            el("div", { class: "ind-card-foot" },
              btnPindah,
              btnUbah));

          card.addEventListener("dragstart", (e) => {
            dragTaskId = t.id;
            card.classList.add("is-dragging");
            if (e.dataTransfer) {
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", String(t.id));
            }
          });
          card.addEventListener("dragend", () => {
            dragTaskId = null;
            card.classList.remove("is-dragging");
            document.querySelectorAll(".ind-kanban-col.is-drop-target").forEach((c) => c.classList.remove("is-drop-target"));
          });

          body.append(card);
        }
      }

      const colEl = el("section", { class: "ind-kanban-col", "aria-label": `Kolom ${kol.judul}` },
        el("div", { class: "ind-kanban-head" },
          el("h3", {}, kol.judul),
          badge(String(colItems.length), "")),
        body);

      colEl.addEventListener("dragover", (e) => {
        e.preventDefault();
        colEl.classList.add("is-drop-target");
      });
      colEl.addEventListener("dragleave", (e) => {
        if (!colEl.contains(e.relatedTarget)) colEl.classList.remove("is-drop-target");
      });
      colEl.addEventListener("drop", (e) => {
        e.preventDefault();
        colEl.classList.remove("is-drop-target");
        const rawId = dragTaskId || Number(e.dataTransfer && e.dataTransfer.getData("text/plain"));
        const target = semua.find((item) => item.id === Number(rawId));
        if (target && target.status !== kol.kunci) {
          ubahStatusTugas(target, kol.kunci);
        }
      });

      return colEl;
    });

    return el("div", { class: "ind-kanban" }, ...kolomNodes);
  }

  function render() {
    tombolPil.forEach(([k, b]) => b.setAttribute("aria-pressed", String(state.status === k)));
    sinkronTombolFilter();
    if (btnViewTabel) btnViewTabel.setAttribute("aria-pressed", String(state.view === "tabel"));
    if (btnViewKanban) btnViewKanban.setAttribute("aria-pressed", String(state.view === "kanban"));

    if (!semua.length) {
      const btnMulai = el("button", { type: "button", class: "btn btn-primary btn-sm" }, UI.ikon("plus"), "Tambah tugas pertama");
      btnMulai.addEventListener("click", bukaDialogTambah);
      daftarEl.replaceChildren(
        kosong("check-square", "Belum ada tugas individu. Mulai catat tugas pribadimu agar tenggat selalu terpantau.", btnMulai)
      );
      hasilEl.textContent = "";
      return;
    }

    const ujiStatus = FILTER.find(([k]) => k === state.status)[2];
    const q = state.q;
    const filtered = semua.filter((t) => {
      if (!ujiStatus(t)) return false;
      if (state.prioritas !== "semua" && t.prioritas !== state.prioritas) return false;
      if (q) {
        const hay = `${t.judul} ${t.mata_kuliah || ""} ${t.deskripsi || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const items = urutkanItems(filtered);
    if (!items.length) {
      const btnReset = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Reset filter");
      btnReset.addEventListener("click", resetFilter);
      daftarEl.replaceChildren(
        kosong("search", "Tidak ada tugas individu yang cocok dengan filter atau kata kunci.", btnReset)
      );
    } else {
      daftarEl.replaceChildren(state.view === "kanban" ? buatKanban(items) : buatTabel(items));
    }
    hasilEl.textContent = `Menampilkan ${items.length} dari ${semua.length} tugas individu`;
  }

  function renderSubtugasForm() {
    if (!daftarSubtugasForm) return;
    daftarSubtugasForm.replaceChildren(
      ...formSubtugas.map((s, idx) => {
        const cb = el("input", { type: "checkbox" });
        cb.checked = Boolean(s.selesai);
        cb.addEventListener("change", () => {
          formSubtugas[idx].selesai = cb.checked;
          renderSubtugasForm();
        });
        const btnHapus = el("button", {
          type: "button",
          class: "icon-btn",
          "aria-label": `Hapus langkah ${s.teks}`,
        }, UI.ikon("x"));
        btnHapus.addEventListener("click", () => {
          formSubtugas.splice(idx, 1);
          renderSubtugasForm();
        });
        return el("li", { class: "subtask-form-item" + (s.selesai ? " is-checked" : "") },
          el("label", { class: "subtask-form-label" }, cb, el("span", {}, s.teks)),
          btnHapus);
      })
    );
  }

  function tambahSubtugasDariInput() {
    if (!inputSubtugasBaru) return;
    const teks = inputSubtugasBaru.value.trim();
    if (!teks) return;
    if (formSubtugas.length >= 20) {
      UI.toast("Maksimal 20 langkah sub-tugas.", "warning");
      return;
    }
    formSubtugas.push({ id: `s_${Date.now()}_${formSubtugas.length + 1}`, teks, selesai: false });
    inputSubtugasBaru.value = "";
    renderSubtugasForm();
    inputSubtugasBaru.focus();
  }

  if (btnTambahSubtugas) btnTambahSubtugas.addEventListener("click", tambahSubtugasDariInput);
  if (inputSubtugasBaru) {
    inputSubtugasBaru.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        tambahSubtugasDariInput();
      }
    });
  }

  async function buatSubtugasAi() {
    if (!btnAiSubtugas) return;
    pesanForm.replaceChildren();
    const judul = formTugas.elements.judul.value.trim();
    const mataKuliah = formTugas.elements.mata_kuliah.value.trim();
    const deskripsi = formTugas.elements.deskripsi.value.trim();

    if (judul.length < 3) {
      pesanForm.replaceChildren(
        alertGalat("Isi judul tugas minimal 3 karakter terlebih dahulu agar AI bisa membuat checklist.")
      );
      formTugas.elements.judul.focus();
      return;
    }
    if (formSubtugas.length >= 20) {
      UI.toast("Checklist sub-tugas sudah mencapai batas maksimal 20 langkah.", "warning");
      return;
    }

    const labelAsli = btnAiSubtugas.textContent;
    UI.sibuk(btnAiSubtugas, true);
    btnAiSubtugas.textContent = "Membuat langkah...";
    try {
      const data = await api("/api/individual-tasks/ai-subtasks", {
        method: "POST",
        body: {
          judul,
          mata_kuliah: mataKuliah,
          deskripsi: deskripsi.slice(0, 600),
          existing_subtugas: formSubtugas.map((s) => s.teks),
        },
      });
      const hasil = Array.isArray(data && data.subtugas) ? data.subtugas : [];
      const existingLower = new Set(formSubtugas.map((s) => s.teks.trim().toLowerCase()));
      let ditambahkan = 0;
      const nowStamp = Date.now();
      for (const teksRaw of hasil) {
        if (formSubtugas.length >= 20) break;
        const teks = String(teksRaw || "").trim().slice(0, 150);
        if (!teks || existingLower.has(teks.toLowerCase())) continue;
        existingLower.add(teks.toLowerCase());
        formSubtugas.push({
          id: `s_ai_${nowStamp}_${formSubtugas.length + 1}`,
          teks,
          selesai: false,
        });
        ditambahkan++;
      }
      renderSubtugasForm();
      if (ditambahkan > 0) {
        UI.toast(`${ditambahkan} langkah sub-tugas ditambahkan.`, "success");
      } else {
        UI.toast("Seluruh saran langkah sudah ada di daftar.", "info");
      }
    } catch (err) {
      pesanForm.replaceChildren(alertGalat(err.message));
    } finally {
      UI.sibuk(btnAiSubtugas, false);
      btnAiSubtugas.textContent = labelAsli;
    }
  }

  if (btnAiSubtugas) btnAiSubtugas.addEventListener("click", buatSubtugasAi);

  function tutupDialog() {
    formTugas.reset();
    UI.bersihkanGalat(formTugas);
    pesanForm.replaceChildren();
    editId = null;
    formSubtugas = [];
    renderSubtugasForm();
    if (dlg.open) dlg.close();
  }

  function bukaDialogTambah() {
    editId = null;
    formSubtugas = [];
    formTugas.reset();
    UI.bersihkanGalat(formTugas);
    pesanForm.replaceChildren();
    judulDlg.textContent = "Tambah tugas individu";
    btnSimpanDlg.textContent = "Simpan tugas";
    formTugas.elements.prioritas.value = "sedang";
    formTugas.elements.status.value = "belum_dikerjakan";
    if (formTugas.elements.pengulangan) formTugas.elements.pengulangan.value = "tidak";
    if (formTugas.elements.tautan_url) formTugas.elements.tautan_url.value = "";
    renderSubtugasForm();
    dlg.showModal();
    formTugas.elements.judul.focus();
  }

  function bukaDialogEdit(t) {
    editId = t.id;
    formSubtugas = Array.isArray(t.subtugas) ? t.subtugas.map((s) => ({ ...s })) : [];
    formTugas.reset();
    UI.bersihkanGalat(formTugas);
    pesanForm.replaceChildren();
    judulDlg.textContent = "Ubah tugas individu";
    btnSimpanDlg.textContent = "Simpan perubahan";
    formTugas.elements.judul.value = t.judul || "";
    formTugas.elements.mata_kuliah.value = t.mata_kuliah || "";
    formTugas.elements.deadline_tanggal.value = t.deadline_tanggal || "";
    formTugas.elements.deadline_waktu.value = t.deadline_waktu || "";
    formTugas.elements.prioritas.value = t.prioritas || "sedang";
    formTugas.elements.status.value = t.status || "belum_dikerjakan";
    if (formTugas.elements.pengulangan) formTugas.elements.pengulangan.value = t.pengulangan || "tidak";
    formTugas.elements.deskripsi.value = t.deskripsi || "";
    if (formTugas.elements.tautan_url) formTugas.elements.tautan_url.value = t.tautan_url || "";
    renderSubtugasForm();
    dlg.showModal();
    formTugas.elements.judul.focus();
  }

  function validasiFormLokal() {
    const galat = {};
    const judul = formTugas.elements.judul.value.trim();
    const mataKuliah = formTugas.elements.mata_kuliah.value.trim();
    const deadlineTanggal = formTugas.elements.deadline_tanggal.value.trim();
    const deadlineWaktu = formTugas.elements.deadline_waktu.value.trim();
    const deskripsi = formTugas.elements.deskripsi.value.trim();
    const rawTautan = formTugas.elements.tautan_url ? formTugas.elements.tautan_url.value : "";
    const tautanUrl = typeof UI.normalisasiTautan === "function" ? UI.normalisasiTautan(rawTautan) : rawTautan.trim();
    if (formTugas.elements.tautan_url && tautanUrl !== rawTautan) {
      formTugas.elements.tautan_url.value = tautanUrl;
    }

    if (!judul) galat.judul = "Judul tugas wajib diisi.";
    else if (judul.length > 150) galat.judul = "Judul tugas maksimal 150 karakter.";

    if (mataKuliah.length > 100) galat.mata_kuliah = "Nama mata kuliah maksimal 100 karakter.";

    if (!deadlineTanggal) galat.deadline_tanggal = "Tanggal deadline wajib diisi.";
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(deadlineTanggal)) {
      galat.deadline_tanggal = "Tanggal deadline harus berformat YYYY-MM-DD yang valid.";
    }

    if (deadlineWaktu && !/^([01]\d|2[0-3]):[0-5]\d$/.test(deadlineWaktu)) {
      galat.deadline_waktu = "Waktu deadline harus berformat HH:mm.";
    }

    if (deskripsi.length > 2000) galat.deskripsi = "Deskripsi tugas maksimal 2000 karakter.";

    if (tautanUrl) {
      if (tautanUrl.length > 500 || !/^https?:\/\/\S+$/i.test(tautanUrl)) {
        galat.tautan_url = "Tautan referensi harus diawali http:// atau https://.";
      }
    }

    return galat;
  }

  if (formTugas.elements.tautan_url) {
    formTugas.elements.tautan_url.addEventListener("blur", () => {
      const elTautan = formTugas.elements.tautan_url;
      const rapi = typeof UI.normalisasiTautan === "function" ? UI.normalisasiTautan(elTautan.value) : elTautan.value.trim();
      if (rapi !== elTautan.value) elTautan.value = rapi;
    });
  }

  formTugas.addEventListener("input", (e) => {
    if (e.target && e.target.name) UI.bersihkanGalat(formTugas, e.target.name);
  });

  formTugas.addEventListener("submit", async (e) => {
    e.preventDefault();
    UI.bersihkanGalat(formTugas);
    pesanForm.replaceChildren();

    const galat = validasiFormLokal();
    if (Object.keys(galat).length) {
      UI.tampilGalat(formTugas, galat);
      return;
    }

    if (inputSubtugasBaru && inputSubtugasBaru.value.trim()) {
      tambahSubtugasDariInput();
    }

    const payload = {
      judul: formTugas.elements.judul.value.trim(),
      mata_kuliah: formTugas.elements.mata_kuliah.value.trim(),
      deadline_tanggal: formTugas.elements.deadline_tanggal.value.trim(),
      deadline_waktu: formTugas.elements.deadline_waktu.value.trim() || null,
      prioritas: formTugas.elements.prioritas.value,
      status: formTugas.elements.status.value,
      pengulangan: formTugas.elements.pengulangan ? formTugas.elements.pengulangan.value : "tidak",
      deskripsi: formTugas.elements.deskripsi.value.trim(),
      tautan_url: formTugas.elements.tautan_url ? formTugas.elements.tautan_url.value.trim() || null : null,
      subtugas: formSubtugas.map((s) => ({ id: s.id, teks: s.teks, selesai: Boolean(s.selesai) })),
    };

    const isEdit = editId !== null;
    const url = isEdit ? `/api/individual-tasks/${editId}` : "/api/individual-tasks";
    const method = isEdit ? "PATCH" : "POST";

    UI.sibuk(btnSimpanDlg, true);
    try {
      const res = await api(url, { method, body: payload });
      tutupDialog();
      const pesanNext = res && res.tugas_berikutnya
        ? ` Jadwal berikutnya otomatis dibuat untuk ${tgl(res.tugas_berikutnya.deadline_tanggal)}.`
        : "";
      UI.toast((isEdit ? "Tugas individu berhasil diperbarui." : "Tugas individu berhasil ditambahkan.") + pesanNext, "success");
      await muat();
    } catch (err) {
      const msg = err.message || "Gagal menyimpan tugas individu.";
      const kolom = PETA_GALAT[msg];
      if (kolom) {
        UI.tampilGalat(formTugas, { [kolom]: msg });
      } else {
        pesanForm.replaceChildren(alertGalat(msg));
      }
    } finally {
      UI.sibuk(btnSimpanDlg, false);
    }
  });

  btnTambah.addEventListener("click", bukaDialogTambah);
  btnTutupDlg.addEventListener("click", tutupDialog);
  btnBatalDlg.addEventListener("click", tutupDialog);
  dlg.addEventListener("cancel", () => {
    formTugas.reset();
    UI.bersihkanGalat(formTugas);
    pesanForm.replaceChildren();
    editId = null;
  });

  cariInput.addEventListener("input", (e) => {
    state.q = e.target.value.trim().toLowerCase();
    render();
  });
  filterPrioritas.addEventListener("change", (e) => {
    state.prioritas = e.target.value;
    sinkronTombolFilter();
    render();
  });
  urutkanSelect.addEventListener("change", (e) => {
    state.urut = e.target.value;
    sinkronTombolFilter();
    render();
  });

  function aturView(v) {
    state.view = v;
    try { localStorage.setItem(VIEW_KEY, v); } catch {}
    render();
  }
  if (btnViewTabel) btnViewTabel.addEventListener("click", () => aturView("tabel"));
  if (btnViewKanban) btnViewKanban.addEventListener("click", () => aturView("kanban"));

  if (btnEksporIcs) {
    btnEksporIcs.addEventListener("click", () => {
      const aktif = semua.filter((t) => t.status !== "selesai" && t.deadline_tanggal);
      if (!aktif.length) {
        UI.toast("Tidak ada tugas individu aktif dengan deadline untuk diekspor.", "info");
        return;
      }
      const events = aktif.map((t) => ({
        uid: `ind-${t.id}`,
        judul: t.mata_kuliah ? `[${t.mata_kuliah}] ${t.judul}` : t.judul,
        tanggal: t.deadline_tanggal,
        waktu: t.deadline_waktu || null,
        deskripsi: [t.deskripsi, t.tautan_url ? `Tautan: ${t.tautan_url}` : ""].filter(Boolean).join("\n"),
      }));
      if (typeof K.eksporIcs === "function") {
        K.eksporIcs("tugas-individu-kontribusiq.ics", events);
        UI.toast(`${events.length} jadwal deadline diekspor ke file .ics.`, "success");
      }
    });
  }

  async function muat() {
    statusMuatEl.replaceChildren();
    if (!semua.length) {
      daftarEl.replaceChildren(el("div", { class: "panel-body" }, skeleton(4)));
    }
    try {
      const data = await api("/api/individual-tasks");
      semua = Array.isArray(data.tugas) ? data.tugas : [];
      ringkasan = data.ringkasan || null;
      if (data.hari_ini && !hariIniServer) {
        hariIniServer = data.hari_ini;
        const [y, m] = data.hari_ini.split("-").map(Number);
        if (y && m) {
          calState.tahun = y;
          calState.bulan = m - 1;
        }
      }
      renderKpis();
      renderKalender();
      bangunPil();
      render();
    } catch (e) {
      const btnUlang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Coba lagi");
      btnUlang.addEventListener("click", () => muat());
      statusMuatEl.replaceChildren(alertGalat("Tugas individu gagal dimuat: " + e.message, btnUlang));
      if (!semua.length) {
        daftarEl.replaceChildren();
        hasilEl.textContent = "";
      }
    }
  }

  await Promise.all([muat(), muatSaranMataKuliah()]);

  if (params.get("action") === "add") {
    bukaDialogTambah();
  }
})();
}
// @kq-page-end
