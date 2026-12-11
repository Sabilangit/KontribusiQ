<script>
  import { getRuntimeApi } from "../../lib/runtime-api.js";
  import {
    ind,
    tutupDialog,
    simpanForm,
    buatSubtugasAi,
    tambahSubtugas,
    hapusSubtugas,
    clearError,
  } from "./individu.svelte.js";

  // Identitas objek form tetap sama sepanjang hidup halaman (lihat resetIndividu), jadi aman diikat langsung.
  const f = ind.form;

  let dlgEl = $state();
  let inputSubtugas = $state();
  let subInput = $state("");

  // Dialog dibuka dan ditutup lewat state; <dialog> dengan showModal() memberi fokus terkunci dan Esc.
  $effect(() => {
    if (!dlgEl) return;
    if (ind.dialogOpen) {
      if (!dlgEl.open) {
        subInput = "";
        dlgEl.showModal();
        dlgEl.querySelector("#inputJudul")?.focus();
      }
    } else if (dlgEl.open) {
      dlgEl.close();
    }
  });

  function focusField(kolom) {
    dlgEl?.querySelector(`[name="${kolom}"]`)?.focus();
  }

  function tambahDariInput() {
    if (tambahSubtugas(subInput)) {
      subInput = "";
      inputSubtugas?.focus();
    }
  }

  function onEnterSubtugas(event) {
    if (event.key === "Enter") {
      event.preventDefault();
      tambahDariInput();
    }
  }

  async function onSubmit(event) {
    event.preventDefault();
    const hasil = await simpanForm(subInput);
    if (hasil?.field) focusField(hasil.field);
  }

  async function onAi() {
    const hasil = await buatSubtugasAi();
    if (hasil?.field) focusField(hasil.field);
  }

  function onInput(event) {
    if (event.target?.name) clearError(event.target.name);
  }

  function onTautanBlur() {
    f.tautan_url = getRuntimeApi("UI").normalisasiTautan(f.tautan_url);
  }

  function onBackdropClick(event) {
    if (event.target === dlgEl) tutupDialog();
  }
</script>

{#snippet galat(kolom)}
  {#if ind.errors[kolom]}
    <p class="field-error" id="formTugas-galat-{kolom}">
      <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#alert-circle"/></svg>{ind.errors[kolom]}
    </p>
  {/if}
{/snippet}

<dialog
  class="dialog"
  id="dlgTugas"
  aria-labelledby="judulDlgTugas"
  aria-modal="true"
  bind:this={dlgEl}
  oncancel={() => tutupDialog()}
  onclick={onBackdropClick}
>
  <div class="dialog-head">
    <h2 id="judulDlgTugas">{ind.editId === null ? "Tambah tugas individu" : "Ubah tugas individu"}</h2>
    <button class="icon-btn" id="tutupDlgTugas" type="button" aria-label="Tutup" onclick={() => tutupDialog()}>
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#x"/></svg>
    </button>
  </div>
  <form id="formTugas" novalidate onsubmit={onSubmit} oninput={onInput}>
    <div class="dialog-body">
      <div id="pesanForm" role="alert">
        {#if ind.formMessage}
          <div class="alert alert-error">
            <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#alert-circle"/></svg>
            <p>{ind.formMessage}</p>
          </div>
        {/if}
      </div>

      <div class="field">
        <label class="field-label" for="inputJudul">Judul tugas</label>
        <input
          class="input"
          id="inputJudul"
          name="judul"
          type="text"
          maxlength="150"
          autocomplete="off"
          placeholder="Contoh: Makalah Sistem Terdistribusi"
          required
          bind:value={f.judul}
          aria-invalid={ind.errors.judul ? "true" : undefined}
          aria-describedby={ind.errors.judul ? "formTugas-galat-judul" : undefined}
        />
        {@render galat("judul")}
      </div>

      <div class="field">
        <label class="field-label" for="inputMataKuliah">Mata kuliah / subjek <span class="opsional">(opsional)</span></label>
        <input
          class="input"
          id="inputMataKuliah"
          name="mata_kuliah"
          type="text"
          maxlength="100"
          list="daftarMataKuliah"
          autocomplete="off"
          placeholder="Contoh: Pemrograman Web"
          bind:value={f.mata_kuliah}
          aria-invalid={ind.errors.mata_kuliah ? "true" : undefined}
          aria-describedby={ind.errors.mata_kuliah ? "formTugas-galat-mata_kuliah" : undefined}
        />
        <datalist id="daftarMataKuliah">
          {#each ind.courses as c, ci (ci)}
            <option value={c.nama}>{c.kode} — {c.nama}</option>
          {/each}
        </datalist>
        {@render galat("mata_kuliah")}
      </div>

      <div class="field-grid">
        <div class="field">
          <label class="field-label" for="inputDeadlineTanggal">Tanggal deadline</label>
          <input
            class="input"
            id="inputDeadlineTanggal"
            name="deadline_tanggal"
            type="date"
            required
            bind:value={f.deadline_tanggal}
            aria-invalid={ind.errors.deadline_tanggal ? "true" : undefined}
            aria-describedby={ind.errors.deadline_tanggal ? "formTugas-galat-deadline_tanggal" : undefined}
          />
          {@render galat("deadline_tanggal")}
        </div>
        <div class="field">
          <label class="field-label" for="inputDeadlineWaktu">Waktu deadline <span class="opsional">(opsional)</span></label>
          <input
            class="input"
            id="inputDeadlineWaktu"
            name="deadline_waktu"
            type="time"
            bind:value={f.deadline_waktu}
            aria-invalid={ind.errors.deadline_waktu ? "true" : undefined}
            aria-describedby={ind.errors.deadline_waktu ? "formTugas-galat-deadline_waktu" : undefined}
          />
          <p class="field-hint">Kosongkan bila berlaku hingga akhir hari.</p>
          {@render galat("deadline_waktu")}
        </div>
      </div>

      <div class="field-grid">
        <div class="field">
          <label class="field-label" for="inputPrioritas">Prioritas</label>
          <select
            class="input"
            id="inputPrioritas"
            name="prioritas"
            bind:value={f.prioritas}
            aria-invalid={ind.errors.prioritas ? "true" : undefined}
            aria-describedby={ind.errors.prioritas ? "formTugas-galat-prioritas" : undefined}
          >
            <option value="rendah">Rendah</option>
            <option value="sedang">Sedang</option>
            <option value="tinggi">Tinggi</option>
          </select>
          {@render galat("prioritas")}
        </div>
        <div class="field">
          <label class="field-label" for="inputStatus">Status pengerjaan</label>
          <select
            class="input"
            id="inputStatus"
            name="status"
            bind:value={f.status}
            aria-invalid={ind.errors.status ? "true" : undefined}
            aria-describedby={ind.errors.status ? "formTugas-galat-status" : undefined}
          >
            <option value="belum_dikerjakan">Belum dikerjakan</option>
            <option value="sedang_dikerjakan">Sedang dikerjakan</option>
            <option value="selesai">Selesai</option>
          </select>
          <p class="field-hint">Status terlambat terdeteksi otomatis dari tenggat.</p>
          {@render galat("status")}
        </div>
      </div>

      <div class="field">
        <label class="field-label" for="inputPengulangan">Pengulangan <span class="opsional">(opsional)</span></label>
        <select class="input" id="inputPengulangan" name="pengulangan" bind:value={f.pengulangan}>
          <option value="tidak">Tidak berulang</option>
          <option value="harian">Setiap hari</option>
          <option value="mingguan">Setiap minggu</option>
          <option value="bulanan">Setiap bulan</option>
        </select>
        <p class="field-hint">Saat ditandai selesai, jadwal berikutnya akan dibuat otomatis.</p>
      </div>

      <div class="field">
        <label class="field-label" for="inputDeskripsi">Deskripsi / catatan <span class="opsional">(opsional)</span></label>
        <textarea
          class="input"
          id="inputDeskripsi"
          name="deskripsi"
          rows="3"
          maxlength="2000"
          placeholder="Tambahkan rincian tugas atau catatan pengumpulan..."
          bind:value={f.deskripsi}
          aria-invalid={ind.errors.deskripsi ? "true" : undefined}
          aria-describedby={ind.errors.deskripsi ? "formTugas-galat-deskripsi" : undefined}
        ></textarea>
        {@render galat("deskripsi")}
      </div>

      <div class="field">
        <label class="field-label" for="inputTautan">Tautan referensi / LMS <span class="opsional">(opsional)</span></label>
        <input
          class="input"
          id="inputTautan"
          name="tautan_url"
          type="url"
          maxlength="500"
          autocomplete="off"
          placeholder="https://classroom.google.com/..."
          bind:value={f.tautan_url}
          onblur={onTautanBlur}
          aria-invalid={ind.errors.tautan_url ? "true" : undefined}
          aria-describedby={ind.errors.tautan_url ? "formTugas-galat-tautan_url" : undefined}
        />
        {@render galat("tautan_url")}
      </div>

      <div class="field">
        <div class="subtask-field-head">
          <label class="field-label" for="inputSubtugasBaru">Checklist sub-tugas <span class="opsional">(opsional, maks. 20)</span></label>
          <button
            class="btn btn-quiet btn-sm btn-ai-subtask"
            id="btnAiSubtugas"
            type="button"
            disabled={ind.aiBusy}
            aria-busy={ind.aiBusy ? "true" : undefined}
            onclick={onAi}
          >{ind.aiBusy ? "Membuat langkah..." : "Buat sub-tugas (AI)"}</button>
        </div>
        <p class="field-hint">Isi judul tugas dulu, lalu klik <strong>Buat sub-tugas (AI)</strong> untuk memecahnya otomatis jadi 4–6 langkah.</p>
        <div class="subtask-add-row">
          <input
            class="input"
            id="inputSubtugasBaru"
            type="text"
            maxlength="150"
            autocomplete="off"
            placeholder="Tambah langkah (mis. Cari referensi, Buat draf)..."
            bind:value={subInput}
            bind:this={inputSubtugas}
            onkeydown={onEnterSubtugas}
          />
          <button class="btn btn-secondary btn-sm" id="btnTambahSubtugas" type="button" onclick={tambahDariInput}>Tambah</button>
        </div>
        <ul class="subtask-form-list" id="daftarSubtugasForm" aria-label="Daftar langkah sub-tugas">
          {#each ind.subtasks as s, idx (s.id)}
            <li class="subtask-form-item" class:is-checked={s.selesai}>
              <label class="subtask-form-label">
                <input type="checkbox" bind:checked={s.selesai} />
                <span>{s.teks}</span>
              </label>
              <button class="icon-btn" type="button" aria-label="Hapus langkah {s.teks}" onclick={() => hapusSubtugas(idx)}>
                <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#x"/></svg>
              </button>
            </li>
          {/each}
        </ul>
      </div>
    </div>
    <div class="dialog-foot">
      <button class="btn btn-secondary" id="batalDlgTugas" type="button" onclick={() => tutupDialog()}>Batal</button>
      <button
        class="btn btn-primary"
        id="simpanDlgTugas"
        type="submit"
        disabled={ind.saving}
        aria-busy={ind.saving ? "true" : undefined}
      >{ind.editId === null ? "Simpan tugas" : "Simpan perubahan"}</button>
    </div>
  </form>
</dialog>
