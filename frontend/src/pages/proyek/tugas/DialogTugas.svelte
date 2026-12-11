<script>
  import { getRuntimeApi } from "../../../lib/runtime-api.js";
  import { onDestroy, onMount, tick, untrack } from "svelte";
  import { api } from "../../../lib/app.js";
  import { proyekShell } from "../shell.svelte.js";
  import { dialogTugas, muatUtama, tutupDialogTugas } from "../aksi-tugas.svelte.js";
  import { tugasUi } from "./tugas-state.svelte.js";
  import { parsePrasyaratTeks } from "./tugas-util.js";
  import Ikon from "./Ikon.svelte";

  // Pesan galat dari server dipetakan ke kolom formulir yang bersangkutan.
  const PETA_GALAT_TUGAS = {
    "Judul tugas wajib diisi.": "judul",
    "Judul maksimal 150 karakter.": "judul",
    "PIC harus anggota proyek ini.": "pic_id",
    "PIC harus akun mahasiswa aktif.": "pic_id",
    "PIC tidak dapat diubah karena tugas sudah memiliki catatan progres.": "pic_id",
    "PIC tidak dapat diubah karena tugas sudah selesai.": "pic_id",
    "Bobot harus bilangan bulat 1 sampai 10.": "bobot",
    "Deadline harus berformat YYYY-MM-DD.": "deadline",
    "Nama tahap maksimal 60 karakter.": "tahap",
    "Urutan tahap harus bilangan bulat 1 sampai 15.": "urutan_tahap",
    "Tanggal mulai harus berformat YYYY-MM-DD.": "tanggal_mulai",
    "Tanggal mulai tidak boleh melewati deadline.": "tanggal_mulai",
    "Format prasyarat tahap tidak valid.": "prasyarat_tahap",
    "Prasyarat tahap harus berupa nomor tahap 1 sampai 15.": "prasyarat_tahap",
    "Prasyarat tahap harus merujuk tahap sebelumnya.": "prasyarat_tahap",
    "Maksimal 5 prasyarat tahap per tugas.": "prasyarat_tahap",
  };
  const KOLOM_ROADMAP = ["tahap", "urutan_tahap", "tanggal_mulai", "prasyarat_tahap"];

  let dlg = $state(null);
  // Elemen kolom, untuk fokus dan getar saat ada galat.
  const ref = {};
  let editId = null;

  let sedangUbah = $state(false);
  let judul = $state("");
  let deskripsi = $state("");
  let picId = $state("");
  let bobot = $state("");
  let deadline = $state("");
  let tahap = $state("");
  let urutanTahap = $state("");
  let tanggalMulai = $state("");
  let prasyarat = $state("");
  let subtaskTeks = $state("");
  let draftSubtasks = $state([]);
  let roadmapTerbuka = $state(false);
  let galat = $state({});
  let pesan = $state("");
  let sibuk = $state(false);

  const anggota = $derived(proyekShell.anggota);
  const daftarTahap = $derived([
    ...new Set(proyekShell.tugas.map((item) => String(item.tahap || "").trim()).filter(Boolean)),
  ]);

  $effect(() => {
    const buka = dialogTugas.buka;
    void dialogTugas.sesi;
    if (!dlg) return;
    if (buka) untrack(() => bukaForm(dialogTugas.tugas));
    else if (dlg.open) dlg.close();
  });

  onMount(() => getRuntimeApi("UI").pasangDialog(dlg));
  onDestroy(() => tutupDialogTugas());

  function bukaForm(t) {
    editId = t ? t.id : null;
    sedangUbah = Boolean(t);
    judul = t ? t.judul : "";
    deskripsi = t ? t.deskripsi ?? "" : "";
    picId = t ? String(t.pic_id) : "";
    bobot = t ? String(t.bobot) : "";
    deadline = t ? t.deadline || "" : "";
    tahap = t ? t.tahap || "" : "";
    urutanTahap = t && t.urutan_tahap ? String(t.urutan_tahap) : "";
    tanggalMulai = t ? t.tanggal_mulai || "" : "";
    prasyarat = t && Array.isArray(t.prasyarat_tahap) && t.prasyarat_tahap.length ? t.prasyarat_tahap.join(", ") : "";
    subtaskTeks = "";
    draftSubtasks = t && Array.isArray(t.subtasks)
      ? t.subtasks.map((s, idx) => ({ id: s.id || `st-${idx + 1}`, teks: String(s.teks || ""), selesai: Boolean(s.selesai) }))
      : [];
    galat = {};
    pesan = "";
    const adaMetaRoadmap = Boolean(
      t && (t.tahap || t.urutan_tahap || t.tanggal_mulai || (Array.isArray(t.prasyarat_tahap) && t.prasyarat_tahap.length))
    );
    roadmapTerbuka = adaMetaRoadmap || tugasUi.view === "roadmap";
    if (!dlg.open) dlg.showModal();
    ref.judul?.focus();
  }

  function tambahSubtask() {
    const teks = subtaskTeks.replace(/\s+/g, " ").trim();
    if (!teks) return;
    if (draftSubtasks.length >= 20) {
      getRuntimeApi("UI").toast("Maksimal 20 subtask per tugas.", "warning");
      return;
    }
    draftSubtasks.push({ id: `st-${Date.now()}-${draftSubtasks.length + 1}`, teks: teks.slice(0, 160), selesai: false });
    subtaskTeks = "";
    ref.subtask?.focus();
  }

  // Menandai kolom yang salah, menggetarkannya, lalu fokus ke kolom pertama.
  async function tampilkanGalat(baru) {
    galat = baru;
    await tick();
    let pertama = null;
    for (const kolom of Object.keys(baru)) {
      const el = ref[kolom];
      if (!el) continue;
      getRuntimeApi("UI").picuAnimasi(el, "is-shake", 320);
      if (!pertama) pertama = el;
    }
    pertama?.focus();
  }

  async function kirim(e) {
    e.preventDefault();
    galat = {};
    pesan = "";

    const galatBaru = {};
    if (!judul.trim()) galatBaru.judul = "Judul tugas wajib diisi.";
    if (!picId) galatBaru.pic_id = "Pilih penanggung jawab tugas.";
    const bobotNum = Number(bobot);
    if (bobot === "" || !Number.isInteger(bobotNum) || bobotNum < 1 || bobotNum > 10) {
      galatBaru.bobot = "Bobot harus bilangan bulat 1 sampai 10.";
    }
    const urutanRaw = String(urutanTahap || "").trim();
    const urutanNum = urutanRaw ? Number(urutanRaw) : null;
    if (urutanRaw && (!Number.isInteger(urutanNum) || urutanNum < 1 || urutanNum > 15)) {
      galatBaru.urutan_tahap = "Urutan tahap harus bilangan bulat 1 sampai 15.";
    }
    const mulaiStr = String(tanggalMulai || "").trim();
    const dlStr = String(deadline || "").trim();
    if (mulaiStr && dlStr && mulaiStr > dlStr) {
      galatBaru.tanggal_mulai = "Tanggal mulai tidak boleh melewati deadline.";
    }
    const parsedDeps = parsePrasyaratTeks(prasyarat);
    if (parsedDeps === null) {
      galatBaru.prasyarat_tahap = "Prasyarat tahap harus berupa nomor tahap 1 sampai 15.";
    } else if (urutanNum && parsedDeps.some((p) => p >= urutanNum)) {
      galatBaru.prasyarat_tahap = "Prasyarat tahap harus merujuk tahap sebelumnya.";
    }
    if (Object.keys(galatBaru).length) {
      if (KOLOM_ROADMAP.some((k) => galatBaru[k])) roadmapTerbuka = true;
      await tampilkanGalat(galatBaru);
      return;
    }

    if (subtaskTeks.trim()) tambahSubtask();

    const payload = {
      judul,
      deskripsi,
      pic_id: picId,
      bobot,
      deadline: dlStr,
      tahap: String(tahap || "").trim(),
      urutan_tahap: urutanNum,
      tanggal_mulai: mulaiStr,
      prasyarat_tahap: parsedDeps || [],
      subtasks: draftSubtasks.map((s) => ({ id: s.id, teks: s.teks, selesai: Boolean(s.selesai) })),
    };

    sibuk = true;
    try {
      const url = `/api/projects/${proyekShell.id}/tasks` + (editId ? "/" + editId : "");
      await api(url, { method: editId ? "PATCH" : "POST", body: payload });
      tutupDialogTugas();
      getRuntimeApi("UI").toast(editId ? "Perubahan tugas disimpan." : `Tugas "${judul.trim()}" ditambahkan.`, "success");
      await muatUtama();
    } catch (err) {
      const kolom = PETA_GALAT_TUGAS[err.message];
      if (kolom) {
        if (KOLOM_ROADMAP.includes(kolom)) roadmapTerbuka = true;
        await tampilkanGalat({ [kolom]: err.message });
      } else {
        pesan = err.message;
      }
    } finally {
      sibuk = false;
    }
  }
</script>

<dialog class="dialog" id="dlgTugas" aria-labelledby="judulDlgTugas" bind:this={dlg}
  onclose={() => { if (dialogTugas.buka) tutupDialogTugas(); }}>
  <div class="dialog-head">
    <h2 id="judulDlgTugas">{sedangUbah ? "Ubah tugas" : "Tambah tugas"}</h2>
    <button class="icon-btn" id="tutupTugas" type="button" aria-label="Tutup" onclick={() => tutupDialogTugas()}><Ikon nama="x" /></button>
  </div>
  <form id="formTugas" novalidate onsubmit={kirim}>
    <div class="dialog-body">
      <div id="pesanTugas" role="alert">
        {#if pesan}<div class="alert alert-error"><Ikon nama="alert-circle" /><p>{pesan}</p></div>{/if}
      </div>
      <div class="field">
        <label class="field-label" for="tugasJudul">Judul tugas</label>
        <input class="input" id="tugasJudul" name="judul" type="text" maxlength="150" autocomplete="off" required
          aria-invalid={galat.judul ? "true" : undefined}
          aria-describedby={galat.judul ? "formTugas-galat-judul" : undefined}
          bind:value={judul} bind:this={ref.judul} />
        {#if galat.judul}<p class="field-error" id="formTugas-galat-judul"><Ikon nama="alert-circle" />{galat.judul}</p>{/if}
      </div>
      <div class="field">
        <label class="field-label" for="tugasDeskripsi">Deskripsi <span class="opsional">(opsional)</span></label>
        <textarea class="input" id="tugasDeskripsi" name="deskripsi" rows="3" bind:value={deskripsi}></textarea>
      </div>
      <div class="field">
        <label class="field-label" for="tugasPic">PIC (penanggung jawab)</label>
        <select class="input" id="tugasPic" name="pic_id" required bind:value={picId} bind:this={ref.pic_id}
          aria-invalid={galat.pic_id ? "true" : undefined}
          aria-describedby={galat.pic_id ? "formTugas-galat-pic_id" : undefined}>
          <option value="">Pilih PIC...</option>
          {#each anggota as a (a.id)}
            <option value={String(a.id)}>{a.nama}</option>
          {/each}
        </select>
        {#if galat.pic_id}<p class="field-error" id="formTugas-galat-pic_id"><Ikon nama="alert-circle" />{galat.pic_id}</p>{/if}
      </div>
      <div class="form-row">
        <div class="field">
          <label class="field-label" for="tugasBobot">Bobot (1 sampai 10)</label>
          <input class="input" id="tugasBobot" name="bobot" type="number" inputmode="numeric" required
            aria-describedby={galat.bobot ? "hintBobot formTugas-galat-bobot" : "hintBobot"}
            aria-invalid={galat.bobot ? "true" : undefined}
            value={bobot} oninput={(e) => (bobot = e.currentTarget.value)} bind:this={ref.bobot} />
          <p class="field-hint" id="hintBobot">Makin besar, makin berpengaruh pada skor.</p>
          {#if galat.bobot}<p class="field-error" id="formTugas-galat-bobot"><Ikon nama="alert-circle" />{galat.bobot}</p>{/if}
        </div>
        <div class="field">
          <label class="field-label" for="tugasDeadline">Deadline <span class="opsional">(opsional)</span></label>
          <input class="input" id="tugasDeadline" name="deadline" type="date" bind:value={deadline} bind:this={ref.deadline}
            aria-invalid={galat.deadline ? "true" : undefined}
            aria-describedby={galat.deadline ? "formTugas-galat-deadline" : undefined} />
          {#if galat.deadline}<p class="field-error" id="formTugas-galat-deadline"><Ikon nama="alert-circle" />{galat.deadline}</p>{/if}
        </div>
      </div>
      <div class="field">
        <label class="field-label" for="tugasSubtaskInput">Checklist subtask <span class="opsional">(opsional, maks. 20)</span></label>
        <div class="subtask-editor-row">
          <input class="input" id="tugasSubtaskInput" type="text" maxlength="160" placeholder="Tambah langkah kerja yang bisa dicentang PIC..." autocomplete="off"
            bind:value={subtaskTeks} bind:this={ref.subtask}
            onkeydown={(e) => { if (e.key === "Enter") { e.preventDefault(); tambahSubtask(); } }} />
          <button class="btn btn-secondary btn-sm" id="btnTambahSubtaskTugas" type="button" onclick={tambahSubtask}>Tambah</button>
        </div>
        <ul class="subtask-editor-list" id="tugasSubtaskList" aria-label="Daftar subtask tugas">
          {#each draftSubtasks as st, idx (idx)}
            <li class="subtask-editor-item">
              <label class="subtask-editor-label">
                <input type="checkbox" bind:checked={st.selesai} aria-label={"Tandai selesai: " + st.teks} />
                <span>{st.teks}</span>
              </label>
              <button type="button" class="icon-btn" aria-label={"Hapus subtask " + st.teks}
                onclick={() => draftSubtasks.splice(idx, 1)}><Ikon nama="x" /></button>
            </li>
          {/each}
        </ul>
      </div>
      <details class="task-roadmap-details" id="tugasRoadmapDetails" open={roadmapTerbuka}
        ontoggle={(e) => (roadmapTerbuka = e.currentTarget.open)}>
        <summary>Jadwal &amp; tahap roadmap <span class="opsional">(opsional)</span></summary>
        <div class="task-roadmap-fields">
          <div class="form-row">
            <div class="field">
              <label class="field-label" for="tugasTahap">Nama tahap</label>
              <input class="input" id="tugasTahap" name="tahap" type="text" maxlength="60" list="daftarTahapProyek"
                placeholder="Mis. Riset &amp; Pengumpulan Data" autocomplete="off"
                bind:value={tahap} bind:this={ref.tahap}
                aria-invalid={galat.tahap ? "true" : undefined}
                aria-describedby={galat.tahap ? "formTugas-galat-tahap" : undefined} />
              <datalist id="daftarTahapProyek">
                {#each daftarTahap as nama (nama)}
                  <option value={nama}></option>
                {/each}
              </datalist>
              {#if galat.tahap}<p class="field-error" id="formTugas-galat-tahap"><Ikon nama="alert-circle" />{galat.tahap}</p>{/if}
            </div>
            <div class="field">
              <label class="field-label" for="tugasUrutanTahap">Urutan tahap (1–15)</label>
              <input class="input" id="tugasUrutanTahap" name="urutan_tahap" type="number" min="1" max="15" inputmode="numeric" placeholder="Mis. 1"
                value={urutanTahap} oninput={(e) => (urutanTahap = e.currentTarget.value)} bind:this={ref.urutan_tahap}
                aria-invalid={galat.urutan_tahap ? "true" : undefined}
                aria-describedby={galat.urutan_tahap ? "formTugas-galat-urutan_tahap" : undefined} />
              {#if galat.urutan_tahap}<p class="field-error" id="formTugas-galat-urutan_tahap"><Ikon nama="alert-circle" />{galat.urutan_tahap}</p>{/if}
            </div>
          </div>
          <div class="form-row">
            <div class="field">
              <label class="field-label" for="tugasMulai">Tanggal mulai</label>
              <input class="input" id="tugasMulai" name="tanggal_mulai" type="date"
                bind:value={tanggalMulai} bind:this={ref.tanggal_mulai}
                aria-invalid={galat.tanggal_mulai ? "true" : undefined}
                aria-describedby={galat.tanggal_mulai ? "formTugas-galat-tanggal_mulai" : undefined} />
              {#if galat.tanggal_mulai}<p class="field-error" id="formTugas-galat-tanggal_mulai"><Ikon nama="alert-circle" />{galat.tanggal_mulai}</p>{/if}
            </div>
            <div class="field">
              <label class="field-label" for="tugasPrasyarat">Prasyarat tahap</label>
              <input class="input" id="tugasPrasyarat" name="prasyarat_tahap" type="text" maxlength="30" placeholder="Mis. 1 atau 1, 2" autocomplete="off"
                aria-describedby={galat.prasyarat_tahap ? "hintPrasyarat formTugas-galat-prasyarat_tahap" : "hintPrasyarat"}
                aria-invalid={galat.prasyarat_tahap ? "true" : undefined}
                bind:value={prasyarat} bind:this={ref.prasyarat_tahap} />
              <p class="field-hint" id="hintPrasyarat">Nomor tahap sebelumnya, pisahkan koma.</p>
              {#if galat.prasyarat_tahap}<p class="field-error" id="formTugas-galat-prasyarat_tahap"><Ikon nama="alert-circle" />{galat.prasyarat_tahap}</p>{/if}
            </div>
          </div>
        </div>
      </details>
    </div>
    <div class="dialog-foot">
      <button class="btn btn-secondary" id="batalTugas" type="button" onclick={() => tutupDialogTugas()}>Batal</button>
      <button class="btn btn-primary" id="simpanTugas" type="submit" disabled={sibuk} aria-busy={sibuk ? "true" : undefined}>
        {sedangUbah ? "Simpan perubahan" : "Tambah tugas"}
      </button>
    </div>
  </form>
</dialog>
