(async () => {
  const user = await Topbar.pasang({ aktif: "admin" });
  if (user.role !== "admin") {
    location.href = "/dashboard.html";
    return;
  }

  const $ = (id) => document.getElementById(id);
  const { badge, skeleton, kosong, alertGalat, tgl, pill } = K;
  const daftar = $("daftarPengguna");
  const hasil = $("hasil");
  const statusMuat = $("statusMuat");
  const form = $("formDosen");
  const pesan = $("pesanDosen");

  const LABEL_PERAN = { mahasiswa: "Mahasiswa", dosen: "Dosen", admin: "Admin" };
  const KELAS_PERAN = { mahasiswa: "", dosen: "badge-info", admin: "badge-primary" };
  const FILTER = [["semua", "Semua"], ["mahasiswa", "Mahasiswa"], ["dosen", "Dosen"], ["admin", "Admin"]];
  const PETA_GALAT = {
    "Format email tidak valid.": "email",
    "Email sudah terdaftar.": "email",
    "Password minimal 8 karakter.": "password",
  };
  const filterAwal = new URLSearchParams(location.search).get("role");
  const state = { filter: FILTER.some(([key]) => key === filterAwal) ? filterAwal : "semua", q: "" };
  let semua = [];
  let tombolPil = [];

  function tabel(items) {
    const baris = items.map((u) => {
      const status = u.status || "aktif";
      const roleSelect = el("select", { class: "input", "aria-label": "Role " + u.nama });
      ["mahasiswa", "dosen", "admin"].forEach((role) =>
        roleSelect.append(el("option", { value: role }, LABEL_PERAN[role])));
      roleSelect.value = u.role;
      roleSelect.disabled = u.id === user.id;
      roleSelect.addEventListener("change", async () => {
        if (!confirm(`Ubah role ${u.nama} menjadi ${LABEL_PERAN[roleSelect.value]}?`)) {
          roleSelect.value = u.role;
          return;
        }
        try {
          await api(`/api/admin/users/${u.id}/role`, { method: "PATCH", body: { role: roleSelect.value } });
          UI.toast("Role pengguna diperbarui.", "success");
          await muat();
        } catch (error) {
          roleSelect.value = u.role;
          statusMuat.replaceChildren(alertGalat(error.message));
        }
      });
      const statusButton = el("button", {
        class: "btn btn-quiet btn-sm",
        type: "button",
      }, status === "aktif" ? "Nonaktifkan" : "Aktifkan");
      statusButton.disabled = u.id === user.id;
      statusButton.addEventListener("click", async () => {
        const next = status === "aktif" ? "nonaktif" : "aktif";
        if (!confirm(`${next === "aktif" ? "Aktifkan" : "Nonaktifkan"} akun ${u.nama}?`)) return;
        try {
          await api(`/api/admin/users/${u.id}/status`, { method: "PATCH", body: { status: next } });
          UI.toast("Status akun diperbarui.", "success");
          await muat();
        } catch (error) {
          statusMuat.replaceChildren(alertGalat(error.message));
        }
      });
      return el("tr", {},
        el("th", { scope: "row", class: "cell-nama" },
          el("strong", {}, u.nama),
          u.id === user.id ? badge("Kamu", "badge-primary") : null,
          el("small", {}, u.email)),
        el("td", { "data-label": "Peran" }, roleSelect),
        el("td", { "data-label": "Status" }, badge(status === "aktif" ? "Aktif" : "Nonaktif", status === "aktif" ? "badge-success" : "badge-error")),
        el("td", { "data-label": "Dibuat" }, tgl(u.created_at.slice(0, 10))),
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

  function reset() {
    state.filter = "semua";
    state.q = "";
    $("cari").value = "";
    render();
  }

  function render() {
    tombolPil.forEach(([k, b]) => b.setAttribute("aria-pressed", String(state.filter === k)));

    if (!semua.length) {
      daftar.replaceChildren(kosong("users", "Belum ada pengguna."));
      hasil.textContent = "";
      return;
    }
    const q = state.q;
    const items = semua.filter((u) =>
      (state.filter === "semua" || u.role === state.filter) &&
      (!q || u.nama.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)));

    if (!items.length) {
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Reset filter");
      ulang.addEventListener("click", reset);
      daftar.replaceChildren(kosong("search", "Tidak ada pengguna yang cocok dengan filter atau kata kunci.", ulang));
    } else {
      daftar.replaceChildren(tabel(items));
    }
    hasil.textContent = `Menampilkan ${items.length} dari ${semua.length} pengguna`;
  }

  function bangunPil() {
    tombolPil = FILTER.map(([k, label]) => {
      const n = k === "semua" ? semua.length : semua.filter((u) => u.role === k).length;
      const b = pill(`${label} (${n})`, state.filter === k);
      b.addEventListener("click", () => {
        state.filter = k;
        render();
      });
      return [k, b];
    });
    $("pillsPeran").replaceChildren(...tombolPil.map(([, b]) => b));
  }

  $("cari").addEventListener("input", (e) => {
    state.q = e.target.value.trim().toLowerCase();
    render();
  });

  // Tombol pintasan: gulung ke form lalu fokus ke kolom nama.
  $("btnBuatDosen").addEventListener("click", () => {
    setTimeout(() => $("dosenNama").focus(), 50);
  });

  async function muat() {
    statusMuat.replaceChildren();
    daftar.replaceChildren(el("div", { class: "panel-body" }, skeleton(4)));
    try {
      const { users } = await api("/api/admin/users");
      semua = users;
      bangunPil();
      render();
    } catch (e) {
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Coba lagi");
      ulang.addEventListener("click", muat);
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

  if (new URLSearchParams(location.search).get("action") === "add") {
    setTimeout(() => $("dosenNama").focus(), 0);
  }

  muat();
})();