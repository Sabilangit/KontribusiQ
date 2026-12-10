// Keadaan dan aksi tab Tugas beserta dialognya. Komponen tab memanggil fungsi di sini, dan
// Dialogs.svelte membaca keadaan dialog dari sini.
import { muat, proyekShell } from "./shell.svelte.js";
import { salinTeks } from "./aksi-util.js";
import { formatRingkasanWhatsapp } from "./tugas/roadmap-wa.js";

// sesi naik setiap dialog dibuka, supaya pembukaan ulang selalu mengisi ulang formulir.
export const dialogTugas = $state({ buka: false, sesi: 0, tugas: null });
export const dialogAiTugas = $state({ buka: false, sesi: 0 });

// tugas null berarti tambah tugas baru; objek tugas berarti ubah tugas itu.
export function bukaDialogTugas(tugas = null) {
  dialogTugas.tugas = tugas;
  dialogTugas.sesi += 1;
  dialogTugas.buka = true;
}

export function tutupDialogTugas() {
  dialogTugas.buka = false;
}

export function bukaDialogAiTugas() {
  dialogAiTugas.sesi += 1;
  dialogAiTugas.buka = true;
}

export function tutupDialogAiTugas() {
  dialogAiTugas.buka = false;
}

// Memuat ulang data proyek dan tab. Peran dan status arsip ikut diperiksa ulang oleh shell.
export function muatUtama() {
  return muat();
}

// Salin roadmap live (tampilan Roadmap di tab Tugas) untuk WhatsApp.
export function salinRoadmapWa(items) {
  const project = proyekShell.project;
  salinTeks(
    formatRingkasanWhatsapp(items, {
      project,
      anggota: proyekShell.anggota,
      user: proyekShell.user,
      hariIni: proyekShell.hariIni,
      ringkasanAlur: String(project.roadmap_ringkasan || "").trim(),
      modeLive: true,
    }),
    "Roadmap proyek disalin untuk WhatsApp."
  );
}
