<script>
  import { getRuntimeApi } from "../../lib/runtime-api.js";
  import { api } from "../../lib/app.js";
  import { validateDosen } from "./admin-utils.js";

  // Modal Buat akun dosen. Animasi masuk dari .dialog[open] (shell.css);
  // animasi keluar lewat kelas .is-closing: dialog baru benar-benar
  // ditutup setelah animasi selesai, bukan hilang mendadak.
  let { oncreated } = $props();

  const FIELD_ERRORS = {
    "Format email tidak valid.": "email",
    "Email sudah terdaftar.": "email",
    "Password minimal 8 karakter.": "password",
  };
  const DURASI_KELUAR = 180;

  let dialog;
  let namaInput;
  let form = $state({ nama: "", email: "", password: "" });
  let errors = $state({});
  let message = $state("");
  let saving = $state(false);
  let closing = $state(false);
  let closeTimer = null;

  export function buka() {
    form = { nama: "", email: "", password: "" };
    errors = {};
    message = "";
    closing = false;
    clearTimeout(closeTimer);
    if (!dialog.open) dialog.showModal();
    namaInput?.focus();
  }

  export function tutup() {
    if (!dialog.open || closing || saving) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      dialog.close();
      return;
    }
    closing = true;
    closeTimer = setTimeout(() => {
      closing = false;
      if (dialog.open) dialog.close();
    }, DURASI_KELUAR);
  }

  function onCancel(event) {
    // Escape: jangan tutup seketika, jalankan animasi keluar dulu.
    event.preventDefault();
    tutup();
  }

  function onBackdropClick(event) {
    if (event.target === dialog) tutup();
  }

  async function submit(event) {
    event.preventDefault();
    errors = validateDosen(form);
    message = "";
    if (Object.keys(errors).length) return;

    saving = true;
    try {
      const result = await api("/api/admin/users", { method: "POST", body: form });
      getRuntimeApi("UI").toast(`Akun dosen ${result.user.nama} berhasil dibuat.`, "success");
      saving = false;
      tutup();
      oncreated?.();
    } catch (error) {
      const field = FIELD_ERRORS[error.message];
      if (field) errors = { [field]: error.message };
      else message = error.message || "Akun dosen gagal dibuat.";
      saving = false;
    }
  }
</script>

<dialog
  bind:this={dialog}
  class="dialog"
  class:is-closing={closing}
  aria-labelledby="judulBuatDosen"
  aria-modal="true"
  oncancel={onCancel}
  onclick={onBackdropClick}
>
  <div class="dialog-head">
    <h2 id="judulBuatDosen">Buat akun dosen</h2>
    <button class="icon-btn" type="button" aria-label="Tutup" disabled={saving} onclick={tutup}>
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#x"/></svg>
    </button>
  </div>
  <form method="post" novalidate onsubmit={submit}>
    <div class="dialog-body admin-form">
      <div class="alert alert-info">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#info"/></svg>
        <p>Dosen tidak bisa mendaftar sendiri. Berikan email dan password awal ini kepada dosen. Dosen dapat mengganti password sendiri di halaman Profil Saya.</p>
      </div>
      {#if message}<div class="alert alert-error" role="alert"><p>{message}</p></div>{/if}
      <div class="field">
        <label class="field-label" for="dosenNama">Nama lengkap</label>
        <input class="input" class:has-error={errors.nama} id="dosenNama" name="nama" type="text" autocomplete="off" required bind:this={namaInput} bind:value={form.nama} aria-invalid={Boolean(errors.nama)} aria-describedby={errors.nama ? "errorDosenNama" : undefined}>
        {#if errors.nama}<p class="field-error" id="errorDosenNama">{errors.nama}</p>{/if}
      </div>
      <div class="field">
        <label class="field-label" for="dosenEmail">Email</label>
        <input class="input" class:has-error={errors.email} id="dosenEmail" name="email" type="email" autocomplete="off" autocapitalize="off" spellcheck="false" required bind:value={form.email} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "errorDosenEmail" : undefined}>
        {#if errors.email}<p class="field-error" id="errorDosenEmail">{errors.email}</p>{/if}
      </div>
      <div class="field">
        <label class="field-label" for="dosenPassword">Password awal</label>
        <input class="input" class:has-error={errors.password} id="dosenPassword" name="password" type="password" maxlength="72" autocomplete="new-password" aria-describedby={errors.password ? "errorDosenPassword hintDosen" : "hintDosen"} required bind:value={form.password} aria-invalid={Boolean(errors.password)}>
        {#if errors.password}<p class="field-error" id="errorDosenPassword">{errors.password}</p>{/if}
        <p class="field-hint" id="hintDosen">Minimal 8 karakter. Berikan password awal ke dosen melalui saluran aman.</p>
      </div>
    </div>
    <div class="dialog-foot">
      <button class="btn btn-secondary" type="button" disabled={saving} onclick={tutup}>Batal</button>
      <button class="btn btn-primary" type="submit" disabled={saving}>{saving ? "Membuat akun..." : "Buat akun dosen"}</button>
    </div>
  </form>
</dialog>
