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
  const cariInput = $("cari");
  const filterPrioritas = $("filterPrioritas");
  const urutkanSelect = $("urutkan");
  const btnTambah = $("btnTambahTugas");

  const dlg = $("dlgTugas");
  const judulDlg = $("judulDlgTugas");
  const btnTutupDlg = $("tutupDlgTugas");
  const btnBatalDlg = $("batalDlgTugas");
  const btnSimpanDlg = $("simpanDlgTugas");
  const formTugas = $("formTugas");
  const pesanForm = $("pesanForm");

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
  };

  const params = new URLSearchParams(location.search);
  const statusAwal = params.get("status");
  const state = {
    status: FILTER.some(([k]) => k === statusAwal) ? statusAwal : "semua",
    prioritas: "semua",
    urut: "deadline_asc",
    q: "",
  };

  let semua = [];
  let ringkasan = null;
  let tombolPil = [];
  let editId = null;
  let kpiSudahAnimasi = false;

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
      const b = pill(`${label} (${semua.filter(uji).length})`, state.status === k);
      b.addEventListener("click", () => {
        state.status = k;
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

  async function toggleSelesai(tugas, tombol) {
    const selesaiBaru = tugas.status !== "selesai";
    const statusBaru = selesaiBaru ? "selesai" : "belum_dikerjakan";
    UI.sibuk(tombol, true);
    try {
      await api(`/api/individual-tasks/${tugas.id}`, {
        method: "PATCH",
        body: { status: statusBaru },
      });
      if (selesaiBaru) {
        if (typeof UI.selebrasi === "function") UI.selebrasi(`Tugas "${tugas.judul}" ditandai selesai.`);
        else UI.toast(`Tugas "${tugas.judul}" ditandai selesai.`, "success");
      } else {
        UI.toast(`Tugas "${tugas.judul}" dibuka kembali.`, "info");
      }
      await muat();
    } catch (e) {
      UI.toast(e.message || "Gagal memperbarui status tugas.", "error");
    } finally {
      UI.sibuk(tombol, false);
    }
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

      return el("tr", { class: rowClass },
        el("th", { scope: "row", class: "cell-nama" },
          el("div", { class: "individu-title" },
            el("strong", {}, t.judul),
            t.mata_kuliah ? el("span", { class: "individu-course" }, t.mata_kuliah) : null),
          t.deskripsi ? el("p", { class: "individu-desc" }, t.deskripsi) : null),
        el("td", { "data-label": "Deadline" },
          el("div", {},
            el("div", { class: "deadline-main" },
              tgl(t.deadline_tanggal),
              t.deadline_waktu ? el("span", { class: "deadline-time" }, ` · ${t.deadline_waktu}`) : null),
            el("span", { class: ("due " + cd.kelas).trim() }, UI.ikon(cd.ikon), cd.teks))),
        el("td", { "data-label": "Prioritas" }, badge(prio.label, prio.kelas)),
        el("td", { "data-label": "Status" }, statusCell),
        el("td", { "data-label": "Aksi", class: "cell-aksi" },
          el("div", { class: "table-actions" }, btnToggle, btnUbah, btnHapus))
      );
    });

    return el("table", { class: "table" },
      el("thead", {}, el("tr", {},
        el("th", { scope: "col" }, "Tugas"),
        el("th", { scope: "col" }, "Deadline"),
        el("th", { scope: "col" }, "Prioritas"),
        el("th", { scope: "col" }, "Status"),
        el("th", { scope: "col" }, "Aksi"))),
      el("tbody", {}, ...baris));
  }

  function render() {
    tombolPil.forEach(([k, b]) => b.setAttribute("aria-pressed", String(state.status === k)));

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
      daftarEl.replaceChildren(buatTabel(items));
    }
    hasilEl.textContent = `Menampilkan ${items.length} dari ${semua.length} tugas individu`;
  }

  function tutupDialog() {
    formTugas.reset();
    UI.bersihkanGalat(formTugas);
    pesanForm.replaceChildren();
    editId = null;
    if (dlg.open) dlg.close();
  }

  function bukaDialogTambah() {
    editId = null;
    formTugas.reset();
    UI.bersihkanGalat(formTugas);
    pesanForm.replaceChildren();
    judulDlg.textContent = "Tambah tugas individu";
    btnSimpanDlg.textContent = "Simpan tugas";
    formTugas.elements.prioritas.value = "sedang";
    formTugas.elements.status.value = "belum_dikerjakan";
    dlg.showModal();
    formTugas.elements.judul.focus();
  }

  function bukaDialogEdit(t) {
    editId = t.id;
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
    formTugas.elements.deskripsi.value = t.deskripsi || "";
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

    return galat;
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

    const payload = {
      judul: formTugas.elements.judul.value.trim(),
      mata_kuliah: formTugas.elements.mata_kuliah.value.trim(),
      deadline_tanggal: formTugas.elements.deadline_tanggal.value.trim(),
      deadline_waktu: formTugas.elements.deadline_waktu.value.trim() || null,
      prioritas: formTugas.elements.prioritas.value,
      status: formTugas.elements.status.value,
      deskripsi: formTugas.elements.deskripsi.value.trim(),
    };

    const isEdit = editId !== null;
    const url = isEdit ? `/api/individual-tasks/${editId}` : "/api/individual-tasks";
    const method = isEdit ? "PATCH" : "POST";

    UI.sibuk(btnSimpanDlg, true);
    try {
      await api(url, { method, body: payload });
      tutupDialog();
      UI.toast(isEdit ? "Tugas individu berhasil diperbarui." : "Tugas individu berhasil ditambahkan.", "success");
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
    render();
  });
  urutkanSelect.addEventListener("change", (e) => {
    state.urut = e.target.value;
    render();
  });

  async function muat() {
    statusMuatEl.replaceChildren();
    if (!semua.length) {
      daftarEl.replaceChildren(el("div", { class: "panel-body" }, skeleton(4)));
    }
    try {
      const data = await api("/api/individual-tasks");
      semua = Array.isArray(data.tugas) ? data.tugas : [];
      ringkasan = data.ringkasan || null;
      renderKpis();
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

  await muat();

  if (params.get("action") === "add") {
    bukaDialogTambah();
  }
})();
