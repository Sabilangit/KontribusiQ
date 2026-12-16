# Panduan Akun Uji & Daftar Task Usability Testing (UTest) — KontribusiQ

Dokumen ini berisi **kredensial akun uji terisolasi (`@ut.kq.id`)**, **mekanisme auto-reset saat logout**, serta **19 task siap tempel ke platform UTest** untuk 4 peran pengguna: **Mahasiswa (Anggota)**, **Mahasiswa (Ketua)**, **Dosen Pengampu**, dan **Admin Sistem**.

---

## 1. Daftar Akun Uji & Tautan Masuk Cepat

> **URL Aplikasi Live:** `https://kontribusiq.web.id`  
> **Password seragam semua akun uji:** `UtLab2026!` *(atau sesuai nilai `UT_SANDBOX_PASSWORD` di `.env` VPS)*

| Peran Uji | Email Login | Password | Tautan Masuk Cepat (Quick Login) | Data Pendukung di Scope Ini |
| :--- | :--- | :--- | :--- | :--- |
| **Mahasiswa (Anggota)** | `ut.anggota@ut.kq.id` | `UtLab2026!` | `https://kontribusiq.web.id/masuk?ut_role=anggota` | Kode undangan gabung proyek: **`UTJOIN`** |
| **Mahasiswa (Ketua)** | `ut.ketua@ut.kq.id` | `UtLab2026!` | `https://kontribusiq.web.id/masuk?ut_role=ketua` | Email kandidat anggota: **`ut.kandidat@ut.kq.id`** · Kode proyek: `UTLABK` |
| **Dosen Pengampu** | `ut.dosen@ut.kq.id` | `UtLab2026!` | `https://kontribusiq.web.id/masuk?ut_role=dosen` | MK `UT-S-D-RPL` (*Perlu Perhatian*) & `UT-S-D-IMK` (*Sehat*) |
| **Admin Sistem** | `ut.admin@ut.kq.id` | `UtLab2026!` | `https://kontribusiq.web.id/masuk?ut_role=admin` | Akun uji aman: **`ut.target@ut.kq.id`** · MK `UT-S-ADM-RPL` |

### Cara Kerja Auto-Reset Saat Logout (Aman Paralel & Aman Produksi)
1. **Terisolasi 4 Scope:** Setiap akun di atas memiliki proyek, mata kuliah, tugas, komentar, notifikasi, dan rekan timnya sendiri. Pengujian 4 peran dapat berjalan **bersamaan** tanpa saling menendang sesi atau mengubah data peran lain.
2. **Reset Otomatis Saat Logout (`POST /api/logout` & `POST /api/logout-all`):**
   - Begitu responden menyelesaikan task terakhir dan menekan **Keluar** di menu akun, server otomatis menghapus semua perubahan pada scope akun tersebut (proyek baru, keanggotaan baru, progres tugas, komentar, penilaian rekan, tugas individu, notifikasi, lampiran Cloudinary, serta user/MK/audit log baru dari `ut.admin@ut.kq.id`), menghapus cache notifikasi browser, lalu menanam ulang data awal.
   - Browser diarahkan kembali ke `/masuk?ut_role=<peran>&ut_reset=1` dengan pesan konfirmasi bahwa akun siap dipakai responden berikutnya.
3. **Pagar Keamanan Admin Sandbox:** Akun `ut.admin@ut.kq.id` hanya melihat dan hanya diizinkan mengelola data berlabel sandbox, sehingga tidak dapat mengubah atau menghapus akun maupun mata kuliah produksi.

---

## 2. Daftar Task UTest (Siap Salin ke Platform UTest)

> **Tips untuk semua responden:** Gunakan tautan masuk cepat sesuai peranmu (atau masuk dengan email & password yang diberikan), kerjakan task secara berurutan, dan **wajib klik Keluar** di task terakhir agar akun kembali bersih untuk peserta berikutnya.

---

### A. Skenario Responden 1 — Mahasiswa sebagai Anggota (`ut.anggota@ut.kq.id`)

*Kondisi awal: Login sebagai Siti Rahma (`ut.anggota@ut.kq.id`), berstatus Anggota murni di proyek **Sistem Peminjaman Lab Kampus (UT)**.*

| Kode | Judul Task (UTest) | Instruksi / Skenario untuk Responden | Kriteria Sukses |
| :--- | :--- | :--- | :--- |
| **A1** | Gabung Proyek via Kode Undangan | Masuk ke akun `ut.anggota@ut.kq.id`. Buka menu **Proyek Saya**, lalu gunakan fitur **Gabung dengan Kode** dan masukkan kode undangan **`UTJOIN`**. | Berhasil bergabung dan proyek *Pengembangan Modul Notifikasi Kampus (UT)* tampil di daftar proyek. |
| **A2** | Selesaikan Subtask & Lapor Progres 100% | Buka proyek **Sistem Peminjaman Lab Kampus (UT)** → tab **Tugas**. Buka tugas **"Implementasi form pengajuan & validasi jadwal lab"** (60%), centang subtask yang belum selesai, lalu klik **Lapor Progres** dengan persentase **100%**, isi catatan singkat, dan lampirkan tautan bukti (contoh: `https://github.com/contoh/bukti`). | Status tugas berubah menjadi **Selesai (100%)** dan log progres + tautan bukti tersimpan. |
| **A3** | Diskusi di Komentar Tugas | Masih di tab **Tugas**, buka detail tugas **"Halaman katalog perangkat & pratinjau responsif"** (40%), lalu kirim 1 komentar pada kolom diskusi tugas (misalnya menanyakan penyesuaian tampilan mobile). | Komentar berhasil muncul di daftar diskusi tugas tersebut. |
| **A4** | Nilai Rekan & Cek Skor Kontribusi Pribadi | Buka tab **Penilaian**, berikan penilaian rubrik (skala 1–5 untuk *Kualitas*, *Komunikasi*, *Tanggung Jawab*) beserta catatan masukan untuk salah satu rekan tim. Setelah itu buka tab **Kontribusi** untuk memeriksa ringkasan skor kontribusimu sendiri. | Penilaian rekan tersimpan dan baris skor kontribusi milikmu tampil di tab Kontribusi (hanya milikmu sendiri, bukan skor rekan lain). |
| **A5** | Kelola Tugas Individu & Logout | Buka menu **Tugas Individu**, buat 1 tugas kuliah pribadi baru (isi judul, mata kuliah, deadline, dan prioritas), lalu ubah statusnya menjadi **Sedang dikerjakan** atau **Selesai**. Setelah selesai, buka menu akun di pojok kiri bawah lalu klik **Keluar**. | Tugas individu tersimpan & diperbarui, lalu berhasil keluar ke halaman masuk dengan notifikasi reset akun. |

---

### B. Skenario Responden 2 — Mahasiswa sebagai Ketua (`ut.ketua@ut.kq.id`)

*Kondisi awal: Login sebagai Raka Pratama (`ut.ketua@ut.kq.id`), berstatus Ketua di proyek **Aplikasi Presensi QR Kelas (UT)**.*

| Kode | Judul Task (UTest) | Instruksi / Skenario untuk Responden | Kriteria Sukses |
| :--- | :--- | :--- | :--- |
| **K1** | Buat Proyek Kelompok Baru | Masuk ke akun `ut.ketua@ut.kq.id`. Dari halaman **Dashboard** atau **Proyek Saya**, buat 1 proyek baru lengkap dengan nama proyek, deskripsi singkat, pilihan mata kuliah, dan tanggal deadline. | Proyek baru berhasil dibuat dan langsung terbuka atau muncul di daftar *Proyek Saya*. |
| **K2** | Undang Anggota & Cek Kode Undangan | Buka proyek **Aplikasi Presensi QR Kelas (UT)** → masuk ke tab **Anggota**. Undang mahasiswa dengan email **`ut.kandidat@ut.kq.id`** ke dalam proyek, dan periksa bagian **Kode Undangan** proyek. | Nadia Putri (`ut.kandidat@ut.kq.id`) berhasil ditambahkan ke daftar anggota proyek. |
| **K3** | Tambah Tugas Berbobot & Edit Tugas 0% | Buka tab **Tugas**, buat 1 tugas baru dengan memilih salah satu anggota sebagai PIC, bobot `1–10`, deadline, dan minimal 1 subtask. Kemudian cari tugas **"Penyusunan buku panduan pengguna"** (progres 0%) dan ubah deadline atau PIC-nya. | Tugas baru muncul di daftar dan tugas 0% berhasil diperbarui. |
| **K4** | Gunakan Tampilan Kanban, Roadmap & Bantu Bagi Tugas | Masih di tab **Tugas**, ubah mode tampilan dari **Tabel** ke **Kanban**, lalu ke **Roadmap**. Setelah itu klik tombol **Bantu Bagi Tugas** untuk melihat pratinjau draf pembagian tugas otomatis. | Responden berhasil melihat papan Kanban, Roadmap tahapan, dan dialog *Bantu Bagi Tugas*. |
| **K5** | Cek Kontribusi Tim, Aktivitas, Unduh Laporan & Logout | Buka tab **Kontribusi** untuk meninjau skor seluruh anggota tim dan grafik distribusi bobot, buka tab **Aktivitas**, lalu unduh laporan proyek (**PDF** atau **Excel**). Setelah itu buka menu akun dan klik **Keluar**. | Tabel kontribusi lengkap tampil, file laporan berhasil diunduh, dan berhasil keluar ke halaman masuk. |

---

### C. Skenario Responden 3 — Dosen Pengampu (`ut.dosen@ut.kq.id`)

*Kondisi awal: Login sebagai Dr. Budi Santoso (`ut.dosen@ut.kq.id`), mengampu 2 mata kuliah sandbox (`UT-S-D-RPL` dan `UT-S-D-IMK`).*

| Kode | Judul Task (UTest) | Instruksi / Skenario untuk Responden | Kriteria Sukses |
| :--- | :--- | :--- | :--- |
| **D1** | Identifikasi Kelompok Bermasalah | Masuk ke akun `ut.dosen@ut.kq.id`. Amati panel peringatan di **Dashboard**, lalu buka menu **Daftar Proyek** dan aktifkan filter **Perlu Perhatian** untuk menemukan kelompok yang memiliki tugas terlambat. | Proyek *Sistem Peminjaman Lab — Kelompok 1 (UT)* ditemukan melalui filter *Perlu Perhatian*. |
| **D2** | Audit Bukti Progres, Beri Komentar & Cek Kontribusi | Buka proyek *Sistem Peminjaman Lab — Kelompok 1 (UT)*. Cek detail tugas yang terlambat, kirim 1 **komentar arahan** untuk mahasiswa, lalu periksa tab **Kontribusi** dan tab **Aktivitas**. | Komentar arahan tersimpan dan rincian skor kontribusi seluruh anggota tim terbaca di tab Kontribusi. |
| **D3** | Berikan Status Tinjauan Dosen | Pada halaman detail proyek tersebut, gunakan fitur **Tinjau Proyek**, pilih status **Perlu revisi** atau **Disetujui**, lalu tuliskan catatan umpan balik singkat dan simpan. | Status tinjauan proyek dan catatan dosen berhasil diperbarui dan tampil di halaman proyek. |
| **D4** | Cek Daftar Mahasiswa, Unduh Rekap Laporan & Logout | Buka menu **Daftar Mahasiswa** untuk melihat daftar mahasiswa bimbingan pada mata kuliahmu, lalu buka menu **Laporan Kontribusi** dan unduh salah satu laporan (**PDF/Excel Proyek** atau **Rekap Mata Kuliah Excel**). Terakhir, klik **Keluar**. | Daftar mahasiswa tampil, file laporan berhasil diunduh, dan berhasil keluar ke halaman masuk. |

---

### D. Skenario Responden 4 — Admin Sistem (`ut.admin@ut.kq.id`)

*Kondisi awal: Login sebagai Admin UT Sandbox (`ut.admin@ut.kq.id`). Data yang tampil sudah terisolasi khusus lingkungan uji.*

| Kode | Judul Task (UTest) | Instruksi / Skenario untuk Responden | Kriteria Sukses |
| :--- | :--- | :--- | :--- |
| **M1** | Tambah Akun Dosen Baru | Masuk ke akun `ut.admin@ut.kq.id`. Buka menu **Kelola Pengguna**, klik **Tambah Dosen**, isi nama, email baru (contoh: `dosen.uji@ut.kq.id`), dan password minimal 8 karakter, lalu simpan dan cek filter **Data Dosen**. | Akun dosen baru berhasil dibuat dan muncul di daftar Data Dosen. |
| **M2** | Nonaktifkan Akun Uji & Cek Audit Log | Di halaman **Kelola Pengguna**, cari akun **`ut.target@ut.kq.id`** (*Rina Safitri*), ubah statusnya menjadi **Nonaktif**, lalu periksa bagian **Audit Log** di halaman yang sama. | Status akun `ut.target@ut.kq.id` berubah menjadi Nonaktif dan aksi tercatat di Audit Log. |
| **M3** | Tambah Mata Kuliah Baru | Buka menu **Kelola Mata Kuliah**, tambahkan 1 mata kuliah baru (misalnya kode `UT-S-ADM-NEW`), pilih dosen pengampu yang tersedia, lalu simpan. | Mata kuliah baru tampil di daftar mata kuliah. |
| **M4** | Petakan Proyek Tanpa Mata Kuliah | Buka menu **Daftar Proyek**, gunakan filter **Belum dipetakan**, lalu petakan proyek **"Proyek Belum Dipetakan (UT Admin)"** ke salah satu mata kuliah yang tersedia. | Proyek berhasil dipetakan ke mata kuliah dan tidak lagi muncul di filter *Belum dipetakan*. |
| **M5** | Tinjau Hak Akses, Dashboard Admin & Logout | Buka menu **Kelola Hak Akses** untuk meninjau matriks kewenangan peran, kembali ke **Dashboard Admin** untuk melihat statistik sistem, lalu klik **Keluar**. | Berhasil membuka *Kelola Hak Akses* & *Dashboard Admin*, lalu keluar ke halaman masuk dengan notifikasi reset akun. |

---

## 3. SOP Moderator & Reset Manual (Cadangan)

### Aktivasi Pertama Kali di VPS (`https://kontribusiq.web.id`)
Setelah kode terbaru ter-deploy ke VPS, jalankan perintah berikut **satu kali** di VPS untuk membuat/meng-reset ke-4 scope akun `@ut.kq.id` di Firestore produksi:

```bash
cd /home/sabil/kontribusiq/app
ENV_PATH="/home/sabil/kontribusiq/config/.env" node scripts/seed-ut-sandbox.js
```

### Reset Manual Jika Responden Lupa Klik "Keluar"
Jika ada responden yang langsung menutup tab browser tanpa menekan **Keluar**:

1. **Via CLI di VPS** (bisa pilih per scope atau semua):
   ```bash
   # Reset 1 scope tertentu saja (anggota | ketua | dosen | admin)
   ENV_PATH="/home/sabil/kontribusiq/config/.env" node scripts/seed-ut-sandbox.js --scope=anggota

   # Reset semua scope sekaligus
   ENV_PATH="/home/sabil/kontribusiq/config/.env" node scripts/seed-ut-sandbox.js
   ```
2. **Via API** (jika `UT_RESET_SECRET` diatur di `/home/sabil/kontribusiq/config/.env`):
   ```bash
   curl -X POST "https://kontribusiq.web.id/api/ut-sandbox/reset" \
     -H "Content-Type: application/json" \
     -H "X-UT-Reset-Key: <UT_RESET_SECRET>" \
     -d '{"scope":"anggota"}'
   ```
