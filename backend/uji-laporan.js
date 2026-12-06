const ExcelJS = require("exceljs");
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

async function ambil(sesi, jalur) {
  const headers = {};
  if (sesi && sesi.cookie) headers.Cookie = sesi.cookie;
  const res = await fetch(base + jalur, { headers });
  const buf = Buffer.from(await res.arrayBuffer());
  return {
    status: res.status,
    tipe: res.headers.get("content-type") || "",
    unduh: res.headers.get("content-disposition") || "",
    buf,
  };
}

function cek(nama, ok, info) {
  if (ok) {
    lulus++;
    console.log("LULUS  " + nama);
  } else {
    gagal++;
    console.log("GAGAL  " + nama);
    console.log("       info:", typeof info === "string" ? info : JSON.stringify(info));
  }
}

(async () => {
  try {
    const a = {}; // tes1 (ketua)
    const b = {}; // anggota1
    const c = {}; // luar1 (di tes ini jadi anggota)
    const o = {}; // orang asing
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
    const namaProyek = "Uji laporan " + Date.now();
    const pr = await panggil(a, "POST", "/projects", { nama: namaProyek });
    const pid = pr.data.project && pr.data.project.id;
    if (!pid) {
      console.log("Gagal membuat proyek uji:", JSON.stringify(pr));
      return;
    }
    const langkah = [];
    langkah.push(await panggil(a, "POST", `/projects/${pid}/members`, { email: "anggota1@mail.com" }));
    langkah.push(await panggil(a, "POST", `/projects/${pid}/members`, { email: "luar1@mail.com" }));
    const t1 = await panggil(a, "POST", `/projects/${pid}/tasks`, { judul: "T1", pic_id: idUser.b, bobot: 6, deadline: "2099-01-01" });
    const t2 = await panggil(a, "POST", `/projects/${pid}/tasks`, { judul: "T2", pic_id: idUser.c, bobot: 4, deadline: "2099-01-01" });
    langkah.push(t1, t2);
    langkah.push(await panggil(a, "PATCH", `/projects/${pid}/tasks/${t2.data.tugas.id}`, { bobot: 5 }));
    langkah.push(await panggil(b, "POST", `/projects/${pid}/tasks/${t1.data.tugas.id}/progress`, { persen: 50, catatan: "Bab satu" }));
    langkah.push(await panggil(c, "POST", `/projects/${pid}/tasks/${t2.data.tugas.id}/progress`, { persen: 100, catatan: "Selesai semua" }));
    const nilai = (sesi, ratee, skor) => panggil(sesi, "PUT", `/projects/${pid}/ratings/${ratee}`, { skor });
    langkah.push(await nilai(a, idUser.b, 4), await nilai(c, idUser.b, 2));
    langkah.push(await nilai(a, idUser.c, 5), await nilai(b, idUser.c, 5));
    langkah.push(await nilai(b, idUser.a, 4), await nilai(c, idUser.a, 4));

    cek("Skenario uji berhasil disiapkan (proyek, 2 tugas, 1 perubahan, 2 progres, 6 penilaian)",
      pr.status === 201 && langkah.every((x) => x.status === 200 || x.status === 201),
      langkah.map((x) => x.status));

    const L = `/projects/${pid}/report`;
    const lap = await panggil(a, "GET", L);
    const d = lap.data;
    const hitung = (jenis) => d.aktivitas.filter((x) => x.jenis === jenis).length;
    cek("Laporan JSON: bentuk benar, 3 anggota, 2 tugas, 8 aktivitas (3 anggota, 3 tugas, 2 progres)",
      lap.status === 200 &&
        Object.keys(d).sort().join() === "aktivitas,dicetak,kontribusi,proyek,tugas" &&
        d.proyek.nama === namaProyek && d.proyek.jumlah_anggota === 3 &&
        d.kontribusi.anggota.length === 3 && d.tugas.length === 2 &&
        d.aktivitas.length === 8 && hitung("anggota") === 3 && hitung("tugas") === 3 && hitung("progres") === 2,
      { status: lap.status, aktivitas: d.aktivitas && d.aktivitas.length });

    cek("Riwayat aktivitas tidak memuat penilaian rekan (anonim): hanya jenis anggota, tugas, progres",
      lap.status === 200 &&
        d.aktivitas.every((x) => ["anggota", "tugas", "progres"].includes(x.jenis)) &&
        !/penilai|skor [0-9]|rater/i.test(JSON.stringify(d.aktivitas)),
      d.aktivitas);

    const kon = await panggil(a, "GET", `/projects/${pid}/contribution`);
    cek("Skor di laporan sama persis dengan endpoint kontribusi, dan bentuk endpoint kontribusi tidak berubah",
      kon.status === 200 &&
        Object.keys(kon.data).sort().join() === "anggota,bobot,catatan,min_penilai" &&
        JSON.stringify(d.kontribusi) === JSON.stringify(kon.data),
      { status: kon.status });

    const pdf = await ambil(a, L + "/pdf");
    cek("PDF: status 200, tipe application/pdf, diawali %PDF-, nama berkas .pdf, ukuran wajar",
      pdf.status === 200 && pdf.tipe.includes("application/pdf") &&
        pdf.buf.subarray(0, 5).toString() === "%PDF-" &&
        /attachment; filename=".*\.pdf"/.test(pdf.unduh) && pdf.buf.length > 1000,
      { status: pdf.status, tipe: pdf.tipe, unduh: pdf.unduh, ukuran: pdf.buf.length });

    const xl = await ambil(a, L + "/excel");
    let excelOk = false;
    let infoExcel = { status: xl.status, tipe: xl.tipe, unduh: xl.unduh, ukuran: xl.buf.length };
    if (xl.status === 200) {
      try {
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(xl.buf);
        const nama = wb.worksheets.map((w) => w.name);
        const s1 = wb.getWorksheet("Kontribusi");
        const s2 = wb.getWorksheet("Tugas");
        const s3 = wb.getWorksheet("Riwayat Aktivitas");
        infoExcel.sheet = nama;
        excelOk =
          nama.join() === "Kontribusi,Tugas,Riwayat Aktivitas" &&
          s1.getRow(5).getCell(1).value === "Nama" &&
          s1.getRow(8).getCell(1).value &&
          !s1.getRow(9).getCell(1).value &&
          s2.actualRowCount === 3 &&
          s3.actualRowCount === 9;
      } catch (e) {
        infoExcel.galat = e.message;
      }
    }
    cek("Excel: berkas .xlsx valid, 3 sheet (Kontribusi 3 anggota, Tugas 2 baris, Riwayat 8 baris)",
      excelOk && xl.tipe.includes("spreadsheetml") && /attachment; filename=".*\.xlsx"/.test(xl.unduh),
      infoExcel);

    const tolak = [
      await panggil(b, "GET", L),
      await ambil(b, L + "/pdf"),
      await ambil(b, L + "/excel"),
    ];
    cek("Anggota biasa ditolak (403) di laporan JSON, PDF, dan Excel",
      tolak[0].status === 403 &&
        tolak[0].data.error === "Hanya ketua kelompok, dosen, atau admin yang bisa melihat laporan." &&
        tolak[1].status === 403 && tolak[2].status === 403,
      tolak.map((x) => x.status));

    const asing = [await panggil(o, "GET", L), await ambil(o, L + "/pdf"), await ambil(o, L + "/excel")];
    cek("Orang asing ditolak (404) di laporan JSON, PDF, dan Excel",
      asing[0].status === 404 && asing[0].data.error === "Proyek tidak ditemukan." &&
        asing[1].status === 404 && asing[2].status === 404,
      asing.map((x) => x.status));

    const anon = [await panggil(null, "GET", L), await ambil(null, L + "/pdf"), await ambil(null, L + "/excel")];
    cek("Tanpa login ditolak (401) di laporan JSON, PDF, dan Excel",
      anon[0].status === 401 && anon[1].status === 401 && anon[2].status === 401,
      anon.map((x) => x.status));

    console.log(`\nSelesai: ${lulus} lulus, ${gagal} gagal.`);
  } catch (e) {
    console.log("Tidak bisa terhubung ke server. Sudah jalan di jendela pertama? Detail:", e.message);
  }
})();