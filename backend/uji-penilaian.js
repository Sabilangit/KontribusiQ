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
    const a = {}; // tes1 (ketua)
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

    const pr = await panggil(a, "POST", "/projects", { nama: "Uji penilaian " + Date.now() });
    const pid = pr.data.project && pr.data.project.id;
    const t1 = pid && (await panggil(a, "POST", `/projects/${pid}/members`, { email: "anggota1@mail.com" }));
    const t2 = pid && (await panggil(a, "POST", `/projects/${pid}/members`, { email: "luar1@mail.com" }));
    cek("Ketua membuat proyek uji dan menambah 2 anggota",
      pr.status === 201 && t1.status === 201 && t2.status === 201, { pr: pr.status, t1: t1 && t1.status, t2: t2 && t2.status });
    if (!pid) return;
    const R = `/projects/${pid}/ratings`;

    let r = await panggil(b, "GET", R + "/mine");
    cek("Anggota melihat 2 rekan yang bisa dinilai, belum ada skor, dirinya tidak ikut",
      r.status === 200 && r.data.rekan.length === 2 && r.data.rekan.every((x) => x.skor === null && x.id !== idUser.b), r);

    r = await panggil(b, "PUT", `${R}/${idUser.a}`, { skor: 4 });
    cek("Anggota1 memberi skor 4 untuk tes1", r.status === 200 && r.data.skor === 4, r);

    r = await panggil(b, "PUT", `${R}/${idUser.b}`, { skor: 5 });
    cekTolak("Menilai diri sendiri ditolak", r, 400, "Kamu tidak bisa menilai diri sendiri.");

    r = await panggil(b, "PUT", `${R}/${idUser.c}`, { skor: 6 });
    cekTolak("Skor 6 ditolak", r, 400, "Skor harus bilangan bulat 1 sampai 5.");

    r = await panggil(b, "PUT", `${R}/${idUser.c}`, { skor: 0 });
    cekTolak("Skor 0 ditolak", r, 400, "Skor harus bilangan bulat 1 sampai 5.");

    r = await panggil(b, "PUT", `${R}/${idUser.c}`, { skor: "" });
    cekTolak("Skor kosong ditolak", r, 400, "Skor harus bilangan bulat 1 sampai 5.");

    r = await panggil(b, "PUT", `${R}/${idUser.c}`, { skor: 3.5 });
    cekTolak("Skor desimal ditolak", r, 400, "Skor harus bilangan bulat 1 sampai 5.");

    r = await panggil(b, "PUT", `${R}/99999`, { skor: 3 });
    cekTolak("Menilai orang yang bukan anggota proyek ditolak", r, 404, "Anggota tidak ditemukan di proyek ini.");

    r = await panggil(o, "GET", R + "/mine");
    cekTolak("Orang asing tidak bisa membuka form penilaian", r, 404, "Proyek tidak ditemukan.");

    r = await panggil(o, "PUT", `${R}/${idUser.a}`, { skor: 1 });
    cekTolak("Orang asing tidak bisa memberi skor", r, 404, "Proyek tidak ditemukan.");

    r = await panggil(null, "GET", R + "/mine");
    cekTolak("Tanpa login ditolak", r, 401, "Belum login.");

    r = await panggil(a, "GET", R + "/summary");
    let baris = r.status === 200 && r.data.anggota.find((m) => m.id === idUser.a);
    cek("Dengan baru 1 penilai, rata-rata disembunyikan (jumlah 1, rata-rata null)",
      baris && baris.jumlah_penilai === 1 && baris.rata_rata === null, r);

    r = await panggil(c, "PUT", `${R}/${idUser.a}`, { skor: 2 });
    cek("Luar1 memberi skor 2 untuk tes1", r.status === 200 && r.data.skor === 2, r);

    r = await panggil(a, "GET", R + "/summary");
    baris = r.status === 200 && r.data.anggota.find((m) => m.id === idUser.a);
    cek("Dengan 2 penilai, rata-rata tampil: 3 (dari 4 dan 2)",
      baris && baris.jumlah_penilai === 2 && baris.rata_rata === 3, r);

    cek("Rekap hanya berisi id, nama, peran, jumlah penilai, rata-rata (tanpa identitas penilai)",
      Object.keys(r.data).sort().join(",") === "anggota,min_penilai" &&
        r.data.anggota.every((m) => Object.keys(m).sort().join(",") === "id,jumlah_penilai,nama,peran_proyek,rata_rata"), r);

    r = await panggil(b, "GET", R + "/summary");
    cekTolak("Anggota biasa tidak boleh melihat rekap", r, 403,
      "Hanya ketua kelompok, dosen, atau admin yang bisa melihat rekap penilaian.");

    r = await panggil(b, "PUT", `${R}/${idUser.a}`, { skor: 5 });
    cek("Anggota1 mengubah skornya jadi 5", r.status === 200 && r.data.skor === 5, r);

    r = await panggil(a, "GET", R + "/summary");
    baris = r.status === 200 && r.data.anggota.find((m) => m.id === idUser.a);
    cek("Setelah diubah, jumlah penilai tetap 2 dan rata-rata jadi 3.5 (dari 5 dan 2)",
      baris && baris.jumlah_penilai === 2 && baris.rata_rata === 3.5, r);

    r = await panggil(b, "GET", R + "/mine");
    const rekanA = r.status === 200 && r.data.rekan.find((x) => x.id === idUser.a);
    cek("Anggota1 melihat skor miliknya sendiri untuk tes1 sudah 5", rekanA && rekanA.skor === 5, r);

    r = await panggil(a, "PUT", `${R}/${idUser.a}`, { skor: 5 });
    cekTolak("Ketua juga tidak bisa menilai dirinya sendiri", r, 400, "Kamu tidak bisa menilai diri sendiri.");

    console.log(`\nSelesai: ${lulus} lulus, ${gagal} gagal.`);
  } catch (e) {
    console.log("Tidak bisa terhubung ke server. Sudah jalan di jendela pertama? Detail:", e.message);
  }
})();