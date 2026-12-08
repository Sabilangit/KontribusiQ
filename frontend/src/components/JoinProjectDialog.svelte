<script>
  import { onMount } from "svelte";
  import DialogFrame from "./DialogFrame.svelte";

  onMount(() => {
    const dialog = document.getElementById("dlgGabungKode");
    const form = document.getElementById("formGabungKode");
    const input = document.getElementById("inputKodeGabung");
    const message = document.getElementById("pesanGabungKode");
    const cancelButton = document.getElementById("batalGabungKode");
    const closeButton = document.getElementById("tutupGabungKode");
    if (!dialog || !form || !input || !message || !cancelButton || !closeButton) return;

    UI.pasangDialog(dialog);

    function openDialog(prefill = "") {
      UI.bersihkanGalat(form);
      message.replaceChildren();
      form.reset();
      if (prefill) {
        input.value = String(prefill).trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
      }
      if (!dialog.open) dialog.showModal();
      input.focus();
    }

    function requestOpen(event) {
      openDialog(event.detail?.code || "");
    }

    function closeDialog() {
      UI.bersihkanGalat(form);
      message.replaceChildren();
      if (dialog.open) dialog.close();
    }

    async function onSubmit(event) {
      event.preventDefault();
      UI.bersihkanGalat(form);
      message.replaceChildren();

      const code = input.value.trim().toUpperCase().replace(/[\s-]+/g, "");
      if (!/^[A-Z0-9]{6}$/.test(code)) {
        UI.tampilGalat(form, { kode: "Kode undangan harus 6 karakter huruf atau angka." });
        return;
      }

      const submit = form.querySelector("button[type=submit]");
      UI.sibuk(submit, true);
      try {
        const result = await api("/api/projects/join", { method: "POST", body: { kode: code } });
        Topbar.hapusCacheDashboard();
        closeDialog();
        UI.toast(result.message || "Berhasil bergabung ke proyek.", "success");
        if (result.project?.id) {
          setTimeout(() => {
            location.href = `/proyek.html?id=${encodeURIComponent(String(result.project.id))}`;
          }, 450);
        } else {
          window.dispatchEvent(new CustomEvent("kontribusiq:proyek-digabung", { detail: result.project }));
        }
      } catch (error) {
        message.replaceChildren(
          el("div", { class: "alert alert-error" }, UI.ikon("alert-circle"), el("p", {}, error.message))
        );
      } finally {
        UI.sibuk(submit, false);
      }
    }

    window.addEventListener("kontribusiq:buka-dialog-gabung", requestOpen);
    cancelButton.addEventListener("click", closeDialog);
    closeButton.addEventListener("click", closeDialog);
    form.addEventListener("submit", onSubmit);

    return () => {
      window.removeEventListener("kontribusiq:buka-dialog-gabung", requestOpen);
      cancelButton.removeEventListener("click", closeDialog);
      closeButton.removeEventListener("click", closeDialog);
      form.removeEventListener("submit", onSubmit);
    };
  });
</script>

<DialogFrame id="dlgGabungKode" labelledby="judulGabungKode" extraClass="invite-join-dialog">
  <div class="dialog-head">
    <h2 id="judulGabungKode">Gabung proyek via kode</h2>
    <button class="icon-btn" id="tutupGabungKode" type="button" aria-label="Tutup">
      <svg class="icon" aria-hidden="true"><use href="icons.svg#x"/></svg>
    </button>
  </div>
  <form id="formGabungKode" novalidate>
    <div class="dialog-body">
      <div id="pesanGabungKode" role="alert"></div>
      <div class="field">
        <label class="field-label" for="inputKodeGabung">Kode undangan (6 karakter)</label>
        <input class="input invite-code-input" id="inputKodeGabung" name="kode" type="text" maxlength="10" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Contoh: K7M9P2" required>
        <p class="field-hint">Minta kode undangan dari ketua kelompok pada tab Anggota di halaman proyek.</p>
      </div>
    </div>
    <div class="dialog-foot">
      <button class="btn btn-secondary" id="batalGabungKode" type="button">Batal</button>
      <button class="btn btn-primary" type="submit">Gabung proyek</button>
    </div>
  </form>
</DialogFrame>
