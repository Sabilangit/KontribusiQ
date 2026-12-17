<script>
  import { getOptionalRuntimeApi, getRuntimeApi } from "../../lib/runtime-api.js";
  import { onMount } from "svelte";
  import { api } from "../../lib/app.js";

  const filters = [
    { key: "semua", label: "Semua" },
    { key: "terlambat", label: "Terlambat" },
    { key: "segera", label: "Segera" },
    { key: "tanpa_pembaruan", label: "Perlu update" },
  ];
  const notificationTypes = {
    terlambat: { label: "Terlambat", className: "badge-error", icon: "alert-triangle" },
    segera: { label: "Segera", className: "badge-warning", icon: "clock" },
    tanpa_pembaruan: { label: "Perlu update", className: "", icon: "info" },
  };

  let userRole = $state("");
  let navigationRole = $state("");
  let userId = $state("");
  let notifications = $state([]);
  let readKeys = $state([]);
  let filter = $state("semua");
  let sourceFilter = $state("semua");
  let readFilter = $state("semua");
  let filterOpen = $state(false);
  let filterRendered = $state(false);
  let filterAnimatingOpen = $state(false);
  let loading = $state(true);
  let loadError = $state("");
  let emailBusy = $state(false);
  let browserNotificationSupported = $state(false);
  let browserNotificationEnabled = $state(false);

  let unreadCount = $derived(notifications.filter((notification) => !readKeys.includes(keyOf(notification))).length);
  let filteredNotifications = $derived(
    notifications.filter((notification) => {
      if (filter !== "semua" && notification.jenis !== filter) return false;
      if (sourceFilter !== "semua" && sourceOf(notification) !== sourceFilter) return false;
      const read = readKeys.includes(keyOf(notification));
      if (readFilter === "belum" && read) return false;
      if (readFilter === "dibaca" && !read) return false;
      return true;
    })
  );
  let hasActiveFilter = $derived(filter !== "semua" || sourceFilter !== "semua" || readFilter !== "semua");

  let filterContainer;
  let filterCloseTimer;

  function keyOf(notification) {
    const topbar = getOptionalRuntimeApi("Topbar");
    if (typeof window !== "undefined" && typeof topbar?.notifKey === "function") {
      return topbar.notifKey(notification);
    }
    return notification.sumber === "tugas_individu"
      ? `ind:${notification.individual_task_id || ""}:${notification.jenis || ""}`
      : `proj:${notification.project_id || ""}:task:${notification.task_id || ""}:${notification.jenis || ""}`;
  }

  function sourceOf(notification) {
    return notification.sumber === "tugas_individu" ? "tugas_individu" : "proyek";
  }

  function storageGet(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function storageSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Storage may be unavailable or full.
    }
  }

  function readStorageKey() {
    return `kontribusiq-notif-read-v1-${userId}`;
  }

  function loadReadKeys() {
    try {
      const saved = JSON.parse(storageGet(readStorageKey()) || "[]");
      readKeys = Array.isArray(saved) ? saved.filter((key) => typeof key === "string") : [];
    } catch {
      readKeys = [];
    }
  }

  function saveReadKeys(keys = readKeys) {
    storageSet(readStorageKey(), JSON.stringify(keys));
  }

  function syncUnreadCount() {
    getRuntimeApi("Topbar").setPengingat(unreadCount);
  }

  function pruneReadKeys() {
    const activeKeys = new Set(notifications.map(keyOf));
    const nextKeys = readKeys.filter((key) => activeKeys.has(key));
    if (nextKeys.length !== readKeys.length) {
      readKeys = nextKeys;
      saveReadKeys();
    }
  }

  function updateReadStatus(key, isRead) {
    if (isRead) {
      if (!readKeys.includes(key)) readKeys = [...readKeys, key];
    } else {
      readKeys = readKeys.filter((readKey) => readKey !== key);
    }
    saveReadKeys();
    syncUnreadCount();
  }

  function markAllRead() {
    const nextKeys = [...readKeys];
    for (const notification of notifications) {
      const key = keyOf(notification);
      if (!nextKeys.includes(key)) nextKeys.push(key);
    }
    readKeys = nextKeys;
    saveReadKeys();
    syncUnreadCount();
    getRuntimeApi("UI").toast("Semua pengingat ditandai sudah dibaca.", "success");
  }

  function readKeyForBrowserNotifications() {
    return `kontribusiq-browser-notif-v1-${userId}`;
  }

  function browserNotificationLastKey() {
    return `kontribusiq-browser-notif-last-v1-${userId}`;
  }

  function syncBrowserNotificationButton() {
    browserNotificationSupported = typeof window.Notification !== "undefined";
    if (!browserNotificationSupported) {
      browserNotificationEnabled = false;
      return;
    }
    browserNotificationEnabled =
      storageGet(readKeyForBrowserNotifications()) === "1" && window.Notification.permission === "granted";
  }

  function sendBrowserNotifications(items) {
    if (
      typeof window.Notification === "undefined" ||
      window.Notification.permission !== "granted" ||
      storageGet(readKeyForBrowserNotifications()) !== "1"
    ) {
      return;
    }
    const urgent = items.filter(
      (notification) =>
        (notification.jenis === "terlambat" || notification.jenis === "segera") &&
        !readKeys.includes(keyOf(notification))
    );
    if (!urgent.length) return;

    const today = new Date().toISOString().slice(0, 10);
    const signature = `${today}:${urgent.length}`;
    if (storageGet(browserNotificationLastKey()) === signature) return;
    storageSet(browserNotificationLastKey(), signature);

    try {
      const notification = new window.Notification(`KontribusiQ · ${urgent.length} deadline perlu perhatian`, {
        body: urgent[0].pesan,
        icon: "/icon-192.png",
      });
      notification.onclick = () => {
        window.focus();
        window.location.href = "/notifikasi";
      };
    } catch {
      // Some browser environments restrict the Notification constructor.
    }
  }

  async function toggleBrowserNotifications() {
    if (typeof window.Notification === "undefined") {
      getRuntimeApi("UI").toast("Browser ini tidak mendukung notifikasi desktop.", "warning");
      return;
    }
    const enabled = storageGet(readKeyForBrowserNotifications()) === "1";
    if (enabled && window.Notification.permission === "granted") {
      storageSet(readKeyForBrowserNotifications(), "0");
      syncBrowserNotificationButton();
      getRuntimeApi("UI").toast("Pengingat browser dinonaktifkan.", "info");
      return;
    }

    const permission =
      window.Notification.permission === "granted"
        ? "granted"
        : await window.Notification.requestPermission();
    if (permission !== "granted") {
      getRuntimeApi("UI").toast("Izin notifikasi browser ditolak. Aktifkan melalui pengaturan browser.", "warning");
      syncBrowserNotificationButton();
      return;
    }
    storageSet(readKeyForBrowserNotifications(), "1");
    syncBrowserNotificationButton();
    getRuntimeApi("UI").toast("Pengingat browser diaktifkan.", "success");
    sendBrowserNotifications(notifications);
  }

  async function sendEmailDigest() {
    emailBusy = true;
    try {
      const result = await api("/api/dashboard/email-reminder", { method: "POST" });
      getRuntimeApi("UI").toast(
        result.message || "Permintaan ringkasan email diproses.",
        result.sent ? "success" : "info"
      );
    } catch (error) {
      getRuntimeApi("UI").toast(error.message || "Gagal mengirim ringkasan email.", "error");
    } finally {
      emailBusy = false;
    }
  }

  async function loadNotifications(force = false) {
    loadError = "";
    const cached =
      !force && typeof getRuntimeApi("Topbar").dashboardCache === "function" ? getRuntimeApi("Topbar").dashboardCache() : null;
    const hasCache = cached && Array.isArray(cached.notifikasi);
    if (hasCache) {
      notifications = cached.notifikasi;
      pruneReadKeys();
      syncUnreadCount();
    }

    loading = !hasCache;
    try {
      const topbarApi = getRuntimeApi("Topbar");
      const data = typeof topbarApi.notifikasi === "function"
        ? await topbarApi.notifikasi(force)
        : await topbarApi.dashboard(force);
      notifications = data.notifikasi;
      pruneReadKeys();
      syncUnreadCount();
      sendBrowserNotifications(notifications);
    } catch (error) {
      if (!hasCache) loadError = `Pengingat gagal dimuat: ${error.message}`;
    } finally {
      loading = false;
    }
  }

  function resetFilters() {
    filter = "semua";
    sourceFilter = "semua";
    readFilter = "semua";
  }

  function openFilter() {
    clearTimeout(filterCloseTimer);
    filterRendered = true;
    filterOpen = true;
    filterAnimatingOpen = false;
    requestAnimationFrame(() => {
      filterAnimatingOpen = true;
    });
    requestAnimationFrame(() => {
      if (!filterRendered) return;
      const activeFilter = filterContainer?.querySelector("#pillsJenis button[aria-pressed='true']");
      (activeFilter || filterContainer?.querySelector("#filterBaca"))?.focus();
    });
  }

  function closeFilter(restoreFocus = false) {
    clearTimeout(filterCloseTimer);
    filterOpen = false;
    filterAnimatingOpen = false;
    filterCloseTimer = setTimeout(() => {
      if (!filterOpen) filterRendered = false;
    }, 180);
    if (restoreFocus) filterContainer?.querySelector("#btnFilter")?.focus();
  }

  function toggleFilter() {
    if (filterOpen) closeFilter();
    else openFilter();
  }

  onMount(() => {
    let active = true;
    const closeOnOutsideClick = (event) => {
      if (filterOpen && !filterContainer?.contains(event.target)) closeFilter();
    };
    const closeOnEscape = (event) => {
      if (filterOpen && event.key === "Escape") closeFilter(true);
    };
    document.addEventListener("click", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);

    void (async () => {
      try {
        const user = await getRuntimeApi("Topbar").pasang({ aktif: "notifikasi" });
        if (!active) return;
        if (user.role !== "mahasiswa" && user.role !== "dosen" && user.role !== "admin") {
          window.location.href = "/dashboard";
          return;
        }
        userRole = user.role;
        navigationRole = user.peranNavigasi;
        userId = user.id;
        loadReadKeys();
        syncBrowserNotificationButton();
        await loadNotifications();
      } catch (error) {
        if (active) {
          loading = false;
          loadError = `Halaman notifikasi gagal disiapkan: ${error.message}`;
        }
      }
    })();

    return () => {
      active = false;
      clearTimeout(filterCloseTimer);
      document.removeEventListener("click", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  });
</script>

<nav class="crumbs" aria-label="Breadcrumb">
  <span>{userRole === "admin" ? "Administrasi sistem" : userRole === "dosen" ? "Dosen pengampu" : navigationRole === "ketua" ? "Ruang Ketua / Mahasiswa" : "Ruang mahasiswa"}</span>
  <span aria-hidden="true">/</span><span aria-current="page">Notifikasi</span>
</nav>
<div class="head-row">
  <div><h1 class="dash-title">Notifikasi.</h1></div>
  <div class="head-actions-notif">
    <button
      class="btn btn-quiet btn-sm"
      id="btnBrowserNotif"
      type="button"
      aria-pressed={browserNotificationEnabled}
      hidden={!browserNotificationSupported}
      onclick={toggleBrowserNotifications}
    >
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#bell"/></svg>
      {browserNotificationEnabled ? "Pengingat browser aktif" : "Aktifkan pengingat browser"}
    </button>
    {#if userRole === "mahasiswa" || userRole === "dosen"}
      <button class="btn btn-secondary btn-sm" id="btnEmailDigest" type="button" disabled={emailBusy} onclick={sendEmailDigest}>
        {emailBusy ? "Mengirim ringkasan..." : "Kirim ringkasan email"}
      </button>
    {/if}
    {#if unreadCount > 0}
      <button class="btn btn-secondary btn-sm" id="btnTandaiSemua" type="button" onclick={markAllRead}>
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#check"/></svg>Tandai semua dibaca
      </button>
    {/if}
  </div>
</div>

<div class="toolbar">
  <div class="project-filter" bind:this={filterContainer}>
    <button
      class:is-active={hasActiveFilter}
      class="icon-btn project-filter-trigger"
      id="btnFilter"
      type="button"
      aria-label={hasActiveFilter ? "Filter notifikasi aktif" : "Buka filter notifikasi"}
      aria-expanded={filterOpen}
      aria-controls="panelFilter"
      onclick={toggleFilter}
    >
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#filter"/></svg>
    </button>
    <div
      class="project-filter-panel"
      id="panelFilter"
      role="group"
      aria-label="Filter notifikasi"
      aria-hidden={!filterOpen}
      data-open={filterAnimatingOpen ? "true" : "false"}
      hidden={!filterRendered}
      inert={!filterOpen}
    >
      <div class="filter-pills" id="pillsJenis" role="group" aria-label="Filter berdasarkan jenis">
        {#each filters as option (option.key)}
          {@const count = option.key === "semua" ? notifications.length : notifications.filter((notification) => notification.jenis === option.key).length}
          <button
            class="pill filter-choice"
            type="button"
            aria-pressed={filter === option.key}
            onclick={() => { filter = option.key; }}
          >
            <span class="filter-choice-label">{option.label}</span>
            <span class="filter-choice-count">{count}</span>
          </button>
        {/each}
      </div>
      {#if userRole === "mahasiswa"}
        <div class="filter-field" id="filterSumberField">
          <label for="filterSumber">Sumber</label>
          <select bind:value={sourceFilter} class="input" id="filterSumber" aria-label="Filter sumber pengingat">
            <option value="semua">Semua sumber</option>
            <option value="proyek">Tugas proyek</option>
            <option value="tugas_individu">Tugas individu</option>
          </select>
        </div>
      {/if}
      <div class="filter-field">
        <label for="filterBaca">Status baca</label>
        <select bind:value={readFilter} class="input" id="filterBaca" aria-label="Filter status baca">
          <option value="semua">Semua pengingat</option>
          <option value="belum">Belum dibaca</option>
          <option value="dibaca">Sudah dibaca</option>
        </select>
      </div>
    </div>
  </div>
</div>

{#if loadError}
  <div class="alert alert-error" role="alert">
    <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>
    <p>{loadError}</p>
    <button class="btn btn-secondary btn-sm" type="button" onclick={() => loadNotifications(true)}>Coba lagi</button>
  </div>
{/if}

<section class="panel" aria-label="Daftar pengingat">
  <div class="panel-body daftar-isi" id="daftar">
    {#if loading && notifications.length === 0}
      <div class="skeleton-list" aria-hidden="true">{#each [1, 2, 3, 4] as item (item)}<span class="skeleton"></span>{/each}</div>
    {:else if notifications.length === 0}
      <div class="empty">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#check-circle"/></svg>
        <p>Tidak ada pengingat. Semua tugas aman.</p>
      </div>
    {:else if filteredNotifications.length === 0}
      <div class="empty">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#check-circle"/></svg>
        <p>Tidak ada pengingat yang cocok dengan filter.</p>
        <button class="btn btn-secondary btn-sm" type="button" onclick={resetFilters}>Reset filter</button>
      </div>
    {:else}
      {#each filteredNotifications as notification (keyOf(notification))}
        {@const key = keyOf(notification)}
        {@const isRead = readKeys.includes(key)}
        {@const type = notificationTypes[notification.jenis] || notificationTypes.tanpa_pembaruan}
        {@const href = typeof notification.href === "string" && notification.href.startsWith("/") && !notification.href.startsWith("//") ? notification.href : `/proyek/${notification.project_id}`}
        {@const sourceLabel = sourceOf(notification) === "tugas_individu" ? "Tugas individu" : "Proyek"}
        <div class="rem-item rem-{notification.jenis || 'tanpa_pembaruan'} notif-row" class:is-read={isRead}>
          <a class="notif-link" href={href} onclick={() => { if (!isRead) updateReadStatus(key, true); }}>
            <div class="notif-badges">
              <span class="badge {type.className}">
                <svg class="icon" aria-hidden="true"><use href={"/icons.svg#" + type.icon}/></svg>{type.label}
              </span>
              {#if userRole === "mahasiswa"}
                <span class:badge-primary={sourceOf(notification) === "tugas_individu"} class="badge">{sourceLabel}</span>
              {/if}
              {#if isRead}<span class="badge">Dibaca</span>{/if}
            </div>
            <span class="rem-text">{notification.pesan}</span>
          </a>
          <button
            class="btn btn-quiet btn-sm notif-read-btn"
            type="button"
            aria-label={isRead ? "Tandai belum dibaca" : "Tandai sudah dibaca"}
            onclick={() => updateReadStatus(key, !isRead)}
          >
            {isRead ? "Belum dibaca" : "Tandai dibaca"}
          </button>
        </div>
      {/each}
    {/if}
  </div>
</section>
<p class="hasil-info" aria-live="polite">
  {#if notifications.length > 0}
    Menampilkan {filteredNotifications.length} dari {notifications.length} pengingat ({unreadCount} belum dibaca)
  {/if}
</p>
