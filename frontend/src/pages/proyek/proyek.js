// @kq-page-start
import { tick } from "svelte";
import {
  URUTAN_TAB as URUTAN,
  daftarkanPindahTab,
  muat as muatProyek,
  proyekShell,
  setTab,
  tabAwal,
  tungguSiap,
} from "./shell.svelte.js";
import { TAB_LAPORAN, bolehTabLaporan } from "./laporan/laporan-util.js";
import { aturTampilan, tugasUi } from "./tugas/tugas-state.svelte.js";
import { salinTeks } from "./aksi-util.js";
import { bukaDialog as bukaDialogProyek } from "./dialog-proyek.svelte.js";
import {
  STATUS_TAHAP_META,
  formatRentangTanggal,
  formatTanggalPendek,
  inisial,
  kelompokkanTahapRoadmap,
  parseIsoMs,
  parsePanduanTugas,
  parsePrasyaratTeks,
  rentangTumpangTindih,
  selisihHariInklusif,
} from "./tugas/tugas-util.js";

export default async function jalankan() {
/* Sisa logika legacy halaman detail proyek: dialog tugas, dialog bantu bagi tugas (AI/template), dan jembatan ke Svelte.
   Tab Tugas, Anggota, Pengaturan, dan tab laporan dirender Svelte; di sini hanya aturan tampilnya. */

// Komponen bersama untuk fungsi legacy di file ini. Dibuat sebelum await pertama.
window.Proyek = (() => {
  const { badge, progres, skeleton, kosong, alertGalat } = K;

  function formatWaktu(s) {
    return new Date(s.replace(" ", "T") + "Z").toLocaleString("id-ID");
  }

  function unduh(id) {
    return el("div", { class: "aksi" },
      el("a", { class: "btn btn-secondary btn-sm", href: `/api/projects/${id}/report/pdf` }, UI.ikon("download"), "Unduh PDF"),
      el("a", { class: "btn btn-secondary btn-sm", href: `/api/projects/${id}/report/excel` }, UI.ikon("download"), "Unduh Excel"));
  }

  return {
    ctx: null,
    komponen: { badge, progres, skeleton, kosong, alertGalat, formatWaktu, unduh },
  };
})();

(async () => {
  const P = window.Proyek;
  const { alertGalat } = P.komponen;
  const $ = (i) => document.getElementById(i);
  // Sesi, data proyek, alamat (id, action, filter), dan tab tidak lagi dimuat di sini.
  // Main.svelte memulainya lewat shell.svelte.js; legacy menunggu data pertama siap.
  await tungguSiap();
  const user = proyekShell.user;
  const id = proyekShell.id;
  const action = proyekShell.action;
  const PETA_GALAT_TUGAS = {
    "Judul tugas wajib diisi.": "judul",
    "Judul maksimal 150 karakter.": "judul",
    "PIC harus anggota proyek ini.": "pic_id",
    "PIC harus akun mahasiswa aktif.": "pic_id",
    "PIC tidak dapat diubah karena tugas sudah memiliki catatan progres.": "pic_id",
    "PIC tidak dapat diubah karena tugas sudah selesai.": "pic_id",
    "Bobot harus bilangan bulat 1 sampai 10.": "bobot",
    "Deadline harus berformat YYYY-MM-DD.": "deadline",
    "Nama tahap maksimal 60 karakter.": "tahap",
    "Urutan tahap harus bilangan bulat 1 sampai 15.": "urutan_tahap",
    "Tanggal mulai harus berformat YYYY-MM-DD.": "tanggal_mulai",
    "Tanggal mulai tidak boleh melewati deadline.": "tanggal_mulai",
    "Format prasyarat tahap tidak valid.": "prasyarat_tahap",
    "Prasyarat tahap harus berupa nomor tahap 1 sampai 15.": "prasyarat_tahap",
    "Prasyarat tahap harus merujuk tahap sebelumnya.": "prasyarat_tahap",
    "Maksimal 5 prasyarat tahap per tugas.": "prasyarat_tahap",
  };

  const ctx = {
    id, user,
    project: null, anggota: [], tugas: [],
    hariIni: proyekShell.hariIni,
    muatUtama, tandaiKotor,
  };
  P.ctx = ctx;

  // Salinan data dari shell ke ctx, yang dibaca tab-tab legacy.
  function syncCtx() {
    ctx.project = proyekShell.project;
    ctx.anggota = proyekShell.anggota;
    ctx.tugas = proyekShell.tugas;
    ctx.hariIni = proyekShell.hariIni;
  }

  let dibangun = false;
  const kotor = new Set(URUTAN);

  const alertDi = (wadah, teks) => wadah.replaceChildren(alertGalat(teks));

  // Tab Tugas dirender Svelte (tugas/TabTugas.svelte), jadi legacy hanya menyimpan aturan tampilnya.
  const TAB = {
    tugas: { boleh: () => true, render: null },
    anggota: { boleh: () => true, render: null },
    pengaturan: { boleh: () => true, render: null },
  };
  // Tab laporan dirender Main.svelte lewat komponen di laporan/. Di sini hanya aturan tampil (boleh).
  for (const k of TAB_LAPORAN) TAB[k] = { boleh: bolehTabLaporan[k], render: null };

  // ---------- Tab: kerangka ----------
  // Tab bar, panel, status aktif, dan hash URL dikelola Main.svelte (lewat shell.svelte.js).
  // Di sini hanya isi tab yang digambar, saat tab itu aktif dan datanya kotor.
  function tandaiKotor(kunci) {
    kunci.forEach((k) => kotor.add(k));
    if (dibangun && kunci.includes(proyekShell.tabAktif)) aktifkanKonten(proyekShell.tabAktif);
  }

  async function aktifkanKonten(kunci) {
    // Panel dibuat Svelte setelah daftar tab berubah; tunggu DOM-nya siap.
    await tick();
    if (!TAB[kunci] || !TAB[kunci].render) return;
    if (!kotor.has(kunci)) return;
    kotor.delete(kunci);
    await TAB[kunci].render($("panel-" + kunci), ctx);
  }

  function daftarTabTersedia() {
    return URUTAN.filter((k) => TAB[k] && TAB[k].boleh(ctx));
  }

  // Mengganti daftar tab yang tampil bila kondisi peran/arsip berubah. Svelte membuat ulang
  // tombol dan panel karena versi di kuncinya naik; semua tab tersisa ditandai kotor.
  function sinkronTabTersedia() {
    const tersedia = daftarTabTersedia();
    const terpasang = proyekShell.tabsTersedia;
    const berubah = tersedia.length !== terpasang.length || tersedia.some((k, i) => k !== terpasang[i]);
    if (!berubah) return;
    proyekShell.tabsTersedia = tersedia;
    proyekShell.versi += 1;
    tersedia.forEach((k) => kotor.add(k));
    if (!tersedia.includes(proyekShell.tabAktif)) proyekShell.tabAktif = "tugas";
  }

  // ---------- Muat data ----------
  async function muatUtama() {
    await muatProyek();
    syncCtx();
    sinkronTabTersedia();
    tandaiKotor(URUTAN);
  }

  // ---------- Dialog tugas ----------
  const dlgTugas = $("dlgTugas");
  const formTugas = $("formTugas");
  const pesanTugas = $("pesanTugas");
  const simpanTugas = $("simpanTugas");
  const tugasRoadmapDetails = $("tugasRoadmapDetails");
  const daftarTahapProyek = $("daftarTahapProyek");
  const tugasSubtaskInput = $("tugasSubtaskInput");
  const tugasSubtaskList = $("tugasSubtaskList");
  const btnTambahSubtaskTugas = $("btnTambahSubtaskTugas");
  let editId = null;
  let draftSubtasks = [];

  function renderDraftSubtasks() {
    if (!tugasSubtaskList) return;
    if (!draftSubtasks.length) {
      tugasSubtaskList.replaceChildren();
      return;
    }
    tugasSubtaskList.replaceChildren(
      ...draftSubtasks.map((st, idx) => {
        const cb = el("input", {
          type: "checkbox",
          ...(st.selesai ? { checked: "" } : {}),
          "aria-label": `Tandai selesai: ${st.teks}`,
        });
        cb.addEventListener("change", () => {
          st.selesai = cb.checked;
        });
        const btnDel = el("button", {
          type: "button",
          class: "icon-btn",
          "aria-label": `Hapus subtask ${st.teks}`,
        }, UI.ikon("x"));
        btnDel.addEventListener("click", () => {
          draftSubtasks.splice(idx, 1);
          renderDraftSubtasks();
        });
        return el("li", { class: "subtask-editor-item" },
          el("label", { class: "subtask-editor-label" }, cb, el("span", {}, st.teks)),
          btnDel);
      })
    );
  }

  function tambahDraftSubtask() {
    if (!tugasSubtaskInput) return;
    const teks = tugasSubtaskInput.value.replace(/\s+/g, " ").trim();
    if (!teks) return;
    if (draftSubtasks.length >= 20) {
      UI.toast("Maksimal 20 subtask per tugas.", "warning");
      return;
    }
    draftSubtasks.push({ id: `st-${Date.now()}-${draftSubtasks.length + 1}`, teks: teks.slice(0, 160), selesai: false });
    tugasSubtaskInput.value = "";
    renderDraftSubtasks();
    tugasSubtaskInput.focus();
  }

  if (btnTambahSubtaskTugas) {
    btnTambahSubtaskTugas.addEventListener("click", tambahDraftSubtask);
  }
  if (tugasSubtaskInput) {
    tugasSubtaskInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        tambahDraftSubtask();
      }
    });
  }

  function bukaDialogTugas(t) {
    editId = t ? t.id : null;
    draftSubtasks = t && Array.isArray(t.subtasks)
      ? t.subtasks.map((s, idx) => ({ id: s.id || `st-${idx + 1}`, teks: String(s.teks || ""), selesai: Boolean(s.selesai) }))
      : [];
    formTugas.reset();
    if (tugasSubtaskInput) tugasSubtaskInput.value = "";
    renderDraftSubtasks();
    UI.bersihkanGalat(formTugas);
    pesanTugas.replaceChildren();
    formTugas.elements.pic_id.replaceChildren(
      el("option", { value: "" }, "Pilih PIC..."),
      ...ctx.anggota.map((a) => el("option", { value: String(a.id) }, a.nama)));
    if (daftarTahapProyek) {
      const tahapUnik = [...new Set(ctx.tugas.map((item) => String(item.tahap || "").trim()).filter(Boolean))];
      daftarTahapProyek.replaceChildren(...tahapUnik.map((nama) => el("option", { value: nama })));
    }
    const adaMetaRoadmap = Boolean(
      t && (t.tahap || t.urutan_tahap || t.tanggal_mulai || (Array.isArray(t.prasyarat_tahap) && t.prasyarat_tahap.length))
    );
    if (tugasRoadmapDetails) {
      tugasRoadmapDetails.open = adaMetaRoadmap || tugasUi.view === "roadmap";
    }
    if (t) {
      formTugas.elements.judul.value = t.judul;
      formTugas.elements.deskripsi.value = t.deskripsi;
      formTugas.elements.pic_id.value = String(t.pic_id);
      formTugas.elements.bobot.value = t.bobot;
      formTugas.elements.deadline.value = t.deadline || "";
      if (formTugas.elements.tahap) formTugas.elements.tahap.value = t.tahap || "";
      if (formTugas.elements.urutan_tahap) formTugas.elements.urutan_tahap.value = t.urutan_tahap ? String(t.urutan_tahap) : "";
      if (formTugas.elements.tanggal_mulai) formTugas.elements.tanggal_mulai.value = t.tanggal_mulai || "";
      if (formTugas.elements.prasyarat_tahap) {
        formTugas.elements.prasyarat_tahap.value = Array.isArray(t.prasyarat_tahap) && t.prasyarat_tahap.length
          ? t.prasyarat_tahap.join(", ")
          : "";
      }
    }
    $("judulDlgTugas").textContent = t ? "Ubah tugas" : "Tambah tugas";
    simpanTugas.textContent = t ? "Simpan perubahan" : "Tambah tugas";
    dlgTugas.showModal();
    formTugas.elements.judul.focus();
  }

  UI.pasangDialog(dlgTugas);
  $("batalTugas").addEventListener("click", () => dlgTugas.close());
  $("tutupTugas").addEventListener("click", () => dlgTugas.close());

  formTugas.addEventListener("submit", async (e) => {
    e.preventDefault();
    UI.bersihkanGalat(formTugas);
    pesanTugas.replaceChildren();

    const data = Object.fromEntries(new FormData(formTugas));
    const galat = {};
    if (!data.judul.trim()) galat.judul = "Judul tugas wajib diisi.";
    if (!data.pic_id) galat.pic_id = "Pilih penanggung jawab tugas.";
    const bobot = Number(data.bobot);
    if (data.bobot === "" || !Number.isInteger(bobot) || bobot < 1 || bobot > 10) {
      galat.bobot = "Bobot harus bilangan bulat 1 sampai 10.";
    }
    const urutanRaw = String(data.urutan_tahap || "").trim();
    const urutanNum = urutanRaw ? Number(urutanRaw) : null;
    if (urutanRaw && (!Number.isInteger(urutanNum) || urutanNum < 1 || urutanNum > 15)) {
      galat.urutan_tahap = "Urutan tahap harus bilangan bulat 1 sampai 15.";
    }
    const mulaiStr = String(data.tanggal_mulai || "").trim();
    const dlStr = String(data.deadline || "").trim();
    if (mulaiStr && dlStr && mulaiStr > dlStr) {
      galat.tanggal_mulai = "Tanggal mulai tidak boleh melewati deadline.";
    }
    const parsedDeps = parsePrasyaratTeks(data.prasyarat_tahap);
    if (parsedDeps === null) {
      galat.prasyarat_tahap = "Prasyarat tahap harus berupa nomor tahap 1 sampai 15.";
    } else if (urutanNum && parsedDeps.some((p) => p >= urutanNum)) {
      galat.prasyarat_tahap = "Prasyarat tahap harus merujuk tahap sebelumnya.";
    }
    if (Object.keys(galat).length) {
      if (tugasRoadmapDetails && (galat.tahap || galat.urutan_tahap || galat.tanggal_mulai || galat.prasyarat_tahap)) {
        tugasRoadmapDetails.open = true;
      }
      UI.tampilGalat(formTugas, galat);
      return;
    }

    if (tugasSubtaskInput && tugasSubtaskInput.value.trim()) {
      tambahDraftSubtask();
    }

    const payload = {
      judul: data.judul,
      deskripsi: data.deskripsi,
      pic_id: data.pic_id,
      bobot: data.bobot,
      deadline: dlStr,
      tahap: String(data.tahap || "").trim(),
      urutan_tahap: urutanNum,
      tanggal_mulai: mulaiStr,
      prasyarat_tahap: parsedDeps || [],
      subtasks: draftSubtasks.map((s) => ({ id: s.id, teks: s.teks, selesai: Boolean(s.selesai) })),
    };

    UI.sibuk(simpanTugas, true);
    try {
      const url = `/api/projects/${id}/tasks` + (editId ? "/" + editId : "");
      await api(url, { method: editId ? "PATCH" : "POST", body: payload });
      dlgTugas.close();
      UI.toast(editId ? "Perubahan tugas disimpan." : `Tugas "${data.judul.trim()}" ditambahkan.`, "success");
      await muatUtama();
    } catch (err) {
      const kolom = PETA_GALAT_TUGAS[err.message];
      if (kolom) {
        if (tugasRoadmapDetails && ["tahap", "urutan_tahap", "tanggal_mulai", "prasyarat_tahap"].includes(kolom)) {
          tugasRoadmapDetails.open = true;
        }
        UI.tampilGalat(formTugas, { [kolom]: err.message });
      } else {
        alertDi(pesanTugas, err.message);
      }
    } finally {
      UI.sibuk(simpanTugas, false);
    }
  });

  // ---------- Pratinjau roadmap draft (AI) ----------
  function buatMiniLinimasa(model, { prefixId = "rm-stage", modeDraft = false } = {}) {
    const datedStages = model.stages.filter((s) => s.mulai && s.selesai);
    if (!datedStages.length || !model.totalSpanDays) return null;

    const minMs = parseIsoMs(model.minDate);
    const total = model.totalSpanDays;

    const rows = datedStages.map((st, idx) => {
      const sMs = parseIsoMs(st.mulai);
      const eMs = parseIsoMs(st.selesai);
      const startDay = Math.max(0, Math.round((sMs - minMs) / 86400000));
      const durDays = Math.max(1, Math.round((eMs - sMs) / 86400000) + 1);
      const leftPct = (startDay / total) * 100;
      const widthPct = Math.max(6, Math.min(100 - leftPct, (durDays / total) * 100));

      const bar = el("span", {
        class: `rm-gantt-bar is-${modeDraft ? "draft" : st.status}`,
        title: `${st.urutan ? `Tahap ${st.urutan} — ` : ""}${st.nama}: ${formatRentangTanggal(st.mulai, st.selesai, { denganDurasi: true })}`,
      });
      bar.style.left = leftPct.toFixed(2) + "%";
      bar.style.width = widthPct.toFixed(2) + "%";
      if (!modeDraft && st.persen > 0 && st.persen < 100) {
        const fill = el("span", { class: "rm-gantt-fill" });
        fill.style.width = Math.max(0, Math.min(100, st.persen)) + "%";
        bar.append(fill);
      }

      const track = el("div", { class: "rm-gantt-track" }, bar);
      if (!modeDraft && model.todayRatio !== null) {
        const todayLine = el("span", { class: "rm-today-line", "aria-hidden": "true" });
        todayLine.style.left = model.todayRatio.toFixed(2) + "%";
        track.append(todayLine);
      }

      const labelBtn = el("button", { type: "button", class: "rm-gantt-label" },
        el("span", { class: "rm-gantt-code tnum" }, st.urutan ? `T${st.urutan}` : `#${idx + 1}`),
        el("span", { class: "rm-gantt-name" }, st.nama));
      labelBtn.addEventListener("click", () => {
        const targetEl = document.getElementById(`${prefixId}-${st.key}`);
        if (targetEl && typeof targetEl.scrollIntoView === "function") {
          targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });

      const rightText = modeDraft
        ? formatRentangTanggal(st.mulai, st.selesai)
        : `${st.persen}%`;

      return el("div", { class: "rm-gantt-row" },
        labelBtn,
        track,
        el("span", { class: "rm-gantt-val tnum" }, rightText));
    });

    const headRight = !modeDraft && model.todayRatio !== null
      ? el("span", { class: "rm-today-legend" }, el("span", { class: "rm-today-dot", "aria-hidden": "true" }), `Hari ini: ${formatTanggalPendek(ctx.hariIni)}`)
      : el("span", { class: "rm-overview-span tnum" }, `${datedStages.length} tahap`);

    const overview = el("section", { class: "panel rm-overview", "aria-label": "Ringkasan linimasa proyek" },
      el("div", { class: "rm-overview-head" },
        el("div", { class: "rm-overview-title" },
          UI.ikon("calendar"),
          el("strong", {}, "Linimasa Pengerjaan"),
          el("span", { class: "rm-overview-dates tnum" }, formatRentangTanggal(model.minDate, model.maxDate, { denganDurasi: true }))),
        headRight),
      el("div", { class: "rm-gantt-grid" }, ...rows));

    // Navigasi pil cepat untuk mobile (<768px)
    const pills = model.stages.map((st, idx) => {
      const code = st.urutan ? `T${st.urutan}` : `#${idx + 1}`;
      const pillBtn = el("button", {
        type: "button",
        class: `rm-mob-pill is-${modeDraft ? "draft" : st.status}`,
      },
        el("span", { class: "rm-mob-dot", "aria-hidden": "true" }),
        el("span", {}, `${code} · ${st.nama}`),
        !modeDraft ? el("span", { class: "rm-mob-pct tnum" }, `${st.persen}%`) : null);
      pillBtn.addEventListener("click", () => {
        const targetEl = document.getElementById(`${prefixId}-${st.key}`);
        if (targetEl && typeof targetEl.scrollIntoView === "function") {
          targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
      return pillBtn;
    });
    const mobNav = el("nav", { class: "rm-mobile-nav", "aria-label": "Lompat ke tahap roadmap" }, ...pills);

    return el("div", { class: "rm-top-wrap" }, overview, mobNav);
  }

  function buatChipPic(pics) {
    if (!pics || !pics.length) return null;
    return el("div", { class: "rm-pic-group" },
      ...pics.map((p) => {
        const avTone = typeof UI.avatarTone === "function" ? UI.avatarTone(p.nama) : "";
        return el("span", { class: "rm-pic-chip" },
          el("span", { class: ("avatar avatar-xs " + avTone).trim(), "aria-hidden": "true" }, inisial(p.nama || "?")),
          p.nama);
      }));
  }

  function buatBadgeKeterkaitanTahap(st, { modeDraft = false } = {}) {
    const chips = [];
    if (!st.isUnstaged) {
      if (!modeDraft && st.prasyaratTerlambat.length) {
        chips.push(el("span", { class: "rm-dep-chip is-warn" },
          UI.ikon("alert-triangle"),
          `Terdampak keterlambatan Tahap ${st.prasyaratTerlambat.join(", ")}`));
      } else if (!modeDraft && st.prasyaratBelumSelesai.length) {
        const teks = st.prasyaratBelumSelesai.map((d) => `T${d.urutan} (${d.persen}%)`).join(", ");
        chips.push(el("span", { class: "rm-dep-chip is-wait" },
          UI.ikon("clock"),
          `Menunggu ${teks}`));
      } else if (st.prasyarat.length) {
        chips.push(el("span", { class: "rm-dep-chip" },
          UI.ikon("git-branch"),
          `Setelah Tahap ${st.prasyarat.join(" & ")}`));
      } else {
        chips.push(el("span", { class: "rm-dep-chip is-start" }, "Tahap awal"));
      }
      if (st.paralelDengan.length) {
        chips.push(el("span", { class: "rm-dep-chip is-parallel" },
          UI.ikon("layers"),
          `Paralel dgn Tahap ${st.paralelDengan.join(", ")}`));
      }
    }
    return chips.length ? el("div", { class: "rm-dep-row" }, ...chips) : null;
  }

  // ---------- Dialog Bantu Bagi Tugas (AI & Template Lokal) ----------
  const dlgAiTugas = $("dlgAiTugas");
  const pesanAiTugas = $("pesanAiTugas");
  const aiPromptInput = $("aiPromptInput");
  const aiPromptCount = $("aiPromptCount");
  const aiDepthChips = $("aiDepthChips");
  const aiStyleChips = $("aiStyleChips");
  const aiStartDate = $("aiStartDate");
  const aiDateSpanNote = $("aiDateSpanNote");
  const btnGenerateAi = $("btnGenerateAi");
  const aiStatusNote = $("aiStatusNote");
  const aiTemplateBtns = $("aiTemplateBtns");
  const aiDraftSection = $("aiDraftSection");
  const aiDraftTitle = $("aiDraftTitle");
  const aiStrategyNote = $("aiStrategyNote");
  const aiLoadSummary = $("aiLoadSummary");
  const aiDraftList = $("aiDraftList");
  const btnAiViewRoadmap = $("btnAiViewRoadmap");
  const btnAiViewPeta = $("btnAiViewPeta");
  const btnAiViewEdit = $("btnAiViewEdit");
  const btnSalinWaAi = $("btnSalinWaAi");
  const simpanAiTugas = $("simpanAiTugas");

  let aiDrafts = [];
  let aiDepthAktif = "standar";
  let aiStyleAktif = "tahap";
  let aiViewAktif = "roadmap";
  let aiSumberAktif = "";
  let aiStrategyAktif = "";
  let aiConfigured = false;

  function perbaruiInfoRentangAi() {
    if (!aiDateSpanNote) return;
    const mulai = aiStartDate && aiStartDate.value ? aiStartDate.value : ctx.hariIni;
    const dl = ctx.project && ctx.project.deadline ? ctx.project.deadline : null;
    if (dl) {
      const durasi = selisihHariInklusif(mulai, dl);
      aiDateSpanNote.textContent = durasi
        ? `s.d. ${formatTanggalPendek(dl)} (${durasi} hari)`
        : `Deadline proyek: ${formatTanggalPendek(dl)}`;
    } else {
      aiDateSpanNote.textContent = "Rentang otomatis 14 hari (deadline proyek belum diatur)";
    }
  }

  function renderRingkasanBebanAi() {
    if (!aiLoadSummary) return;
    const anggotaList = ctx.anggota.length ? ctx.anggota : [{ id: user.id, nama: user.nama }];
    const mapBeban = new Map(anggotaList.map((a) => [a.id, { nama: a.nama, tugas: 0, bobot: 0 }]));
    for (const d of aiDrafts) {
      if (!d.checked) continue;
      const hit = mapBeban.get(d.pic_id);
      if (hit) {
        hit.tugas += 1;
        hit.bobot += Number.isFinite(Number(d.bobot)) ? Math.max(0, Number(d.bobot)) : 0;
      }
    }
    aiLoadSummary.replaceChildren(
      ...[...mapBeban.values()].map((b) =>
        el("span", { class: "ai-load-chip" }, el("strong", {}, b.nama), `${b.tugas} tugas · bobot ${b.bobot}`)
      )
    );
  }

  function sinkronTombolSimpanAi() {
    if (!simpanAiTugas) return;
    const terpilih = aiDrafts.filter((d) => d.checked).length;
    simpanAiTugas.disabled = terpilih === 0;
    simpanAiTugas.textContent = terpilih > 0 ? `Simpan ${terpilih} tugas & tampilkan roadmap` : "Simpan tugas terpilih";
    if (btnSalinWaAi) btnSalinWaAi.disabled = terpilih === 0;
    renderRingkasanBebanAi();
  }

  function formatRingkasanWhatsapp(sumberItems = null, { ringkasanAlur = null, modeLive = false } = {}) {
    const terpilih = Array.isArray(sumberItems) ? sumberItems : aiDrafts.filter((d) => d.checked);
    const anggotaList = ctx.anggota.length ? ctx.anggota : [{ id: user.id, nama: user.nama }];
    const namaMap = new Map(anggotaList.map((a) => [a.id, a.nama]));
    const model = kelompokkanTahapRoadmap(terpilih, { hariIni: ctx.hariIni, namaMap });
    const alur = ringkasanAlur !== null ? String(ringkasanAlur || "").trim() : aiStrategyAktif;

    const lines = [
      "*ROADMAP & PEMBAGIAN TUGAS*",
      `Proyek: ${ctx.project.nama}`,
    ];
    if (model.minDate && model.maxDate) {
      lines.push(`Periode: ${formatRentangTanggal(model.minDate, model.maxDate, { denganDurasi: true })}`);
    } else if (ctx.project.deadline) {
      lines.push(`Deadline proyek: ${formatTanggalPendek(ctx.project.deadline)}`);
    }
    if (alur) {
      lines.push("");
      lines.push("*Alur Kerja:*");
      lines.push(alur);
    }

    for (const st of model.stages) {
      lines.push("");
      lines.push("────────────────────");
      const judulTahap = st.urutan
        ? `*TAHAP ${st.urutan} — ${st.nama}*`
        : `*${st.nama.toUpperCase()}*`;
      const ketAlur = [];
      if (st.prasyarat.length) ketAlur.push(`Setelah Tahap ${st.prasyarat.join(" & ")}`);
      if (st.paralelDengan.length) ketAlur.push(`Paralel dgn Tahap ${st.paralelDengan.join(", ")}`);
      lines.push(ketAlur.length ? `${judulTahap}\n_(${ketAlur.join(" · ")})_` : judulTahap);

      if (st.mulai || st.selesai) {
        lines.push(`Jadwal: ${formatRentangTanggal(st.mulai, st.selesai, { denganDurasi: true })}`);
      }
      if (st.pics.length) {
        lines.push(`PIC: ${st.pics.map((p) => p.nama).join(", ")}`);
      }
      if (modeLive) {
        const meta = STATUS_TAHAP_META[st.status] || STATUS_TAHAP_META.belum_dimulai;
        lines.push(`Progres tahap: ${st.persen}% (${meta.label})`);
      }
      lines.push("");

      st.tasks.forEach((item, idx) => {
        const picNama = item.pic_nama || namaMap.get(Number(item.pic_id)) || "Anggota";
        const parsedGuide = (!item.target_selesai && !item.saran_bukti && item.deskripsi)
          ? parsePanduanTugas(item.deskripsi)
          : null;
        const targetTeks = item.target_selesai || (parsedGuide && parsedGuide.targetSelesai) || "";
        const buktiTeks = item.saran_bukti || (parsedGuide && parsedGuide.saranBukti) || "";
        const statusLive = modeLive ? ` · Progres ${Number(item.persen) || 0}%` : "";

        lines.push(`${idx + 1}. ${item.judul}`);
        lines.push(`   • PIC: ${picNama} · Bobot ${item.bobot}${statusLive}`);
        const rentangItem = formatRentangTanggal(item.tanggal_mulai, item.deadline);
        const rentangStage = formatRentangTanggal(st.mulai, st.selesai);
        if ((item.tanggal_mulai || item.deadline) && (st.tasks.length > 1 || rentangItem !== rentangStage)) {
          lines.push(`   • Jadwal: ${rentangItem}`);
        }
        if (targetTeks) lines.push(`   • Target: ${targetTeks}`);
        if (buktiTeks) lines.push(`   • Bukti: ${buktiTeks}`);
      });
    }

    // Ringkasan beban per anggota di akhir pesan agar mudah dipindai
    const bebanOrang = new Map();
    for (const item of terpilih) {
      const picNama = item.pic_nama || namaMap.get(Number(item.pic_id)) || "Anggota";
      const cur = bebanOrang.get(picNama) || { tugas: 0, bobot: 0 };
      cur.tugas += 1;
      cur.bobot += Number(item.bobot) || 0;
      bebanOrang.set(picNama, cur);
    }
    if (bebanOrang.size) {
      lines.push("");
      lines.push("────────────────────");
      lines.push("*RINGKASAN BEBAN TIM*");
      for (const [nama, stat] of bebanOrang) {
        lines.push(`• ${nama}: ${stat.tugas} tugas (Bobot ${stat.bobot})`);
      }
    }

    return lines.join("\n").trim();
  }

  async function pecahSatuTugasAi(index, tombolBtn) {
    const target = aiDrafts[index];
    if (!target) return;
    if (aiDrafts.length >= 15) {
      pesanAiTugas.replaceChildren(alertGalat("Jumlah pratinjau sudah mencapai batas maksimal 15 tugas."));
      return;
    }
    pesanAiTugas.replaceChildren();
    UI.sibuk(tombolBtn, true);
    try {
      const res = await api(`/api/projects/${id}/tasks/ai-split`, {
        method: "POST",
        body: {
          judul: target.judul,
          deskripsi: target.deskripsi,
          tahap: target.tahap,
          urutan_tahap: target.urutan_tahap,
          prasyarat_tahap: target.prasyarat_tahap,
          bobot: target.bobot,
          tanggal_mulai: target.tanggal_mulai,
          deadline: target.deadline,
          existing_titles: aiDrafts.filter((_, i) => i !== index).map((d) => d.judul),
        },
      });
      const subItems = Array.isArray(res.tasks) ? res.tasks : [];
      if (!subItems.length) return;
      const sisaSlot = Math.max(1, 15 - (aiDrafts.length - 1));
      const anggotaList = ctx.anggota.length ? ctx.anggota : [{ id: user.id, nama: user.nama }];
      const pengganti = subItems.slice(0, sisaSlot).map((t, sIdx) => ({
        checked: true,
        urutan_tahap: t.urutan_tahap || target.urutan_tahap || 1,
        tahap: t.tahap || target.tahap || "",
        prasyarat_tahap: Array.isArray(t.prasyarat_tahap) ? t.prasyarat_tahap : (target.prasyarat_tahap || []),
        judul: t.judul || "",
        langkah: Array.isArray(t.langkah) ? t.langkah : [],
        target_selesai: t.target_selesai || "",
        saran_bukti: t.saran_bukti || "",
        deskripsi: t.deskripsi || "",
        bobot: Math.min(10, Math.max(1, Math.round(Number(t.bobot) || 4))),
        tanggal_mulai: t.tanggal_mulai || target.tanggal_mulai || "",
        deadline: t.deadline || target.deadline || "",
        pic_id: sIdx === 0 ? target.pic_id : anggotaList[(index + sIdx) % anggotaList.length].id,
      }));
      aiDrafts.splice(index, 1, ...pengganti);
      UI.toast(`Tugas dipecah menjadi ${pengganti.length} subtugas spesifik.`, "success");
      renderDraftAi();
    } catch (err) {
      pesanAiTugas.replaceChildren(alertGalat(err.message));
    } finally {
      UI.sibuk(tombolBtn, false);
    }
  }

  function renderModeRoadmapDraft() {
    const anggotaList = ctx.anggota.length ? ctx.anggota : [{ id: user.id, nama: user.nama }];
    const namaMap = new Map(anggotaList.map((a) => [a.id, a.nama]));
    const terpilih = aiDrafts
      .map((d, idx) => ({ ...d, _draftIdx: idx, pic_nama: namaMap.get(d.pic_id) || "Anggota" }))
      .filter((d) => d.checked);

    if (!terpilih.length) {
      aiDraftList.replaceChildren(el("p", { class: "ai-status-note" }, "Belum ada tugas yang dipilih. Beralih ke Edit detail untuk mencentang tugas."));
      return;
    }

    const model = kelompokkanTahapRoadmap(terpilih, { hariIni: ctx.hariIni, namaMap });
    const parts = [];
    const mini = buatMiniLinimasa(model, { prefixId: "rm-draft-stage", modeDraft: true });
    if (mini) parts.push(mini);

    const nodes = model.stages.map((st, idx) => {
      const isLast = idx === model.stages.length - 1;
      const taskCards = st.tasks.map((d) => {
        const stepsEl =
          Array.isArray(d.langkah) && d.langkah.length
            ? el("ol", { class: "ai-map-steps" }, ...d.langkah.map((s) => el("li", {}, s)))
            : d.deskripsi
              ? el("p", { class: "ai-status-note" }, d.deskripsi)
              : null;

        let btnPecah = null;
        if (aiConfigured && aiDrafts.length < 15) {
          btnPecah = el("button", { type: "button", class: "btn btn-quiet btn-sm" }, "Pecah lagi (AI)");
          btnPecah.addEventListener("click", () => pecahSatuTugasAi(d._draftIdx, btnPecah));
        }

        const avTone = typeof UI.avatarTone === "function" ? UI.avatarTone(d.pic_nama) : "";
        const infoFoot = el(
          "div",
          { class: "ai-map-foot-info" },
          d.target_selesai ? el("span", {}, el("strong", {}, "Target selesai: "), d.target_selesai) : null,
          d.saran_bukti ? el("span", {}, el("strong", {}, "Bukti: "), d.saran_bukti) : null
        );

        return el(
          "div",
          { class: "ai-map-task" },
          el(
            "div",
            { class: "ai-map-task-head" },
            el("div", { class: "ai-map-task-title" }, d.judul),
            el(
              "div",
              { class: "ai-map-task-meta" },
              el("span", { class: "kanban-pic" },
                el("span", { class: ("avatar avatar-xs " + avTone).trim(), "aria-hidden": "true" }, inisial(d.pic_nama || "?")),
                d.pic_nama),
              el("span", {}, `· Bobot ${d.bobot}`),
              d.tanggal_mulai || d.deadline ? el("span", {}, `· ${formatRentangTanggal(d.tanggal_mulai, d.deadline)}`) : null
            )
          ),
          stepsEl,
          d.target_selesai || d.saran_bukti || btnPecah ? el("div", { class: "ai-map-foot" }, infoFoot, btnPecah) : null
        );
      });

      return el("li", { class: "rm-stage", id: `rm-draft-stage-${st.key}` },
        el("div", { class: "rm-rail", "aria-hidden": "true" },
          el("span", { class: "rm-node-dot is-draft" }, st.urutan ? String(st.urutan) : "•"),
          !isLast ? el("span", { class: "rm-node-line" }) : null),
        el("section", { class: "rm-stage-card is-draft" },
          el("div", { class: "rm-stage-head" },
            el("div", { class: "rm-stage-title-wrap" },
              st.urutan ? el("span", { class: "rm-stage-num" }, `Tahap ${st.urutan}`) : null,
              el("h3", {}, st.nama)),
            el("span", { class: "rm-stage-count tnum" }, `${st.tasks.length} tugas · bobot ${st.totalBobot}`)),
          el("div", { class: "rm-stage-meta" },
            el("span", { class: "rm-stage-date tnum" },
              UI.ikon("calendar"),
              formatRentangTanggal(st.mulai, st.selesai, { denganDurasi: true })),
            buatChipPic(st.pics)),
          buatBadgeKeterkaitanTahap(st, { modeDraft: true }),
          el("div", { class: "ai-member-tasks" }, ...taskCards)));
    });

    parts.push(el("ol", { class: "rm-timeline is-compact" }, ...nodes));
    aiDraftList.replaceChildren(el("div", { class: "rm-wrap" }, ...parts));
  }

  function renderModePetaKerja() {
    const anggotaList = ctx.anggota.length ? ctx.anggota : [{ id: user.id, nama: user.nama }];
    const perAnggota = new Map(anggotaList.map((a) => [a.id, { nama: a.nama, items: [] }]));
    aiDrafts.forEach((d, idx) => {
      if (!d.checked) return;
      const bucket = perAnggota.get(d.pic_id) || { nama: "Anggota", items: [] };
      bucket.items.push({ d, idx });
      perAnggota.set(d.pic_id, bucket);
    });

    const cards = [];
    for (const [, grup] of perAnggota) {
      if (!grup.items.length) continue;
      const sorted = [...grup.items].sort((a, b) =>
        (Number(a.d.urutan_tahap) || 999) - (Number(b.d.urutan_tahap) || 999) ||
        String(a.d.deadline || "9999").localeCompare(String(b.d.deadline || "9999"))
      );
      const totalBobot = sorted.reduce((acc, x) => acc + (Number(x.d.bobot) || 0), 0);
      const taskCards = sorted.map(({ d, idx }) => {
        const stepsEl =
          Array.isArray(d.langkah) && d.langkah.length
            ? el("ol", { class: "ai-map-steps" }, ...d.langkah.map((s) => el("li", {}, s)))
            : d.deskripsi
              ? el("p", { class: "ai-status-note" }, d.deskripsi)
              : null;

        let btnPecah = null;
        if (aiConfigured && aiDrafts.length < 15) {
          btnPecah = el("button", { type: "button", class: "btn btn-quiet btn-sm" }, "Pecah lagi (AI)");
          btnPecah.addEventListener("click", () => pecahSatuTugasAi(idx, btnPecah));
        }

        const infoFoot = el(
          "div",
          { class: "ai-map-foot-info" },
          d.target_selesai ? el("span", {}, el("strong", {}, "Target selesai: "), d.target_selesai) : null,
          d.saran_bukti ? el("span", {}, el("strong", {}, "Bukti: "), d.saran_bukti) : null
        );
        const tagTahap = d.urutan_tahap && d.tahap
          ? `T${d.urutan_tahap} · ${d.tahap}`
          : d.tahap || (d.urutan_tahap ? `Tahap ${d.urutan_tahap}` : "");

        return el(
          "div",
          { class: "ai-map-task" },
          el(
            "div",
            { class: "ai-map-task-head" },
            el("div", { class: "ai-map-task-title" }, tagTahap ? el("span", { class: "ai-tahap-badge" }, tagTahap) : null, d.judul),
            el(
              "div",
              { class: "ai-map-task-meta" },
              el("span", {}, `Bobot ${d.bobot}`),
              d.tanggal_mulai || d.deadline ? el("span", {}, `· ${formatRentangTanggal(d.tanggal_mulai, d.deadline)}`) : null
            )
          ),
          stepsEl,
          d.target_selesai || d.saran_bukti || btnPecah ? el("div", { class: "ai-map-foot" }, infoFoot, btnPecah) : null
        );
      });

      cards.push(
        el(
          "section",
          { class: "ai-member-card" },
          el("div", { class: "ai-member-card-head" }, el("strong", {}, grup.nama), el("span", {}, `${sorted.length} tugas · bobot ${totalBobot}`)),
          el("div", { class: "ai-member-tasks" }, ...taskCards)
        )
      );
    }

    if (!cards.length) {
      aiDraftList.replaceChildren(el("p", { class: "ai-status-note" }, "Belum ada tugas yang dipilih. Beralih ke Edit detail untuk mencentang tugas."));
      return;
    }
    aiDraftList.replaceChildren(el("div", { class: "ai-map-grid" }, ...cards));
  }

  function renderModeEditDetail() {
    const anggotaList = ctx.anggota.length ? ctx.anggota : [{ id: user.id, nama: user.nama }];

    aiDraftList.replaceChildren(
      ...aiDrafts.map((d, idx) => {
        const cb = el("input", {
          type: "checkbox",
          class: "ai-draft-check",
          "aria-label": `Pilih tugas ${idx + 1}`,
        });
        cb.checked = d.checked;

        const inpJudul = el("input", {
          type: "text",
          class: "input ai-draft-title",
          maxlength: "150",
          "aria-label": `Judul tugas ${idx + 1}`,
        });
        inpJudul.value = d.judul;
        inpJudul.addEventListener("input", () => {
          d.judul = inpJudul.value;
        });

        const inpUrutan = el("input", {
          type: "number",
          class: "input",
          min: "1",
          max: "15",
          inputmode: "numeric",
          placeholder: "Tahap #",
          title: "Urutan tahap (1–15)",
          "aria-label": `Urutan tahap tugas ${idx + 1}`,
        });
        inpUrutan.value = d.urutan_tahap ? String(d.urutan_tahap) : "";
        inpUrutan.addEventListener("input", () => {
          const n = Number(inpUrutan.value);
          d.urutan_tahap = inpUrutan.value.trim() === "" ? null : (Number.isInteger(n) ? n : d.urutan_tahap);
        });

        const inpTahap = el("input", {
          type: "text",
          class: "input",
          maxlength: "60",
          placeholder: "Nama tahap (mis. Riset)",
          title: "Nama tahap roadmap",
          "aria-label": `Nama tahap tugas ${idx + 1}`,
        });
        inpTahap.value = d.tahap || "";
        inpTahap.addEventListener("input", () => {
          d.tahap = inpTahap.value;
        });

        const inpPrasyarat = el("input", {
          type: "text",
          class: "input",
          maxlength: "30",
          placeholder: "Prasyarat (mis. 1)",
          title: "Nomor tahap prasyarat, pisahkan koma",
          "aria-label": `Prasyarat tahap tugas ${idx + 1}`,
        });
        inpPrasyarat.value = Array.isArray(d.prasyarat_tahap) && d.prasyarat_tahap.length ? d.prasyarat_tahap.join(", ") : "";
        inpPrasyarat.addEventListener("input", () => {
          const parsed = parsePrasyaratTeks(inpPrasyarat.value);
          d.prasyarat_raw = inpPrasyarat.value;
          if (parsed !== null) d.prasyarat_tahap = parsed;
        });

        const selPic = el(
          "select",
          { class: "input", "aria-label": `PIC tugas ${idx + 1}` },
          ...anggotaList.map((a) => el("option", { value: String(a.id) }, a.nama))
        );
        selPic.value = String(d.pic_id);
        selPic.addEventListener("change", () => {
          d.pic_id = Number(selPic.value);
          renderRingkasanBebanAi();
        });

        const inpBobot = el("input", {
          type: "number",
          class: "input",
          min: "1",
          max: "10",
          inputmode: "numeric",
          "aria-label": `Bobot tugas ${idx + 1}`,
          title: "Bobot 1–10",
        });
        inpBobot.value = String(d.bobot);
        inpBobot.addEventListener("input", () => {
          d.bobot = Number(inpBobot.value);
          renderRingkasanBebanAi();
        });

        const inpMulai = el("input", {
          type: "date",
          class: "input",
          title: "Tanggal mulai",
          "aria-label": `Tanggal mulai tugas ${idx + 1}`,
        });
        inpMulai.value = d.tanggal_mulai || "";
        inpMulai.addEventListener("change", () => {
          d.tanggal_mulai = inpMulai.value || "";
        });

        const inpDeadline = el("input", {
          type: "date",
          class: "input",
          title: "Deadline",
          "aria-label": `Deadline tugas ${idx + 1}`,
        });
        inpDeadline.value = d.deadline || "";
        inpDeadline.addEventListener("change", () => {
          d.deadline = inpDeadline.value || "";
        });

        const inpDesk = el("textarea", {
          class: "input ai-draft-desc",
          rows: "3",
          maxlength: "1800",
          placeholder: "Langkah kerja, target selesai, dan saran bukti...",
          "aria-label": `Deskripsi tugas ${idx + 1}`,
        });
        inpDesk.value = d.deskripsi || "";
        inpDesk.addEventListener("input", () => {
          d.deskripsi = inpDesk.value;
        });

        let footRow = null;
        if (aiConfigured && aiDrafts.length < 15) {
          const btnPecah = el("button", { type: "button", class: "btn btn-quiet btn-sm" }, "Pecah lagi (AI)");
          btnPecah.addEventListener("click", () => pecahSatuTugasAi(idx, btnPecah));
          footRow = el("div", { class: "ai-draft-foot-row" }, btnPecah);
        }

        const labeled = (lbl, ctrl) => el("label", { class: "ai-mini-field" }, el("span", {}, lbl), ctrl);
        const row = el(
          "div",
          { class: "ai-draft-item" + (d.checked ? "" : " is-unchecked") },
          el("div", { class: "ai-draft-top" }, cb, inpJudul),
          el("div", { class: "ai-draft-stage-row" },
            labeled("Urutan", inpUrutan),
            labeled("Tahap", inpTahap),
            labeled("Prasyarat", inpPrasyarat)),
          inpDesk,
          el("div", { class: "ai-draft-meta-4" },
            labeled("PIC", selPic),
            labeled("Bobot", inpBobot),
            labeled("Mulai", inpMulai),
            labeled("Deadline", inpDeadline)),
          footRow
        );
        cb.addEventListener("change", () => {
          d.checked = cb.checked;
          row.classList.toggle("is-unchecked", !d.checked);
          sinkronTombolSimpanAi();
        });
        return row;
      })
    );
  }

  function renderDraftAi() {
    if (!aiDraftList || !aiDraftSection) return;
    aiDraftSection.hidden = aiDrafts.length === 0;
    if (aiDraftTitle) aiDraftTitle.textContent = `Pratinjau roadmap & tugas — ${aiSumberAktif} (${aiDrafts.length})`;
    if (aiStrategyNote) {
      aiStrategyNote.textContent = aiStrategyAktif;
      aiStrategyNote.hidden = !aiStrategyAktif;
    }
    if (btnAiViewRoadmap) btnAiViewRoadmap.setAttribute("aria-pressed", String(aiViewAktif === "roadmap"));
    if (btnAiViewPeta) btnAiViewPeta.setAttribute("aria-pressed", String(aiViewAktif === "peta"));
    if (btnAiViewEdit) btnAiViewEdit.setAttribute("aria-pressed", String(aiViewAktif === "edit"));

    if (aiViewAktif === "roadmap") renderModeRoadmapDraft();
    else if (aiViewAktif === "peta") renderModePetaKerja();
    else renderModeEditDetail();
    sinkronTombolSimpanAi();
  }

  function isiDraftDariDaftar(listTugas, labelSumber, ringkasanAlur = "") {
    const anggotaList = ctx.anggota.length ? ctx.anggota : [{ id: user.id, nama: user.nama }];
    const beban = anggotaList.map((a) => ({ id: a.id, bobot: 0, tugas: 0, intervals: [], stages: new Set() }));

    // Time-Aware Load Balancing: seimbangkan bobot sekaligus hindari penumpukan jadwal di tahap/rentang waktu yang sama
    const normalized = (listTugas || []).map((t, idx) => ({
      idx,
      checked: true,
      urutan_tahap: Number.isInteger(Number(t.urutan_tahap)) && Number(t.urutan_tahap) >= 1 ? Number(t.urutan_tahap) : null,
      tahap: t.tahap || "",
      prasyarat_tahap: Array.isArray(t.prasyarat_tahap) ? t.prasyarat_tahap : [],
      judul: t.judul || "",
      langkah: Array.isArray(t.langkah) ? t.langkah : [],
      target_selesai: t.target_selesai || "",
      saran_bukti: t.saran_bukti || "",
      deskripsi: t.deskripsi || "",
      bobot: Math.min(10, Math.max(1, Math.round(Number(t.bobot) || 5))),
      tanggal_mulai: t.tanggal_mulai || "",
      deadline: t.deadline || "",
      pic_id: anggotaList[0].id,
    }));
    const orderByWeight = [...normalized].sort((a, b) => b.bobot - a.bobot || a.idx - b.idx);
    for (const item of orderByWeight) {
      let best = beban[0];
      let bestScore = Infinity;
      let bestOverlap = Infinity;
      for (const candidate of beban) {
        let overlap = 0;
        for (const iv of candidate.intervals) {
          if (rentangTumpangTindih(item.tanggal_mulai, item.deadline, iv.start, iv.end)) overlap += 1;
        }
        if (item.urutan_tahap && candidate.stages.has(item.urutan_tahap)) overlap += 1;
        const score = candidate.bobot + overlap * 3;
        if (
          score < bestScore ||
          (score === bestScore && overlap < bestOverlap) ||
          (score === bestScore && overlap === bestOverlap && candidate.tugas < best.tugas)
        ) {
          best = candidate;
          bestScore = score;
          bestOverlap = overlap;
        }
      }
      item.pic_id = best.id;
      best.bobot += item.bobot;
      best.tugas += 1;
      if (item.tanggal_mulai || item.deadline) {
        best.intervals.push({ start: item.tanggal_mulai || item.deadline, end: item.deadline || item.tanggal_mulai });
      }
      if (item.urutan_tahap) best.stages.add(item.urutan_tahap);
    }

    aiDrafts = normalized;
    aiSumberAktif = labelSumber;
    aiStrategyAktif = String(ringkasanAlur || "").trim();
    aiViewAktif = "roadmap";
    renderDraftAi();
  }

  async function muatTemplateAi() {
    if (!aiTemplateBtns) return;
    const mulaiVal = aiStartDate && aiStartDate.value ? aiStartDate.value : "";
    const qs = mulaiVal ? `?tanggal_mulai=${encodeURIComponent(mulaiVal)}` : "";
    const res = await api(`/api/projects/${id}/tasks/ai-templates${qs}`);
    aiConfigured = Boolean(res.ai_configured);
    if (aiStatusNote) {
      aiStatusNote.textContent = aiConfigured
        ? "Asisten AI aktif (batas 12×/jam per akun)."
        : "Asisten AI belum dikonfigurasi di server — gunakan template lokal di bawah.";
    }
    if (btnGenerateAi) btnGenerateAi.disabled = !aiConfigured;
    if (Array.isArray(res.templates)) {
      aiTemplateBtns.replaceChildren(
        ...res.templates.map((tpl) => {
          const btn = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, tpl.nama);
          btn.title = tpl.ringkas || "";
          btn.addEventListener("click", () => {
            pesanAiTugas.replaceChildren();
            if (!tpl.tasks || !tpl.tasks.length) {
              pesanAiTugas.replaceChildren(alertGalat("Semua tugas dari template ini sudah ada di proyek."));
              return;
            }
            isiDraftDariDaftar(tpl.tasks, `Template ${tpl.nama}`, tpl.ringkasan_alur || "");
          });
          return btn;
        })
      );
    }
  }

  async function bukaDialogAiTugas() {
    if (!dlgAiTugas) return;
    pesanAiTugas.replaceChildren();
    aiDrafts = [];
    aiStrategyAktif = "";
    if (aiDraftSection) aiDraftSection.hidden = true;
    sinkronTombolSimpanAi();

    const defaultPrompt = String(ctx.project.deskripsi || ctx.project.nama || "").trim().slice(0, 600);
    if (aiPromptInput) {
      aiPromptInput.value = defaultPrompt;
      if (aiPromptCount) aiPromptCount.textContent = `${defaultPrompt.length}/600`;
    }
    if (aiStartDate) {
      aiStartDate.value = ctx.hariIni || new Date().toISOString().slice(0, 10);
    }
    perbaruiInfoRentangAi();
    if (aiStatusNote) aiStatusNote.textContent = "Memuat opsi...";
    if (aiTemplateBtns) aiTemplateBtns.replaceChildren();
    dlgAiTugas.showModal();

    try {
      await muatTemplateAi();
    } catch (err) {
      if (aiStatusNote) aiStatusNote.textContent = "";
      pesanAiTugas.replaceChildren(alertGalat(err.message));
    }
  }

  if (dlgAiTugas) {
    UI.pasangDialog(dlgAiTugas);
    $("batalAiTugas").addEventListener("click", () => dlgAiTugas.close());
    $("tutupAiTugas").addEventListener("click", () => dlgAiTugas.close());
    if (aiPromptInput && aiPromptCount) {
      aiPromptInput.addEventListener("input", () => {
        aiPromptCount.textContent = `${aiPromptInput.value.length}/600`;
      });
    }
    if (aiStartDate) {
      aiStartDate.addEventListener("change", () => {
        perbaruiInfoRentangAi();
        muatTemplateAi().catch(() => {});
      });
    }
    if (aiDepthChips) {
      aiDepthChips.querySelectorAll("[data-depth]").forEach((btn) => {
        btn.addEventListener("click", () => {
          aiDepthAktif = btn.dataset.depth;
          aiDepthChips.querySelectorAll("[data-depth]").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
        });
      });
    }
    if (aiStyleChips) {
      aiStyleChips.querySelectorAll("[data-gaya]").forEach((btn) => {
        btn.addEventListener("click", () => {
          aiStyleAktif = btn.dataset.gaya;
          aiStyleChips.querySelectorAll("[data-gaya]").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
        });
      });
    }
    if (btnAiViewRoadmap) {
      btnAiViewRoadmap.addEventListener("click", () => {
        if (aiViewAktif === "roadmap") return;
        aiViewAktif = "roadmap";
        renderDraftAi();
      });
    }
    if (btnAiViewPeta) {
      btnAiViewPeta.addEventListener("click", () => {
        if (aiViewAktif === "peta") return;
        aiViewAktif = "peta";
        renderDraftAi();
      });
    }
    if (btnAiViewEdit) {
      btnAiViewEdit.addEventListener("click", () => {
        if (aiViewAktif === "edit") return;
        aiViewAktif = "edit";
        renderDraftAi();
      });
    }
    if (btnSalinWaAi) {
      btnSalinWaAi.addEventListener("click", () => {
        const teks = formatRingkasanWhatsapp();
        salinTeks(teks, "Roadmap & pembagian tugas disalin untuk WhatsApp.");
      });
    }
    if (btnGenerateAi) {
      btnGenerateAi.addEventListener("click", async () => {
        pesanAiTugas.replaceChildren();
        const deskripsi = (aiPromptInput ? aiPromptInput.value : "").trim();
        const tanggal_mulai = aiStartDate && aiStartDate.value ? aiStartDate.value : "";
        UI.sibuk(btnGenerateAi, true);
        try {
          const res = await api(`/api/projects/${id}/tasks/ai-plan`, {
            method: "POST",
            body: { deskripsi, kedalaman: aiDepthAktif, gaya: aiStyleAktif, tanggal_mulai },
          });
          isiDraftDariDaftar(res.tasks || [], "Saran AI", res.ringkasan_alur || "");
        } catch (err) {
          pesanAiTugas.replaceChildren(alertGalat(err.message));
        } finally {
          UI.sibuk(btnGenerateAi, false);
        }
      });
    }
    if (simpanAiTugas) {
      simpanAiTugas.addEventListener("click", async () => {
        pesanAiTugas.replaceChildren();
        const terpilih = aiDrafts.filter((d) => d.checked);
        if (!terpilih.length) return;
        const payload = [];
        for (let i = 0; i < terpilih.length; i++) {
          const item = terpilih[i];
          const judul = String(item.judul || "").trim();
          const bobot = Number(item.bobot);
          if (!judul) {
            pesanAiTugas.replaceChildren(alertGalat(`Tugas #${i + 1}: Judul wajib diisi.`));
            return;
          }
          if (!Number.isInteger(bobot) || bobot < 1 || bobot > 10) {
            pesanAiTugas.replaceChildren(alertGalat(`Tugas #${i + 1}: Bobot harus bilangan bulat 1–10.`));
            return;
          }
          const mulaiStr = String(item.tanggal_mulai || "").trim();
          const dlStr = String(item.deadline || "").trim();
          if (mulaiStr && dlStr && mulaiStr > dlStr) {
            pesanAiTugas.replaceChildren(alertGalat(`Tugas #${i + 1}: Tanggal mulai tidak boleh melewati deadline.`));
            return;
          }
          const urutanNum = item.urutan_tahap ? Number(item.urutan_tahap) : null;
          if (urutanNum !== null && (!Number.isInteger(urutanNum) || urutanNum < 1 || urutanNum > 15)) {
            pesanAiTugas.replaceChildren(alertGalat(`Tugas #${i + 1}: Urutan tahap harus 1–15.`));
            return;
          }
          const parsedDeps = item.prasyarat_raw !== undefined
            ? parsePrasyaratTeks(item.prasyarat_raw)
            : parsePrasyaratTeks(item.prasyarat_tahap);
          if (parsedDeps === null) {
            pesanAiTugas.replaceChildren(alertGalat(`Tugas #${i + 1}: Format prasyarat tahap tidak valid.`));
            return;
          }
          if (urutanNum && parsedDeps.some((p) => p >= urutanNum)) {
            pesanAiTugas.replaceChildren(alertGalat(`Tugas #${i + 1}: Prasyarat tahap harus merujuk tahap sebelumnya.`));
            return;
          }
          const langkahSubtasks = Array.isArray(item.langkah)
            ? item.langkah
                .map((s, idx) => ({ id: `st-${idx + 1}`, teks: String(s || "").trim().slice(0, 160), selesai: false }))
                .filter((s) => s.teks)
                .slice(0, 20)
            : [];
          payload.push({
            judul,
            deskripsi: String(item.deskripsi || "").trim(),
            pic_id: Number(item.pic_id),
            bobot,
            deadline: dlStr,
            tahap: String(item.tahap || "").trim(),
            urutan_tahap: urutanNum,
            tanggal_mulai: mulaiStr,
            prasyarat_tahap: parsedDeps,
            subtasks: langkahSubtasks,
          });
        }

        UI.sibuk(simpanAiTugas, true);
        try {
          const res = await api(`/api/projects/${id}/tasks/batch`, {
            method: "POST",
            body: { tasks: payload, roadmap_ringkasan: aiStrategyAktif || "" },
          });
          dlgAiTugas.close();
          aturTampilan("roadmap");
          UI.toast(`${res.count || payload.length} tugas berhasil ditambahkan ke Roadmap.`, "success");
          await muatUtama();
        } catch (err) {
          pesanAiTugas.replaceChildren(alertGalat(err.message));
        } finally {
          UI.sibuk(simpanAiTugas, false);
        }
      });
    }
  }

  // ---------- Mulai ----------
  function mulai() {
    // Jembatan untuk komponen Svelte di tugas/: muat ulang data, dialog tugas, dan salin roadmap WA.
    P.muatUtama = muatUtama;
    P.bukaDialogTugas = bukaDialogTugas;
    P.bukaDialogAiTugas = bukaDialogAiTugas;
    P.salinRoadmapWa = (items) =>
      salinTeks(
        formatRingkasanWhatsapp(items, { ringkasanAlur: String(ctx.project.roadmap_ringkasan || "").trim(), modeLive: true }),
        "Roadmap proyek disalin untuk WhatsApp."
      );

    // Pemuatan pertama sudah dilakukan shell; di sini hanya tab dan panel awal yang disiapkan.
    daftarkanPindahTab(aktifkanKonten);
    syncCtx();
    sinkronTabTersedia();
    dibangun = true;
    setTab(tabAwal());
    if (ctx.project.peran_proyek === "ketua" && action === "add-task") bukaDialogTugas(null);
    if (ctx.project.peran_proyek === "ketua" && action === "invite") bukaDialogProyek("tambah");
  }

  mulai();
})();
}
// @kq-page-end
