(async () => {
  const user = await Topbar.pasang({ aktif: "notifikasi" });
  if (user.role !== "mahasiswa" && user.role !== "dosen") {
    location.href = "/dashboard.html";
    return;
  }
  if (user.peranNavigasi === "ketua") {
    document.querySelector(".crumbs span").textContent = "Ruang Ketua / Mahasiswa";
  } else if (user.role === "dosen") {
    document.querySelector(".crumbs span").textContent = "Dosen pengampu";
  }

  const $ = (id) => document.getElementById(id);
  const { JENIS_NOTIF, badge, skeleton, kosong, alertGalat, pill } = K;
  const daftar = $("daftar");
  const hasil = $("hasil");
  const statusMuat = $("statusMuat");
  const filterSumber = $("filterSumber");
  const filterBaca = $("filterBaca");
  const btnTandaiSemua = $("btnTandaiSemua");
  const btnBrowserNotif = $("btnBrowserNotif");
  const btnEmailDigest = $("btnEmailDigest");

  if ((user.role === "mahasiswa" || user.role === "dosen") && filterSumber) {
    filterSumber.hidden = false;
    if (user.role === "dosen") {
      const optInd = filterSumber.querySelector('option[value="tugas_individu"]');
      if (optInd) optInd.remove();
    }
  }

  const BROWSER_NOTIF_KEY = `kontribusiq-browser-notif-v1-${user.id}`;
  const BROWSER_NOTIF_LAST_KEY = `kontribusiq-browser-notif-last-v1-${user.id}`;

  function sinkronTombolBrowserNotif() {
    if (!btnBrowserNotif) return;
    if (typeof Notification === "undefined") {
      btnBrowserNotif.hidden = true;
      return;
    }
    let aktif = false;
    try { aktif = localStorage.getItem(BROWSER_NOTIF_KEY) === "1"; } catch {}
    const granted = Notification.permission === "granted";
    const on = aktif && granted;
    btnBrowserNotif.setAttribute("aria-pressed", String(on));
    btnBrowserNotif.replaceChildren(
      UI.ikon("bell"),
      on ? "Pengingat browser aktif" : "Aktifkan pengingat browser"
    );
  }

  function hrefOf(n) {
    if (n && typeof n.href === "string" && n.href.startsWith("/") && !n.href.startsWith("//")) {
      return n.href;
    }
    if (n && n.project_id) {
      return `/proyek.html?id=${n.project_id}${n.task_id ? `&task=${n.task_id}` : ""}#tugas`;
    }
    return "/notifikasi.html";
  }

  function kirimNotifBrowserJikaPerlu(list) {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    let aktif = false;
    try { aktif = localStorage.getItem(BROWSER_NOTIF_KEY) === "1"; } catch {}
    if (!aktif) return;

    const mendesak = list.filter((n) => (n.jenis === "terlambat" || n.jenis === "segera") && !readSet.has(keyOf(n)));
    if (!mendesak.length) return;

    const hariIni = new Date().toISOString().slice(0, 10);
    const sig = `${hariIni}:${mendesak.length}`;
    try {
      if (localStorage.getItem(BROWSER_NOTIF_LAST_KEY) === sig) return;
      localStorage.setItem(BROWSER_NOTIF_LAST_KEY, sig);
    } catch {}

    try {
      const notif = new Notification(`KontribusiQ · ${mendesak.length} deadline perlu perhatian`, {
        body: mendesak[0].pesan,
        icon: "/favicon.svg",
      });
      notif.onclick = () => {
        window.focus();
        location.href = mendesak.length === 1 ? hrefOf(mendesak[0]) : "/notifikasi.html";
      };
    } catch {
      // Abaikan bila lingkungan browser membatasi Notification constructor.
    }
  }

  if (btnBrowserNotif) {
    sinkronTombolBrowserNotif();
    btnBrowserNotif.addEventListener("click", async () => {
      if (typeof Notification === "undefined") {
        UI.toast("Browser ini tidak mendukung notifikasi desktop.", "warning");
        return;
      }
      let aktif = false;
      try { aktif = localStorage.getItem(BROWSER_NOTIF_KEY) === "1"; } catch {}
      if (aktif && Notification.permission === "granted") {
        try { localStorage.setItem(BROWSER_NOTIF_KEY, "0"); } catch {}
        sinkronTombolBrowserNotif();
        UI.toast("Pengingat browser dinonaktifkan.", "info");
        return;
      }
      const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
      if (perm !== "granted") {
        UI.toast("Izin notifikasi browser ditolak. Aktifkan melalui pengaturan browser.", "warning");
        sinkronTombolBrowserNotif();
        return;
      }
      try { localStorage.setItem(BROWSER_NOTIF_KEY, "1"); } catch {}
      sinkronTombolBrowserNotif();
      UI.toast("Pengingat browser diaktifkan.", "success");
      kirimNotifBrowserJikaPerlu(semua);
    });
  }

  if (btnEmailDigest) {
    btnEmailDigest.addEventListener("click", async () => {
      UI.sibuk(btnEmailDigest, true);
      try {
        const res = await api("/api/dashboard/email-reminder", { method: "POST" });
        UI.toast(res.message || "Permintaan ringkasan email diproses.", res.sent ? "success" : "info");
      } catch (e) {
        UI.toast(e.message || "Gagal mengirim ringkasan email.", "error");
      } finally {
        UI.sibuk(btnEmailDigest, false);
      }
    });
  }

  const STORAGE_KEY = `kontribusiq-notif-read-v1-${user.id}`;
  const keyOf = (n) =>
    typeof Topbar.notifKey === "function"
      ? Topbar.notifKey(n)
      : n.event_id
        ? `ev:${n.event_id}`
        : n.sumber === "tugas_individu"
          ? `ind:${n.individual_task_id || ""}:${n.jenis || ""}`
          : `proj:${n.project_id || ""}:task:${n.task_id || ""}:${n.jenis || ""}`;

  async function syncReadToServer(keys, read) {
    if (!Array.isArray(keys) || !keys.length) return;
    try {
      await fetch("/api/notifications/read", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "fetch",
        },
        body: JSON.stringify({ keys, read: Boolean(read) }),
        keepalive: true,
      });
    } catch {
      // Tetap simpan di localStorage bila offline; sinkron ulang saat online.
    }
  }

  function loadReadSet() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : []);
    } catch {
      return new Set();
    }
  }

  function saveReadSet(set) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...set]));
    } catch {
      // Abaikan bila localStorage penuh/diblokir.
    }
  }

  let readSet = loadReadSet();

  const FILTER = [
    ["semua", "Semua"],
    ["terlambat", "Terlambat"],
    ["segera", "Segera"],
    ["tanpa_pembaruan", "Perlu update"],
    ["aktivitas", "Aktivitas tim"],
  ];
  const state = { filter: "semua", sumber: "semua", baca: "semua" };
  let semua = [];
  let tombolPil = [];

  function sumberOf(n) {
    if (n.sumber === "tugas_individu") return "tugas_individu";
    if (n.sumber === "aktivitas" || n.event_id) return "aktivitas";
    return "proyek";
  }

  function sinkronLencana() {
    const belum = semua.filter((n) => !readSet.has(keyOf(n))).length;
    Topbar.setPengingat(belum);
    if (btnTandaiSemua) btnTandaiSemua.hidden = belum === 0;
  }

  function pruneReadSet() {
    const aktif = new Set(semua.map(keyOf));
    let berubah = false;
    for (const k of [...readSet]) {
      if (!aktif.has(k)) {
        readSet.delete(k);
        berubah = true;
      }
    }
    if (berubah) saveReadSet(readSet);
  }

  function setStatusBaca(kunci, dibaca) {
    if (dibaca) readSet.add(kunci);
    else readSet.delete(kunci);
    saveReadSet(readSet);
    sinkronLencana();
    render();
    syncReadToServer([kunci], dibaca);
  }

  function item(n) {
    const j = JENIS_NOTIF[n.jenis] || JENIS_NOTIF.tanpa_pembaruan;
    const kunci = keyOf(n);
    const sudahBaca = readSet.has(kunci);
    const href = hrefOf(n);
    const sumber = sumberOf(n);
    const labelSumber =
      sumber === "tugas_individu" ? "Tugas individu" : sumber === "aktivitas" ? "Aktivitas tim" : "Proyek";

    const tautan = el("a", { class: "notif-link", href },
      el("div", { class: "notif-badges" },
        badge(j.label, j.kelas, j.ikon),
        badge(labelSumber, sumber === "tugas_individu" ? "badge-primary" : sumber === "aktivitas" ? "badge-info" : ""),
        sudahBaca ? badge("Dibaca", "") : null),
      el("span", { class: "rem-text" }, n.pesan));

    tautan.addEventListener("click", () => {
      if (!readSet.has(kunci)) {
        readSet.add(kunci);
        saveReadSet(readSet);
        sinkronLencana();
        syncReadToServer([kunci], true);
      }
    });

    const btnBaca = el("button", {
      type: "button",
      class: "btn btn-quiet btn-sm notif-read-btn",
      "aria-label": sudahBaca ? "Tandai belum dibaca" : "Tandai sudah dibaca",
    }, sudahBaca ? "Belum dibaca" : "Tandai dibaca");
    btnBaca.addEventListener("click", () => setStatusBaca(kunci, !sudahBaca));

    const aksi = el("div", { class: "notif-actions" }, btnBaca);
    const eventId = Number.isInteger(Number(n.event_id)) && Number(n.event_id) > 0 ? Number(n.event_id) : null;
    if (eventId) {
      const btnHapus = el("button", {
        type: "button",
        class: "btn btn-quiet btn-sm notif-del-btn",
        "aria-label": "Hapus notifikasi aktivitas",
      }, UI.ikon("x"), "Hapus");
      btnHapus.addEventListener("click", async () => {
        UI.sibuk(btnHapus, true);
        try {
          await api(`/api/notifications/events/${eventId}`, { method: "DELETE" });
          semua = semua.filter((x) => Number(x.event_id) !== eventId);
          readSet.delete(kunci);
          saveReadSet(readSet);
          if (typeof Topbar.hapusCacheSesi === "function") Topbar.hapusCacheSesi();
          sinkronLencana();
          bangunPil();
          render();
          UI.toast("Notifikasi aktivitas dihapus.", "success");
        } catch (e) {
          UI.toast(e.message || "Gagal menghapus notifikasi.", "error");
          if (btnHapus.isConnected !== false) UI.sibuk(btnHapus, false);
        }
      });
      aksi.append(btnHapus);
    }

    return el("div", { class: `rem-item rem-${n.jenis || "tanpa_pembaruan"} notif-row${sudahBaca ? " is-read" : ""}` },
      tautan,
      aksi);
  }

  function render() {
    tombolPil.forEach(([k, b]) => b.setAttribute("aria-pressed", String(state.filter === k)));

    if (!semua.length) {
      daftar.replaceChildren(kosong("check-circle", "Tidak ada pengingat. Semua tugas aman."));
      hasil.textContent = "";
      return;
    }

    const items = semua.filter((n) => {
      if (state.filter === "aktivitas") {
        if (sumberOf(n) !== "aktivitas") return false;
      } else if (state.filter !== "semua" && n.jenis !== state.filter) {
        return false;
      }
      if (state.sumber !== "semua" && sumberOf(n) !== state.sumber) return false;
      const sudahBaca = readSet.has(keyOf(n));
      if (state.baca === "belum" && sudahBaca) return false;
      if (state.baca === "dibaca" && !sudahBaca) return false;
      return true;
    });

    if (!items.length) {
      const btnReset = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Reset filter");
      btnReset.addEventListener("click", () => {
        state.filter = "semua";
        state.sumber = "semua";
        state.baca = "semua";
        if (filterSumber) filterSumber.value = "semua";
        if (filterBaca) filterBaca.value = "semua";
        render();
      });
      daftar.replaceChildren(kosong("check-circle", "Tidak ada pengingat yang cocok dengan filter.", btnReset));
    } else {
      daftar.replaceChildren(...items.map(item));
    }
    const belum = semua.filter((n) => !readSet.has(keyOf(n))).length;
    hasil.textContent = `Menampilkan ${items.length} dari ${semua.length} pengingat (${belum} belum dibaca)`;
  }

  function bangunPil() {
    tombolPil = FILTER.map(([k, label]) => {
      const jumlah =
        k === "semua"
          ? semua.length
          : k === "aktivitas"
            ? semua.filter((n) => sumberOf(n) === "aktivitas").length
            : semua.filter((n) => n.jenis === k).length;
      const b = pill(`${label} (${jumlah})`, state.filter === k);
      b.addEventListener("click", () => {
        state.filter = k;
        render();
      });
      return [k, b];
    });
    $("pillsJenis").replaceChildren(...tombolPil.map(([, b]) => b));
  }

  if (filterSumber) {
    filterSumber.addEventListener("change", () => {
      state.sumber = filterSumber.value;
      render();
    });
  }
  if (filterBaca) {
    filterBaca.addEventListener("change", () => {
      state.baca = filterBaca.value;
      render();
    });
  }
  if (btnTandaiSemua) {
    btnTandaiSemua.addEventListener("click", () => {
      const allKeys = semua.map(keyOf);
      allKeys.forEach((k) => readSet.add(k));
      saveReadSet(readSet);
      sinkronLencana();
      render();
      syncReadToServer(allKeys, true);
      UI.toast("Semua pengingat ditandai sudah dibaca.", "success");
    });
  }

  async function muat(paksa = false) {
    statusMuat.replaceChildren();
    const cached = !paksa && typeof Topbar.dashboardCache === "function" ? Topbar.dashboardCache() : null;
    if (cached && Array.isArray(cached.notifikasi)) {
      if (Array.isArray(cached.notifikasi_dibaca)) {
        readSet = new Set(cached.notifikasi_dibaca.filter((x) => typeof x === "string"));
        saveReadSet(readSet);
      }
      semua = cached.notifikasi;
      pruneReadSet();
      sinkronLencana();
      bangunPil();
      render();
    } else {
      daftar.replaceChildren(skeleton(4));
    }
    try {
      const d = await Topbar.dashboard(paksa);
      if (Array.isArray(d.notifikasi_dibaca)) {
        readSet = new Set(d.notifikasi_dibaca.filter((x) => typeof x === "string"));
        saveReadSet(readSet);
      }
      semua = d.notifikasi;
      pruneReadSet();
      sinkronLencana();
      bangunPil();
      render();
      kirimNotifBrowserJikaPerlu(semua);
    } catch (e) {
      if (cached) return;
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Coba lagi");
      ulang.addEventListener("click", () => muat(true));
      statusMuat.replaceChildren(alertGalat("Pengingat gagal dimuat: " + e.message, ulang));
      daftar.replaceChildren();
      hasil.textContent = "";
    }
  }

  muat();
})();
