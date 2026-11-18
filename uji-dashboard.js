const { update } = require("./store");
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

const tgl = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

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
    const pr = await panggil(a, "POST", "/projects", { nama: "Uji dashboard " + Date.now() });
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
    const t1 = await buatTugas("T1", idUser.b, 5, tgl(-2)); // terlambat, 0%
    const t2 = await buatTugas("T2", idUser.b, 5, tgl(1)); // segera, 40%
    const t3 = await buatTugas("T3", idUser.b, 2, tgl(10)); // selesai
    const t4 = await buatTugas("T4", idUser.c, 4, tgl(-1)); // terlambat, 0%
    const t5 = await buatTugas("T5", idUser.c, 3, null); // tanpa deadline, dibuat 5 hari lalu
    langkah.push(t1, t2, t3, t4, t5);

    const kirim = (sesi, t, persen) =>
      panggil(sesi, "POST", `/projects/${pid}/tasks/${t.data.tugas.id}/progress`, { persen, catatan: "uji" });
    langkah.push(await kirim(b, t2, 40));
    langkah.push(await kirim(b, t3, 100));

    await update("tasks", t5.data.tugas.id, {
      created_at: new Date(Date.now() - 5 * 86400000).toISOString().replace("T", " ").slice(0, 19),
    });

    cek("Skenario uji berhasil disiapkan (proyek, 5 tugas, 2 progres, T5 dimundurkan 5 hari)",
      pr.status === 201 && langkah.every((x) => x.status === 200 || x.status === 201),
      langkah.map((x) => x.status));

    const ra = await panggil(a, "GET", "/dashboard");
    const rb = await panggil(b, "GET", "/dashboard");
    const rc = await panggil(c, "GET", "/dashboard");
    const ro = await panggil(o, "GET", "/dashboard");

    const proyekDi = (r) => r.status === 200 && r.data.proyek.find((p) => p.id === pid);
    const notifDi = (r) => r.data.notifikasi.filter((n) => n.project_id === pid);
    const tugasDi = (r) => r.data.tugas_saya.filter((t) => t.project_id === pid);

    const pa = proyekDi(ra);
    cek("Ketua: ringkasan proyek benar (3 anggota, 5 tugas, 1 selesai, 2 terlambat, progres 21.1)",
      pa && pa.peran_proyek === "ketua" && pa.jumlah_anggota === 3 && pa.jumlah_tugas === 5 &&
        pa.tugas_selesai === 1 && pa.tugas_terlambat === 2 && pa.progres_persen === 21.1,
      pa);

    const pb = proyekDi(rb);
    cek("Anggota: melihat proyek yang sama dengan peran anggota dan angka yang sama",
      pb && pb.peran_proyek === "anggota" && pb.jumlah_tugas === 5 && pb.tugas_selesai === 1 &&
        pb.tugas_terlambat === 2 && pb.progres_persen === 21.1,
      pb);

    const tb = tugasDi(rb);
    cek("Tugas saya (anggota1): urut T1, T2, T3 (yang selesai paling bawah), sisa hari dan persen benar",
      tb.map((t) => t.judul).join() === "T1,T2,T3" &&
        tb[0].sisa_hari === -2 && tb[0].persen === 0 &&
        tb[1].sisa_hari === 1 && tb[1].persen === 40 &&
        tb[2].sisa_hari === 10 && tb[2].persen === 100 && tb[2].status === "selesai",
      tb);

    const nb = notifDi(rb);
    cek("Notifikasi anggota1: terlambat (T1) lalu segera (T2), kalimat tanpa kata 'milik', T3 selesai tidak muncul",
      nb.map((n) => n.jenis).join() === "terlambat,segera" &&
        nb[0].pesan.includes('"T1"') && nb[1].pesan.includes('"T2"') &&
        nb.every((n) => !n.pesan.includes("milik")),
      nb);

    const tc = tugasDi(rc);
    const nc = notifDi(rc);
    cek("Luar1: tugas saya T4 lalu T5 (tanpa deadline paling bawah), notifikasi terlambat lalu tanpa_pembaruan",
      tc.map((t) => t.judul).join() === "T4,T5" && tc[1].sisa_hari === null &&
        nc.map((n) => n.jenis).join() === "terlambat,tanpa_pembaruan" &&
        nc[1].pesan.includes("belum ada pembaruan selama 5 hari"),
      { tc, nc });

    const na = notifDi(ra);
    cek("Ketua: tidak punya tugas sendiri, tapi dapat 4 notifikasi tugas anggota (urut terlambat, terlambat, segera, tanpa_pembaruan) dengan kata 'milik'",
      tugasDi(ra).length === 0 &&
        na.map((n) => n.jenis).join() === "terlambat,terlambat,segera,tanpa_pembaruan" &&
        na.every((n) => n.pesan.includes("milik")),
      na);

    cek("Orang asing: dashboard kosong (tanpa proyek, tugas, notifikasi)",
      ro.status === 200 && ro.data.proyek.length === 0 && ro.data.tugas_saya.length === 0 &&
        ro.data.notifikasi.length === 0 && ro.data.ringkasan.proyek === 0,
      ro.data);

    cek("Bentuk jawaban: hari_ini, notifikasi, peran, proyek, ringkasan, tugas_saya",
      Object.keys(ra.data).sort().join() === "hari_ini,notifikasi,peran,proyek,ringkasan,tugas_saya" &&
        ra.data.peran === "mahasiswa",
      Object.keys(ra.data));

    const v = await panggil(null, "GET", "/dashboard");
    cek("Tanpa login ditolak", v.status === 401 && v.data.error === "Belum login.", v);

    console.log(`\nSelesai: ${lulus} lulus, ${gagal} gagal.`);
  } catch (e) {
    console.log("Tidak bisa terhubung ke server. Sudah jalan di jendela pertama? Detail:", e.message);
  }
})();