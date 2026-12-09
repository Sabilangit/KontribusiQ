<script>
  import { onMount } from "svelte";
  import DialogFrame from "./DialogFrame.svelte";

  onMount(() => {
    const dialog = document.getElementById("dlgProyek");
    const form = document.getElementById("formProyek");
    const message = document.getElementById("pesanProyek");
    const courseSelect = document.getElementById("proyekCourse");
    const cancelButton = document.getElementById("batalProyek");
    const closeButton = document.getElementById("tutupProyek");
    if (!dialog || !form || !message || !courseSelect || !cancelButton || !closeButton) return;

    UI.pasangDialog(dialog);

    async function loadCourses() {
      try {
        const { courses } = await api("/api/projects/courses");
        courseSelect.replaceChildren(
          el("option", { value: "" }, "Belum dipilih"),
          ...courses.map((course) => el("option", { value: String(course.id) }, `${course.kode} — ${course.nama}`))
        );
      } catch (error) {
        message.replaceChildren(
          el("div", { class: "alert alert-warning" }, UI.ikon("alert-triangle"), el("p", {}, `Mata kuliah gagal dimuat: ${error.message}`))
        );
      }
    }

    function openDialog() {
      form.reset();
      UI.bersihkanGalat(form);
      message.replaceChildren();
      loadCourses();
      if (!dialog.open) dialog.showModal();
      form.elements.nama.focus();
    }

    function closeDialog() {
      if (dialog.open) dialog.close();
    }

    function requestOpen() {
      openDialog();
    }

    function onSubmit(event) {
      event.preventDefault();
      UI.bersihkanGalat(form);
      message.replaceChildren();

      const data = Object.fromEntries(new FormData(form));
      if (!data.nama.trim()) {
        UI.tampilGalat(form, { nama: "Nama proyek wajib diisi." });
        return;
      }

      const submit = form.querySelector("button[type=submit]");
      UI.sibuk(submit, true);
      api("/api/projects", { method: "POST", body: data })
        .then((result) => {
          closeDialog();
          form.reset();
          Topbar.hapusCacheDashboard();
          UI.toast(`Proyek "${result.project.nama}" berhasil dibuat.`, "success");
          window.dispatchEvent(new CustomEvent("kontribusiq:proyek-dibuat", { detail: result.project }));
        })
        .catch((error) => {
          const field = {
            "Nama proyek wajib diisi.": "nama",
            "Nama proyek maksimal 100 karakter.": "nama",
            "Deadline harus berformat YYYY-MM-DD.": "deadline",
          }[error.message];
          if (field) UI.tampilGalat(form, { [field]: error.message });
          else {
            message.replaceChildren(
              el("div", { class: "alert alert-error" }, UI.ikon("alert-circle"), el("p", {}, error.message))
            );
          }
        })
        .finally(() => UI.sibuk(submit, false));
    }

    window.addEventListener("kontribusiq:buka-dialog-proyek", requestOpen);
    cancelButton.addEventListener("click", closeDialog);
    closeButton.addEventListener("click", closeDialog);
    form.addEventListener("submit", onSubmit);

    return () => {
      window.removeEventListener("kontribusiq:buka-dialog-proyek", requestOpen);
      cancelButton.removeEventListener("click", closeDialog);
      closeButton.removeEventListener("click", closeDialog);
      form.removeEventListener("submit", onSubmit);
    };
  });
</script>

<DialogFrame id="dlgProyek" labelledby="judulDlgProyek">
  <div class="dialog-head">
    <h2 id="judulDlgProyek">Proyek baru</h2>
    <button class="icon-btn" id="tutupProyek" type="button" aria-label="Tutup">
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#x"/></svg>
    </button>
  </div>
  <form id="formProyek" novalidate>
    <div class="dialog-body">
      <div id="pesanProyek" role="alert"></div>
      <div class="field">
        <label class="field-label" for="proyekNama">Nama proyek</label>
        <input class="input" id="proyekNama" name="nama" type="text" maxlength="100" autocomplete="off" required>
      </div>
      <div class="field">
        <label class="field-label" for="proyekDeskripsi">Deskripsi <span class="opsional">(opsional)</span></label>
        <textarea class="input" id="proyekDeskripsi" name="deskripsi" rows="3"></textarea>
      </div>
      <div class="field">
        <label class="field-label" for="proyekDeadline">Deadline <span class="opsional">(opsional)</span></label>
        <input class="input" id="proyekDeadline" name="deadline" type="date">
      </div>
      <div class="field">
        <label class="field-label" for="proyekCourse">Mata kuliah <span class="opsional">(opsional)</span></label>
        <select class="input" id="proyekCourse" name="course_id">
          <option value="">Belum dipilih</option>
        </select>
      </div>
    </div>
    <div class="dialog-foot">
      <button class="btn btn-secondary" id="batalProyek" type="button">Batal</button>
      <button class="btn btn-primary" type="submit">Buat proyek</button>
    </div>
  </form>
</DialogFrame>
