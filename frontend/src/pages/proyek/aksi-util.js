import { getRuntimeApi } from "../../lib/runtime-api.js";
// Bantuan bersama halaman detail proyek, dipakai komponen Svelte di folder ini.
import { muat } from "./shell.svelte.js";

export async function salinTeks(teks, pesanSukses) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(teks);
    } else {
      const tmp = document.createElement("textarea");
      tmp.value = teks;
      tmp.setAttribute("readonly", "");
      tmp.className = "sr-only";
      document.body.append(tmp);
      tmp.select();
      document.execCommand("copy");
      tmp.remove();
    }
    getRuntimeApi("UI").toast(pesanSukses, "success");
  } catch {
    getRuntimeApi("UI").toast("Gagal menyalin ke clipboard.", "error");
  }
}

// Cache dashboard di sessionStorage ikut dihapus setiap kali status proyek atau keanggotaannya berubah.
export function hapusCacheDashboard() {
  try {
    sessionStorage.removeItem("kontribusiq-dashboard-cache");
  } catch {
    // Abaikan bila sessionStorage tidak tersedia.
  }
}

// Memuat ulang data proyek dan daftar tab (shell menyesuaikan tab menurut peran dan arsip).
export function muatUlangProyek() {
  return muat();
}
