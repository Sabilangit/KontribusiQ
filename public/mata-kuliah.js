(async () => {
  const user = await Topbar.pasang({ aktif: "mata-kuliah", konteks: ["Administrasi", "Mata Kuliah"] });
  if (user.role !== "admin") return location.href = "/dashboard.html";
  const $ = (id) => document.getElementById(id);
  let courses = [];
  let editId = null;

  async function muat() {
    $("statusMuat").replaceChildren();
    $("daftar").replaceChildren(K.skeleton(4));
    try {
      const [courseData, userData] = await Promise.all([
        api("/api/admin/courses"),
        api("/api/admin/users?role=dosen"),
      ]);
      courses = courseData.courses;
      const dosen = userData.users.filter((item) => item.role === "dosen");
      $("dosen").replaceChildren(el("option", { value: "" }, "Belum ditentukan"),
        ...dosen.map((item) => el("option", { value: String(item.id) }, item.nama)));
      render();
    } catch (error) {
      $("statusMuat").replaceChildren(K.alertGalat("Mata kuliah gagal dimuat: " + error.message));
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
        el("th", {}, "Kode"), el("th", {}, "Nama"), el("th", {}, "Dosen"), el("th", {}, "Semester"), el("th", {}, "Status"), el("th", {}, "Aksi"))),
      el("tbody", {}, ...items.map((course) =>
        el("tr", {},
          el("td", { "data-label": "Kode" }, course.kode),
          el("td", { "data-label": "Nama" }, course.nama),
          el("td", { "data-label": "Dosen" }, course.dosen_nama || "Belum ditentukan"),
          el("td", { "data-label": "Semester" }, course.semester || "-"),
          el("td", { "data-label": "Status" }, K.badge(course.aktif !== false ? "Aktif" : "Nonaktif", course.aktif !== false ? "badge-success" : "")),
          el("td", { "data-label": "Aksi" },
            el("button", { class: "btn btn-quiet btn-sm", type: "button" }, "Edit"),
            el("button", { class: "btn btn-quiet btn-sm btn-danger", type: "button" }, "Hapus")))))));
    $("daftar").querySelectorAll("tbody tr").forEach((row, index) => {
      const course = items[index];
      const [edit, hapus] = row.querySelectorAll("button");
      edit.addEventListener("click", () => {
        editId = course.id;
        $("pesanCourse").replaceChildren();
        $("judulCourse").textContent = "Edit mata kuliah";
        $("kode").value = course.kode;
        $("nama").value = course.nama;
        $("dosen").value = course.dosen_id ? String(course.dosen_id) : "";
        $("semester").value = course.semester || "";
        $("tahun").value = course.tahun || "";
        $("aktif").value = course.aktif !== false ? "true" : "false";
        $("dialogCourse").showModal();
      });
      hapus.addEventListener("click", async () => {
        if (!confirm(`Hapus mata kuliah ${course.nama}?`)) return;
        try {
          await api(`/api/admin/courses/${course.id}`, { method: "DELETE" });
          UI.toast("Mata kuliah dihapus.", "success");
          await muat();
        } catch (error) {
          $("statusMuat").replaceChildren(K.alertGalat(error.message));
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
