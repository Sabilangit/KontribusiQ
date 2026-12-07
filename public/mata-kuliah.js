(async () => {
  const user = await Topbar.pasang({ aktif: "mata-kuliah", konteks: ["Administrasi", "Mata Kuliah"] });
  if (user.role !== "admin") return location.href = "/dashboard.html";
  const $ = (id) => document.getElementById(id);
  const tanya = (opts) =>
    typeof UI.konfirmasi === "function"
      ? UI.konfirmasi(opts)
      : Promise.resolve(confirm(opts.pesan));
  let courses = [];
  let editId = null;

  async function muat() {
    $("statusMuat").replaceChildren();
    $("daftar").replaceChildren(el("div", { class: "panel-body" }, K.skeleton(4)));
    try {
      const [courseData, userData] = await Promise.all([
        api("/api/admin/courses"),
        api("/api/admin/users?role=dosen"),
      ]);
      courses = courseData.courses;
      const dosen = userData.users.filter((item) => item.role === "dosen" && item.status !== "nonaktif");
      $("dosen").replaceChildren(el("option", { value: "" }, "Belum ditentukan"),
        ...dosen.map((item) => el("option", { value: String(item.id) }, item.nama)));
      render();
    } catch (error) {
      $("daftar").replaceChildren();
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Coba lagi");
      ulang.addEventListener("click", muat);
      $("statusMuat").replaceChildren(K.alertGalat("Mata kuliah gagal dimuat: " + error.message, ulang));
    }
  }

  function render() {
    const q = $("cari").value.trim().toLowerCase();
    const items = courses.filter((course) => !q || `${course.kode} ${course.nama}`.toLowerCase().includes(q));
    if (!items.length) {
      $("daftar").replaceChildren(K.kosong("book-open", "Belum ada mata kuliah yang cocok."));
      return;
    }
    $("daftar").replaceChildren(el("table", { class: "table" },
      el("thead", {}, el("tr", {},
        el("th", { scope: "col" }, "Kode"), el("th", { scope: "col" }, "Nama"), el("th", { scope: "col" }, "Dosen"), el("th", { scope: "col" }, "Semester"), el("th", { scope: "col" }, "Status"), el("th", { scope: "col" }, "Aksi"))),
      el("tbody", {}, ...items.map((course) =>
        el("tr", {},
          el("td", { "data-label": "Kode" }, course.kode),
          el("td", { "data-label": "Nama" }, course.nama),
          el("td", { "data-label": "Dosen" }, course.dosen_nama || "Belum ditentukan"),
          el("td", { "data-label": "Semester" }, course.semester || "-"),
          el("td", { "data-label": "Status" }, K.badge(course.aktif !== false ? "Aktif" : "Nonaktif", course.aktif !== false ? "badge-success" : "")),
          el("td", { "data-label": "Aksi" },
            el("div", { class: "table-actions" },
              el("button", { class: "btn btn-quiet btn-sm", type: "button" }, "Edit"),
              el("button", { class: "btn btn-quiet btn-sm btn-danger", type: "button" }, "Hapus"))))))));
    $("daftar").querySelectorAll("tbody tr").forEach((row, index) => {
      const course = items[index];
      const [edit, hapus] = row.querySelectorAll("button");
      edit.addEventListener("click", () => {
        editId = course.id;
        $("pesanCourse").replaceChildren();
        $("judulCourse").textContent = "Edit mata kuliah";
        $("kode").value = course.kode;
        $("nama").value = course.nama;
        const selDosen = $("dosen");
        const prevTemp = selDosen.querySelector('option[data-temp-dosen="1"]');
        if (prevTemp) prevTemp.remove();
        const targetDosenId = course.dosen_id ? String(course.dosen_id) : "";
        if (targetDosenId && ![...selDosen.options].some((o) => o.value === targetDosenId)) {
          const label = course.dosen_nama ? `${course.dosen_nama} (nonaktif)` : `Dosen #${targetDosenId} (nonaktif)`;
          selDosen.append(el("option", { value: targetDosenId, "data-temp-dosen": "1" }, label));
        }
        selDosen.value = targetDosenId;
        $("semester").value = course.semester || "";
        $("tahun").value = course.tahun || "";
        $("aktif").value = course.aktif !== false ? "true" : "false";
        $("dialogCourse").showModal();
      });
      hapus.addEventListener("click", async () => {
        const ok = await tanya({
          judul: "Hapus mata kuliah?",
          pesan: `Hapus mata kuliah ${course.kode} — ${course.nama}?`,
          catatan: "Mata kuliah yang masih terhubung ke proyek tidak dapat dihapus sebelum proyeknya dipindahkan atau dilepas.",
          labelYa: "Hapus",
          bahaya: true,
        });
        if (!ok) return;
        UI.sibuk(hapus, true);
        try {
          await api(`/api/admin/courses/${course.id}`, { method: "DELETE" });
          UI.toast("Mata kuliah dihapus.", "success");
          await muat();
        } catch (error) {
          $("statusMuat").replaceChildren(K.alertGalat(error.message));
        } finally {
          if (hapus.isConnected !== false) UI.sibuk(hapus, false);
        }
      });
    });
  }

  UI.pasangDialog($("dialogCourse"));

  function bukaTambah() {
    editId = null;
    $("formCourse").reset();
    $("pesanCourse").replaceChildren();
    $("aktif").value = "true";
    $("judulCourse").textContent = "Tambah mata kuliah";
    $("dialogCourse").showModal();
  }

  $("cari").addEventListener("input", render);
  $("tambahCourse").addEventListener("click", bukaTambah);
  $("tutupCourse").addEventListener("click", () => $("dialogCourse").close());
  $("batalCourse").addEventListener("click", () => $("dialogCourse").close());

  $("formCourse").addEventListener("submit", async (event) => {
    event.preventDefault();
    $("pesanCourse").replaceChildren();
    const data = {
      kode: $("kode").value,
      nama: $("nama").value,
      dosen_id: $("dosen").value ? Number($("dosen").value) : null,
      semester: $("semester").value,
      tahun: $("tahun").value,
      aktif: $("aktif").value === "true",
    };
    const tombol = event.submitter || $("formCourse").querySelector("button[type=submit]");
    UI.sibuk(tombol, true);
    try {
      if (editId) await api(`/api/admin/courses/${editId}`, { method: "PATCH", body: data });
      else await api("/api/admin/courses", { method: "POST", body: data });
      $("dialogCourse").close();
      UI.toast("Mata kuliah disimpan.", "success");
      await muat();
    } catch (error) {
      $("pesanCourse").replaceChildren(K.alertGalat(error.message));
    } finally {
      UI.sibuk(tombol, false);
    }
  });

  await muat();
  if (new URLSearchParams(location.search).get("action") === "add") {
    bukaTambah();
  }
})();
