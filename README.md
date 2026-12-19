<a id="top"></a>

<div align="center">

<img src="docs/images/readme-banner.svg" alt="KontribusiQ — Ruang Kerja Proyek Kelompok Berbasis Bukti dan Skor 40/20/40" width="100%" />

<br /><br />

[![Live Demo](https://img.shields.io/badge/Live%20Demo-kontribusiq.web.id-1F5EFF?style=for-the-badge)](https://kontribusiq.web.id)
![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A522-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-0F172A?style=for-the-badge&logo=express&logoColor=white)
![Svelte](https://img.shields.io/badge/Svelte-5%20%2B%20Vite%207-FF3E00?style=for-the-badge&logo=svelte&logoColor=white)
![Cloud Firestore](https://img.shields.io/badge/Cloud%20Firestore-Firebase-FFCA28?style=for-the-badge&logo=firebase&logoColor=0c1526)

<p>
  <a href="https://kontribusiq.web.id"><strong>Live Demo</strong></a>
  &nbsp;·&nbsp;
  <a href="https://kontribusiq.web.id/demo"><strong>Simulasi Tanpa Login (/demo)</strong></a>
  &nbsp;·&nbsp;
  <a href="#arsitektur--tech-stack"><strong>Arsitektur</strong></a>
  &nbsp;·&nbsp;
  <a href="#instalasi--menjalankan-secara-lokal"><strong>Instalasi Lokal</strong></a>
</p>

**Platform manajemen proyek kelompok mahasiswa berbasis bukti (*evidence-based contribution tracking*), penilaian rekan anonim, dan rekomendasi skor otomatis 40 / 20 / 40.**

<sub>Ruang Tugas Berbobot &nbsp;|&nbsp; Bukti Progres Privat (`authenticated`) &nbsp;|&nbsp; Peer Rating Anonim &nbsp;|&nbsp; Ekspor PDF & Excel Ter-sanitasi</sub>

</div>

> [!TIP]
> **Pengunjung pameran & dosen penguji:** langsung uji alur kerja KontribusiQ tanpa mendaftar akun melalui simulasi interaktif di **[kontribusiq.web.id/demo](https://kontribusiq.web.id/demo)**.

---

## Visual Utama & Demo Interaktif

![Tampilan Dashboard Utama KontribusiQ](docs/images/hero-preview.png)

<p align="center">
  <strong>Alur Kerja 3 Tahap:</strong>
  <code>1. Ruang Tugas Berbobot</code> → <code>2. Tambah Tugas ke PIC</code> → <code>3. Skor 40/20/40 Terhitung Real-Time</code>
</p>

<p align="center">
  <img src="docs/images/demo-flow.gif" alt="Demo alur kerja 3 tahap KontribusiQ" width="100%" /><br />
  <sub>Tautan cadangan video resolusi penuh: <a href="docs/images/demo-flow.mp4">docs/images/demo-flow.mp4</a></sub>
</p>

---

## Sebelum vs Sesudah KontribusiQ

| Aspek Kerja Kelompok | Sebelum (Alur Konvensional) | Sesudah (Dengan KontribusiQ) |
| :--- | :--- | :--- |
| **Distribusi & Bukti Kerja** | Tugas dicatat di chat, hasil digabung di akhir sehingga kontribusi nyata dan *free-rider* sulit dibedakan. | Setiap tugas memiliki **bobot `1–10`**, **PIC aktif**, *checklist subtask*, serta riwayat progres `0–100%` berbukti gambar/PDF privat. |
| **Transparansi Progres** | Laporan lisan tanpa jejak waktu yang jelas; ketua dan dosen kesulitan memantau hambatan lebih awal. | Progres tercatat kronologis di **Tabel**, papan **Kanban drag-and-drop**, dan **Roadmap**, disertai penanda tenggat waktu. |
| **Evaluasi Rekan (*Peer Rating*)** | Penilaian dilakukan manual lewat formulir terpisah, rentan bias atau identitas penilai mudah ditebak. | Rubrik anonim **3 aspek (`1–5`)** langsung di dalam proyek dengan *anonymity guard* (`MIN_PENILAI = 2`) dan deteksi selisih ekstrem. |
| **Rekap Nilai Dosen** | Dosen memeriksa berkas dan formulir satu per satu secara subjektif tanpa ringkasan terpadu. | Rekomendasi skor **40 / 20 / 40** terhitung otomatis per mahasiswa dan dapat diekspor ke **PDF** & **Excel** ter-sanitasi. |

---

## Skema Skor Rekomendasi 40 / 20 / 40

Setiap anggota memperoleh rekomendasi skor kontribusi objektif (`0–100`) yang dihitung otomatis di [`lib/skor.js`](lib/skor.js):

```mermaid
pie showData
    title Komposisi Bobot Skor Kontribusi
    "Tugas Berbobot (bobot 1-10 x progres)" : 40
    "Ketepatan Waktu (sebelum deadline)" : 20
    "Penilaian Rekan Anonim (rubrik 1-5)" : 40
```

### Rumus Perhitungan

1. **Penyelesaian Tugas Berbobot ($40\%$)** — rata-rata tertimbang seluruh tugas dengan `pic_id` anggota ($b_i \in [1, 10]$, $p_i \in [0, 100]$):

$$S_{\text{tugas}} = \frac{\sum_{i} \left(b_i \times p_i\right)}{\sum_{i} b_i}$$

2. **Ketepatan Waktu ($20\%$)** — rasio tugas ber-deadline yang diselesaikan pada atau sebelum tanggal tenggat (zona waktu `APP_TIMEZONE`):

$$S_{\text{waktu}} = \frac{n_{\text{tepat}}}{n_{\text{tepat}} + n_{\text{terlambat}}} \times 100$$

3. **Penilaian Rekan Anonim ($40\%$)** — rata-rata rubrik 3 aspek (`kualitas`, `komunikasi`, `tanggung_jawab`, skala `1–5`) dikonversi ke skala `100`:

$$S_{\text{penilaian}} = \frac{\bar{r}}{5} \times 100$$

4. **Skor Total & Renormalisasi Otomatis** — dihitung dari himpunan komponen $K$ yang sudah tersedia dengan bobot $w_{\text{tugas}} = 0{,}40$, $w_{\text{waktu}} = 0{,}20$, dan $w_{\text{penilaian}} = 0{,}40$:

$$S_{\text{total}} = \frac{\sum_{k \in K} w_k \cdot S_k}{\sum_{k \in K} w_k}$$

### Aturan Keadilan & Anonimitas (`lib/skor.js`)

- **Guard Anonimitas (`MIN_PENILAI = 2` & `MIN_PENILAI_LAIN_KETUA = 2`):** skor penilaian rekan tidak ditampilkan sampai jumlah penilai memenuhi batas minimum; bagi penilai aktif atau ketua, minimal harus ada `2` penilai lain agar skor individu penilai tidak dapat ditebak.
- **Renormalisasi Otomatis:** jika salah satu komponen belum tersedia (misalnya *peer rating* masih tersembunyi atau belum ada tugas ber-deadline), bobot otomatis dinormalisasi ke komponen yang ada.
- **Deteksi Selisih Ekstrem (`SELISIH_TANDAI = 3`):** rentang skor rekan $\ge 3$ poin otomatis ditandai `perlu_diperiksa` untuk membantu tinjauan dosen.
- **Pendukung Keputusan:** skor bersifat **rekomendasi objektif**, sedangkan keputusan nilai akhir tetap sepenuhnya berada di tangan dosen pengampu.

---

## Fitur Utama per Peran

### Mahasiswa & Ketua Proyek
- **Manajemen Proyek & Keanggotaan:** buat, edit, arsipkan, atau hapus proyek; tautkan ke mata kuliah aktif; gabung via **kode undangan**; keluar proyek mandiri; serta **alih ketua atomik**.
- **Pembagian Tugas & Multi-Tampilan:** tugas berbobot (`1–10`), checklist *subtask*, diskusi komentar dengan `@mention`, tampilan **Tabel**, papan **Kanban drag-and-drop**, dan **Roadmap** antartahap.
- **AI Task Planner (Gemini):** menghasilkan rancangan `5–15` tugas terstruktur dari deskripsi proyek, tingkat kedalaman, dan gaya pengerjaan (`tahap` atau `modul`), dilengkapi template lokal sebagai *fallback*.
- **Pelaporan Progres & Bukti Privat:** unggah pembaruan persentase (`0–100%`), catatan, tautan `http(s)`, serta lampiran gambar (PNG/JPG/WEBP maks. 2 MB) atau PDF (maks. 5 MB) yang divalidasi *magic bytes* dan disimpan privat.
- **Penilaian Rekan & Privasi Skor:** rubrik 3 aspek anonim; anggota hanya melihat skor pribadinya sendiri, sedangkan ketua dapat memantau ringkasan tim.
- **Tugas Individu:** pengelola tugas kuliah pribadi dengan prioritas, *subtask* (opsional dibantu AI), papan Kanban, jadwal berulang, dan ekspor kalender `.ics`.

### Dosen Pengampu
- **Monitoring Terisolasi per Mata Kuliah:** dosen hanya melihat proyek dan mahasiswa pada mata kuliah yang diampunya (`course_id` diverifikasi di backend).
- **Tinjauan & Ekspor Laporan:** catatan tinjauan dosen, deteksi kelompok *perlu perhatian*, pratinjau rekap mata kuliah, serta unduhan **PDF (`PDFKit`)** dan **Excel (`ExcelJS`)** ter-sanitasi dari *formula injection*.

### Admin, Autentikasi & Infrastruktur Pendukung
- **Autentikasi & Sesi:** registrasi, login konstan-waktu, **Login dengan Google (OAuth 2.0/OIDC dengan PKCE S256)**, verifikasi email, lupa/reset password, sesi persisten Firestore (`HttpOnly`, `SameSite=Lax`, `session_version`), serta avatar profil privat.
- **Panel Admin Terlindungi:** manajemen pengguna & pembuatan akun dosen, CRUD mata kuliah, pemetaan proyek, paginasi *cursor*, alih ketua transaksional, dan **audit log** aktivitas sistem.
- **Notifikasi & Pengingat Harian:** pusat notifikasi persisten dengan status baca, lonceng *topbar*, *deep-link* `?task=`, pencarian global (`Ctrl+K`), dan pengingat email harian otomatis pukul `06:00 APP_TIMEZONE`.
- **Mode Demo & Sandbox UT:** simulasi interaktif tanpa login di `/demo` serta sandbox Usability Testing 4 peran terisolasi (`/api/ut-sandbox`) dengan *auto-reset* saat logout.

<details>
<summary><strong>Deep-Dive: Keamanan Berlapis (Defense in Depth)</strong></summary>

1. **Zero Direct Firestore Access:** [`firestore.rules`](firestore.rules) memblokir seluruh `read`/`write` langsung dari klien (`allow read, write: if false;`); semua operasi data wajib melewati gatekeeper Express + Firebase Admin SDK.
2. **Sesi Persisten & Pencabutan Instan:** cookie sesi bertanda tangan `HttpOnly` + `SameSite=Lax` disimpan di koleksi `_sessions` Firestore dan diverifikasi terhadap `session_version` pengguna untuk invalidasi sesi seketika.
3. **CSRF Guard & Origin Check:** permintaan mutasi lintas-origin diblokir kecuali berasal dari origin yang diizinkan (`APP_BASE_URL` / `ALLOWED_ORIGINS`).
4. **Validasi Berkas Magic Bytes & Storage Privat:** unggahan bukti progres dan avatar diperiksa *magic bytes*-nya (bukan sekadar ekstensi/MIME header) sebelum dikirim ke Cloudinary mode `authenticated`.
5. **Google OAuth 2.0 PKCE S256 + JWKS:** alur otorisasi *server-side* menggunakan *code challenge* `S256` dan verifikasi `id_token` melalui JWKS resmi Google menggunakan `jose`.
6. **Excel Formula Sanitizer:** seluruh sel teks pada ekspor `.xlsx` disanitasi agar karakter awal `=`, `+`, `-`, `@`, tab, atau CR tidak memicu *formula injection*.
7. **IPv6 `/64` Rate Limiter:** pembatasan laju permintaan menormalisasi subnet IPv6 `/64` dan tersimpan persisten di Firestore (`_rate_limits`) maupun *memory store* untuk CI lokal.

</details>

<details>
<summary><strong>Deep-Dive: Alur Data End-to-End Unggah & Unduh Bukti Progres</strong></summary>

```mermaid
sequenceDiagram
    autonumber
    actor M as Mahasiswa (Svelte 5 SPA)
    participant API as Express 5 API (routes/progress.js)
    participant CL as Cloudinary (authenticated)
    participant FS as Cloud Firestore

    M->>API: POST /api/tasks/:id/progress (file + persen + catatan)
    API->>API: Cek sesi, CSRF, keanggotaan proyek & magic bytes file
    API->>CL: Upload stream privat (type: authenticated)
    CL-->>API: public_id & metadata terverifikasi
    API->>FS: Transaksi: simpan progress_logs + denormalisasi ke tasks (persen, completed_at)
    FS-->>API: Commit sukses
    API-->>M: 201 Created + status tugas terbaru

    Note over M,CL: Saat bukti dibuka di panel detail tugas
    M->>API: GET /api/progress/:id/file (cookie sesi)
    API->>API: Verifikasi hak akses anggota proyek / dosen pengampu
    API->>CL: Generate signed URL berdurasi 60 detik
    API-->>M: Proxy stream file privat tanpa mengekspos URL permanen
```

</details>

---

## Showcase Preview

| Manajemen Tugas (Kanban) | Statistik Kontribusi 40/20/40 |
| :---: | :---: |
| ![Papan Kanban manajemen tugas proyek](docs/images/task-management.png) | ![Grafik dan tabel skor kontribusi 40/20/40](docs/images/contribution-stats.png) |
| Papan **Kanban** per status pengerjaan lengkap dengan bobot `1–10`, PIC, dan tenggat waktu. | Rekap skor **40/20/40** untuk dosen & ketua guna mendeteksi ketimpangan kontribusi sejak dini. |

| Detail Progres, Bukti & Diskusi | Tampilan Mobile Responsif |
| :---: | :---: |
| ![Panel detail progres tugas dan bukti screenshot](docs/images/activity-detail.png) | ![Komposit tampilan mobile 390x844](docs/images/mobile-responsive.png) |
| Panel detail tugas memuat *checklist subtask*, riwayat progres, diskusi `@mention`, dan bukti privat. | Antarmuka adaptif (`390×844`) untuk dashboard, daftar tugas, dan skor kontribusi di ponsel. |

---

## Arsitektur & Tech Stack

| Lapisan | Teknologi | Kegunaan |
| :--- | :--- | :--- |
| **Runtime & Backend** | Node.js `>=22`, Express `5` (`express-session`, `multer`) | REST API, *server-side gatekeeper*, penyaji build frontend, dan penjadwal pengingat harian. |
| **Frontend** | Svelte `5`, Vite `7`, Full SPA + Prerendering | Antarmuka responsif berbasis komponen, *clean URL* tanpa *reload*, *lazy loading*, dan dukungan PWA. |
| **Database & Sesi** | Cloud Firestore (`firebase-admin` `^14.5.1`) | Penyimpanan data aplikasi, transaksi atomik (`_meta/counter_*`, `_unique_*`), sesi (`_sessions`), dan *rate limit* (`_rate_limits`). |
| **Storage File Privat** | Cloudinary (`authenticated` + proxy backend) | Penyimpanan bukti gambar/PDF dan avatar profil tanpa mengekspos URL publik langsung. |
| **AI & Dokumen** | Gemini (`@google/genai`), `pdfkit`, `exceljs` | Perencanaan tugas otomatis dan ekspor laporan `.pdf` / `.xlsx` ter-sanitasi. |
| **Auth & Email** | `bcryptjs`, `jose` (OAuth 2.0/OIDC), `nodemailer` | Hashing password, verifikasi `id_token` Google via JWKS, serta email verifikasi/reset/pengingat. |
| **Pengujian & CI/CD** | `node --test`, Firestore Emulator, GitHub Actions, Nginx + PM2 | Pemeriksaan sintaks, cek statis, unit/integrasi test, dan deploy atomik dengan *rollback* 3 rilis. |

```mermaid
flowchart LR
    U["Browser / PWA<br/>(Svelte 5 + Vite SPA)"] -->|"HTTPS · Nginx → PM2"| S["Express 5 Server<br/>(server.js)"]
    S -->|"Session · CSRF · Rate Limit"| R["API Routes (routes/*)<br/>& Core Logic (lib/*)"]
    R -->|"Firebase Admin SDK<br/>(rules deny client)"| F["Cloud Firestore<br/>(Data, Sesi, Audit Log)"]
    R -->|"Upload & Stream Proxy<br/>(signed URL 60s)"| C["Cloudinary<br/>(Mode authenticated)"]
    R -->|"Task Planning"| G["Gemini API<br/>(+ Fallback Lokal)"]
    R -->|"OAuth 2.0 / JWKS"| O["Google Identity"]
    R -->|"SMTP / HTTP API"| M["Email Notifikasi"]
```

<details>
<summary><strong>Struktur Direktori Proyek</strong></summary>

```text
KontribusiQ/
├── server.js                    # Entry point Express: middleware, clean URL, guard, API & static dist
├── lib/                         # Modul inti: store Firestore, skor 40/20/40, security, OAuth, AI, storage
├── routes/                      # 16 router REST API (auth, projects, tasks, progress, ratings, laporan, dll.)
├── frontend/                    # Workspace Vite 7 + Svelte 5
│   ├── src/
│   │   ├── app/                 # Shell SPA, router, daftar rute, & state global
│   │   ├── components/          # Komponen UI bersama (MenuAksi, FilterPopover, KotakCari, dll.)
│   │   ├── lib/                 # Helper klien (api, topbar, tour, animasi dialog)
│   │   └── pages/               # Halaman per rute (dashboard, proyek, laporan, admin, demo, dll.)
│   ├── scripts/                 # Prerender SSR, hash CSS immutable, generator aset brand
│   └── static/                  # Logo, ikon PWA, CSS desain, Service Worker, sitemap, speculation rules
├── scripts/                     # cek-sintaks, cek-statis, buat-admin, backfill, migrasi SQLite→Firestore
├── tests/                       # Suite unit, kontrak keamanan, performa, & integrasi Firestore Emulator
├── docs/images/                 # Aset visual dokumentasi README (banner, screenshot, demo GIF/MP4)
├── deploy/azure-vps/            # Skrip & konfigurasi deploy produksi (Nginx, PM2, cron)
├── .github/workflows/           # Pipeline CI (test.yml) dan auto-deploy VM (deploy.yml)
├── firestore.rules              # Aturan keamanan: blokir akses Firestore langsung dari klien
└── firestore.indexes.json       # Definisi composite index & kebijakan TTL koleksi sementara
```

</details>

---

## Instalasi & Menjalankan Secara Lokal

### Prasyarat
- **Node.js `>=22`** dan **npm**
- Proyek **Firebase** dengan **Cloud Firestore** aktif (beserta file service account JSON untuk development lokal)
- Akun **Cloudinary** untuk unggah bukti progres dan avatar profil
- *(Opsional)* **Gemini API Key** untuk AI Task Planner, **SMTP Gmail / Resend** untuk email, serta **Google Cloud OAuth Client** untuk Login dengan Google

### 1. Clone & Install Dependensi
```bash
git clone https://github.com/Sabilangit/KontribusiQ.git
cd KontribusiQ
npm install
```

### 2. Konfigurasi Environment Variables (`.env`)
Salin berkas `.env.example` menjadi `.env`, lalu isi nilainya sesuai lingkungan lokalmu (**jangan pernah commit `.env` atau file service account ke Git**):

```bash
cp .env.example .env
```

<details>
<summary><strong>Tabel Lengkap Environment Variables (.env)</strong></summary>

| Variabel | Status | Deskripsi |
| :--- | :---: | :--- |
| `FIREBASE_PROJECT_ID` | Wajib | ID proyek Firebase tempat Cloud Firestore berjalan. |
| `GOOGLE_APPLICATION_CREDENTIALS` | Wajib (lokal) | Path file JSON service account Firebase Admin (alternatif: `FIREBASE_SERVICE_ACCOUNT`). |
| `FIREBASE_SERVICE_ACCOUNT` | Opsional (VPS) | Isi JSON service account lengkap dalam satu baris untuk deployment non-ADC. |
| `SESSION_SECRET` | Wajib | Secret acak panjang untuk menandatangani cookie sesi (minimal 32 karakter di produksi). |
| `CLOUDINARY_CLOUD_NAME` | Wajib | Nama cloud Cloudinary untuk penyimpanan bukti gambar/PDF & avatar. |
| `CLOUDINARY_API_KEY` | Wajib | API key Cloudinary (hanya disimpan di server). |
| `CLOUDINARY_API_SECRET` | Wajib | API secret Cloudinary (tidak pernah diekspos ke klien). |
| `APP_BASE_URL` | Wajib (prod) | Origin publik `https://...` untuk tautan verifikasi email, reset password, dan callback OAuth. |
| `APP_TIMEZONE` | Opsional | Zona waktu perhitungan deadline & pengingat harian (contoh: `Asia/Jakarta`). |
| `PORT` | Opsional | Port server HTTP Express (default `3000`). |
| `NODE_ENV` | Opsional | Mode runtime (`development` / `production`). |
| `TRUST_PROXY` | Opsional | Jumlah hop *reverse proxy* (`1` default produksi, sesuaikan dengan topologi Nginx). |
| `COOKIE_SECURE` | Opsional | Atur `true` pada HTTPS langsung atau `false` bila hop internal belakang SSL masih HTTP. |
| `ALLOWED_ORIGINS` | Opsional | Daftar origin tambahan yang diizinkan oleh *CSRF guard* (dipisahkan koma). |
| `RATE_LIMIT_STORE` | Opsional | Pilih `memory` untuk pengujian/CI lokal tanpa Firestore rate limit. |
| `SESSION_CACHE_TTL_MS` | Opsional | Durasi cache sesi per-instance di RAM dalam milidetik (default `5000`, maks. `15000`). |
| `FRONTEND_DIST_DIR` | Opsional | Override lokasi hasil build frontend (default `frontend/dist`). |
| `SMTP_USER`, `SMTP_PASS` | Opsional | Kredensial SMTP Gmail (atau `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`) untuk email. |
| `EMAIL_FROM`, `FEEDBACK_TO_EMAIL` | Opsional | Alamat pengirim email dan tujuan formulir laporan bug/masukan. |
| `EMAIL_API_URL`, `EMAIL_API_KEY` | Opsional | Alternatif pengiriman email melalui HTTP API (misalnya Resend). |
| `CRON_SECRET` | Opsional | Token pengaman untuk pemicu eksternal `GET /api/cron/daily-reminders`. |
| `DAILY_REMINDER_SCHEDULER` | Opsional | Atur `off` untuk menonaktifkan penjadwal pengingat harian *in-process* (`06:00 APP_TIMEZONE`). |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Opsional | API key Google AI Studio dan override model AI Task Planner (default `gemini-3.5-flash-lite`). |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Opsional | Kredensial OAuth 2.0 untuk mengaktifkan tombol & endpoint Login dengan Google. |
| `UT_RESET_SECRET`, `UT_ALLOWED_ORIGIN`, `UT_SANDBOX_PASSWORD` | Opsional | Konfigurasi endpoint auto-reset dan kredensial sandbox Usability Testing (`@ut.kq.id`). |

</details>

### 3. Menjalankan Aplikasi

**Mode Development (dengan *hot reload* frontend):**
```bash
# Terminal 1 — Backend API (port 3000)
npm start

# Terminal 2 — Frontend Vite Dev Server (port 5173, proxy /api ke 3000)
npm run dev:frontend
```

**Mode Production:**
```bash
npm run build   # Membangun frontend/dist (Vite + prerender SSR + CSS ber-hash)
npm start       # Menjalankan Express server yang melayani API & frontend/dist
```

**Pengujian & Verifikasi:**
```bash
npm run verify          # check:syntax + build + check:static + node --test
npm test                # Build frontend lalu jalankan seluruh unit & contract test
npm run test:emulator   # Uji integrasi terhadap Cloud Firestore Emulator lokal
npm run lint:frontend   # ESLint pada kode Svelte/JS frontend
```

**Skrip Utilitas Tambahan:**
```bash
npm run brand:generate                # Regenerasi favicon, ikon PWA, & OG image dari logo.svg
npm run backfill:tasks -- --dry-run   # Simulasi backfill ringkasan progres pada dokumen tasks lama
npm run migrate:firebase              # Utilitas migrasi satu arah SQLite → Cloud Firestore
```

### Deployment Produksi
Aplikasi aktif berjalan di **[kontribusiq.web.id](https://kontribusiq.web.id)** pada VM Linux dengan **Nginx** (HTTPS Let's Encrypt), **PM2** (menjaga proses Node.js nonstop), dan **GitHub Actions** ([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)) yang menjalankan tes, membangun frontend, merilis ke folder `releases/<N>` (menyimpan 3 rilis terakhir), dan mendukung *rollback* cepat.

---

## Konteks Akademik & Tim Pengembang

- **Mata Kuliah:** Interaksi Manusia & Komputer, Rekayasa Perangkat Lunak, Pemrograman Web 1
- **Program Studi / Universitas:** Program Studi Teknologi Informasi, Fakultas Sains & Teknologi, UIN Antasari Banjarmasin

| Nama Anggota | Peran |
| :--- | :--- |
| **Naila Fauziah Hasanah** | ![Project Lead](https://img.shields.io/badge/Project%20Lead-1F5EFF?style=flat-square) |
| **Ahmad Ridho Ramadhan** | ![Software Engineer](https://img.shields.io/badge/Software%20Engineer-10B981?style=flat-square) |
| **Sabil Ahmad** | ![UI/UX Visual](https://img.shields.io/badge/UI%2FUX%20·%20Visual-6366F1?style=flat-square) |
| **Muhammad Raihan Suryadani** | ![UI/UX Interaction](https://img.shields.io/badge/UI%2FUX%20·%20Interaction-0EA5E9?style=flat-square) |

---

<div align="center">
  <sub>KontribusiQ · Program Studi Teknologi Informasi, Fakultas Sains & Teknologi, UIN Antasari Banjarmasin · <a href="#top">Kembali ke atas ↑</a></sub>
</div>
