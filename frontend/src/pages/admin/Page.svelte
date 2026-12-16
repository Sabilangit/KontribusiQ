<script>
  import { getOptionalRuntimeApi, getRuntimeApi } from "../../lib/runtime-api.js";
  import { onMount, tick } from "svelte";
  import { api } from "../../lib/app.js";
  import AppShell from "../../components/AppShell.svelte";
  import {
    buildUsersUrl,
    buildLeaderTransfers,
    appendUniqueUsers,
    filterLoadedUsers,
    getTotalScope,
    prepareBlockedChange,
    validateDosen,
  } from "./admin-utils.js";

  const PAGE_SIZE = 50;
  const FILTERS = [
    { key: "semua", label: "Semua" },
    { key: "mahasiswa", label: "Mahasiswa" },
    { key: "dosen", label: "Dosen" },
    { key: "admin", label: "Admin" },
  ];
  const ROLE_LABELS = { mahasiswa: "Mahasiswa", dosen: "Dosen", admin: "Admin" };
  const FIELD_ERRORS = {
    "Format email tidak valid.": "email",
    "Email sudah terdaftar.": "email",
    "Password minimal 8 karakter.": "password",
  };

  let users = $state([]);
  let filter = $state("semua");
  let query = $state("");
  let counts = $state(null);
  let nextCursor = $state(null);
  let hasMore = $state(false);
  let notice = $state("");
  let loading = $state(true);
  let loadingMore = $state(false);
  let loadError = $state("");
  let actionError = $state("");
  let doctorMessage = $state("");
  let doctorErrors = $state({});
  let doctorForm = $state({ nama: "", email: "", password: "" });
  let savingDoctor = $state(false);
  let busyUserId = $state(null);
  let roleSelections = $state({});
  let blockedChange = $state(null);
  let leaderSelections = $state({});
  let transferring = $state(false);

  let visibleUsers = $derived(filterLoadedUsers(users, query));
  let totalScope = $derived(getTotalScope(counts, filter, users.length));
  let mayHaveMoreUsers = $derived(hasMore || users.length < totalScope);

  let searchTimer;
  let loadVersion = 0;
  let currentUserId = $state(null);

  function notify(message, type = "success") {
    getRuntimeApi("UI").toast(message, type);
  }

  function dateLabel(value) {
    if (!value) return "-";
    const [year, month, day] = String(value).slice(0, 10).split("-");
    return year && month && day ? `${day}/${month}/${year}` : "-";
  }

  function userStatus(user) {
    return user.status || "aktif";
  }

  function userCount(role) {
    if (counts) {
      if (role === "semua") return counts.total ?? counts.semua ?? users.length;
      return counts[role] ?? 0;
    }
    return role === "semua" ? users.length : users.filter((user) => user.role === role).length;
  }

  function searchSummary() {
    if (!users.length && query.length < 2) return "";
    if (query.length >= 2) {
      const base = hasMore
        ? `Menampilkan ${visibleUsers.length} hasil pencarian (masih ada hasil berikutnya)`
        : `Menampilkan ${visibleUsers.length} hasil pencarian`;
      return notice ? `${base} (${notice})` : base;
    }
    if (query.length === 1) {
      return mayHaveMoreUsers
        ? `Menampilkan ${visibleUsers.length} kecocokan pada ${users.length} pengguna yang dimuat (ketik minimal 2 karakter untuk mencari seluruh ${totalScope} pengguna)`
        : `Menampilkan ${visibleUsers.length} dari ${users.length} pengguna`;
    }
    return `Menampilkan ${visibleUsers.length} dari ${totalScope} pengguna`;
  }

  async function load({ append = false } = {}) {
    const version = append ? loadVersion : ++loadVersion;
    if (append) {
      loadingMore = true;
    } else {
      loading = true;
      loadError = "";
      actionError = "";
    }

    try {
      if (append) {
        const result = await api(buildUsersUrl({ filter, query, cursor: nextCursor, pageSize: PAGE_SIZE }));
        if (version !== loadVersion) return;
        users = appendUniqueUsers(users, result.users || []);
        hasMore = Boolean(result.has_more);
        nextCursor = result.next_cursor || null;
        if (result.notice !== undefined) notice = result.notice || "";
        return;
      }

      const [usersResult, summaryResult] = await Promise.allSettled([
        api(buildUsersUrl({ filter, query, pageSize: PAGE_SIZE })),
        api("/api/admin/users/summary"),
      ]);
      if (version !== loadVersion) return;
      if (usersResult.status === "rejected") throw usersResult.reason;

      const result = usersResult.value;
      users = result.users || [];
      hasMore = Boolean(result.has_more);
      nextCursor = result.next_cursor || null;
      notice = result.notice || "";
      if (summaryResult.status === "fulfilled" && summaryResult.value?.counts) {
        counts = summaryResult.value.counts;
      }
    } catch (error) {
      if (version !== loadVersion) return;
      const message = error?.message || "Terjadi kesalahan.";
      if (append) actionError = `Gagal memuat halaman berikutnya: ${message}`;
      else loadError = `Daftar pengguna gagal dimuat: ${message}`;
    } finally {
      if (version === loadVersion) {
        loading = false;
        loadingMore = false;
      }
    }
  }

  function selectFilter(value) {
    filter = value;
    void load();
  }

  function searchChanged(value) {
    const previousQuery = query;
    query = value.trim().toLowerCase();
    clearTimeout(searchTimer);
    if (query.length === 1 && previousQuery.length < 2) return;
    searchTimer = setTimeout(() => void load(), 300);
  }

  function resetFilters() {
    filter = "semua";
    query = "";
    void load();
  }

  async function confirmAction(options) {
    const ui = getOptionalRuntimeApi("UI");
    if (typeof ui?.konfirmasi === "function") return ui.konfirmasi(options);
    return window.confirm(options.pesan);
  }

  async function patchAdminUser(url, body) {
    const response = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "X-Requested-With": "fetch" },
      body: JSON.stringify(body),
    });
    if (response.status === 401) {
      location.href = "/masuk?lanjut=1";
      throw new Error("Belum login.");
    }
    const data = await response.json().catch(() => ({}));
    if (response.status === 403 && data.error === "Akun ini tidak aktif.") {
      location.href = "/masuk?nonaktif=1";
      throw new Error(data.error);
    }
    if (!response.ok) {
      const error = new Error(data.error || "Terjadi kesalahan.");
      error.status = response.status;
      error.data = data;
      throw error;
    }
    window.invalidasiCacheData?.(url);
    return data;
  }

  function showBlockedProjects(user, url, body, info, successMessage) {
    const prepared = prepareBlockedChange(user, url, body, info, successMessage);
    blockedChange = prepared.change;
    leaderSelections = prepared.selections;
    actionError = "";
  }

  async function changeRole(user, nextRole) {
    if (nextRole === user.role || busyUserId === user.id) return;
    const confirmed = await confirmAction({
      judul: "Ubah role pengguna?",
      pesan: `Ubah role ${user.nama} menjadi ${ROLE_LABELS[nextRole]}?`,
      labelYa: "Ubah role",
    });
    if (!confirmed) return;

    roleSelections[user.id] = nextRole;
    busyUserId = user.id;
    actionError = "";
    const url = `/api/admin/users/${user.id}/role`;
    try {
      await patchAdminUser(url, { role: nextRole });
      notify("Role pengguna diperbarui.");
      await load();
    } catch (error) {
      if (error.status === 409 && Array.isArray(error.data?.blocked_projects)) {
        showBlockedProjects(user, url, { role: nextRole }, error.data, "Ketua dialihkan dan role pengguna diperbarui.");
      } else {
        actionError = error.message || "Role pengguna gagal diperbarui.";
      }
    } finally {
      delete roleSelections[user.id];
      busyUserId = null;
    }
  }

  async function changeStatus(user) {
    if (busyUserId === user.id) return;
    const deactivate = userStatus(user) === "aktif";
    const nextStatus = deactivate ? "nonaktif" : "aktif";
    const confirmed = await confirmAction({
      judul: deactivate ? "Nonaktifkan akun?" : "Aktifkan akun?",
      pesan: `${deactivate ? "Nonaktifkan" : "Aktifkan"} akun ${user.nama}?`,
      catatan: deactivate ? "Pengguna tidak akan bisa masuk selama akun dinonaktifkan." : "",
      labelYa: deactivate ? "Nonaktifkan" : "Aktifkan",
      bahaya: deactivate,
    });
    if (!confirmed) return;

    busyUserId = user.id;
    actionError = "";
    const url = `/api/admin/users/${user.id}/status`;
    try {
      await patchAdminUser(url, { status: nextStatus });
      notify("Status akun diperbarui.");
      await load();
    } catch (error) {
      if (error.status === 409 && Array.isArray(error.data?.blocked_projects)) {
        showBlockedProjects(user, url, { status: nextStatus }, error.data, "Ketua dialihkan dan status akun diperbarui.");
      } else {
        actionError = error.message || "Status akun gagal diperbarui.";
      }
    } finally {
      busyUserId = null;
    }
  }

  async function transferLeaders() {
    if (!blockedChange || transferring) return;
    const { transfers, missingProject } = buildLeaderTransfers(blockedChange.projects, leaderSelections);
    if (missingProject) {
      actionError = `Pilih ketua pengganti untuk proyek "${missingProject.nama}".`;
      return;
    }

    transferring = true;
    actionError = "";
    try {
      await patchAdminUser(blockedChange.url, {
        ...blockedChange.body,
        leader_transfers: transfers,
      });
      const successMessage = blockedChange.successMessage;
      blockedChange = null;
      notify(successMessage);
      await load();
    } catch (error) {
      if (error.status === 409 && Array.isArray(error.data?.blocked_projects)) {
        showBlockedProjects(
          blockedChange.user,
          blockedChange.url,
          blockedChange.body,
          error.data,
          blockedChange.successMessage
        );
      } else {
        actionError = error.message || "Alih ketua gagal dilakukan.";
      }
    } finally {
      transferring = false;
    }
  }

  async function submitDoctor(event) {
    event.preventDefault();
    doctorErrors = validateDosen(doctorForm);
    doctorMessage = "";
    if (Object.keys(doctorErrors).length) return;

    savingDoctor = true;
    try {
      const result = await api("/api/admin/users", { method: "POST", body: doctorForm });
      doctorForm = { nama: "", email: "", password: "" };
      doctorErrors = {};
      await tick();
      document.getElementById("dosenNama")?.focus();
      notify(`Akun dosen ${result.user.nama} berhasil dibuat.`);
      await load();
    } catch (error) {
      const field = FIELD_ERRORS[error.message];
      if (field) doctorErrors = { [field]: error.message };
      else doctorMessage = error.message || "Akun dosen gagal dibuat.";
    } finally {
      savingDoctor = false;
    }
  }

  onMount(() => {
    const requestedFilter = new URLSearchParams(location.search).get("role");
    if (FILTERS.some((item) => item.key === requestedFilter)) filter = requestedFilter;

    // Data dimuat paralel dengan validasi sesi topbar, tidak menunggu
    // /api/auth/me selesai. API admin tetap dijaga role di server, jadi
    // non-admin tetap diarahkan ke /dashboard seperti sebelumnya.
    void load();
    void getRuntimeApi("Topbar").pasang({ aktif: "admin" }).then((user) => {
      if (user.role !== "admin") {
        location.href = "/dashboard";
        return;
      }
      currentUserId = user.id;
      if (new URLSearchParams(location.search).get("action") === "add") {
        setTimeout(() => document.getElementById("dosenNama")?.focus(), 0);
      }
    }).catch((error) => {
      if (!users.length && !loadError) {
        loading = false;
        loadError = `Halaman Admin gagal dimuat: ${error.message || "Terjadi kesalahan."}`;
      }
    });

    return () => clearTimeout(searchTimer);
  });
</script>

<AppShell>
  <nav class="crumbs" aria-label="Breadcrumb">
    <span>Administrasi</span><span aria-hidden="true">/</span><span aria-current="page">Kelola Pengguna</span>
  </nav>
  <div class="head-row">
    <div>
      <h1 class="dash-title">Kelola pengguna.</h1>
      <p class="dash-lead">Lihat semua akun dan buat akun dosen. Admin tidak mengubah pekerjaan akademik mahasiswa.</p>
    </div>
    <a class="btn btn-primary" href="#hBuat" onclick={() => setTimeout(() => document.getElementById("dosenNama")?.focus(), 50)}>
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#plus"/></svg>Buat akun dosen
    </a>
  </div>

  <div class="pills" role="group" aria-label="Filter berdasarkan peran">
    {#each FILTERS as item (item.key)}
      <button class="pill" class:active={filter === item.key} type="button" aria-pressed={filter === item.key} onclick={() => selectFilter(item.key)}>
        {item.label} ({userCount(item.key)})
      </button>
    {/each}
  </div>

  {#if loadError}
    <div class="alert alert-error" role="alert">
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>
      <p>{loadError}</p>
      <button class="btn btn-secondary btn-sm" type="button" onclick={() => load()}>Coba lagi</button>
    </div>
  {/if}
  {#if actionError}
    <div class="alert alert-error" role="alert">
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg><p>{actionError}</p>
    </div>
  {/if}

  {#if blockedChange}
    <section class="panel" aria-labelledby="alihKetuaTitle">
      <div class="panel-head"><h2 id="alihKetuaTitle">Alihkan Ketua proyek sebelum mengubah {blockedChange.user.nama}</h2></div>
      <div class="panel-body">
        <div class="alert alert-warning">
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-triangle"/></svg><p>{blockedChange.error}</p>
        </div>
        {#each blockedChange.projects as project (project.id)}
          {#if project.candidates?.length}
            <div class="field">
              <label class="field-label" for={`alih-${blockedChange.user.id}-${project.id}`}>Ketua pengganti untuk proyek "{project.nama}"</label>
              <select
                class="input"
                id={`alih-${blockedChange.user.id}-${project.id}`}
                aria-label={`Ketua pengganti ${project.nama}`}
                value={leaderSelections[project.id] || ""}
                onchange={(event) => leaderSelections[project.id] = event.currentTarget.value}
              >
                {#each project.candidates as candidate (candidate.id)}
                  <option value={String(candidate.id)}>{candidate.nama} ({candidate.email})</option>
                {/each}
              </select>
            </div>
          {:else}
            <div class="field">
              <strong>{project.nama}</strong>
              <p class="field-hint">Proyek ini belum memiliki anggota mahasiswa aktif lain. Mahasiswa perlu menambahkan anggota mahasiswa aktif terlebih dahulu.</p>
            </div>
          {/if}
        {/each}
        <div class="aksi">
          <button class="btn btn-primary btn-sm" type="button" disabled={transferring || blockedChange.projects.some((project) => !project.candidates?.length)} onclick={transferLeaders}>
            {transferring ? "Memproses..." : "Alihkan ketua & lanjutkan"}
          </button>
          <button class="btn btn-secondary btn-sm" type="button" disabled={transferring} onclick={() => { blockedChange = null; actionError = ""; }}>Batal</button>
        </div>
      </div>
    </section>
  {/if}

  <div class="admin-grid">
    <div>
      <div class="toolbar">
        <div class="search">
          <label class="sr-only" for="cari">Cari pengguna</label>
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#search"/></svg>
          <input class="input" id="cari" type="search" placeholder="Cari nama atau email..." autocomplete="off" value={query} oninput={(event) => searchChanged(event.currentTarget.value)}>
        </div>
      </div>
      <section class="panel table-panel" aria-label="Daftar pengguna">
        {#if loading}
          <div class="panel-body" role="status">
            <div class="skeleton-list" aria-hidden="true">{#each [1, 2, 3, 4] as item (item)}<span class="skeleton"></span>{/each}</div>
          </div>
        {:else if !users.length && query.length < 2}
          <div class="empty">
            <svg class="icon" aria-hidden="true"><use href="/icons.svg#users"/></svg><p>Belum ada pengguna.</p>
          </div>
        {:else if !visibleUsers.length}
          <div class="empty">
            <svg class="icon" aria-hidden="true"><use href="/icons.svg#search"/></svg>
            <p>
              {query.length === 1 && mayHaveMoreUsers
                ? `Belum ditemukan pada ${users.length} pengguna yang dimuat. Ketik minimal 2 karakter untuk mencari di seluruh pengguna.`
                : notice || "Tidak ada pengguna yang cocok dengan filter atau kata kunci."}
            </p>
            <button class="btn btn-secondary btn-sm" type="button" onclick={resetFilters}>Reset filter</button>
          </div>
        {:else}
          <table class="table">
            <thead>
              <tr><th scope="col">Pengguna</th><th scope="col">Peran</th><th scope="col">Status</th><th scope="col">Dibuat</th><th scope="col">Aksi</th></tr>
            </thead>
            <tbody>
              {#each visibleUsers as user (user.id)}
                <tr>
                  <th scope="row" class="cell-nama">
                    <strong>{user.nama}</strong>
                    {#if user.id === currentUserId}<span class="badge badge-primary">Kamu</span>{/if}
                    <small>{user.email}</small>
                  </th>
                  <td data-label="Peran">
                    <select
                      class="input"
                      aria-label={`Role ${user.nama}`}
                      value={roleSelections[user.id] || user.role}
                      disabled={user.id === currentUserId || busyUserId === user.id}
                      onchange={(event) => changeRole(user, event.currentTarget.value)}
                    >
                      {#each ["mahasiswa", "dosen", "admin"] as role (role)}
                        <option value={role}>{ROLE_LABELS[role]}</option>
                      {/each}
                    </select>
                  </td>
                  <td data-label="Status">
                    <span class={"badge " + (userStatus(user) === "aktif" ? "badge-success" : "badge-error")}>{userStatus(user) === "aktif" ? "Aktif" : "Nonaktif"}</span>
                  </td>
                  <td data-label="Dibuat">{dateLabel(user.created_at)}</td>
                  <td data-label="Aksi">
                    <button class="btn btn-quiet btn-sm" type="button" disabled={user.id === currentUserId || busyUserId === user.id} onclick={() => changeStatus(user)}>
                      {busyUserId === user.id ? "Memproses..." : userStatus(user) === "aktif" ? "Nonaktifkan" : "Aktifkan"}
                    </button>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
          {#if hasMore && query.length !== 1}
            <div class="panel-body">
              <button class="btn btn-secondary btn-sm" type="button" disabled={loadingMore} onclick={() => load({ append: true })}>
                {loadingMore ? "Memuat..." : "Muat lebih banyak"}
              </button>
            </div>
          {/if}
        {/if}
      </section>
      <p class="hasil-info" aria-live="polite">{searchSummary()}</p>
    </div>

    <section class="panel" aria-labelledby="hBuat">
      <div class="panel-head"><h2 id="hBuat">Buat akun dosen</h2></div>
      <div class="panel-body admin-form">
        <div class="alert alert-info">
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#info"/></svg>
          <p>Dosen tidak bisa mendaftar sendiri. Berikan email dan password awal ini kepada dosen. Dosen dapat mengganti password sendiri di halaman Profil Saya.</p>
        </div>
        {#if doctorMessage}<div class="alert alert-error" role="alert"><p>{doctorMessage}</p></div>{/if}
        <form method="post" novalidate onsubmit={submitDoctor}>
          <div class="field">
            <label class="field-label" for="dosenNama">Nama lengkap</label>
            <input class="input" class:has-error={doctorErrors.nama} id="dosenNama" name="nama" type="text" autocomplete="off" required bind:value={doctorForm.nama} aria-invalid={Boolean(doctorErrors.nama)} aria-describedby={doctorErrors.nama ? "errorDosenNama" : undefined}>
            {#if doctorErrors.nama}<p class="field-error" id="errorDosenNama">{doctorErrors.nama}</p>{/if}
          </div>
          <div class="field">
            <label class="field-label" for="dosenEmail">Email</label>
            <input class="input" class:has-error={doctorErrors.email} id="dosenEmail" name="email" type="email" autocomplete="off" autocapitalize="off" spellcheck="false" required bind:value={doctorForm.email} aria-invalid={Boolean(doctorErrors.email)} aria-describedby={doctorErrors.email ? "errorDosenEmail" : undefined}>
            {#if doctorErrors.email}<p class="field-error" id="errorDosenEmail">{doctorErrors.email}</p>{/if}
          </div>
          <div class="field">
            <label class="field-label" for="dosenPassword">Password awal</label>
            <input class="input" class:has-error={doctorErrors.password} id="dosenPassword" name="password" type="password" maxlength="72" autocomplete="new-password" aria-describedby={doctorErrors.password ? "errorDosenPassword hintDosen" : "hintDosen"} required bind:value={doctorForm.password} aria-invalid={Boolean(doctorErrors.password)}>
            {#if doctorErrors.password}<p class="field-error" id="errorDosenPassword">{doctorErrors.password}</p>{/if}
            <p class="field-hint" id="hintDosen">Minimal 8 karakter. Berikan password awal ke dosen melalui saluran aman.</p>
          </div>
          <button class="btn btn-primary" type="submit" disabled={savingDoctor}>{savingDoctor ? "Membuat akun..." : "Buat akun dosen"}</button>
        </form>
      </div>
    </section>
  </div>
</AppShell>
