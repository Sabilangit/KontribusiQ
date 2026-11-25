(async () => {
  const user = await Topbar.pasang({ aktif: "proyek" });
  if (user.role === "mahasiswa") {
    location.href = "/proyek-saya.html";
    return;
  }

  const $ = (id) => document.getElementById(id);
  const { badge, tgl, progres, skeleton, kosong, alertGalat, statusProyek, pill } = K;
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
  ];
  const params = new URLSearchParams(location.search);
  const awal = params.get("status") || location.hash.replace("#", "");
  const state = { filter: FILTER.some(([k]) => k === awal) ? awal : "semua", urut: "deadline", q: "" };
  let semua = [];
  let courses = [];
  let courseMap = new Map();
  let coursesLoaded = false;
  let tombolPil = [];

  function cocokFilter(p, k) {
    if (k === "semua") return true;
    if (k === "belum_dipetakan") return p.course_id === null || p.course_id === undefined;
    return statusProyek(p).kunci === k;
  }

  function buatPilihMataKuliah(p) {
    const curId = p.course_id ? Number(p.course_id) : null;
    const curVal = curId ? String(curId) : "";
    const select = el("select", { class: "input", "aria-label": "Mata kuliah " + p.nama });
    select.append(el("option", { value: "" }, "Belum dipetakan (semua dosen)"));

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
          if (
            !confirm(
              `Petakan proyek "${p.nama}" ke ${target.kode} — ${target.nama} (Dosen: ${target.dosen_nama || "Dosen pengampu"})? Setelah dipetakan, proyek ini hanya terlihat oleh dosen pengampu tersebut.`
            )
          ) {
            select.value = curVal;
            return;
          }
        } else {
          if (!confirm(`Petakan proyek "${p.nama}" ke ${target.kode} — ${target.nama} (Belum ada dosen)?`)) {
            select.value = curVal;
            return;
          }
          if (
            !confirm(
              `Peringatan: Mata kuliah ${target.kode} — ${target.nama} belum memiliki dosen pengampu. Proyek "${p.nama}" tidak akan terlihat oleh dosen mana pun sampai dosen ditugaskan. Tetap lanjutkan?`
            )
          ) {
            select.value = curVal;
            return;
          }
        }
      } else if (
        !confirm(
          `Lepas mata kuliah dari proyek "${p.nama}"? Proyek akan kembali terlihat oleh semua dosen sementara.`
        )
      ) {
        select.value = curVal;
        return;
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

  function tabel(items) {
    const tampilKolomCourse = isAdmin && coursesLoaded;
    const baris = items.map((p) => {
      const s = statusProyek(p);
      return el("tr", {},
        el("th", { scope: "row", class: "cell-nama" },
          el("a", { href: "/proyek.html?id=" + p.id }, p.nama),
          el("small", {}, `${p.jumlah_anggota} anggota`)),
        tampilKolomCourse ? el("td", { "data-label": "Mata kuliah" }, buatPilihMataKuliah(p)) : null,
        el("td", { "data-label": "Progres" },
          p.progres_persen === null ? el("span", { class: "muted" }, "Belum ada tugas") : progres(p.progres_persen, p.nama)),
        el("td", { "data-label": "Tugas" }, `${p.tugas_selesai} dari ${p.jumlah_tugas} selesai`),
        el("td", { "data-label": "Deadline" }, tgl(p.deadline)),
        el("td", { "data-label": "Status" }, badge(s.label, s.kelas, s.ikon)),
        el("td", { "data-label": "Aksi" },
          el("a", { class: "btn btn-quiet btn-sm", href: "/proyek.html?id=" + p.id, "aria-label": "Detail proyek " + p.nama },
            "Detail", UI.ikon("arrow-right"))));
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
      statusMuat.replaceChildren(alertGalat("Proyek gagal dimuat: " + e.message, ulang));
      daftar.replaceChildren();
      hasil.textContent = "";
    }
  }

  muat();
})();