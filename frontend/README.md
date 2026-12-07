# KontribusiQ frontend

Vite + Svelte 5. Halaman SPA tampil di address bar tanpa `.html` (`/dashboard`, `/proyek?id=3`). Bentuk lama (`/dashboard.html`) tetap bisa dibuka dan diubah ke bentuk bersih saat dimuat. Halaman non-SPA tetap memakai `.html`.

```
<halaman>.html                     kepala halaman (judul, meta, link CSS) + titik masuk modul
src/app/                           SPA: App.svelte (kerangka bersama), routes.js (tabel rute), router.js, scope.js, main.js
src/pages/<halaman>/Main.svelte    isi <main> halaman SPA
src/pages/<halaman>/Dialogs.svelte dialog halaman SPA (opsional; dipakai di luar <main>)
src/pages/<halaman>/*.js           logika halaman (kode imperatif lama, dibungkus fungsi jalankan())
src/pages/<halaman>/Page.svelte    halaman non-SPA (index, demo, masuk, daftar, ..., admin, mata-kuliah, hak-akses)
src/lib/*.js                       modul bersama (ui, app, topbar, komponen, tour, auth)
src/components/                    AppShell.svelte (kerangka halaman non-SPA), Empty.svelte
static/                            disalin apa adanya ke dist/ (css/, ikon, manifest, sw.js, robots, sitemap, audio, video)
scripts/prerender.mjs              pasca-build: render markup Svelte ke dist/*.html, isi daftar precache service worker
```

Perintah (dari root repo): `npm run build`, `npm run lint:frontend`, `npm run dev:frontend`.

## Router (SPA)

Halaman aplikasi (`dashboard`, `proyek-saya`, `proyek`, `tugas-individu`, `tugas-saya`, `notifikasi`, `laporan`,
`profil`, `panduan`, `daftar-proyek`) berjalan sebagai satu aplikasi: klik tautan ke halaman lain tidak memuat ulang
seluruh dokumen. Tiap file `<halaman>.html` tetap ada, jadi buka langsung/refresh tetap bekerja dan HTML awalnya
diprarender.

Cara kerja satu perpindahan (`src/app/router.js`):
1. Muat komponen dan modul logika halaman tujuan, dan CSS-nya (link lama yang sama di awal daftar dipertahankan, sisanya diganti agar urutan cascade sama dengan muat langsung).
2. `scope.js` membersihkan sisa halaman lama: listener di `window`/`document` dilepas dan respons `fetch` yang datang terlambat dibuang (kode lama menulis ke DOM lewat id yang sama di tiap halaman).
3. `Topbar.lepas()` dan `Tour.lepas()` membongkar shell/tur lama, lalu kerangka `App.svelte` dipasang ulang dengan isi halaman baru.
4. Logika halaman baru dijalankan berurutan.

Tidak masuk SPA (dimuat penuh): `admin.html`, `mata-kuliah.html`, `hak-akses.html`, karena server memeriksa sesi saat
melayani file itu, serta halaman publik (`index`, `demo`, `masuk`, `daftar`, `lupa-password`, `reset-password`, `404`, `offline`).
Tautan ke halaman-halaman itu tetap navigasi biasa. Halaman yang memindahkan pengguna lewat `location.href` (mis. pengalihan karena role) juga memuat penuh.

Alamat bersih dilayani dari file `.html`-nya: Express (daftar eksplisit `SPA_CLEAN_PAGES` di `backend/server.js`, dicek tes terhadap `routes.js`), Vite dev (plugin di `vite.config.js`), Vercel (`rewrites`), Netlify (`[[redirects]]`). Halaman publik non-SPA juga ikut: masuk, daftar, lupa-password, reset-password, demo, lewat daftar eksplisit `PUBLIC_CLEAN_PAGES` di `backend/server.js`. Daftar ini harus ikut diubah saat rute SPA ditambah. Halaman admin yang dijaga sesi sengaja tidak masuk daftar.

Menambah halaman SPA: buat `<halaman>.html` (salin kepala halaman SPA yang ada, termasuk atribut `data-kq-css`), `src/pages/<halaman>/Main.svelte`
(+ `Dialogs.svelte`), logika dengan pola `export default async function jalankan()`, lalu daftarkan di `src/app/routes.js`.

## Status migrasi

Markup sudah Svelte dan diprarender. Logika halaman masih kode imperatif lama (DOM langsung) dan helper bersama masih global
(`UI`, `K`, `Topbar`, `api`, `el`, ...; lihat `eslint.config.js`). CSS disajikan tanpa diubah dari `static/css`.

Tahap berikutnya (per halaman): tulis ulang logika menjadi komponen reaktif, hapus global lama, bundel CSS.
