const base = "http://localhost:3000/api";
let lulus = 0;
let gagal = 0;

async function panggil(sesi, metode, jalur, body) {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (sesi && sesi.cookie) headers.Cookie = sesi.cookie;
  const res = await fetch(base + jalur, {
    method: metode,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const cookies = res.headers.getSetCookie();
  if (sesi && cookies.length) sesi.cookie = cookies[0].split(";")[0];
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function cek(nama, ok, info) {
  if (ok) {
    lulus++;
    console.log("LULUS  " + nama);
  } else {
    gagal++;
    console.log("GAGAL  " + nama);
    console.log("       jawaban server:", JSON.stringify(info));
  }
}

function cekTolak(nama, r, status, pesan) {
  cek(nama, r.status === status && r.data.error === pesan, r);
}

(async () => {
  try {
    const a = {}; // tes1 (ketua, tanpa tugas)
    const b = {}; // anggota1
    const c = {}; // luar1 (di tes ini jadi anggota)
    const o = {}; // orang asing (bukan anggota)
    const idUser = {};
    for (const [sesi, email, kunci] of [
      [a, "tes1@mail.com", "a"],
      [b, "anggota1@mail.com", "b"],
      [c, "luar1@mail.com", "c"],
    ]) {
      const r = await panggil(sesi, "POST", "/login", { email, password: "rahasia123" });
      if (r.status !== 200) {
        console.log("Login gagal untuk " + email + ":", JSON.stringify(r.data));
        return;
      }
      idUser[kunci] = r.data.user.id;
    }
    const reg = await panggil(o, "POST", "/register", {
      nama: "Orang Asing",
      email: `asing${Date.now()}@mail.com`,
      password: "rahasia123",
    });
    if (reg.status !== 201) {
      console.log("Gagal membuat akun orang asing:", JSON.stringify(reg.data));
      return;
    }

    // ---------- Skenario ----------
    const pr = await panggil(a, "POST", "/projects", { nama: "Uji kontribusi " + Date.now() });
    const pid = pr.data.project && pr.data.project.id;
    if (!pid) {
      console.log("Gagal membuat proyek uji:", JSON.stringify(pr));
      return;
    }
    const langkah = [];
    langkah.push(await panggil(a, "POST", `/projects/${pid}/members`, { email: "anggota1@mail.com" }));
    langkah.push(await panggil(a, "POST", `/projects/${pid}/members`, { email: "luar1@mail.com" }));

    const buatTugas = (judul, pic, bobot, deadline) =>
      panggil(a, "POST", `/projects/${pid}/tasks`, { judul, pic_id: pic, bobot, deadline });
    const t1 = await buatTugas("T1", idUser.b, 6, "2099-01-01");
    const t2 = await buatTugas("T2", idUser.b, 4, "2000-01-01");
    const t3 = await buatTugas("T3", idUser.c, 5, "2099-01-01");
    langkah.push(t1, t2, t3);

    const kirim = (sesi, t, persen) =>
      panggil(sesi, "POST", `/projects/${pid}/tasks/${t.data.tugas.id}/progress`, { persen, catatan: "uji" });
    langkah.push(await kirim(b, t1, 50));
    langkah.push(await kirim(b, t2, 100));
    langkah.push(await kirim(c, t3, 100));

    const K = `/projects/${pid}/contribution`;
    const baris = (r, id) => r.data.anggota.find((m) => m.id === id);

    const sebelum = await panggil(a, "GET", K);
    const nilai = (sesi, ratee, skor) => panggil(sesi, "PUT", `/projects/${pid}/ratings/${ratee}`, { skor });
    const penilaian = [
      await nilai(a, idUser.b, 4),
      await nilai(a, idUser.c, 5),
      await nilai(b, idUser.a, 4),
      await nilai(b, idUser.c, 1),
      await nilai(c, idUser.a, 4),
      await nilai(c, idUser.b, 2),
    ];
    langkah.push(...penilaian);

    cek("Skenario uji berhasil disiapkan (proyek, 3 tugas, progres, 6 penilaian)",
      pr.status === 201 && langkah.every((x) => x.status === 200 || x.status === 201),
      langkah.map((x) => x.status));

    const sb = sebelum.status === 200 && baris(sebelum, idUser.b);
    const sc = sebelum.status === 200 && baris(sebelum, idUser.c);
    const sa = sebelum.status === 200 && baris(sebelum, idUser.a);
    cek("Sebelum ada penilaian: bobot dihitung ulang (anggota1 = 46.7, luar1 = 100, ketua tanpa data = kosong)",
      sb && sc && sa &&
        sb.tugas.skor === 70 && sb.waktu.skor === 0 && sb.penilaian.skor === null &&
        sb.skor_total === 46.7 && sb.lengkap === false &&
        sc.skor_total === 100 && sa.skor_total === null,
      sebelum.data);

    const r = await panggil(a, "GET", K);
    const rb = r.status === 200 && baris(r, idUser.b);
    const rc = r.status === 200 && baris(r, idUser.c);
    const ra = r.status === 200 && baris(r, idUser.a);

    cek("Anggota1: tugas 70, waktu 0, penilaian rata-rata 3 (skor 60), total 52, tidak ditandai",
      rb && rb.tugas.skor === 70 && rb.waktu.terlambat === 1 && rb.waktu.skor === 0 &&
        rb.penilaian.rata_rata === 3 && rb.penilaian.skor === 60 &&
        rb.penilaian.perlu_diperiksa === false && rb.skor_total === 52 && rb.lengkap === true,
      rb);

    cek("Luar1: tugas 100, waktu 100, penilaian 60, total 84, DITANDAI (skor 5 dan 1 selisih 4)",
      rc && rc.tugas.skor === 100 && rc.waktu.tepat === 1 && rc.waktu.skor === 100 &&
        rc.penilaian.skor === 60 && rc.penilaian.perlu_diperiksa === true &&
        rc.skor_total === 84 && rc.lengkap === true,
      rc);

    cek("Ketua tanpa tugas: jumlah tugas 0, total 80 hanya dari penilaian, lengkap false",
      ra && ra.tugas.jumlah === 0 && ra.tugas.skor === null && ra.waktu.skor === null &&
        ra.penilaian.skor === 80 && ra.skor_total === 80 && ra.lengkap === false,
      ra);

    cek("Laporan tidak memuat identitas penilai (hanya kolom yang diharapkan)",
      r.status === 200 &&
        Object.keys(r.data).sort().join(",") === "anggota,bobot,catatan,min_penilai" &&
        r.data.anggota.every(
          (m) =>
            Object.keys(m).sort().join(",") === "id,lengkap,nama,penilaian,peran_proyek,skor_total,tugas,waktu" &&
            Object.keys(m.penilaian).sort().join(",") === "jumlah_penilai,perlu_diperiksa,rata_rata,skor" &&
            Object.keys(m.tugas).sort().join(",") === "jumlah,skor" &&
            Object.keys(m.waktu).sort().join(",") === "skor,tepat,terlambat"
        ),
      Object.keys(r.data));

    cek("Bobot komponen 40/20/40 dan catatan 'bukan nilai akhir' ikut dikirim",
      r.status === 200 && r.data.bobot.tugas === 40 && r.data.bobot.waktu === 20 &&
        r.data.bobot.penilaian === 40 && /bukan nilai akhir/.test(r.data.catatan),
      r.data);

    const t = await panggil(b, "GET", K);
    cekTolak("Anggota biasa tidak boleh melihat laporan kontribusi", t, 403,
      "Hanya ketua kelompok, dosen, atau admin yang bisa melihat laporan kontribusi.");

    const u = await panggil(o, "GET", K);
    cekTolak("Orang asing ditolak", u, 404, "Proyek tidak ditemukan.");

    const v = await panggil(null, "GET", K);
    cekTolak("Tanpa login ditolak", v, 401, "Belum login.");

    console.log(`\nSelesai: ${lulus} lulus, ${gagal} gagal.`);
  } catch (e) {
    console.log("Tidak bisa terhubung ke server. Sudah jalan di jendela pertama? Detail:", e.message);
  }
})();