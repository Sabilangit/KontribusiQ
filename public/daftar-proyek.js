(async () => {
  const rosterAwal = new URLSearchParams(location.search).get("view") === "mahasiswa";
  const user = await Topbar.pasang({ aktif: rosterAwal ? "mahasiswa" : "proyek" });
  if (user.role === "mahasiswa") {
    location.href = "/proyek-saya.html";
    return;
  }

  const $ = (id) => document.getElementById(id);
  const { badge, tgl, progres, skeleton, kosong, alertGalat, statusProyek, pill } = K;
  const tanya = (opts) =>
    typeof UI.konfirmasi === "function"
      ? UI.konfirmasi(opts)
      : Promise.resolve(confirm(opts.pesan));
  const daftar = $("daftar");
  const hasil = $("hasil");
  const statusMuat = $("statusMuat");
  const isAdmin = user.role === "admin";
  $("crumbRuang").textContent = isAdmin ? "Administrasi" : "Ruang dosen";

  const FILTER = [
    ["semua", "Semua"],
    ...(isAdmin ? [["belum_dipetakan", "Belum dipetakan"]] : []),
    ["berjalan", "Berjalan"],
    ["telat", "Ada keterlambatan"],
    ["selesai", "Selesai"],
    ["kosong", "Belum ada tugas"],
    ["arsip", "Diarsipkan"],
  ];
  const params = new URLSearchParams(location.search);
  const awal = params.get("status") || location.hash.replace("#", "");
  const state = { filter: FILTER.some(([k]) => k === awal) ? awal : "semua", urut: "deadline", q: "" };
  const rosterView = params.get("view") === "mahasiswa";
  const rawStudentId = params.get("student");
  const studentId = rawStudentId && /^[1-9]\d*$/.test(rawStudentId) ? rawStudentId : null;
  const invalidStudentParam = Boolean(rawStudentId && !studentId);
  const fokus = ["tugas", "anggota", "penilaian", "kontribusi", "aktivitas"].includes(params.get("focus"))
    ? params.get("focus")
    : "";
  const action = ["progress", "logs", "resources", "history", "invite", "add-task"].includes(params.get("action"))
    ? params.get("action")
    : "";
  const filterTugas = ["belum_dimulai", "sedang_dikerjakan", "selesai", "terlambat"].includes(params.get("filter"))
    ? params.get("filter")
    : "";
  let semua = [];
  let courses = [];
  let courseMap = new Map();
  let coursesLoaded = false;
  let tombolPil = [];
  let semuaMahasiswa = [];

  if (rosterView && user.role !== "dosen") {
    location.href = "/dashboard.html";
    return;
  }
  if (rosterView) {
    document.title = `${studentId ? "Detail mahasiswa" : "Daftar mahasiswa"} — KontribusiQ`;
    $("crumbHalaman").textContent = studentId ? "Detail Mahasiswa" : "Daftar Mahasiswa";
    $("judulHalaman").textContent = studentId ? "Detail mahasiswa." : "Daftar mahasiswa.";
    $("deskripsiHalaman").textContent = studentId
      ? "Informasi akun dan proyek yang dapat dipantau dalam lingkup pengampuan."
      : "Mahasiswa dalam lingkup proyek yang dapat Anda pantau.";
    $("pillsStatus").hidden = true;
    $("urut").parentElement.hidden = true;
    $("cari").placeholder = "Cari nama atau email mahasiswa...";
    $("cari").closest(".search").querySelector("label").textContent = "Cari mahasiswa";
    document.querySelector(".table-panel").setAttribute("aria-label", "Daftar mahasiswa");
    if (studentId) $("cari").parentElement.hidden = true;
  }

  function detailHref(projectId) {
    const query = new URLSearchParams({ id: String(projectId) });
    if (action) query.set("action", action);
    if (filterTugas) query.set("filter", filterTugas);
    return `/proyek.html?${query.toString()}${fokus ? "#" + fokus : ""}`;
  }

  function cocokFilter(p, k) {
    if (k === "semua") return true;
    if (k === "belum_dipetakan") return p.course_id === null || p.course_id === undefined;
    return statusProyek(p).kunci === k;
  }

  function buatPilihMataKuliah(p) {
    const curId = p.course_id ? Number(p.course_id) : null;
    const curVal = curId ? String(curId) : "";
    const select = el("select", { class: "input", "aria-label": "Mata kuliah " + p.nama });
    select.append(el("option", { value: "" }, "Belum dipetakan (tidak terlihat dosen)"));

    if (curId) {
      const curCourse = courseMap.get(curId);
      if (curCourse && curCourse.aktif === false) {
        select.append(
          el("option", { value: String(curCourse.id), disabled: "" }, `${curCourse.kode} — ${curCourse.nama} (Nonaktif)`)
        );
      } else if (!curCourse) {
        select.append(
          el("option", { value: String(curId), disabled: "" }, `Mata kuliah #${curId} (Tidak tersedia)`)
        );
      }
    }

    for (const c of courses) {
      if (c.aktif === false) continue;
      select.append(
        el("option", { value: String(c.id) }, `${c.kode} — ${c.nama} (${c.dosen_nama || "Belum ada dosen"})`)
      );
    }
    select.value = curVal;

    select.addEventListener("change", async () => {
      const nextId = select.value ? Number(select.value) : null;
      if (nextId === curId) return;

      if (nextId !== null) {
        const target = courseMap.get(nextId);
        if (!target || target.aktif === false) {
          select.value = curVal;
          statusMuat.replaceChildren(alertGalat("Mata kuliah tidak aktif atau tidak valid."));
          return;
        }
        if (target.dosen_id) {
          if (!(await tanya({
            judul: "Petakan mata kuliah?",
            pesan: `Petakan proyek "${p.nama}" ke ${target.kode} — ${target.nama} (Dosen: ${target.dosen_nama || "Dosen pengampu"})? Setelah dipetakan, proyek ini hanya terlihat oleh dosen pengampu tersebut.`,
            labelYa: "Petakan",
          }))) {
            select.value = curVal;
            return;
          }
        } else {
          if (!(await tanya({
            judul: "Petakan mata kuliah?",
            pesan: `Petakan proyek "${p.nama}" ke ${target.kode} — ${target.nama} (Belum ada dosen)?`,
            labelYa: "Lanjutkan",
          }))) {
            select.value = curVal;
            return;
          }
          if (!(await tanya({
            judul: "Belum ada dosen pengampu",
            pesan: `Peringatan: Mata kuliah ${target.kode} — ${target.nama} belum memiliki dosen pengampu. Proyek "${p.nama}" tidak akan terlihat oleh dosen mana pun sampai dosen ditugaskan. Tetap lanjutkan?`,
            catatan: "Anda dapat menugaskan dosen pengampu nanti di menu Mata Kuliah.",
            labelYa: "Tetap petakan",
            bahaya: true,
          }))) {
            select.value = curVal;
            return;
          }
        }
      } else {
        const ok = await tanya({
          judul: "Lepas mata kuliah?",
          pesan: `Lepas mata kuliah dari proyek "${p.nama}"? Proyek ini tidak akan terlihat oleh dosen mana pun sampai dipetakan kembali ke mata kuliah aktif.`,
          labelYa: "Lepas mata kuliah",
          bahaya: true,
        });
        if (!ok) {
          select.value = curVal;
          return;
        }
      }

      statusMuat.replaceChildren();
      select.disabled = true;
      try {
        await api(`/api/admin/projects/${p.id}/course`, {
          method: "PATCH",
          body: { course_id: nextId },
        });
        UI.toast("Mata kuliah proyek diperbarui.", "success");
        await muat(true);
      } catch (error) {
        select.value = curVal;
        select.disabled = false;
        statusMuat.replaceChildren(alertGalat(error.message));
      }
    });

    return select;
  }

  function urutkan(a) {
    return [...a].sort((x, y) => {
      if (state.urut === "nama") return x.nama.localeCompare(y.nama, "id");
      if (state.urut === "progres") {
        return (x.progres_persen ?? 101) - (y.progres_persen ?? 101) || x.nama.localeCompare(y.nama, "id");
      }
      const dx = x.deadline || "9999-12-31";
      const dy = y.deadline || "9999-12-31";
      return dx.localeCompare(dy) || x.nama.localeCompare(y.nama, "id");
    });
  }

  const dlgAdminAlihKetua = $("dlgAdminAlihKetua");
  const formAdminAlihKetua = $("formAdminAlihKetua");
  const pesanAdminAlihKetua = $("pesanAdminAlihKetua");
  const infoAdminAlihKetua = $("infoAdminAlihKetua");
  const selectAdminKetuaBaru = $("selectAdminKetuaBaru");
  const simpanAdminAlihKetua = $("simpanAdminAlihKetua");
  let targetProyekAlihKetua = null;
  let alihKetuaReqId = 0;

  async function bukaDialogAdminAlihKetua(p) {
    if (!dlgAdminAlihKetua || !formAdminAlihKetua || !selectAdminKetuaBaru) return;
    const reqId = ++alihKetuaReqId;
    targetProyekAlihKetua = p;
    pesanAdminAlihKetua.replaceChildren();
    infoAdminAlihKetua.textContent = `Memuat daftar anggota proyek "${p.nama}"...`;
    selectAdminKetuaBaru.replaceChildren(el("option", { value: "" }, "Memuat anggota..."));
    selectAdminKetuaBaru.disabled = true;
    simpanAdminAlihKetua.disabled = true;
    if (typeof dlgAdminAlihKetua.showModal === "function") dlgAdminAlihKetua.showModal();
    try {
      const { anggota } = await api(`/api/projects/${p.id}`);
      if (reqId !== alihKetuaReqId || targetProyekAlihKetua !== p) return;
      const ketuaSaatIni = (anggota || []).find((a) => a.peran_proyek === "ketua");
      const kandidat = (anggota || []).filter((a) => a.peran_proyek !== "ketua");
      if (!kandidat.length) {
        infoAdminAlihKetua.textContent = `Proyek "${p.nama}" belum memiliki anggota lain selain ketua saat ini (${ketuaSaatIni ? ketuaSaatIni.nama : "-"}).`;
        selectAdminKetuaBaru.replaceChildren(el("option", { value: "" }, "Tidak ada kandidat pengganti"));
        return;
      }
      infoAdminAlihKetua.textContent = `Ketua saat ini pada "${p.nama}": ${ketuaSaatIni ? ketuaSaatIni.nama : "-"}. Pilih anggota aktif untuk menjadi ketua baru.`;
      selectAdminKetuaBaru.replaceChildren(
        el("option", { value: "" }, "Pilih ketua pengganti..."),
        ...kandidat.map((a) => el("option", { value: String(a.id) }, `${a.nama} (${a.email})`))
      );
      selectAdminKetuaBaru.disabled = false;
      simpanAdminAlihKetua.disabled = false;
      selectAdminKetuaBaru.focus();
    } catch (err) {
      if (reqId !== alihKetuaReqId || targetProyekAlihKetua !== p) return;
      pesanAdminAlihKetua.replaceChildren(alertGalat(err.message || "Gagal memuat anggota proyek."));
    }
  }

  if (dlgAdminAlihKetua && formAdminAlihKetua) {
    if (typeof UI.pasangDialog === "function") UI.pasangDialog(dlgAdminAlihKetua);
    const btnTutup = $("tutupAdminAlihKetua");
    const btnBatal = $("batalAdminAlihKetua");
    if (btnTutup) btnTutup.addEventListener("click", () => dlgAdminAlihKetua.close());
    if (btnBatal) btnBatal.addEventListener("click", () => dlgAdminAlihKetua.close());
    formAdminAlihKetua.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!targetProyekAlihKetua) return;
      pesanAdminAlihKetua.replaceChildren();
      const nextId = Number(selectAdminKetuaBaru.value);
      if (!nextId) {
        pesanAdminAlihKetua.replaceChildren(alertGalat("Pilih anggota yang akan menjadi ketua baru."));
        return;
      }
      if (typeof UI.sibuk === "function") UI.sibuk(simpanAdminAlihKetua, true);
      try {
        const res = await api(`/api/admin/projects/${targetProyekAlihKetua.id}/leader`, {
          method: "PATCH",
          body: { new_leader_id: nextId },
        });
        dlgAdminAlihKetua.close();
        UI.toast(`Ketua proyek "${targetProyekAlihKetua.nama}" dialihkan ke ${res.leader.nama}.`, "success");
        await muat(true);
      } catch (err) {
        pesanAdminAlihKetua.replaceChildren(alertGalat(err.message || "Gagal mengalihkan ketua proyek."));
      } finally {
        if (typeof UI.sibuk === "function") UI.sibuk(simpanAdminAlihKetua, false);
      }
    });
  }

  function tabel(items) {
    const tampilKolomCourse = isAdmin && coursesLoaded;
    const baris = items.map((p) => {
      const s = statusProyek(p);
      let btnAlihKetua = null;
      if (isAdmin && dlgAdminAlihKetua) {
        btnAlihKetua = el("button", {
          type: "button",
          class: "btn btn-quiet btn-sm",
          "aria-label": "Alihkan ketua proyek " + p.nama,
        }, "Alih ketua");
        btnAlihKetua.addEventListener("click", () => bukaDialogAdminAlihKetua(p));
      }
      return el("tr", {},
        el("th", { scope: "row", class: "cell-nama" },
          el("a", { href: detailHref(p.id) }, p.nama),
          el("small", {}, `${p.jumlah_anggota} anggota`)),
        tampilKolomCourse ? el("td", { "data-label": "Mata kuliah" }, buatPilihMataKuliah(p)) : null,
        el("td", { "data-label": "Progres" },
          p.progres_persen === null ? el("span", { class: "muted" }, "Belum ada tugas") : progres(p.progres_persen, p.nama)),
        el("td", { "data-label": "Tugas" }, `${p.tugas_selesai} dari ${p.jumlah_tugas} selesai`),
        el("td", { "data-label": "Deadline" }, tgl(p.deadline)),
        el("td", { "data-label": "Status" }, badge(s.label, s.kelas, s.ikon)),
        el("td", { "data-label": "Aksi" },
          el("a", { class: "btn btn-quiet btn-sm", href: detailHref(p.id), "aria-label": "Detail proyek " + p.nama },
            "Detail", UI.ikon("arrow-right")),
          btnAlihKetua));
    });
    return el("table", { class: "table" },
      el("thead", {}, el("tr", {},
        el("th", { scope: "col" }, "Proyek"),
        tampilKolomCourse ? el("th", { scope: "col" }, "Mata kuliah") : null,
        el("th", { scope: "col", class: "col-progres" }, "Progres"),
        el("th", { scope: "col" }, "Tugas"),
        el("th", { scope: "col" }, "Deadline"),
        el("th", { scope: "col" }, "Status"),
        el("th", { scope: "col" }, "Aksi"))),
      el("tbody", {}, ...baris));
  }

  function reset() {
    state.filter = "semua";
    state.urut = "deadline";
    state.q = "";
    $("cari").value = "";
    $("urut").value = "deadline";
    render();
  }

  function render() {
    if (rosterView) {
      renderMahasiswa();
      return;
    }
    tombolPil.forEach(([k, b]) => b.setAttribute("aria-pressed", String(state.filter === k)));

    if (!semua.length) {
      daftar.replaceChildren(kosong("folder", "Belum ada proyek dari mahasiswa."));
      hasil.textContent = "";
      return;
    }
    const q = state.q;
    const items = urutkan(semua.filter((p) =>
      cocokFilter(p, state.filter) &&
      (!q || p.nama.toLowerCase().includes(q))));

    if (!items.length) {
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Reset filter");
      ulang.addEventListener("click", reset);
      daftar.replaceChildren(kosong("search", "Tidak ada proyek yang cocok dengan filter atau kata kunci.", ulang));
    } else {
      daftar.replaceChildren(tabel(items));
    }
    hasil.textContent = `Menampilkan ${items.length} dari ${semua.length} proyek`;
  }

  function renderMahasiswa() {
    if (studentId) {
      const student = semuaMahasiswa[0];
      if (!student) {
        daftar.replaceChildren(kosong("users", "Mahasiswa tidak ditemukan dalam lingkup pengampuan."));
        hasil.textContent = "";
        return;
      }
      const kembali = el("a", { class: "btn btn-secondary btn-sm", href: "/daftar-proyek.html?view=mahasiswa" },
        UI.ikon("arrow-left"), "Kembali ke daftar mahasiswa");
      const proyek = student.proyek.length
        ? el("ul", {}, ...student.proyek.map((project) =>
            el("li", {},
              el("a", { href: `/proyek.html?id=${project.id}#anggota` }, project.nama),
              ` · ${project.peran_proyek === "ketua" ? "Ketua" : "Anggota"}`)))
        : el("p", { class: "muted" }, "Tidak ada proyek dalam lingkup pengampuan.");
      daftar.replaceChildren(
        el("section", { class: "panel" },
          el("div", { class: "panel-head" },
            el("div", { class: "student-cell" }, K.avatar ? K.avatar(student.nama, student.avatar_url) : null, el("h2", {}, student.nama))),
          el("div", { class: "panel-body" },
            el("p", {}, student.email),
            el("p", {}, badge(student.status === "aktif" ? "Aktif" : "Nonaktif", student.status === "aktif" ? "badge-success" : "badge-error")),
            el("h3", {}, "Proyek dan kelompok"),
            proyek,
            kembali)));
      hasil.textContent = `${student.proyek.length} proyek`;
      return;
    }

    const q = state.q;
    const items = semuaMahasiswa.filter((student) =>
      !q || `${student.nama} ${student.email}`.toLowerCase().includes(q));
    if (!items.length) {
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Reset pencarian");
      ulang.addEventListener("click", () => {
        state.q = "";
        $("cari").value = "";
        renderMahasiswa();
      });
      daftar.replaceChildren(kosong("users", "Tidak ada mahasiswa yang cocok dengan kata kunci.", ulang));
    } else {
      const baris = items.map((student) =>
        el("tr", {},
          el("th", { scope: "row", class: "cell-nama" },
            el("div", { class: "student-cell" },
              K.avatar ? K.avatar(student.nama, student.avatar_url) : null,
              el("a", { href: `/daftar-proyek.html?view=mahasiswa&student=${encodeURIComponent(student.id)}` }, student.nama))),
          el("td", { "data-label": "Email" }, student.email),
          el("td", { "data-label": "Proyek" },
            ...student.proyek.map((project, index) => [
              index ? el("span", {}, ", ") : null,
              el("a", { href: `/proyek.html?id=${project.id}#anggota` }, project.nama),
            ]).flat().filter(Boolean)),
          el("td", { "data-label": "Status" },
            badge(student.status === "aktif" ? "Aktif" : "Nonaktif", student.status === "aktif" ? "badge-success" : "badge-error"))));
      daftar.replaceChildren(el("table", { class: "table" },
        el("thead", {}, el("tr", {},
          el("th", { scope: "col" }, "Mahasiswa"),
          el("th", { scope: "col" }, "Email"),
          el("th", { scope: "col" }, "Proyek"),
          el("th", { scope: "col" }, "Status"))),
        el("tbody", {}, ...baris)));
    }
    hasil.textContent = `Menampilkan ${items.length} dari ${semuaMahasiswa.length} mahasiswa`;
  }

  function bangunPil() {
    tombolPil = FILTER.map(([k, label]) => {
      const n = k === "semua" ? semua.length : semua.filter((p) => cocokFilter(p, k)).length;
      const b = pill(`${label} (${n})`, state.filter === k);
      b.addEventListener("click", () => {
        state.filter = k;
        render();
      });
      return [k, b];
    });
    $("pillsStatus").replaceChildren(...tombolPil.map(([, b]) => b));
  }

  $("cari").addEventListener("input", (e) => {
    state.q = e.target.value.trim().toLowerCase();
    render();
  });
  $("urut").addEventListener("change", (e) => {
    state.urut = e.target.value;
    render();
  });

  async function muat(paksa = false) {
    statusMuat.replaceChildren();
    daftar.replaceChildren(el("div", { class: "panel-body" }, skeleton(4)));
    try {
      if (rosterView) {
        if (invalidStudentParam) {
          throw new Error("Mahasiswa tidak ditemukan dalam lingkup pengampuan.");
        }
        const path = studentId
          ? `/api/projects/students/${encodeURIComponent(studentId)}`
          : "/api/projects/students";
        const data = await api(path);
        semuaMahasiswa = studentId ? [data.mahasiswa] : data.mahasiswa;
        renderMahasiswa();
        return;
      }
      if (!isAdmin) {
        const d = await Topbar.dashboard(paksa);
        semua = d.proyek;
      } else {
        const [dRes, cRes] = await Promise.allSettled([Topbar.dashboard(paksa), api("/api/admin/courses")]);
        if (dRes.status === "rejected") throw dRes.reason;
        semua = dRes.value.proyek;
        if (cRes.status === "fulfilled") {
          courses = cRes.value.courses || [];
          courseMap = new Map(courses.map((c) => [c.id, c]));
          coursesLoaded = true;
        } else {
          courses = [];
          courseMap = new Map();
          coursesLoaded = false;
          statusMuat.replaceChildren(
            alertGalat("Daftar mata kuliah gagal dimuat: " + cRes.reason.message)
          );
        }
      }
      bangunPil();
      render();
    } catch (e) {
      const ulang = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Coba lagi");
      ulang.addEventListener("click", () => muat(true));
      statusMuat.replaceChildren(alertGalat(`${rosterView ? "Mahasiswa" : "Proyek"} gagal dimuat: ${e.message}`, ulang));
      daftar.replaceChildren();
      hasil.textContent = "";
    }
  }

  muat();
})();