<script>
  import { getRuntimeApi } from "../lib/runtime-api.js";
  import { onMount } from "svelte";
  import { api } from "../lib/app.js";
  import DialogFrame from "./DialogFrame.svelte";

  let dialog = $state();
  let input;
  let code = $state("");
  let codeError = $state("");
  let message = $state("");
  let submitting = $state(false);

  function openDialog(prefill = "") {
    code = String(prefill).trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
    codeError = "";
    message = "";
    if (!dialog.open) dialog.showModal();
    input.focus();
  }

  function closeDialog() {
    codeError = "";
    message = "";
    if (dialog.open) dialog.close();
  }

  function requestOpen(event) {
    openDialog(event.detail?.code || "");
  }

  async function submitForm(event) {
    event.preventDefault();
    message = "";

    const normalizedCode = code.trim().toUpperCase().replace(/[\s-]+/g, "");
    if (!/^[A-Z0-9]{6}$/.test(normalizedCode)) {
      codeError = "Kode undangan harus 6 karakter huruf atau angka.";
      input.focus();
      return;
    }

    codeError = "";
    submitting = true;
    try {
      const result = await api("/api/projects/join", {
        method: "POST",
        body: { kode: normalizedCode },
      });
      getRuntimeApi("Topbar").hapusCacheDashboard();
      closeDialog();
      getRuntimeApi("UI").toast(result.message || "Berhasil bergabung ke proyek.", "success");
      if (result.project?.id) {
        setTimeout(() => {
          location.href = `/proyek/${encodeURIComponent(String(result.project.id))}`;
        }, 450);
      } else {
        window.dispatchEvent(new CustomEvent("kontribusiq:proyek-digabung", { detail: result.project }));
      }
    } catch (error) {
      message = error.message;
    } finally {
      submitting = false;
    }
  }

  onMount(() => {
    getRuntimeApi("UI").pasangDialog(dialog);
    window.addEventListener("kontribusiq:buka-dialog-gabung", requestOpen);
    return () => window.removeEventListener("kontribusiq:buka-dialog-gabung", requestOpen);
  });
</script>

<DialogFrame bind:dialog id="dlgGabungKode" labelledby="judulGabungKode" extraClass="invite-join-dialog">
  <div class="dialog-head">
    <h2 id="judulGabungKode">Gabung proyek via kode</h2>
    <button class="icon-btn" type="button" aria-label="Tutup" onclick={closeDialog}>
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#x"/></svg>
    </button>
  </div>
  <form id="formGabungKode" novalidate onsubmit={submitForm}>
    <div class="dialog-body">
      {#if message}
        <div class="alert alert-error" role="alert">
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>
          <p>{message}</p>
        </div>
      {/if}
      <div class="field">
        <label class="field-label" for="inputKodeGabung">Kode undangan (6 karakter)</label>
        <input
          bind:this={input}
          bind:value={code}
          class="input invite-code-input"
          id="inputKodeGabung"
          name="kode"
          type="text"
          maxlength="10"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          placeholder="Contoh: K7M9P2"
          required
          aria-invalid={codeError ? "true" : undefined}
          aria-describedby={codeError ? "kodeGabungError" : undefined}
          oninput={() => { codeError = ""; }}
        >
        {#if codeError}
          <p class="field-error" id="kodeGabungError" role="alert">
            <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>
            {codeError}
          </p>
        {/if}
        <p class="field-hint">Minta kode undangan dari ketua kelompok pada tab Anggota di halaman proyek.</p>
      </div>
    </div>
    <div class="dialog-foot">
      <button class="btn btn-secondary" type="button" onclick={closeDialog}>Batal</button>
      <button class="btn btn-primary" type="submit" disabled={submitting} aria-busy={submitting}>
        Gabung proyek
      </button>
    </div>
  </form>
</DialogFrame>
