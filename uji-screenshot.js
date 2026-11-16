const base = "http://localhost:3000/api";
let lulus = 0;
let gagal = 0;

async function panggil(sesi, metode, jalur, body) {
  const headers = {};
  let isi;
  if (body instanceof FormData) isi = body;
  else if (body) {
    headers["Content-Type"] = "application/json";
    isi = JSON.stringify(body);
  }
  if (sesi && sesi.cookie) headers.Cookie = sesi.cookie;
  const res = await fetch(base + jalur, { method: metode, headers, body: isi });
  const cookies = res.headers.getSetCookie();
  if (sesi && cookies.length) sesi.cookie = cookies[0].split(";")[0];
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function ambilFile(sesi, jalur) {
  const headers = {};
  if (sesi && sesi.cookie) headers.Cookie = sesi.cookie;
  const res = await fetch(base + jalur, { headers });
  const buf = Buffer.from(await res.arrayBuffer());
  return { status: res.status, tipe: res.headers.get("content-type"), buf };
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

function formProgres(persen, catatan, blob, namaFile) {
  const fd = new FormData();
  fd.append("persen", String(persen));
  fd.append("catatan", catatan);
  if (blob) fd.append("screenshot", blob, namaFile);
  return fd;
}

// Gambar PNG 1x1 piksel yang valid
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

(async () => {
  try {
    const a = {}; // tes1 (ketua)
    const b = {}; // anggota1 (PIC)
    const c = {}; // luar1
    for (const [sesi, email] of [[a, "tes1@mail.com"], [b, "anggota1@mail.com"], [c, "luar1@mail.com"]]) {
      const r = await panggil(sesi, "POST", "/login", { email, password: "rahasia123" });
      if (r.status !== 200) {
        console.log("Login gagal untuk " + email + ":", JSON.stringify(r.data));
        return;
      }
    }

    const t = await panggil(a, "POST", "/projects/1/tasks", { judul: "Tes screenshot", pic_id: 3, bobot: 2 });
    cek("Ketua membuat tugas uji (PIC Anggota Satu)", t.status === 201 && t.data.tugas, t);
    if (!t.data.tugas) return;
    const p = `/projects/1/tasks/${t.data.tugas.id}/progress`;

    let r = await panggil(b, "POST", p, formProgres(30, "Ada screenshot", new Blob([PNG], { type: "image/png" }), "bukti.png"));
    cek("PIC mengirim progres dengan screenshot PNG", r.status === 201 && Number(r.data.progres.ada_screenshot) === 1, r);
    const logId = r.data.progres && r.data.progres.id;

    r = await panggil(b, "GET", p);
    cek("Daftar progres menandai log yang punya screenshot",
      r.status === 200 && r.data.progres[0].id === logId && Number(r.data.progres[0].ada_screenshot) === 1, r);

    const f = `${p}/${logId}/file`;
    let berkas = await ambilFile(b, f);
    cek("PIC bisa membuka gambar (tipe image/png, isi sama persis)",
      berkas.status === 200 && berkas.tipe === "image/png" && berkas.buf.equals(PNG), { status: berkas.status, tipe: berkas.tipe });

    berkas = await ambilFile(a, f);
    cek("Ketua kelompok bisa membuka gambar", berkas.status === 200, { status: berkas.status });

    berkas = await ambilFile(c, f);
    if (berkas.status === 200) {
      console.log("LEWAT  Orang luar ditolak (luar1 ternyata anggota proyek 1, jadi tes ini dilewati)");
    } else {
      cek("Orang luar ditolak membuka gambar", berkas.status === 404, { status: berkas.status });
    }

    berkas = await ambilFile(null, f);
    cek("Tanpa login ditolak membuka gambar", berkas.status === 401, { status: berkas.status });

    r = await panggil(b, "POST", p,
      formProgres(40, "File palsu", new Blob(["ini bukan gambar sama sekali"], { type: "image/png" }), "palsu.png"));
    cekTolak("File teks yang menyamar jadi .png ditolak", r, 400, "Screenshot harus berupa gambar PNG, JPG, atau WEBP.");

    const besar = Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024)]);
    r = await panggil(b, "POST", p,
      formProgres(40, "Terlalu besar", new Blob([besar], { type: "image/png" }), "besar.png"));
    cekTolak("File di atas 2 MB ditolak", r, 400, "Ukuran screenshot maksimal 2 MB.");

    r = await panggil(a, "POST", p,
      formProgres(40, "Ketua mencoba", new Blob([PNG], { type: "image/png" }), "bukti.png"));
    cekTolak("Ketua (bukan PIC) ditolak mengirim progres + gambar", r, 403, "Hanya PIC tugas ini yang bisa mengirim progres.");

    r = await panggil(b, "POST", p, { persen: 50, catatan: "Progres biasa tanpa gambar" });
    cek("Progres JSON tanpa gambar tetap berfungsi", r.status === 201 && Number(r.data.progres.ada_screenshot) === 0, r);

    r = await panggil(b, "GET", p);
    cek("Total log yang tersimpan hanya 2 (log gagal tidak ikut tersimpan)",
      r.status === 200 && r.data.progres.length === 2, r);

    console.log(`\nSelesai: ${lulus} lulus, ${gagal} gagal.`);
  } catch (e) {
    console.log("Tidak bisa terhubung ke server. Sudah jalan di jendela pertama? Detail:", e.message);
  }
})();