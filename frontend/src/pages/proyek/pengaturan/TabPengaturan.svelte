<script>
  import { getOptionalRuntimeApi, getRuntimeApi } from "../../../lib/runtime-api.js";
  import { tick, untrack } from "svelte";
  import { api } from "../../../lib/app.js";
  import { proyekShell } from "../shell.svelte.js";
  import { STATUS_TUGAS } from "../tugas/tugas-util.js";
  import Ikon from "../tugas/Ikon.svelte";
  import { bukaDialog } from "../dialog-proyek.svelte.js";
  import { hapusCacheDashboard, muatUlangProyek } from "../aksi-util.js";

  const PETA_GALAT = {
    "Nama proyek wajib diisi.": "nama",
    "Nama proyek maksimal 100 karakter.": "nama",
    "Deskripsi proyek maksimal 2000 karakter.": "deskripsi",
    "Deadline harus berformat YYYY-MM-DD.": "deadline",
    "Mata kuliah tidak valid.": "course_id",
    "Mata kuliah tidak ditemukan atau tidak aktif.": "course_id",
  };

  let formEl;

  // Isi form. Nilai ini diambil ulang setiap data proyek dimuat (generasi naik), seperti tab legacy.
  let nama = $state("");
  let deskripsi = $state("");
  let deadline = $state("");
  let courseId = $state("");
  let opsiMatkul = $state([]);
  let galat = $state({});
  let pesan = $state("");
  let sibukSimpan = $state(false);
  let sibukArsip = $state(false);
  let sibukKeluar = $state(false);

  const proj = $derived(proyekShell.project);
  const user = $derived(proyekShell.user);
  const arsip = $derived(proj?.status === "arsip");
  const ketua = $derived(user?.role === "mahasiswa" && proj?.peran_proyek === "ketua");
  const bolehEdit = $derived(ketua && !arsip);
  const bolehArsip = $derived(ketua || user?.role === "admin");
  const bolehKeluar = $derived(!arsip && user?.role === "mahasiswa" && proj?.peran_proyek === "anggota");
  const bolehIcs = $derived(Boolean(proj?.deadline) || proyekShell.tugas.some((t) => Boolean(t.deadline)));
  const adaTindakan = $derived(bolehIcs || bolehArsip || bolehKeluar);
  const judulArsip = $derived(arsip ? "Buka kembali arsip" : "Arsipkan proyek");
  const infoArsip = $derived(arsip
    ? "Proyek aktif lagi dan bisa diubah."
    : "Proyek jadi hanya-baca. Data dan nilai tetap tersimpan.");

  $effect(() => {
    void proyekShell.generasi;
    const pr = untrack(() => proyekShell.project);
    if (!pr) return;
    untrack(() => {
      nama = pr.nama || "";
      deskripsi = pr.deskripsi || "";
      deadline = pr.deadline || "";
      galat = {};
      pesan = "";
    });
    if (!untrack(() => bolehEdit)) return;
    let batal = false;
    muatOpsiMatkul(pr).then((hasil) => {
      // Opsi dan nilai dipasang bersamaan agar pilihan mata kuliah terbaca saat daftar opsi berubah.
      if (!batal) {
        opsiMatkul = hasil.opsi;
        courseId = hasil.nilai;
      }
    });
    return () => {
      batal = true;
    };
  });

  async function muatOpsiMatkul(pr) {
    let courses = [];
    try {
      const res = await api("/api/projects/courses");
      courses = Array.isArray(res && res.courses) ? res.courses : [];
    } catch {
      courses = [];
    }
    const idSekarang = pr.course_id;
    const adaAktif = idSekarang && courses.some((c) => Number(c.id) === Number(idSekarang));
    const opsi = courses.map((c) => ({
      value: String(c.id),
      label: [c.kode, c.nama].filter(Boolean).join(" — ") || `Mata kuliah #${c.id}`,
    }));
    if (idSekarang && !adaAktif) {
      const label = [pr.course_kode, pr.course_nama].filter(Boolean).join(" — ") || "Mata kuliah tersimpan";
      opsi.push({ value: String(idSekarang), label: `${label} (nonaktif)` });
    }
    return { opsi, nilai: idSekarang ? String(idSekarang) : "" };
  }

  // Menandai kolom salah, menggetarkannya, dan memindahkan fokus ke kolom pertama.
  async function tampilkanGalat(g) {
    galat = g;
    await tick();
    let fokus = true;
    for (const kolom of Object.keys(g)) {
      const input = formEl.elements[kolom];
      if (!input) continue;
      getRuntimeApi("UI").picuAnimasi(input, "is-shake", 320);
      if (fokus) {
        input.focus();
        fokus = false;
      }
    }
  }

  async function simpan(e) {
    e.preventDefault();
    galat = {};
    pesan = "";
    const namaBersih = nama.trim();
    const deskripsiBersih = deskripsi.trim();
    const deadlineBersih = deadline.trim();

    const g = {};
    if (!namaBersih) g.nama = "Nama proyek wajib diisi.";
    else if (namaBersih.length > 100) g.nama = "Nama proyek maksimal 100 karakter.";
    if (deskripsiBersih.length > 2000) g.deskripsi = "Deskripsi proyek maksimal 2000 karakter.";
    if (deadlineBersih && !/^\d{4}-\d{2}-\d{2}$/.test(deadlineBersih)) {
      g.deadline = "Deadline harus berformat YYYY-MM-DD.";
    }
    if (Object.keys(g).length) {
      await tampilkanGalat(g);
      return;
    }

    sibukSimpan = true;
    try {
      await api(`/api/projects/${proyekShell.id}`, {
        method: "PATCH",
        body: {
          nama: namaBersih,
          deskripsi: deskripsiBersih,
          deadline: deadlineBersih,
          course_id: courseId ? Number(courseId) : null,
        },
      });
      getRuntimeApi("UI").toast("Perubahan proyek disimpan.", "success");
      await muatUlangProyek();
      getOptionalRuntimeApi("Topbar")?.dashboard?.(true).catch(() => {});
    } catch (err) {
      const kolom = PETA_GALAT[err.message];
      if (kolom) await tampilkanGalat({ [kolom]: err.message });
      else pesan = err.message;
    } finally {
      sibukSimpan = false;
    }
  }

  async function klikArsip() {
    const sudahArsip = arsip;
    const ok = await getRuntimeApi("UI").konfirmasi({
      judul: sudahArsip ? "Buka kembali arsip proyek?" : "Arsipkan proyek ini?",
      pesan: sudahArsip
        ? "Proyek akan kembali aktif dan tugas, progres, anggota, serta penilaian bisa diubah lagi."
        : "Proyek akan dikunci menjadi hanya-baca (portofolio & riwayat nilai tetap tersimpan). Kode undangan aktif akan dinonaktifkan.",
      labelYa: sudahArsip ? "Ya, buka kembali" : "Ya, arsipkan proyek",
      bahaya: false,
    });
    if (!ok) return;
    sibukArsip = true;
    try {
      const res = await api(`/api/projects/${proyekShell.id}/archive`, {
        method: "PATCH",
        body: { archived: !sudahArsip },
      });
      hapusCacheDashboard();
      getRuntimeApi("UI").toast(res.message || (sudahArsip ? "Proyek dibuka kembali." : "Proyek diarsipkan."), "success");
      await muatUlangProyek();
    } catch (err) {
      getRuntimeApi("UI").toast(err.message || "Gagal memperbarui status arsip proyek.", "error");
    } finally {
      sibukArsip = false;
    }
  }

  async function klikKeluar() {
    const tugasAktifSaya = proyekShell.tugas.filter((t) => t.pic_id === user.id && t.status !== "selesai");
    if (tugasAktifSaya.length > 0) {
      getRuntimeApi("UI").toast(
        `Kamu masih menjadi PIC pada ${tugasAktifSaya.length} tugas aktif. Minta ketua mengalihkan PIC terlebih dahulu sebelum keluar.`,
        "warning"
      );
      return;
    }
    const ok = await getRuntimeApi("UI").konfirmasi({
      judul: "Keluar dari proyek ini?",
      pesan: `Kamu akan keluar dari proyek "${proj ? proj.nama : ""}" dan tidak lagi memiliki akses ke proyek ini.`,
      labelYa: "Ya, keluar proyek",
      bahaya: true,
    });
    if (!ok) return;
    sibukKeluar = true;
    try {
      await api(`/api/projects/${proyekShell.id}/members/me`, { method: "DELETE" });
      hapusCacheDashboard();
      getRuntimeApi("UI").toast("Berhasil keluar dari proyek.", "success");
      location.replace("/proyek");
    } catch (err) {
      getRuntimeApi("UI").toast(err.message || "Gagal keluar dari proyek.", "error");
      sibukKeluar = false;
    }
  }

  function eksporIcs() {
    const komponen = getOptionalRuntimeApi("K");
    if (typeof komponen?.eksporIcs !== "function") {
      getRuntimeApi("UI").toast("Fitur ekspor kalender tidak tersedia.", "error");
      return;
    }
    const pr = proyekShell.project;
    const events = [];
    if (pr.deadline) {
      events.push({
        uid: `proj-${pr.id}-deadline`,
        tanggal: pr.deadline,
        judul: `[Proyek] ${pr.nama}`,
        deskripsi: pr.deskripsi || `Deadline proyek ${pr.nama}`,
      });
    }
    for (const t of proyekShell.tugas) {
      if (!t.deadline) continue;
      events.push({
        uid: `proj-${pr.id}-task-${t.id}`,
        tanggal: t.deadline,
        judul: `[${pr.nama}] ${t.judul}`,
        deskripsi: `PIC: ${t.pic_nama} · Bobot: ${t.bobot} · Status: ${(STATUS_TUGAS[t.status] && STATUS_TUGAS[t.status].label) || t.status}`,
      });
    }
    if (!events.length) {
      getRuntimeApi("UI").toast("Belum ada tanggal deadline untuk diekspor.", "info");
      return;
    }
    const slug = String(pr.nama || "proyek").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32) || "proyek";
    komponen.eksporIcs(`jadwal-${slug}.ics`, events);
    getRuntimeApi("UI").toast(`${events.length} jadwal deadline diekspor ke file .ics.`, "success");
  }
</script>

<div class="proj-settings" id="projSettingsRoot">
  <form class="panel proj-settings-form" id="formEditProyek" novalidate aria-labelledby="hDetailProyek" hidden={!bolehEdit} bind:this={formEl} onsubmit={simpan}>
    <div class="proj-settings-head">
      <h2 id="hDetailProyek">Detail proyek</h2>
      <p>Ubah isinya langsung, lalu tekan Simpan perubahan.</p>
    </div>
    <div id="pesanEditProyek" role="alert">
      {#if pesan}<div class="alert alert-error"><Ikon nama="alert-circle" /><p>{pesan}</p></div>{/if}
    </div>
    <div class="field">
      <label class="field-label" for="editProyekNama">Nama proyek</label>
      <input class="input" id="editProyekNama" name="nama" type="text" maxlength="100" autocomplete="off" required bind:value={nama}
        aria-invalid={galat.nama ? "true" : undefined} aria-describedby={galat.nama ? "formEditProyek-galat-nama" : undefined} />
      {#if galat.nama}<p class="field-error" id="formEditProyek-galat-nama"><Ikon nama="alert-circle" />{galat.nama}</p>{/if}
    </div>
    <div class="field">
      <label class="field-label" for="editProyekDeskripsi">Deskripsi <span class="opsional">(opsional)</span></label>
      <textarea class="input" id="editProyekDeskripsi" name="deskripsi" rows="3" maxlength="2000" bind:value={deskripsi}
        aria-invalid={galat.deskripsi ? "true" : undefined} aria-describedby={galat.deskripsi ? "formEditProyek-galat-deskripsi" : undefined}></textarea>
      {#if galat.deskripsi}<p class="field-error" id="formEditProyek-galat-deskripsi"><Ikon nama="alert-circle" />{galat.deskripsi}</p>{/if}
    </div>
    <div class="form-row">
      <div class="field">
        <label class="field-label" for="editProyekDeadline">Deadline <span class="opsional">(opsional)</span></label>
        <input class="input" id="editProyekDeadline" name="deadline" type="date" bind:value={deadline}
          aria-invalid={galat.deadline ? "true" : undefined} aria-describedby={galat.deadline ? "formEditProyek-galat-deadline" : undefined} />
        {#if galat.deadline}<p class="field-error" id="formEditProyek-galat-deadline"><Ikon nama="alert-circle" />{galat.deadline}</p>{/if}
      </div>
      <div class="field">
        <label class="field-label" for="editProyekCourse">Mata kuliah <span class="opsional">(opsional)</span></label>
        <select class="input" id="editProyekCourse" name="course_id" bind:value={courseId}
          aria-invalid={galat.course_id ? "true" : undefined} aria-describedby={galat.course_id ? "formEditProyek-galat-course_id" : undefined}>
          <option value="">Belum dipilih</option>
          {#each opsiMatkul as o (o.value)}
            <option value={o.value}>{o.label}</option>
          {/each}
        </select>
        {#if galat.course_id}<p class="field-error" id="formEditProyek-galat-course_id"><Ikon nama="alert-circle" />{galat.course_id}</p>{/if}
      </div>
    </div>
    <div class="proj-settings-foot">
      <button class="btn btn-primary" id="simpanEditProyek" type="submit" disabled={sibukSimpan} aria-busy={sibukSimpan ? "true" : undefined}>Simpan perubahan</button>
    </div>
  </form>

  <section class="panel proj-actions" id="projActions" aria-labelledby="hTindakanProyek" hidden={!adaTindakan}>
    <h2 id="hTindakanProyek">Tindakan proyek</h2>
    <div class="proj-action-row" id="rowEksporIcsProyek" hidden={!bolehIcs}>
      <div class="proj-action-copy">
        <strong>Ekspor kalender</strong>
        <p>Simpan deadline proyek dan tugas ke file .ics.</p>
      </div>
      <button class="btn btn-secondary btn-sm" id="btnEksporIcsProyek" type="button" onclick={eksporIcs}>
        <Ikon nama="calendar" />Ekspor .ics
      </button>
    </div>
    <div class="proj-action-row" id="rowArsipProyek" hidden={!bolehArsip}>
      <div class="proj-action-copy">
        <strong id="judulArsipProyek">{judulArsip}</strong>
        <p id="infoArsipProyek">{infoArsip}</p>
      </div>
      <button class="btn btn-secondary btn-sm" id="btnArsipProyek" type="button" disabled={sibukArsip} aria-busy={sibukArsip ? "true" : undefined} onclick={klikArsip}>
        <Ikon nama="folder" /><span id="labelArsipProyek">{judulArsip}</span>
      </button>
    </div>
    <div class="proj-action-row" id="rowKeluarProyek" hidden={!bolehKeluar}>
      <div class="proj-action-copy">
        <strong>Keluar proyek</strong>
        <p>Kamu tidak lagi punya akses ke proyek ini.</p>
      </div>
      <button class="btn btn-quiet btn-danger btn-sm" id="btnKeluarProyek" type="button" disabled={sibukKeluar} aria-busy={sibukKeluar ? "true" : undefined} onclick={klikKeluar}>
        <Ikon nama="log-out" />Keluar proyek
      </button>
    </div>
  </section>

  <div class="proj-danger-zone" id="projDangerZone" hidden={!bolehEdit}>
    <div class="proj-danger-copy">
      <strong>Hapus proyek</strong>
      <p>Salah membuat proyek? Hapus proyek ini beserta seluruh tugas, progres, diskusi, dan kode undangan secara permanen.</p>
    </div>
    <button class="btn btn-quiet btn-danger btn-sm" id="btnBukaHapusProyek" type="button" onclick={() => bukaDialog("hapus")}>Hapus proyek</button>
  </div>

  <div class="proj-settings-empty" id="projSettingsKosong" hidden={bolehEdit || adaTindakan}>
    <Ikon nama="check-circle" />
    <p>Tidak ada pengaturan untuk peran akun ini.</p>
  </div>
</div>
