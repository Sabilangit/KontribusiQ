// Pemuat komponen malas (chunk terpisah) detail proyek: tab, dialog, detail
// tugas, Kanban, Roadmap. Kegagalan muat (jaringan putus, chunk lama hilang
// sesudah deploy) tidak boleh meninggalkan dialog mati permanen atau skeleton
// abadi: pemanggil menerima callback gagal untuk menampilkan toast/keadaan
// galat dan mereset state buka/jenis, sehingga klik berikutnya mencoba lagi.
// Panggilan bersamaan untuk kunci yang sama digabung jadi satu percobaan
// import, tetapi callback sukses/gagal TIAP pemanggil tetap dijalankan dari
// hasil bersama itu. Pemanggil kedua tidak boleh dibuang: klik ganda dialog
// tugas mengganti sesi (callback pemanggil pertama sengaja tidak menutup
// sesi baru), dan navigasi SPA pergi-balik membuat instance baru yang
// state-nya hanya terisi oleh callback-nya sendiri. Membuang pemanggil
// kedua meninggalkan sesi/instance terakhir tanpa komponen maupun jalur
// gagal (dialog mati/skeleton abadi).
import { getOptionalRuntimeApi } from "../../lib/runtime-api.js";

// kunci -> promise percobaan yang sedang berjalan (modul hasil import).
const berjalan = new Map();

export function muatKomponenMalas(kunci, pemuat, { sukses, gagal }) {
  let percobaan = berjalan.get(kunci);
  if (!percobaan) {
    try {
      percobaan = Promise.resolve(pemuat());
    } catch (error) {
      // Lemparan sinkron pemuat masuk jalur gagal yang sama seperti
      // penolakan import, dan kunci tidak tertinggal terkunci.
      percobaan = Promise.reject(error);
    }
    berjalan.set(kunci, percobaan);
    // Lepas kunci sesudah settle agar klik berikutnya mencoba lagi. Handler
    // ini terpasang sebelum handler pemanggil, jadi saat callback
    // sukses/gagal berjalan kunci sudah bebas untuk percobaan baru.
    const lepas = () => {
      if (berjalan.get(kunci) === percobaan) berjalan.delete(kunci);
    };
    percobaan.then(lepas, lepas);
  }
  return percobaan
    .then((modul) => {
      sukses(modul.default);
      return true;
    })
    .catch(() => {
      gagal();
      return false;
    });
}

export function toastGagalMuat(pesan) {
  const ui = getOptionalRuntimeApi("UI");
  if (ui && typeof ui.toast === "function") ui.toast(pesan, "error");
}
