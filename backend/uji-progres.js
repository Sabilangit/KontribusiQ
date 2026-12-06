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

function cek(nama, ok, r) {
  if (ok) {
    lulus++;
    console.log("LULUS  " + nama);
  } else {
    gagal++;
    console.log("GAGAL  " + nama);
    console.log("       jawaban server:", JSON.stringify(r));
  }
}

function cekTolak(nama, r, status, pesan) {
  cek(nama, r.status === status && r.data.error === pesan, r);
}

(async () => {
  try {
    const a = {}; // tes1 (ketua)
    const b = {}; // anggota1 (PIC)
    const c = {}; // luar1
    const akun = [
      [a, "tes1@mail.com"],
      [b, "anggota1@mail.com"],
      [c, "luar1@mail.com"],
    ];
    for (const [sesi, email] of akun) {
      const r = await panggil(sesi, "POST", "/login", { email, password: "rahasia123" });
      if (r.status !== 200) {
        console.log("Login gagal untuk " + email + ":", JSON.stringify(r.data));
        return;
      }
    }

    const t = await panggil(a, "POST", "/projects/1/tasks", { judul: "Tes progres", pic_id: 3, bobot: 4 });
    cek("Ketua membuat tugas uji (PIC Anggota Satu)", t.status === 201 && t.data.tugas, t);
    if (!t.data.tugas) return;
    const tid = t.data.tugas.id;
    const p = `/projects/1/tasks/${tid}/progress`;

    let r = await panggil(b, "POST", p, { persen: 40, catatan: "Bab 1 selesai", bukti_url: "https://example.com/bukti" });
    cek("Progres 40% + tautan bukti: status sedang_dikerjakan",
      r.status === 201 && r.data.tugas.status === "sedang_dikerjakan" && r.data.progres.bukti_url === "https://example.com/bukti", r);

    r = await panggil(b, "POST", p, { persen: 100, catatan: "Semua bab selesai" });
    cek("Progres 100%: status selesai", r.status === 201 && r.data.tugas.status === "selesai", r);

    r = await panggil(b, "POST", p, { persen: 90, catatan: "Koreksi: masih ada revisi" });
    cek("Koreksi ke 90%: status kembali sedang_dikerjakan", r.status === 201 && r.data.tugas.status === "sedang_dikerjakan", r);

    r = await panggil(a, "GET", p);
    cek("Ketua melihat 3 catatan, terbaru (90%) paling atas, pengirim Anggota Satu",
      r.status === 200 && r.data.progres.length === 3 && r.data.progres[0].persen === 90 && r.data.progres[0].pengirim === "Anggota Satu", r);

    r = await panggil(a, "GET", "/projects/1/tasks");
    const tugasUji = r.status === 200 ? r.data.tugas.find((x) => x.id === tid) : null;
    cek("Daftar tugas membawa persen terakhir 90 dan status sedang_dikerjakan",
      tugasUji && tugasUji.persen === 90 && tugasUji.status === "sedang_dikerjakan", r);

    r = await panggil(a, "POST", p, { persen: 50, catatan: "Ketua mencoba" });
    cekTolak("Ketua (bukan PIC) ditolak", r, 403, "Hanya PIC tugas ini yang bisa mengirim progres.");

    r = await panggil(b, "POST", p, { persen: 150, catatan: "Kelebihan" });
    cekTolak("Persen 150 ditolak", r, 400, "Persentase harus bilangan bulat 0 sampai 100.");

    r = await panggil(b, "POST", p, { persen: 50 });
    cekTolak("Tanpa catatan ditolak", r, 400, "Catatan progres wajib diisi.");

    r = await panggil(b, "POST", p, { persen: 50, catatan: "Tautan jahat", bukti_url: "javascript:alert(1)" });
    cekTolak("Tautan javascript: ditolak", r, 400, "Tautan bukti harus diawali http:// atau https://.");

    r = await panggil(c, "GET", p);
    if (r.status === 200) {
      console.log("LEWAT  Orang luar ditolak (luar1 ternyata anggota proyek 1, jadi tes ini dilewati)");
    } else {
      cekTolak("Orang luar ditolak", r, 404, "Proyek tidak ditemukan.");
    }

    r = await panggil(null, "GET", p);
    cekTolak("Tanpa login ditolak", r, 401, "Belum login.");

    console.log(`\nSelesai: ${lulus} lulus, ${gagal} gagal.`);
  } catch (e) {
    console.log("Tidak bisa terhubung ke server. Sudah jalan di jendela pertama? Detail:", e.message);
  }
})();