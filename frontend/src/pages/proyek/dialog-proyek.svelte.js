import { getRuntimeApi } from "../../lib/runtime-api.js";
// Keadaan dialog anggota dan hapus proyek. Dialog-dialog ini dirender di Main.svelte di luar panel tab,
// supaya tetap tampil walau tab lain yang aktif (mis. ?action=invite membuka dialog tambah anggota saat tab Tugas aktif).
import { proyekShell } from "./shell.svelte.js";

// jenis: "tambah" | "keluarkan" | "alih" | "hapus" | null
export const dialogProyek = $state({ jenis: null, anggota: null, preselectId: null });

export function bukaDialog(jenis, { anggota = null, preselectId = null } = {}) {
  dialogProyek.anggota = anggota;
  dialogProyek.preselectId = preselectId;
  dialogProyek.jenis = jenis;
}

export function tutupDialog() {
  dialogProyek.jenis = null;
  dialogProyek.anggota = null;
  dialogProyek.preselectId = null;
}

// Alih ketua butuh minimal satu anggota selain ketua. Tanpa itu hanya muncul pemberitahuan.
export function bukaAlihKetua(preselectId = null) {
  if (!proyekShell.anggota.some((a) => a.peran_proyek !== "ketua")) {
    getRuntimeApi("UI").toast("Tambahkan anggota lain terlebih dahulu sebelum mengalihkan ketua.", "info");
    return;
  }
  bukaDialog("alih", { preselectId });
}
