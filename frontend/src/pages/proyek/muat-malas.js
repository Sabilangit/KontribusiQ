// Pemuat komponen malas (chunk terpisah) detail proyek: tab, dialog, detail
// tugas, Kanban, Roadmap. Kegagalan muat (jaringan putus, chunk lama hilang
// sesudah deploy) tidak boleh meninggalkan dialog mati permanen atau skeleton
// abadi: pemanggil menerima callback gagal untuk menampilkan toast/keadaan
// galat dan mereset state buka/jenis, sehingga klik berikutnya mencoba lagi.
// Panggilan bersamaan untuk kunci yang sama digabung jadi satu percobaan.
import { getOptionalRuntimeApi } from "../../lib/runtime-api.js";

const berjalan = new Set();

export function muatKomponenMalas(kunci, pemuat, { sukses, gagal }) {
  if (berjalan.has(kunci)) return Promise.resolve(false);
  berjalan.add(kunci);
  return pemuat()
    .then((modul) => {
      sukses(modul.default);
      return true;
    })
    .catch(() => {
      gagal();
      return false;
    })
    .finally(() => {
      berjalan.delete(kunci);
    });
}

export function toastGagalMuat(pesan) {
  const ui = getOptionalRuntimeApi("UI");
  if (ui && typeof ui.toast === "function") ui.toast(pesan, "error");
}
