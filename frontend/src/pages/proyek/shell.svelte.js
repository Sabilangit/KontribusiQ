// Kerangka halaman detail proyek: pemuatan sesi dan data, alamat (id, action, filter), status header,
// dan tab aktif. Dipakai Main.svelte (header, tab bar, panel) dan proyek.js (isi tab, dialog, aksi).
import { api } from "../../lib/app.js";

export const URUTAN_TAB = ["tugas", "anggota", "penilaian", "kontribusi", "aktivitas", "pengaturan"];
export const LABEL_TAB = {
  tugas: "Tugas",
  anggota: "Anggota",
  penilaian: "Penilaian",
  kontribusi: "Kontribusi",
  aktivitas: "Aktivitas",
  pengaturan: "Pengaturan",
};
const ACTION_VALID = ["progress", "logs", "resources", "history", "invite", "add-task"];
const FILTER_VALID = ["belum_dimulai", "sedang_dikerjakan", "selesai", "terlambat"];

// status: "memuat" | "siap" | "galat" | "tanpa-id"
export const proyekShell = $state({
  id: null,
  action: "",
  filterAwal: "semua",
  status: "memuat",
  galat: "",
  user: null,
  project: null,
  anggota: [],
  tugas: [],
  hariIni: new Date().toISOString().slice(0, 10),
  tabAktif: "tugas",
  tabsTersedia: [],
  versi: 0,
  // generasi naik setiap data proyek dimuat ulang; generasiNilai naik setiap penilaian rekan disimpan.
  // Tab laporan (Svelte) memuat ulang saat aktif dan salah satu angkanya berubah.
  generasi: 0,
  generasiNilai: 0,
});

// Tidak perlu reaktif. token membuang hasil pemuatan dari halaman sebelumnya; siap menandai data pertama.
const kendali = { token: 0, siap: null, resolveSiap: null, onTabChange: null };

function bacaAlamat() {
  const params = new URLSearchParams(location.search);
  // Alamat halaman: /proyek/{id}. Parameter ?id= hanya dipertahankan sebagai cadangan untuk tautan lama.
  const cocok = /^\/proyek\/([1-9]\d*)\/?$/.exec(location.pathname);
  const mentah = cocok ? cocok[1] : params.get("id");
  return {
    id: mentah && /^[1-9]\d*$/.test(mentah) ? Number(mentah) : null,
    action: ACTION_VALID.includes(params.get("action")) ? params.get("action") : "",
    filterAwal: FILTER_VALID.includes(params.get("filter")) ? params.get("filter") : "semua",
  };
}

function tabDariHash() {
  const k = location.hash.replace("#", "");
  return URUTAN_TAB.includes(k) ? k : "tugas";
}

function simpanHashTab(kunci) {
  const url = new URL(location.href);
  if (url.hash !== "#" + kunci) {
    url.hash = kunci;
    history.replaceState(history.state, "", url);
  }
}

// Dipanggil Main.svelte saat dibuat. Mengatur ulang keadaan lalu memuat data proyek.
// Galat ditampilkan di halaman, jadi promise ini tidak pernah ditolak.
export function mulaiHalaman() {
  const alamat = bacaAlamat();
  kendali.token += 1;
  kendali.onTabChange = null;
  kendali.siap = new Promise((resolve) => {
    kendali.resolveSiap = resolve;
  });
  Object.assign(proyekShell, {
    id: alamat.id,
    action: alamat.action,
    filterAwal: alamat.filterAwal,
    status: "memuat",
    galat: "",
    user: null,
    project: null,
    anggota: [],
    tugas: [],
    tabAktif: "tugas",
    tabsTersedia: [],
    versi: 0,
  });
  if (!alamat.id) {
    proyekShell.status = "tanpa-id";
    proyekShell.galat = "Proyek tidak ditemukan.";
    return Promise.resolve();
  }
  return muat().catch(() => {});
}

// Tombol "Coba lagi" pada galat pemuatan awal.
export function ulangMuat() {
  return muat().catch(() => {});
}

// Memuat sesi (sekali per halaman) lalu data proyek dan tugasnya. Melempar galat agar pemanggil
// refresh (setelah aksi di tab lain) bisa menampilkan pesannya.
export async function muat() {
  const token = kendali.token;
  if (proyekShell.status === "galat") proyekShell.status = "memuat";
  try {
    let user = proyekShell.user;
    if (!user) {
      try {
        user = await window.Topbar.pasang({ aktif: "proyek" });
      } catch (error) {
        throw new Error("Gagal memuat sesi: " + error.message);
      }
      if (token !== kendali.token) return;
      proyekShell.user = user;
    }
    const [{ project, anggota }, { tugas }] = await Promise.all([
      api("/api/projects/" + proyekShell.id),
      api("/api/projects/" + proyekShell.id + "/tasks"),
    ]);
    if (token !== kendali.token) return;
    proyekShell.project = project;
    proyekShell.anggota = anggota;
    proyekShell.tugas = tugas;
    if (project.hari_ini) proyekShell.hariIni = project.hari_ini;
    proyekShell.status = "siap";
    proyekShell.galat = "";
    proyekShell.generasi += 1;
    document.title = project.nama + " — KontribusiQ";
    window.Topbar.setKonteks(
      project.nama,
      project.peran_proyek === "ketua" ? "Ketua pada proyek ini" : project.peran_proyek === "anggota" ? "Anggota" : "Pemantau"
    );
    kendali.resolveSiap?.();
  } catch (error) {
    if (token === kendali.token && proyekShell.status !== "siap") {
      proyekShell.status = "galat";
      proyekShell.galat = error.message;
    }
    throw error;
  }
}

// Resolve sekali setelah data pertama berhasil dimuat untuk halaman ini.
export function tungguSiap() {
  return kendali.siap;
}

// proyek.js mendaftarkan fungsi yang menggambar isi tab saat pengguna pindah tab.
export function daftarkanPindahTab(fn) {
  kendali.onTabChange = fn;
}

// Tab dari hash URL bila boleh dilihat peran ini, selain itu tab Tugas.
export function tabAwal() {
  const k = tabDariHash();
  return proyekShell.tabsTersedia.includes(k) ? k : "tugas";
}

export function setTab(kunci, { simpanHash = true } = {}) {
  if (!proyekShell.tabsTersedia.includes(kunci)) return;
  proyekShell.tabAktif = kunci;
  if (simpanHash) simpanHashTab(kunci);
  kendali.onTabChange?.(kunci);
}
