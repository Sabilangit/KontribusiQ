// State dan aksi halaman Tugas Individu. Dipakai bersama oleh Main.svelte dan Dialogs.svelte,
// yang dirender sebagai saudara di App.svelte sehingga tidak bisa berbagi context.
// resetIndividu() dipanggil saat Main.svelte dibuat, supaya tidak ada sisa data dari halaman sebelumnya.
import { SvelteSet } from "svelte/reactivity";
import { api } from "../../lib/app.js";
import { getRuntimeApi } from "../../lib/runtime-api.js";
import {
  LABEL_STATUS,
  PETA_GALAT,
  bangunPayload,
  hitungErrorForm,
  tgl,
} from "./individu-utils.js";

const formKosong = () => ({
  judul: "",
  mata_kuliah: "",
  deadline_tanggal: "",
  deadline_waktu: "",
  prioritas: "sedang",
  status: "belum_dikerjakan",
  pengulangan: "tidak",
  deskripsi: "",
  tautan_url: "",
});

export const ind = $state({
  loading: true,
  loaded: false,
  loadError: "",
  tasks: [],
  summary: null,
  hariIni: null,
  courses: [],
  busy: {},
  dialogOpen: false,
  editId: null,
  form: formKosong(),
  subtasks: [],
  errors: {},
  formMessage: "",
  submitStamp: 0,
  saving: false,
  aiBusy: false,
});

export function resetIndividu() {
  Object.assign(ind, {
    loading: true,
    loaded: false,
    loadError: "",
    tasks: [],
    summary: null,
    hariIni: null,
    courses: [],
    busy: {},
    dialogOpen: false,
    editId: null,
    subtasks: [],
    errors: {},
    formMessage: "",
    submitStamp: 0,
    saving: false,
    aiBusy: false,
  });
  // Objek form dipertahankan identitasnya agar Dialogs.svelte bisa mengikat field-nya langsung.
  Object.assign(ind.form, formKosong());
}

export async function muat() {
  ind.loading = true;
  ind.loadError = "";
  try {
    const data = await api("/api/individual-tasks");
    ind.tasks = Array.isArray(data.tugas) ? data.tugas : [];
    ind.summary = data.ringkasan || null;
    if (data.hari_ini && !ind.hariIni) ind.hariIni = data.hari_ini;
    ind.loaded = true;
  } catch (e) {
    ind.loadError = "Tugas individu gagal dimuat: " + e.message;
  } finally {
    ind.loading = false;
  }
}

export async function muatSaranMataKuliah() {
  try {
    const { courses } = await api("/api/projects/courses");
    if (Array.isArray(courses)) ind.courses = courses;
  } catch {
    // Input mata kuliah tetap bisa diisi bebas bila daftar saran gagal dimuat.
  }
}

export async function ubahStatusTugas(tugas, statusBaru) {
  if (tugas.status === statusBaru) return;
  const kunci = `status-${tugas.id}`;
  ind.busy[kunci] = true;
  try {
    const res = await api(`/api/individual-tasks/${tugas.id}`, {
      method: "PATCH",
      body: { status: statusBaru },
    });
    if (statusBaru === "selesai") {
      const pesanNext = res && res.tugas_berikutnya
        ? ` Jadwal berikutnya otomatis dibuat untuk ${tgl(res.tugas_berikutnya.deadline_tanggal)}.`
        : "";
      const teks = `Tugas "${tugas.judul}" ditandai selesai.${pesanNext}`;
      const ui = getRuntimeApi("UI");
      if (typeof ui.selebrasi === "function") ui.selebrasi(teks);
      else ui.toast(teks, "success");
    } else {
      const label = (LABEL_STATUS[statusBaru] && LABEL_STATUS[statusBaru].label) || statusBaru;
      getRuntimeApi("UI").toast(`Status "${tugas.judul}" diubah ke ${label}.`, "info");
    }
    await muat();
  } catch (e) {
    getRuntimeApi("UI").toast(e.message || "Gagal memperbarui status tugas.", "error");
  } finally {
    delete ind.busy[kunci];
  }
}

export function toggleSelesai(tugas) {
  return ubahStatusTugas(tugas, tugas.status !== "selesai" ? "selesai" : "belum_dikerjakan");
}

export async function hapusTugas(tugas) {
  const setuju = await getRuntimeApi("UI").konfirmasi({
    judul: "Hapus tugas individu?",
    pesan: `Tugas "${tugas.judul}" akan dihapus dari daftar pribadimu.`,
    catatan: "Tindakan ini permanen dan tidak dapat dibatalkan.",
    labelYa: "Hapus tugas",
    labelBatal: "Batal",
    bahaya: true,
  });
  if (!setuju) return;
  const kunci = `hapus-${tugas.id}`;
  ind.busy[kunci] = true;
  try {
    await api(`/api/individual-tasks/${tugas.id}`, { method: "DELETE" });
    getRuntimeApi("UI").toast(`Tugas "${tugas.judul}" dihapus.`, "success");
    await muat();
  } catch (e) {
    getRuntimeApi("UI").toast(e.message || "Gagal menghapus tugas.", "error");
  } finally {
    delete ind.busy[kunci];
  }
}

// Mencentang langkah sub-tugas dari tabel. Bila gagal, kotak centang dikembalikan ke kondisi semula.
export async function toggleSubtugasInline(tugas, subId, selesaiBaru, checkbox) {
  const kunci = `sub-${tugas.id}-${subId}`;
  const salinan = (tugas.subtugas || []).map((s) =>
    s.id === subId ? { ...s, selesai: selesaiBaru } : s
  );
  ind.busy[kunci] = true;
  try {
    await api(`/api/individual-tasks/${tugas.id}`, {
      method: "PATCH",
      body: { subtugas: salinan },
    });
    await muat();
  } catch (e) {
    if (checkbox) checkbox.checked = !selesaiBaru;
    getRuntimeApi("UI").toast(e.message || "Gagal memperbarui sub-tugas.", "error");
  } finally {
    delete ind.busy[kunci];
  }
}

// Menambah langkah sub-tugas. Mengembalikan true bila berhasil ditambahkan.
export function tambahSubtugas(teksMentah) {
  const teks = String(teksMentah || "").trim();
  if (!teks) return false;
  if (ind.subtasks.length >= 20) {
    getRuntimeApi("UI").toast("Maksimal 20 langkah sub-tugas.", "warning");
    return false;
  }
  ind.subtasks.push({ id: `s_${Date.now()}_${ind.subtasks.length + 1}`, teks, selesai: false });
  return true;
}

export function hapusSubtugas(index) {
  ind.subtasks.splice(index, 1);
}

export function bukaDialogTambah() {
  Object.assign(ind.form, formKosong());
  ind.editId = null;
  ind.subtasks = [];
  ind.errors = {};
  ind.formMessage = "";
  ind.dialogOpen = true;
}

export function bukaDialogEdit(t) {
  Object.assign(ind.form, {
    judul: t.judul || "",
    mata_kuliah: t.mata_kuliah || "",
    deadline_tanggal: t.deadline_tanggal || "",
    deadline_waktu: t.deadline_waktu || "",
    prioritas: t.prioritas || "sedang",
    status: t.status || "belum_dikerjakan",
    pengulangan: t.pengulangan || "tidak",
    deskripsi: t.deskripsi || "",
    tautan_url: t.tautan_url || "",
  });
  ind.editId = t.id;
  ind.subtasks = Array.isArray(t.subtugas) ? t.subtugas.map((s) => ({ ...s })) : [];
  ind.errors = {};
  ind.formMessage = "";
  ind.dialogOpen = true;
}

export function tutupDialog() {
  Object.assign(ind.form, formKosong());
  ind.editId = null;
  ind.subtasks = [];
  ind.errors = {};
  ind.formMessage = "";
  ind.dialogOpen = false;
}

export function clearError(kolom) {
  if (!kolom || !(kolom in ind.errors)) return;
  const sisa = { ...ind.errors };
  delete sisa[kolom];
  ind.errors = sisa;
}

// Menyimpan tugas baru atau perubahan. Mengembalikan { field } bila perlu memindahkan fokus ke kolom tertentu.
export async function simpanForm(teksSubtugasBaru = "") {
  const f = ind.form;
  f.tautan_url = getRuntimeApi("UI").normalisasiTautan(f.tautan_url);
  ind.formMessage = "";

  const galat = hitungErrorForm(f);
  ind.errors = galat;
  if (Object.keys(galat).length) {
    ind.submitStamp += 1;
    return { field: Object.keys(galat)[0] };
  }

  tambahSubtugas(teksSubtugasBaru);
  const payload = bangunPayload(f, ind.subtasks);
  const isEdit = ind.editId !== null;
  const url = isEdit ? `/api/individual-tasks/${ind.editId}` : "/api/individual-tasks";
  const method = isEdit ? "PATCH" : "POST";

  ind.saving = true;
  try {
    const res = await api(url, { method, body: payload });
    tutupDialog();
    const pesanNext = res && res.tugas_berikutnya
      ? ` Jadwal berikutnya otomatis dibuat untuk ${tgl(res.tugas_berikutnya.deadline_tanggal)}.`
      : "";
    getRuntimeApi("UI").toast(
      (isEdit ? "Tugas individu berhasil diperbarui." : "Tugas individu berhasil ditambahkan.") + pesanNext,
      "success"
    );
    await muat();
    return {};
  } catch (err) {
    const msg = err.message || "Gagal menyimpan tugas individu.";
    const kolom = PETA_GALAT[msg];
    if (kolom) {
      ind.errors = { [kolom]: msg };
      ind.submitStamp += 1;
      return { field: kolom };
    }
    ind.formMessage = msg;
    ind.submitStamp += 1;
    return {};
  } finally {
    ind.saving = false;
  }
}

// Meminta saran langkah sub-tugas dari AI berdasarkan judul, mata kuliah, dan deskripsi.
export async function buatSubtugasAi() {
  ind.formMessage = "";
  const f = ind.form;
  const judul = String(f.judul || "").trim();
  const mataKuliah = String(f.mata_kuliah || "").trim();
  const deskripsi = String(f.deskripsi || "").trim();

  if (judul.length < 3) {
    ind.formMessage = "Isi judul tugas minimal 3 karakter terlebih dahulu agar AI bisa membuat checklist.";
    return { field: "judul" };
  }
  if (ind.subtasks.length >= 20) {
    getRuntimeApi("UI").toast("Checklist sub-tugas sudah mencapai batas maksimal 20 langkah.", "warning");
    return {};
  }

  ind.aiBusy = true;
  try {
    const data = await api("/api/individual-tasks/ai-subtasks", {
      method: "POST",
      body: {
        judul,
        mata_kuliah: mataKuliah,
        deskripsi: deskripsi.slice(0, 600),
        existing_subtugas: ind.subtasks.map((s) => s.teks),
      },
    });
    const hasil = Array.isArray(data && data.subtugas) ? data.subtugas : [];
    const existingLower = new SvelteSet(ind.subtasks.map((s) => s.teks.trim().toLowerCase()));
    let ditambahkan = 0;
    const nowStamp = Date.now();
    for (const teksRaw of hasil) {
      if (ind.subtasks.length >= 20) break;
      const teks = String(teksRaw || "").trim().slice(0, 150);
      if (!teks || existingLower.has(teks.toLowerCase())) continue;
      existingLower.add(teks.toLowerCase());
      ind.subtasks.push({ id: `s_ai_${nowStamp}_${ind.subtasks.length + 1}`, teks, selesai: false });
      ditambahkan++;
    }
    if (ditambahkan > 0) {
      getRuntimeApi("UI").toast(`${ditambahkan} langkah sub-tugas ditambahkan.`, "success");
    } else {
      getRuntimeApi("UI").toast("Seluruh saran langkah sudah ada di daftar.", "info");
    }
  } catch (err) {
    ind.formMessage = err.message;
  } finally {
    ind.aiBusy = false;
  }
  return {};
}
