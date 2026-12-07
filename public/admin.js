(async () => {
  const user = await Topbar.pasang({ aktif: "admin" });
  if (user.role !== "admin") {
    location.href = "/dashboard.html";
    return;
  }

  const $ = (id) => document.getElementById(id);
  const { badge, skeleton, kosong, alertGalat, tgl, pill } = K;
  const tanya = (opts) =>
    typeof UI.konfirmasi === "function"
      ? UI.konfirmasi(opts)
      : Promise.resolve(confirm(opts.pesan));
  const daftar = $("daftarPengguna");
  const hasil = $("hasil");
  const statusMuat = $("statusMuat");
  const form = $("formDosen");
  const pesan = $("pesanDosen");
  const daftarAudit = $("daftarAudit");
  const btnMuatUlangAudit = $("btnMuatUlangAudit");

  const LABEL_PERAN = { mahasiswa: "Mahasiswa", dosen: "Dosen", admin: "Admin" };
  const KELAS_PERAN = { mahasiswa: "", dosen: "badge-info", admin: "badge-primary" };
  const FILTER = [["semua", "Semua"], ["mahasiswa", "Mahasiswa"], ["dosen", "Dosen"], ["admin", "Admin"]];
  const PETA_GALAT = {
    "Format email tidak valid.": "email",
    "Email sudah terdaftar.": "email",
    "Password minimal 8 karakter.": "password",
  };
  const PAGE_SIZE = 50;
  const filterAwal = new URLSearchParams(location.search).get("role");
  const state = {
    filter: FILTER.some(([key]) => key === filterAwal) ? filterAwal : "semua",
    q: "",
    nextCursor: null,
    hasMore: false,
    counts: null,
    notice: "",
  };
  let semua = [];
  let tombolPil = [];
  let timerCari = null;
  let muatReqId = 0;

  async function patchAdminUser(url, body) {
    const res = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "X-Requested-With": "fetch" },
      body: JSON.stringify(body),
    });
    if (res.status === 401) {
      if (window.Topbar && typeof Topbar.hapusCacheSesi === "function") Topbar.hapusCacheSesi();
      location.href = "/masuk.html?lanjut=1";
      throw new Error("Belum login.");
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 403 && data.error === "Akun ini tidak aktif.") {
      if (window.Topbar && typeof Topbar.hapusCacheSesi === "function") Topbar.hapusCacheSesi();
      location.href = "/masuk.html?nonaktif=1";
      throw new Error(data.error);
    }
    if (!res.ok) {
      const err = new Error(data.error || "Terjadi kesalahan.");
      err.status = res.status;
      err.data = data;
      throw err;
    }
    if (typeof invalidasiCacheData === "function") invalidasiCacheData(url);
    return data;
  }

  function tampilAlihKetua(u, url, baseBody, info, toastMsg) {
    const blocked = Array.isArray(info.blocked_projects) ? info.blocked_projects : [];
    const selectors = new Map();
    let adaTanpaKandidat = false;

    const daftarBlok = blocked.map((proj) => {
      if (!proj.candidates || !proj.candidates.length) {
        adaTanpaKandidat = true;
        return el("div", { class: "field" },
          el("strong", {}, proj.nama),
          el("p", { class: "field-hint" },
            "Proyek ini belum memiliki anggota mahasiswa aktif lain. Mahasiswa perlu menambahkan anggota mahasiswa aktif terlebih dahulu."));
      }
      const selId = `alih-${u.id}-${proj.id}`;
      const sel = el("select", { class: "input", id: selId, "aria-label": `Ketua pengganti ${proj.nama}` });
      proj.candidates.forEach((c) => {
        sel.append(el("option", { value: String(c.id) }, `${c.nama} (${c.email})`));
      });
      if (proj.candidates[0]) sel.value = String(proj.candidates[0].id);
      selectors.set(proj.id, sel);
      return el("div", { class: "field" },
        el("label", { class: "field-label", for: selId }, `Ketua pengganti untuk proyek "${proj.nama}"`),
        sel);
    });

    const pesanLokal = el("div", { role: "alert" });
    const btnLanjut = el("button", { class: "btn btn-primary btn-sm", type: "button" }, "Alihkan ketua & lanjutkan");
    if (adaTanpaKandidat) btnLanjut.setAttribute("disabled", "");
    const btnBatal = el("button", { class: "btn btn-secondary btn-sm", type: "button" }, "Batal");

    btnBatal.addEventListener("click", () => statusMuat.replaceChildren());
    btnLanjut.addEventListener("click", async () => {
      pesanLokal.replaceChildren();
      const transfers = [];
      for (const proj of blocked) {
        const sel = selectors.get(proj.id);
        const nextId = sel ? Number(sel.value) : 0;
        if (!nextId) {
          pesanLokal.replaceChildren(alertGalat(`Pilih ketua pengganti untuk proyek "${proj.nama}".`));
          return;
        }
        transfers.push({ project_id: proj.id, new_leader_id: nextId });
      }
      UI.sibuk(btnLanjut, true);
      try {
        await patchAdminUser(url, { ...baseBody, leader_transfers: transfers });
        statusMuat.replaceChildren();
        UI.toast(toastMsg, "success");
        await muat();
      } catch (err) {
        if (err.status === 409 && err.data && Array.isArray(err.data.blocked_projects)) {
          tampilAlihKetua(u, url, baseBody, err.data, toastMsg);
          return;
        }
        pesanLokal.replaceChildren(alertGalat(err.message));
      } finally {
        UI.sibuk(btnLanjut, false);
      }
    });

    statusMuat.replaceChildren(
      el("div", { class: "panel" },
        el("div", { class: "panel-head" }, el("h2", {}, `Alihkan Ketua proyek sebelum mengubah ${u.nama}`)),
        el("div", { class: "panel-body" },
          el("div", { class: "alert alert-warning" }, UI.ikon("alert-triangle"), el("p", {}, info.error)),
          pesanLokal,
          ...daftarBlok,
          el("div", { class: "aksi" }, btnLanjut, btnBatal))));
  }

  function tabel(items) {
    const baris = items.map((u) => {
      const status = u.status || "aktif";
      const roleSelect = el("select", { class: "input", "aria-label": "Role " + u.nama });
      ["mahasiswa", "dosen", "admin"].forEach((role) =>
        roleSelect.append(el("option", { value: role }, LABEL_PERAN[role])));
      roleSelect.value = u.role;
      roleSelect.disabled = u.id === user.id;
      roleSelect.addEventListener("change", async () => {
        const nextRole = roleSelect.value;
        const ok = await tanya({
          judul: "Ubah role pengguna?",
          pesan: `Ubah role ${u.nama} menjadi ${LABEL_PERAN[nextRole]}?`,
          labelYa: "Ubah role",
        });
        if (!ok) {
          roleSelect.value = u.role;
          return;
        }
        roleSelect.disabled = true;
        try {
          await patchAdminUser(`/api/admin/users/${u.id}/role`, { role: nextRole });
          statusMuat.replaceChildren();
          UI.toast("Role pengguna diperbarui.", "success");
          await muat();
        } catch (error) {
          roleSelect.value = u.role;
          if (error.status === 409 && error.data && Array.isArray(error.data.blocked_projects)) {
            tampilAlihKetua(u, `/api/admin/users/${u.id}/role`, { role: nextRole }, error.data, "Ketua dialihkan dan role pengguna diperbarui.");
          } else {
            statusMuat.replaceChildren(alertGalat(error.message));
          }
        } finally {
          if (roleSelect.isConnected !== false && u.id !== user.id) roleSelect.disabled = false;
        }
      });
      const statusButton = el("button", {
        class: "btn btn-quiet btn-sm",
        type: "button",
      }, status === "aktif" ? "Nonaktifkan" : "Aktifkan");
      statusButton.disabled = u.id === user.id;
      statusButton.addEventListener("click", async () => {
        const next = status === "aktif" ? "nonaktif" : "aktif";
        const nonaktifkan = next === "nonaktif";
        const ok = await tanya({
          judul: nonaktifkan ? "Nonaktifkan akun?" : "Aktifkan akun?",
          pesan: `${nonaktifkan ? "Nonaktifkan" : "Aktifkan"} akun ${u.nama}?`,
          catatan: nonaktifkan ? "Pengguna tidak akan bisa masuk selama akun dinonaktifkan." : "",
          labelYa: nonaktifkan ? "Nonaktifkan" : "Aktifkan",
          bahaya: nonaktifkan,
        });
        if (!ok) return;
        UI.sibuk(statusButton, true);
        try {
          await patchAdminUser(`/api/admin/users/${u.id}/status`, { status: next });
          statusMuat.replaceChildren();
          UI.toast("Status akun diperbarui.", "success");
          await muat();
        } catch (error) {
          if (error.status === 409 && error.data && Array.isArray(error.data.blocked_projects)) {
            tampilAlihKetua(u, `/api/admin/users/${u.id}/status`, { status: next }, error.data, "Ketua dialihkan dan status akun diperbarui.");
          } else {
            statusMuat.replaceChildren(alertGalat(error.message));
          }
        } finally {
          if (statusButton.isConnected !== false) UI.sibuk(statusButton, false);
        }
      });
      return el("tr", {},
        el("th", { scope: "row", class: "cell-nama" },
          el("strong", {}, u.nama),
          u.id === user.id ? badge("Kamu", "badge-primary") : null,
          el("small", {}, u.email)),
        el("td", { "data-label": "Peran" }, roleSelect),
        el("td", { "data-label": "Status" }, badge(status === "aktif" ? "Aktif" : "Nonaktif", status === "aktif" ? "badge-success" : "badge-error")),
        el("td", { "data-label": "Dibuat" }, u.created_at ? tgl(String(u.created_at).slice(0, 10)) : "-"),
        el("td", { "data-label": "Aksi" }, statusButton));
    });
    return el("table", { class: "table" },
      el("thead", {}, el("tr", {},
        el("th", { scope: "col" }, "Pengguna"),
        el("th", { scope: "col" }, "Peran"),
        el("th", { scope: "col" }, "Status"),
        el("th", { scope: "col" }, "Dibuat"),
        el("th", { scope: "col" }, "Aksi"))),
      el("tbody", {}, ...baris));
  }

  function buildUsersUrl(cursor = null) {
    const params = new URLSearchParams();
    params.set("limit", String(PAGE_SIZE));
    if (state.filter !== "semua") params.set("role", state.filter);
    if (state.q.length >= 2) params.set("q", state.q);
    if (cursor) params.set("cursor", String(cursor));
    return "/api/admin/users?" + params.toString();
  }

  function reset() {
    state.filter = "semua";
    state.q = "";
    state.nextCursor = null;
    $("cari").value = "";
    muat(false);
  }

  function render() {
    tombolPil.forEach(([k, b]) => b.setAttribute("aria-pressed", String(state.filter === k)));

    const totalScope = state.counts
      ? state.filter === "semua"
        ? state.counts.total
        : state.counts[state.filter] ?? semua.length
      : semua.length;

    if (!semua.length && state.q.length < 2) {
      daftar.replaceChildren(kosong("users", "Belum ada pengguna."));
      hasil.textContent = "";
      return;
    }
    const q = state.q;
    const items = q.length === 1
      ? semua.filter((u) => u.nama.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))
      : semua;
    const belumSemuaDimuat = state.hasMore || semua.length < totalScope;

    if (!items.length) {
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Reset filter");
      ulang.addEventListener("click", reset);
      const pesanKosong = q.length === 1 && belumSemuaDimuat
        ? `Belum ditemukan pada ${semua.length} pengguna yang dimuat. Ketik minimal 2 karakter untuk mencari di seluruh pengguna.`
        : state.notice || "Tidak ada pengguna yang cocok dengan filter atau kata kunci.";
      daftar.replaceChildren(kosong("search", pesanKosong, ulang));
    } else {
      const blok = [tabel(items)];
      if (state.hasMore && q.length !== 1) {
        const lebih = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Muat lebih banyak");
        lebih.addEventListener("click", async () => {
          UI.sibuk(lebih, true);
          try {
            await muat(true);
          } finally {
            UI.sibuk(lebih, false);
          }
        });
        blok.push(el("div", { class: "panel-body" }, lebih));
      }
      daftar.replaceChildren(...blok);
    }

    let baseHasil;
    if (q.length >= 2) {
      baseHasil = state.hasMore
        ? `Menampilkan ${items.length} hasil pencarian (masih ada hasil berikutnya)`
        : `Menampilkan ${items.length} hasil pencarian`;
    } else if (q.length === 1) {
      baseHasil = belumSemuaDimuat
        ? `Menampilkan ${items.length} kecocokan pada ${semua.length} pengguna yang dimuat (ketik minimal 2 karakter untuk mencari seluruh ${totalScope} pengguna)`
        : `Menampilkan ${items.length} dari ${semua.length} pengguna`;
    } else {
      baseHasil = `Menampilkan ${items.length} dari ${totalScope} pengguna`;
    }
    hasil.textContent = q.length >= 2 && state.notice ? `${baseHasil} (${state.notice})` : baseHasil;
  }

  function bangunPil() {
    tombolPil = FILTER.map(([k, label]) => {
      const n = state.counts
        ? (k === "semua" ? state.counts.total : state.counts[k] ?? 0)
        : (k === "semua" ? semua.length : semua.filter((u) => u.role === k).length);
      const b = pill(`${label} (${n})`, state.filter === k);
      b.addEventListener("click", () => {
        state.filter = k;
        state.nextCursor = null;
        muat(false);
      });
      return [k, b];
    });
    $("pillsPeran").replaceChildren(...tombolPil.map(([, b]) => b));
  }

  $("cari").addEventListener("input", (e) => {
    const prevQ = state.q;
    state.q = e.target.value.trim().toLowerCase();
    clearTimeout(timerCari);
    if (state.q.length === 1 && prevQ.length < 2) {
      render();
      return;
    }
    timerCari = setTimeout(() => {
      state.nextCursor = null;
      muat(false);
    }, 300);
  });

  // Tombol pintasan: gulung ke form lalu fokus ke kolom nama.
  $("btnBuatDosen").addEventListener("click", () => {
    setTimeout(() => $("dosenNama").focus(), 50);
  });

  async function muat(append = false) {
    const reqId = ++muatReqId;
    statusMuat.replaceChildren();
    if (!append) {
      daftar.replaceChildren(el("div", { class: "panel-body" }, skeleton(4)));
    }
    try {
      if (append) {
        const res = await api(buildUsersUrl(state.nextCursor));
        if (reqId !== muatReqId) return;
        const existing = new Set(semua.map((u) => u.id));
        for (const u of res.users || []) {
          if (!existing.has(u.id)) {
            semua.push(u);
            existing.add(u.id);
          }
        }
        state.hasMore = Boolean(res.has_more);
        state.nextCursor = res.next_cursor || null;
        if (res.notice !== undefined) state.notice = res.notice || "";
        render();
        return;
      }

      const [uRes, sumRes] = await Promise.allSettled([
        api(buildUsersUrl(null)),
        api("/api/admin/users/summary"),
      ]);
      if (reqId !== muatReqId) return;
      if (uRes.status === "rejected") throw uRes.reason;
      semua = uRes.value.users || [];
      state.hasMore = Boolean(uRes.value.has_more);
      state.nextCursor = uRes.value.next_cursor || null;
      state.notice = uRes.value.notice || "";
      if (sumRes.status === "fulfilled" && sumRes.value && sumRes.value.counts) {
        state.counts = sumRes.value.counts;
      }
      bangunPil();
      render();
    } catch (e) {
      if (reqId !== muatReqId) return;
      if (append) {
        statusMuat.replaceChildren(alertGalat("Gagal memuat halaman berikutnya: " + e.message));
        return;
      }
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Coba lagi");
      ulang.addEventListener("click", () => muat(false));
      statusMuat.replaceChildren(alertGalat("Daftar pengguna gagal dimuat: " + e.message, ulang));
      daftar.replaceChildren();
      hasil.textContent = "";
    }
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    UI.bersihkanGalat(form);
    pesan.replaceChildren();

    const data = Object.fromEntries(new FormData(form));
    const galat = {};
    if (!data.nama.trim()) galat.nama = "Nama lengkap wajib diisi.";
    if (!data.email.trim()) galat.email = "Email wajib diisi.";
    else if (!/^\S+@\S+\.\S+$/.test(data.email.trim())) galat.email = "Format email belum benar.";
    if (!data.password) galat.password = "Password awal wajib diisi.";
    else if (data.password.length < 8) galat.password = "Password minimal 8 karakter.";
    if (Object.keys(galat).length) {
      UI.tampilGalat(form, galat);
      return;
    }

    const kirim = form.querySelector("button[type=submit]");
    UI.sibuk(kirim, true);
    try {
      const hasilBuat = await api("/api/admin/users", { method: "POST", body: data });
      form.reset();
      UI.toast(`Akun dosen ${hasilBuat.user.nama} berhasil dibuat.`, "success");
      form.elements.nama.focus();
      await muat();
    } catch (err) {
      const kolom = PETA_GALAT[err.message];
      if (kolom) UI.tampilGalat(form, { [kolom]: err.message });
      else pesan.replaceChildren(alertGalat(err.message));
    } finally {
      UI.sibuk(kirim, false);
    }
  });

  const LABEL_AUDIT = {
    dosen_created: { label: "Buat dosen", kelas: "badge-info" },
    user_role_changed: { label: "Ubah peran", kelas: "badge-primary" },
    user_status_changed: { label: "Ubah status", kelas: "badge-warning" },
    course_created: { label: "Buat MK", kelas: "badge-success" },
    course_updated: { label: "Edit MK", kelas: "" },
    course_deleted: { label: "Hapus MK", kelas: "badge-error" },
    project_course_mapped: { label: "Pemetaan MK", kelas: "badge-info" },
    project_leader_transferred: { label: "Alih ketua", kelas: "badge-warning" },
  };

  function formatAuditWaktu(s) {
    if (!s) return "-";
    try {
      return new Date(String(s).replace(" ", "T") + "Z").toLocaleString("id-ID", {
        day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
      });
    } catch {
      return String(s);
    }
  }

  async function muatAudit() {
    if (!daftarAudit) return;
    daftarAudit.replaceChildren(skeleton(3));
    try {
      const res = await api("/api/admin/audit-logs?limit=25");
      const logs = Array.isArray(res.logs) ? res.logs : [];
      if (!logs.length) {
        daftarAudit.replaceChildren(kosong("history", "Belum ada riwayat aktivitas admin."));
        return;
      }
      daftarAudit.replaceChildren(
        el("table", { class: "table" },
          el("thead", {}, el("tr", {},
            el("th", { scope: "col" }, "Waktu"),
            el("th", { scope: "col" }, "Aksi"),
            el("th", { scope: "col" }, "Admin"),
            el("th", { scope: "col" }, "Ringkasan"))),
          el("tbody", {}, ...logs.map((item) => {
            const meta = LABEL_AUDIT[item.action] || { label: item.action || "Aksi", kelas: "" };
            return el("tr", {},
              el("td", { "data-label": "Waktu" }, formatAuditWaktu(item.created_at)),
              el("td", { "data-label": "Aksi" }, badge(meta.label, meta.kelas)),
              el("td", { "data-label": "Admin" }, item.actor_nama || "Admin"),
              el("td", { "data-label": "Ringkasan" }, item.summary || "-"));
          })))
      );
    } catch (e) {
      daftarAudit.replaceChildren(alertGalat("Riwayat audit gagal dimuat: " + e.message));
    }
  }

  if (btnMuatUlangAudit) {
    btnMuatUlangAudit.addEventListener("click", muatAudit);
  }

  if (new URLSearchParams(location.search).get("action") === "add") {
    setTimeout(() => $("dosenNama").focus(), 0);
  }

  muat();
  muatAudit();
})();