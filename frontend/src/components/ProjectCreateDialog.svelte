<script>
  import { getRuntimeApi } from "../lib/runtime-api.js";
  import { onMount } from "svelte";
  import { api } from "../lib/app.js";
  import DialogFrame from "./DialogFrame.svelte";

  let dialog = $state();
  let nameInput;
  let deadlineInput;
  let nama = $state("");
  let deskripsi = $state("");
  let deadline = $state("");
  let courseId = $state("");
  let courses = $state([]);
  let errors = $state({});
  let message = $state("");
  let messageType = $state("error");
  let submitting = $state(false);

  async function loadCourses() {
    try {
      const { courses: loadedCourses } = await api("/api/projects/courses");
      courses = loadedCourses;
    } catch (error) {
      messageType = "warning";
      message = `Mata kuliah gagal dimuat: ${error.message}`;
    }
  }

  function resetForm() {
    nama = "";
    deskripsi = "";
    deadline = "";
    courseId = "";
    errors = {};
    message = "";
    messageType = "error";
  }

  function openDialog() {
    resetForm();
    void loadCourses();
    if (!dialog.open) dialog.showModal();
    nameInput.focus();
  }

  function closeDialog() {
    if (dialog.open) dialog.close();
  }

  async function submitForm(event) {
    event.preventDefault();
    errors = {};
    message = "";
    messageType = "error";

    if (!nama.trim()) {
      errors = { nama: "Nama proyek wajib diisi." };
      nameInput.focus();
      return;
    }

    submitting = true;
    try {
      const result = await api("/api/projects", {
        method: "POST",
        body: {
          nama: nama.trim(),
          deskripsi,
          deadline,
          course_id: courseId,
        },
      });
      closeDialog();
      resetForm();
      getRuntimeApi("Topbar").hapusCacheDashboard();
      getRuntimeApi("UI").toast(`Proyek "${result.project.nama}" berhasil dibuat.`, "success");
      window.dispatchEvent(new CustomEvent("kontribusiq:proyek-dibuat", { detail: result.project }));
    } catch (error) {
      const field = {
        "Nama proyek wajib diisi.": "nama",
        "Nama proyek maksimal 100 karakter.": "nama",
        "Deadline harus berformat YYYY-MM-DD.": "deadline",
      }[error.message];
      if (field) {
        errors = { [field]: error.message };
        if (field === "nama") nameInput.focus();
        else deadlineInput.focus();
      } else {
        message = error.message;
      }
    } finally {
      submitting = false;
    }
  }

  onMount(() => {
    getRuntimeApi("UI").pasangDialog(dialog);
    window.addEventListener("kontribusiq:buka-dialog-proyek", openDialog);
    return () => window.removeEventListener("kontribusiq:buka-dialog-proyek", openDialog);
  });
</script>

<DialogFrame bind:dialog id="dlgProyek" labelledby="judulDlgProyek">
  <div class="dialog-head">
    <h2 id="judulDlgProyek">Proyek baru</h2>
    <button class="icon-btn" type="button" aria-label="Tutup" onclick={closeDialog}>
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#x"/></svg>
    </button>
  </div>
  <form id="formProyek" novalidate onsubmit={submitForm}>
    <div class="dialog-body">
      {#if message}
        <div class={"alert alert-" + messageType} role="alert">
          <svg class="icon" aria-hidden="true"><use href={messageType === "warning" ? "/icons.svg#alert-triangle" : "/icons.svg#alert-circle"}/></svg>
          <p>{message}</p>
        </div>
      {/if}
      <div class="field">
        <label class="field-label" for="proyekNama">Nama proyek</label>
        <input
          bind:this={nameInput}
          bind:value={nama}
          class="input"
          id="proyekNama"
          name="nama"
          type="text"
          maxlength="100"
          autocomplete="off"
          required
          aria-invalid={errors.nama ? "true" : undefined}
          aria-describedby={errors.nama ? "proyekNamaError" : undefined}
          oninput={() => { errors = { ...errors, nama: "" }; }}
        >
        {#if errors.nama}
          <p class="field-error" id="proyekNamaError" role="alert">
            <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>
            {errors.nama}
          </p>
        {/if}
      </div>
      <div class="field">
        <label class="field-label" for="proyekDeskripsi">Deskripsi <span class="opsional">(opsional)</span></label>
        <textarea bind:value={deskripsi} class="input" id="proyekDeskripsi" name="deskripsi" rows="3"></textarea>
      </div>
      <div class="field">
        <label class="field-label" for="proyekDeadline">Deadline <span class="opsional">(opsional)</span></label>
        <input
          bind:this={deadlineInput}
          bind:value={deadline}
          class="input"
          id="proyekDeadline"
          name="deadline"
          type="date"
          aria-invalid={errors.deadline ? "true" : undefined}
          aria-describedby={errors.deadline ? "proyekDeadlineError" : undefined}
          oninput={() => { errors = { ...errors, deadline: "" }; }}
        >
        {#if errors.deadline}
          <p class="field-error" id="proyekDeadlineError" role="alert">
            <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>
            {errors.deadline}
          </p>
        {/if}
      </div>
      <div class="field">
        <label class="field-label" for="proyekCourse">Mata kuliah <span class="opsional">(opsional)</span></label>
        <select bind:value={courseId} class="input" id="proyekCourse" name="course_id" aria-describedby="proyekCourseHint">
          <option value="">Belum dipilih</option>
          {#each courses as course (course.id)}
            <option value={String(course.id)}>{course.kode} — {course.nama}</option>
          {/each}
        </select>
        <p class="field-hint" id="proyekCourseHint">Opsional — daftar mata kuliah dikelola oleh admin/dosen. Proyek tetap dapat dibuat meski kolom ini dibiarkan kosong.</p>
      </div>
    </div>
    <div class="dialog-foot">
      <button class="btn btn-secondary" type="button" onclick={closeDialog}>Batal</button>
      <button class="btn btn-primary" type="submit" disabled={submitting} aria-busy={submitting}>Buat proyek</button>
    </div>
  </form>
</DialogFrame>
