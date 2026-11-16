(async () => {
  const user = await Topbar.pasang({ aktif: "admin" });
  if (user.role !== "admin") {
    location.href = "/dashboard.html";
    return;
  }

  const $ = (id) => document.getElementById(id);
  const statusMuat = $("statusMuat");
  const daftar = $("daftarPengguna");
  const jumlah = $("jumlahPengguna");
  const form = $("formDosen");
  const pesan = $("pesanDosen");

  const LABEL_PERAN = { mahasiswa: "Mahasiswa", dosen: "Dosen", admin: "Admin" };
  const KELAS_PERAN = { mahasiswa: "", dosen: "badge-info", admin: "badge-primary" };
  const PETA_GALAT = {
    "Format email tidak valid.": "email",
    "Email sudah terdaftar.": "email",
    "Password minimal 8 karakter.": "password",
  };

  const badge = (label, kelas) => el("span", { class: ("badge " + (kelas || "")).trim() }, label);

  function alertGalat(teks, aksi) {
    const k = el("div", { class: "alert alert-error" }, UI.ikon("alert-circle"), el("p", {}, teks));
    if (aksi) k.append(aksi);
    return k;
  }

  function skeleton(jumlahBaris) {
    return el("div", { class: "panel-body" },
      el("div", { class: "skeleton-list", "aria-hidden": "true" },
        ...Array.from({ length: jumlahBaris }, () => el("span", { class: "skeleton" }))));
  }

  function tanggal(s) {
    return new Date(s.replace(" ", "T") + "Z").toLocaleDateString("id-ID", {
      day: "2-digit", month: "2-digit", year: "numeric",
    });
  }

  function tampil(users) {
    jumlah.textContent = users.length + " pengguna";
    jumlah.hidden = false;
    const baris = users.map((u) =>
      el("tr", {},
        el("th", { scope: "row", class: "cell-nama" },
          el("strong", {}, u.nama),
          u.id === user.id ? badge("Kamu", "badge-primary") : null,
          el("small", {}, u.email)),
        el("td", { "data-label": "Peran" }, badge(LABEL_PERAN[u.role] || u.role, KELAS_PERAN[u.role])),
        el("td", { "data-label": "Dibuat" }, tanggal(u.created_at))));
    daftar.replaceChildren(
      el("table", { class: "table" },
        el("thead", {}, el("tr", {},
          el("th", { scope: "col" }, "Pengguna"),
          el("th", { scope: "col" }, "Peran"),
          el("th", { scope: "col" }, "Dibuat"))),
        el("tbody", {}, ...baris)));
  }

  async function muat() {
    statusMuat.replaceChildren();
    daftar.replaceChildren(skeleton(4));
    try {
      const { users } = await api("/api/admin/users");
      tampil(users);
    } catch (e) {
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Coba lagi");
      ulang.addEventListener("click", muat);
      statusMuat.replaceChildren(alertGalat("Daftar pengguna gagal dimuat: " + e.message, ulang));
      daftar.replaceChildren();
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
      const hasil = await api("/api/admin/users", { method: "POST", body: data });
      form.reset();
      UI.toast(`Akun dosen ${hasil.user.nama} berhasil dibuat.`, "success");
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

  muat();
})();