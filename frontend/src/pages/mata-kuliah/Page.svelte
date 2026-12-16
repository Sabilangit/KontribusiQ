<script>
  import { getRuntimeApi } from "../../lib/runtime-api.js";
  import { onMount } from "svelte";
  import { api } from "../../lib/app.js";
  import AppShell from "../../components/AppShell.svelte";
  import MenuAksi from "../../components/MenuAksi.svelte";
  import FilterPopover from "../../components/FilterPopover.svelte";
  import KotakCari from "../../components/KotakCari.svelte";
  import { bukaDialog, tutupDialog, pasangDialogAnimasi } from "../../lib/dialog-animasi.js";

  let dialog = $state();
  let query = $state("");
  let statusFilter = $state("semua");
  let courses = $state([]);
  let lecturers = $state([]);
  let loading = $state(true);
  let error = $state("");
  let formError = $state("");
  let editId = $state(null);
  let kode = $state("");
  let nama = $state("");
  let dosenId = $state("");
  let semester = $state("");
  let tahun = $state("");
  let aktif = $state("true");
  let saving = $state(false);
  let deletingId = $state(null);

  const STATUS_FILTERS = [
    { key: "semua", label: "Semua" },
    { key: "aktif", label: "Aktif" },
    { key: "nonaktif", label: "Nonaktif" },
  ];

  let visibleCourses = $derived(
    courses.filter((course) =>
      (statusFilter === "semua" || (statusFilter === "aktif") === (course.aktif !== false))
      && (!query.trim() || `${course.kode} ${course.nama}`.toLowerCase().includes(query.trim().toLowerCase()))
    )
  );

  function statusCount(key) {
    if (key === "semua") return courses.length;
    return courses.filter((course) => (key === "aktif") === (course.aktif !== false)).length;
  }

  async function load() {
    loading = true;
    error = "";
    try {
      const [courseData, userData] = await Promise.all([
        api("/api/admin/courses"),
        api("/api/admin/users?role=dosen"),
      ]);
      courses = courseData.courses;
      lecturers = userData.users.filter((user) => user.role === "dosen");
    } catch (reason) {
      error = `Mata kuliah gagal dimuat: ${reason.message}`;
    } finally {
      loading = false;
    }
  }

  function resetForm() {
    editId = null;
    kode = "";
    nama = "";
    dosenId = "";
    semester = "";
    tahun = "";
    aktif = "true";
    formError = "";
  }

  function openCreate() {
    resetForm();
    bukaDialog(dialog);
  }

  function openEdit(course) {
    editId = course.id;
    kode = course.kode;
    nama = course.nama;
    dosenId = course.dosen_id ? String(course.dosen_id) : "";
    semester = course.semester || "";
    tahun = course.tahun || "";
    aktif = course.aktif !== false ? "true" : "false";
    formError = "";
    bukaDialog(dialog);
  }

  async function removeCourse(course) {
    const confirmed = await getRuntimeApi("UI").konfirmasi({
      judul: "Hapus mata kuliah?",
      pesan: `Hapus mata kuliah ${course.kode} — ${course.nama}?`,
      catatan: "Proyek yang terhubung akan dilepas pemetaannya.",
      labelYa: "Hapus",
      bahaya: true,
    });
    if (!confirmed) return;

    deletingId = course.id;
    error = "";
    try {
      await api(`/api/admin/courses/${course.id}`, { method: "DELETE" });
      getRuntimeApi("UI").toast("Mata kuliah dihapus.", "success");
      await load();
    } catch (reason) {
      error = reason.message;
    } finally {
      deletingId = null;
    }
  }

  async function saveCourse(event) {
    event.preventDefault();
    formError = "";
    saving = true;
    const data = {
      kode,
      nama,
      dosen_id: dosenId ? Number(dosenId) : null,
      semester,
      tahun,
      aktif: aktif === "true",
    };

    try {
      if (editId) await api(`/api/admin/courses/${editId}`, { method: "PATCH", body: data });
      else await api("/api/admin/courses", { method: "POST", body: data });
      void tutupDialog(dialog);
      getRuntimeApi("UI").toast("Mata kuliah disimpan.", "success");
      await load();
    } catch (reason) {
      formError = reason.message;
    } finally {
      saving = false;
    }
  }

  onMount(() => {
    pasangDialogAnimasi(dialog, () => !saving);
    // Sama seperti halaman admin: data paralel dengan validasi topbar.
    void load();
    void getRuntimeApi("Topbar").pasang({ aktif: "mata-kuliah", konteks: ["Administrasi", "Mata Kuliah"] }).then((user) => {
      if (user.role !== "admin") {
        location.href = "/dashboard";
        return;
      }
      if (new URLSearchParams(location.search).get("action") === "add") openCreate();
    });
  });
</script>

<AppShell>
  <nav class="crumbs" aria-label="Breadcrumb"><span>Administrasi</span><span aria-hidden="true">/</span><span aria-current="page">Mata Kuliah</span></nav>
  <div class="head-row">
    <div><h1 class="dash-title">Mata kuliah.</h1><p class="dash-lead">Kelola data mata kuliah dan dosen pengampu.</p></div>
    <button class="btn btn-primary" type="button" onclick={openCreate}>Tambah mata kuliah</button>
  </div>
  <div class="toolbar">
    <FilterPopover label="Filter status" aktif={statusFilter !== "semua"}>
      <div class="filter-pills" role="group" aria-label="Filter berdasarkan status">
        {#each STATUS_FILTERS as item (item.key)}
          <button type="button" class="pill filter-choice" aria-pressed={statusFilter === item.key} onclick={() => statusFilter = item.key}>
            <span class="filter-choice-label">{item.label}</span><span class="filter-choice-count">{statusCount(item.key)}</span>
          </button>
        {/each}
      </div>
    </FilterPopover>
    <KotakCari bind:value={query} id="cari" label="Cari mata kuliah" placeholder="Cari kode atau nama..." />
  </div>
  {#if error}
    <div class="alert alert-error" role="alert">
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>
      <p>{error}</p>
      <button class="btn btn-secondary btn-sm" type="button" onclick={load}>Coba lagi</button>
    </div>
  {/if}
  <section class="panel table-panel" aria-label="Daftar mata kuliah">
    {#if loading}
      <div class="panel-body" role="status">
        <div class="skeleton-list" aria-hidden="true">{#each [1, 2, 3, 4] as item (item)}<span class="skeleton"></span>{/each}</div>
      </div>
    {:else if visibleCourses.length === 0}
      <div class="empty">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#book-open"/></svg>
        <p>Belum ada mata kuliah yang cocok.</p>
      </div>
    {:else}
      <table class="table">
        <thead><tr><th scope="col">Kode</th><th scope="col">Nama</th><th scope="col">Dosen</th><th scope="col">Semester</th><th scope="col">Status</th><th scope="col">Aksi</th></tr></thead>
        <tbody>
          {#each visibleCourses as course (course.id)}
            <tr>
              <td data-label="Kode">{course.kode}</td>
              <td data-label="Nama">{course.nama}</td>
              <td data-label="Dosen">{course.dosen_nama || "Belum ditentukan"}</td>
              <td data-label="Semester">{course.semester || "-"}</td>
              <td data-label="Status"><span class={"badge " + (course.aktif !== false ? "badge-success" : "")}>{course.aktif !== false ? "Aktif" : "Nonaktif"}</span></td>
              <td data-label="Aksi">
                <MenuAksi
                  label={`Aksi mata kuliah ${course.kode}`}
                  items={[
                    { label: "Edit", icon: "settings", aria: `Edit mata kuliah ${course.kode}`, onclick: () => openEdit(course) },
                    { label: deletingId === course.id ? "Menghapus..." : "Hapus", icon: "x", danger: true, disabled: deletingId === course.id, aria: `Hapus mata kuliah ${course.kode}`, onclick: () => removeCourse(course) },
                  ]}
                />
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </section>

  <dialog bind:this={dialog} class="dialog" aria-labelledby="judulCourse" aria-modal="true">
    <div class="dialog-head">
      <h2 id="judulCourse">{editId ? "Edit mata kuliah" : "Tambah mata kuliah"}</h2>
      <button class="icon-btn" type="button" aria-label="Tutup" onclick={() => tutupDialog(dialog)}><svg class="icon" aria-hidden="true"><use href="/icons.svg#x"/></svg></button>
    </div>
    <form novalidate onsubmit={saveCourse}>
      <div class="dialog-body">
        {#if formError}<div class="alert alert-error" role="alert"><svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg><p>{formError}</p></div>{/if}
        <div class="field"><label class="field-label" for="kode">Kode</label><input bind:value={kode} class="input" id="kode" maxlength="20" required></div>
        <div class="field"><label class="field-label" for="nama">Nama mata kuliah</label><input bind:value={nama} class="input" id="nama" maxlength="100" required></div>
        <div class="field">
          <label class="field-label" for="dosen">Dosen pengampu</label>
          <select bind:value={dosenId} class="input" id="dosen">
            <option value="">Belum ditentukan</option>
            {#each lecturers as lecturer (lecturer.id)}<option value={String(lecturer.id)}>{lecturer.nama}</option>{/each}
          </select>
        </div>
        <div class="field"><label class="field-label" for="semester">Semester</label><input bind:value={semester} class="input" id="semester" maxlength="20"></div>
        <div class="field"><label class="field-label" for="tahun">Tahun akademik</label><input bind:value={tahun} class="input" id="tahun" maxlength="20"></div>
        <div class="field"><label class="field-label" for="aktif">Status</label><select bind:value={aktif} class="input" id="aktif"><option value="true">Aktif</option><option value="false">Nonaktif</option></select></div>
      </div>
      <div class="dialog-foot">
        <button class="btn btn-secondary" type="button" onclick={() => tutupDialog(dialog)}>Batal</button>
        <button class="btn btn-primary" type="submit" disabled={saving} aria-busy={saving}>Simpan</button>
      </div>
    </form>
  </dialog>
</AppShell>
