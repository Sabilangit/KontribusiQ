const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

// Chunk malas detail proyek gagal muat (jaringan putus/chunk lama hilang
// sesudah deploy) tidak boleh jadi dialog mati permanen atau skeleton abadi:
// callback gagal dipanggil (toast/keadaan galat + reset state oleh pemanggil)
// dan percobaan berikutnya benar-benar memuat lagi.
test("muatKomponenMalas: gagal memanggil callback gagal dan bisa dicoba lagi", async () => {
  const { muatKomponenMalas } = await import("../frontend/src/pages/proyek/muat-malas.js");

  let percobaan = 0;
  let suksesDengan = null;
  let gagal = 0;
  const pemuat = async () => {
    percobaan += 1;
    if (percobaan === 1) throw new Error("chunk hilang");
    return { default: "Komponen" };
  };
  const opsi = {
    sukses: (komponen) => { suksesDengan = komponen; },
    gagal: () => { gagal += 1; },
  };

  assert.equal(await muatKomponenMalas("uji-gagal", pemuat, opsi), false);
  assert.equal(gagal, 1);
  assert.equal(suksesDengan, null);

  // Klik berikutnya mencoba lagi (kunci in-flight sudah dilepas).
  assert.equal(await muatKomponenMalas("uji-gagal", pemuat, opsi), true);
  assert.equal(percobaan, 2);
  assert.equal(suksesDengan, "Komponen");
  assert.equal(gagal, 1);
});

test("muatKomponenMalas: panggilan bersamaan kunci sama digabung satu percobaan", async () => {
  const { muatKomponenMalas } = await import("../frontend/src/pages/proyek/muat-malas.js");
  let percobaan = 0;
  let lepas;
  const pemuat = () => {
    percobaan += 1;
    return new Promise((resolve) => { lepas = () => resolve({ default: "X" }); });
  };
  const opsi = { sukses: () => {}, gagal: () => assert.fail("tidak boleh gagal") };
  const pertama = muatKomponenMalas("uji-bersamaan", pemuat, opsi);
  const kedua = muatKomponenMalas("uji-bersamaan", pemuat, opsi);
  lepas();
  assert.equal(await pertama, true);
  assert.equal(await kedua, false);
  assert.equal(percobaan, 1);
});

// Kontrak pemanggil: semua pemuat malas di tiga berkas detail proyek lewat
// helper ber-catch, dengan reset state/toast/keadaan galat pada kegagalan.
test("semua pemuat malas detail proyek punya jalur gagal (toast/reset/galat-coba-lagi)", () => {
  const baca = (rel) => fs.readFileSync(path.join(__dirname, "..", "frontend", "src", rel), "utf8");
  const main = baca("pages/proyek/Main.svelte");
  const dialogs = baca("pages/proyek/Dialogs.svelte");
  const tabTugas = baca("pages/proyek/tugas/TabTugas.svelte");

  for (const [nama, sumber] of [["Main", main], ["Dialogs", dialogs], ["TabTugas", tabTugas]]) {
    assert.doesNotMatch(sumber, /\.then\(\(m\) =>/, `${nama}: tidak ada import() malas tanpa catch`);
    assert.match(sumber, /muatKomponenMalas\(/, `${nama}: memakai helper ber-catch`);
    assert.match(sumber, /gagal: \(\) => \{/, `${nama}: punya handler gagal`);
  }

  // Tab: keadaan galat + coba lagi; dialog proyek/detail: toast + reset.
  assert.match(main, /galatTab\[k\]/);
  assert.match(main, /cobaLagiTab\(k\)/);
  assert.match(main, /toastGagalMuat\("Gagal memuat dialog\./);
  assert.match(main, /tutupDialog\(\)/);
  assert.match(main, /toastGagalMuat\("Gagal memuat detail tugas\./);
  assert.match(main, /tutupDetail\(\)/);

  // Dialog tugas/AI: toast + reset buka per sesi.
  assert.match(dialogs, /tutupDialogTugas\(\)/);
  assert.match(dialogs, /tutupDialogAiTugas\(\)/);
  assert.equal((dialogs.match(/toastGagalMuat\(/g) || []).length, 2);

  // Kanban/Roadmap: keadaan galat tampilan + coba lagi.
  assert.match(tabTugas, /galatTampilan\[tugasUi\.view\]/);
  assert.match(tabTugas, /cobaLagiTampilan\(tugasUi\.view\)/);
});
