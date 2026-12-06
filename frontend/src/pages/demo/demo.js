/* Mode Demo Interaktif KontribusiQ (100% simulasi lokal, tanpa login & tanpa panggilan API). */
(() => {
  const BOBOT = { tugas: 0.4, waktu: 0.2, penilaian: 0.4 };
  const MIN_PENILAI = 2;
  const MIN_PENILAI_LAIN_KETUA = 2;
  const SELISIH_TANDAI = 3;

  const bulat1 = (x) => Math.round(x * 10) / 10;
  const bulat2 = (x) => Math.round(x * 100) / 100;

  const INITIAL_MEMBERS = [
    { id: 1, nama: "Raka Pratama", peran_proyek: "ketua" },
    { id: 2, nama: "Siti Rahma", peran_proyek: "anggota" },
    { id: 3, nama: "Deni Kurniawan", peran_proyek: "anggota" },
    { id: 4, nama: "Nadia Putri", peran_proyek: "anggota" },
  ];

  const INITIAL_TASKS = [
    {
      id: 101,
      judul: "Perancangan skema data & kontrak API",
      pic_id: 1,
      bobot: 8,
      deadline: "2026-12-06",
      persen: 100,
      tepat_waktu: true,
      bukti: "ERD & spesifikasi endpoint",
    },
    {
      id: 102,
      judul: "Implementasi modul peminjaman & pengembalian",
      pic_id: 2,
      bobot: 9,
      deadline: "2026-12-08",
      persen: 100,
      tepat_waktu: true,
      bukti: "Commit GitHub + screenshot uji API",
    },
    {
      id: 103,
      judul: "Antarmuka katalog & pencarian responsif",
      pic_id: 2,
      bobot: 7,
      deadline: "2026-12-10",
      persen: 80,
      tepat_waktu: true,
      bukti: "Pratinjau tampilan desktop & mobile",
    },
    {
      id: 104,
      judul: "Pengujian skenario pengguna & perbaikan bug",
      pic_id: 3,
      bobot: 7,
      deadline: "2026-12-05",
      persen: 45,
      tepat_waktu: false,
      bukti: "Belum ada pembaruan 4 hari",
    },
    {
      id: 105,
      judul: "Laporan akhir & slide presentasi demo",
      pic_id: 4,
      bobot: 6,
      deadline: "2026-12-12",
      persen: 100,
      tepat_waktu: true,
      bukti: "Tautan Google Slides & draf PDF",
    },
  ];

  // Rating awal: Deni sengaja memiliki selisih skor >= 3 (5 vs 2) untuk memperlihatkan indikator "Perlu Diperiksa" di tampilan Dosen.
  const INITIAL_RATINGS = [
    { rater_id: 1, ratee_id: 2, skor: 5 },
    { rater_id: 3, ratee_id: 2, skor: 5 },
    { rater_id: 4, ratee_id: 2, skor: 4 },

    { rater_id: 2, ratee_id: 1, skor: 5 },
    { rater_id: 3, ratee_id: 1, skor: 4 },
    { rater_id: 4, ratee_id: 1, skor: 5 },

    { rater_id: 1, ratee_id: 3, skor: 2 },
    { rater_id: 2, ratee_id: 3, skor: 5 },
    { rater_id: 4, ratee_id: 3, skor: 2 },

    { rater_id: 1, ratee_id: 4, skor: 4 },
    { rater_id: 2, ratee_id: 4, skor: 5 },
  ];

  const INITIAL_INDIVIDUAL = [
    {
      id: 1,
      judul: "Resume Bab 5 Normalisasi Basis Data",
      mata_kuliah: "Basis Data",
      deadline_tanggal: "2026-12-07",
      deadline_waktu: "20:00",
      status: "sedang_dikerjakan",
      subtugas: [
        { id: "a1", teks: "Ringkas bentuk normal 1NF–3NF", selesai: true },
        { id: "a2", teks: "Tambahkan contoh tabel studi kasus", selesai: true },
        { id: "a3", teks: "Unggah PDF ke LMS kampus", selesai: false },
      ],
    },
    {
      id: 2,
      judul: "Latihan Soal Analisis Kompleksitas",
      mata_kuliah: "Struktur Data",
      deadline_tanggal: "2026-12-09",
      deadline_waktu: "23:59",
      status: "belum_dikerjakan",
      subtugas: [
        { id: "b1", teks: "Kerjakan soal rekursi 1–5", selesai: false },
        { id: "b2", teks: "Cek ulang notasi Big-O", selesai: false },
      ],
    },
    {
      id: 3,
      judul: "Review Makalah Interaksi Manusia-Komputer",
      mata_kuliah: "IMK",
      deadline_tanggal: "2026-12-05",
      deadline_waktu: "17:00",
      status: "selesai",
      subtugas: [
        { id: "c1", teks: "Analisis heuristik Nielsen", selesai: true },
        { id: "c2", teks: "Susun slide 5 menit", selesai: true },
      ],
    },
  ];

  let state = createInitialState();

  function clone(val) {
    return JSON.parse(JSON.stringify(val));
  }

  function createInitialState() {
    return {
      role: "dosen",
      activePanel: "panelSkor",
      selectedRaterId: 1,
      nextTaskId: 106,
      members: clone(INITIAL_MEMBERS),
      tasks: clone(INITIAL_TASKS),
      ratings: clone(INITIAL_RATINGS),
      individualTasks: clone(INITIAL_INDIVIDUAL),
    };
  }

  function getActiveViewer() {
    if (state.role === "ketua") return { id: 1, role: "mahasiswa", peranProyek: "ketua" };
    if (state.role === "anggota") return { id: 2, role: "mahasiswa", peranProyek: "anggota" };
    return { id: 99, role: "dosen", peranProyek: null };
  }

  // Perhitungan kontribusi identik dengan rumus 40/20/40 di skor.js
  function computeContribution() {
    const viewer = getActiveViewer();
    const isKetuaViewer = viewer.role === "mahasiswa" && viewer.peranProyek === "ketua";

    const hasil = state.members.map((member) => {
      const milik = state.tasks.filter((t) => t.pic_id === member.id);
      const totalBobot = milik.reduce((sum, t) => sum + t.bobot, 0);
      const skorTugas =
        totalBobot > 0
          ? bulat1(milik.reduce((sum, t) => sum + t.bobot * t.persen, 0) / totalBobot)
          : null;

      let tepat = 0;
      let terlambat = 0;
      for (const task of milik) {
        if (!task.deadline) continue;
        if (task.persen >= 100) {
          if (task.tepat_waktu) tepat++;
          else terlambat++;
        } else if (!task.tepat_waktu) {
          terlambat++;
        }
      }
      const skorWaktu = tepat + terlambat > 0 ? bulat1((tepat / (tepat + terlambat)) * 100) : null;

      const memberRatings = state.ratings.filter((r) => r.ratee_id === member.id);
      const skors = memberRatings.map((r) => r.skor);
      const hasViewerRated = memberRatings.some((r) => r.rater_id === viewer.id);
      const needsAnonymityGuard = isKetuaViewer || hasViewerRated;
      const otherRatings = needsAnonymityGuard
        ? memberRatings.filter((r) => r.rater_id !== viewer.id)
        : memberRatings;

      const tersembunyiAnonim = needsAnonymityGuard && otherRatings.length < MIN_PENILAI_LAIN_KETUA;
      const cukup = !tersembunyiAnonim && skors.length >= MIN_PENILAI;
      const rata = cukup ? skors.reduce((sum, s) => sum + s, 0) / skors.length : null;
      const skorPenilaian = rata === null ? null : bulat1((rata / 5) * 100);
      const perluDiperiksa =
        cukup && !needsAnonymityGuard && Math.max(...skors) - Math.min(...skors) >= SELISIH_TANDAI;

      const komponen = [
        ["tugas", skorTugas],
        ["waktu", skorWaktu],
        ["penilaian", skorPenilaian],
      ].filter(([, s]) => s !== null);
      const jumlahBobot = komponen.reduce((sum, [k]) => sum + BOBOT[k], 0);
      const total = komponen.length
        ? bulat1(komponen.reduce((sum, [k, v]) => sum + BOBOT[k] * v, 0) / jumlahBobot)
        : null;

      return {
        id: member.id,
        nama: member.nama,
        peran_proyek: member.peran_proyek,
        tugas: { jumlah: milik.length, skor: skorTugas },
        waktu: { tepat, terlambat, skor: skorWaktu },
        penilaian: {
          jumlah_penilai: tersembunyiAnonim ? null : skors.length,
          rata_rata: rata === null ? null : bulat2(rata),
          skor: skorPenilaian,
          perlu_diperiksa: perluDiperiksa,
          tersembunyi_anonim: tersembunyiAnonim,
        },
        skor_total: total,
        lengkap: komponen.length === 3,
      };
    });

    if (viewer.role === "mahasiswa" && viewer.peranProyek !== "ketua") {
      return hasil.filter((m) => m.id === viewer.id);
    }
    return hasil.sort((a, b) => a.nama.localeCompare(b.nama));
  }

  function statusDariPersen(p) {
    if (p >= 100) return { label: "Selesai", kelas: "badge-success" };
    if (p > 0) return { label: "Sedang dikerjakan", kelas: "badge-info" };
    return { label: "Belum dimulai", kelas: "" };
  }

  function memberName(id) {
    return state.members.find((m) => m.id === id)?.nama || "?";
  }

  function buildBar(label, valueText, pct, fillClass = "") {
    const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
    const fill = el("span", { class: ("demo-fill " + fillClass).trim() });
    fill.style.width = `${clamped}%`;
    return el(
      "div",
      { class: "demo-bar-row" },
      el("div", { class: "demo-bar-meta" }, el("span", {}, label), el("strong", {}, valueText)),
      el("div", { class: "demo-track", "aria-hidden": "true" }, fill)
    );
  }

  function renderRoleHint() {
    const box = document.getElementById("demoRoleHint");
    const messages = {
      dosen:
        "Mode Dosen Pengampu (Dr. Budi Santoso): melihat rekap penuh seluruh anggota, skor rekomendasi 40/20/40, serta peringatan 'Perlu Diperiksa' bila selisih penilaian rekan >= 3.",
      ketua:
        "Mode Ketua Kelompok (Raka Pratama): dapat melihat skor tim dan menambah tugas berbobot. Perhatikan bagaimana penilaian rekan Nadia disembunyikan otomatis karena penilai lain di luar Ketua kurang dari 2 (proteksi anonimitas).",
      anggota:
        "Mode Anggota Mahasiswa (Siti Rahma): fokus pada tugas sendiri dan hanya melihat skor kontribusi pribadinya sendiri demi menjaga privasi rekan tim.",
    };
    box.replaceChildren(UI.ikon("info"), el("span", {}, messages[state.role] || messages.dosen));
  }

  function renderKpis() {
    const wrap = document.getElementById("demoKpi");
    const totalBobot = state.tasks.reduce((s, t) => s + t.bobot, 0);
    const progresProyek =
      totalBobot > 0
        ? bulat1(state.tasks.reduce((s, t) => s + t.bobot * t.persen, 0) / totalBobot)
        : 0;
    const selesai = state.tasks.filter((t) => t.persen >= 100).length;
    const terlambat = state.tasks.filter((t) => !t.tepat_waktu).length;
    const indSelesai = state.individualTasks.filter((t) => t.status === "selesai").length;

    const cards = [
      ["Progres Proyek", `${progresProyek}%`, `Total bobot ${totalBobot} dari ${state.tasks.length} tugas`],
      ["Tugas Selesai", `${selesai} / ${state.tasks.length}`, "Diperbarui real-time dari slider"],
      ["Perlu Perhatian", `${terlambat}`, terlambat > 0 ? "Ada tugas melewati tenggat" : "Semua tugas tepat waktu"],
      ["Tugas Individu", `${indSelesai} / ${state.individualTasks.length}`, "Selesai di ruang kerja pribadi"],
    ];

    wrap.replaceChildren(
      ...cards.map(([label, val, sub]) =>
        el(
          "article",
          { class: "demo-kpi" },
          el("span", { class: "demo-kpi-label" }, label),
          el("strong", { class: "demo-kpi-val" }, val),
          el("span", { class: "demo-kpi-sub" }, sub)
        )
      )
    );
  }

  function renderScores() {
    const list = document.getElementById("demoScoreList");
    const catatanEl = document.getElementById("skorCatatan");
    const rows = computeContribution();
    const adaTersembunyi = rows.some((r) => r.penilaian.tersembunyi_anonim);

    catatanEl.textContent = adaTersembunyi
      ? "Skor ini hanya rekomendasi (bukan nilai akhir). Sebagian penilaian rekan disembunyikan untuk menjaga anonimitas pada tampilan Ketua."
      : "Skor ini hanya rekomendasi, bukan nilai akhir. Keputusan nilai akhir tetap ada pada dosen pengampu.";

    list.replaceChildren(
      ...rows.map((a) => {
        const card = el("article", {
          class: "demo-score-card" + (a.penilaian.perlu_diperiksa ? " is-warn" : ""),
        });

        const totalPill = el(
          "div",
          { class: "demo-total-pill" },
          el("small", {}, "Skor Total"),
          el("strong", {}, a.skor_total === null ? "-" : String(a.skor_total))
        );

        const top = el(
          "div",
          { class: "demo-score-top" },
          el(
            "div",
            { class: "demo-person" },
            K.avatar(a.nama, null),
            el(
              "div",
              { class: "demo-person-meta" },
              el("strong", {}, a.nama),
              el("span", {}, a.peran_proyek === "ketua" ? "Ketua Kelompok" : "Anggota Mahasiswa")
            )
          ),
          totalPill
        );

        const ketNilai = a.penilaian.tersembunyi_anonim
          ? "Disembunyikan (anonim)"
          : a.penilaian.rata_rata === null
            ? `${a.penilaian.jumlah_penilai} penilai (min. 2)`
            : `${a.penilaian.skor} (${a.penilaian.rata_rata}/5 · ${a.penilaian.jumlah_penilai} penilai)`;

        const bars = el(
          "div",
          { class: "demo-bars" },
          buildBar(
            `Tugas Berbobot 40% (${a.tugas.jumlah} tugas)`,
            a.tugas.skor === null ? "-" : `${a.tugas.skor}`,
            a.tugas.skor || 0
          ),
          buildBar(
            `Ketepatan Waktu 20% (${a.waktu.tepat} tepat, ${a.waktu.terlambat} telat)`,
            a.waktu.skor === null ? "-" : `${a.waktu.skor}`,
            a.waktu.skor || 0,
            "is-time"
          ),
          buildBar("Penilaian Rekan 40%", ketNilai, a.penilaian.skor || 0, "is-peer")
        );

        const alerts = el("div", { class: "demo-card-alerts" });
        if (a.penilaian.perlu_diperiksa) {
          alerts.append(
            el(
              "span",
              { class: "badge badge-warning" },
              UI.ikon("alert-triangle"),
              "Perlu diperiksa: selisih penilaian rekan >= 3"
            )
          );
        }
        if (a.penilaian.tersembunyi_anonim) {
          alerts.append(
            el("span", { class: "badge badge-info" }, UI.ikon("shield"), "Anonimitas dilindungi (< 2 penilai lain)")
          );
        }
        if (!a.lengkap) {
          alerts.append(el("span", { class: "badge" }, "Dihitung dari komponen tersedia"));
        }

        card.append(top, bars);
        if (alerts.children.length) card.append(alerts);
        return card;
      })
    );
  }

  function renderTasks() {
    const picSelect = document.getElementById("demoPicTugas");
    if (!picSelect.options.length) {
      state.members.forEach((m) => {
        picSelect.append(el("option", { value: String(m.id) }, `${m.nama} (${m.peran_proyek})`));
      });
    }

    const wrap = document.getElementById("demoTaskList");
    wrap.replaceChildren(
      ...state.tasks.map((task) => {
        const st = statusDariPersen(task.persen);
        const card = el("article", { class: "demo-task-card" });

        const top = el(
          "div",
          { class: "demo-task-top" },
          el(
            "div",
            {},
            el("h3", { class: "demo-task-title" }, task.judul),
            el(
              "div",
              { class: "demo-task-meta" },
              el("span", {}, `PIC: ${memberName(task.pic_id)}`),
              el("span", {}, `Bobot: ${task.bobot}`),
              el("span", {}, `Deadline: ${formatTanggal(task.deadline)}`),
              el("span", {}, `Bukti: ${task.bukti}`)
            )
          ),
          el("span", { class: ("badge " + st.kelas).trim() }, st.label)
        );

        const sliderId = `slider-task-${task.id}`;
        const slider = el("input", {
          id: sliderId,
          class: "demo-slider",
          type: "range",
          min: "0",
          max: "100",
          step: "5",
          value: String(task.persen),
          "aria-label": `Progres ${task.judul}`,
        });
        const valEl = el("span", { class: "demo-slider-val" }, `${task.persen}%`);
        slider.addEventListener("input", () => {
          task.persen = Number(slider.value);
          valEl.textContent = `${task.persen}%`;
          renderKpis();
          renderScores();
          const badgeEl = card.querySelector(".demo-task-top .badge");
          const nextSt = statusDariPersen(task.persen);
          if (badgeEl) {
            badgeEl.className = ("badge " + nextSt.kelas).trim();
            badgeEl.textContent = nextSt.label;
          }
        });

        const quickBtns = el("div", { class: "demo-quick-btns" });
        for (const preset of [0, 50, 100]) {
          const btn = el("button", { type: "button", class: "btn btn-quiet btn-sm" }, `${preset}%`);
          btn.addEventListener("click", () => {
            task.persen = preset;
            renderAll();
          });
          quickBtns.append(btn);
        }

        const timeBtn = el(
          "button",
          {
            type: "button",
            class: "btn btn-sm " + (task.tepat_waktu ? "btn-secondary" : "btn-danger"),
            "aria-pressed": String(!task.tepat_waktu),
          },
          task.tepat_waktu ? "Tepat waktu" : "Lewat deadline"
        );
        timeBtn.addEventListener("click", () => {
          task.tepat_waktu = !task.tepat_waktu;
          renderAll();
        });

        const controls = el(
          "div",
          { class: "demo-task-controls" },
          el("div", { class: "demo-slider-wrap" }, slider, valEl),
          quickBtns,
          timeBtn
        );

        card.append(top, controls);
        return card;
      })
    );
  }

  function renderRatings() {
    const pickerWrap = document.getElementById("raterPickerWrap");
    const raterSelect = document.getElementById("demoRaterSelect");
    const subEl = document.getElementById("nilaiSub");
    const list = document.getElementById("demoRatingList");
    const tip = document.getElementById("demoRatingTip");

    if (!raterSelect.options.length) {
      state.members.forEach((m) => {
        raterSelect.append(el("option", { value: String(m.id) }, `${m.nama} (${m.peran_proyek})`));
      });
    }

    const raterId =
      state.role === "ketua" ? 1 : state.role === "anggota" ? 2 : state.selectedRaterId;
    pickerWrap.hidden = state.role !== "dosen";
    raterSelect.value = String(raterId);

    subEl.textContent =
      state.role === "dosen"
        ? "Di aplikasi asli hanya mahasiswa yang menilai rekan. Di mode demo ini kamu bisa memilih penilai untuk menguji perubahan skor & deteksi selisih."
        : `Memberi penilaian rekan sebagai ${memberName(raterId)}. Perubahan langsung memengaruhi skor 40% penilaian rekan.`;

    const others = state.members.filter((m) => m.id !== raterId);
    list.replaceChildren(
      ...others.map((target) => {
        const existing = state.ratings.find((r) => r.rater_id === raterId && r.ratee_id === target.id);
        const curScore = existing ? existing.skor : 0;

        const stars = el("div", {
          class: "demo-stars",
          role: "group",
          "aria-label": `Nilai untuk ${target.nama}`,
        });
        for (let s = 1; s <= 5; s++) {
          const btn = el(
            "button",
            {
              type: "button",
              class: "demo-star-btn" + (s <= curScore ? " is-on" : ""),
              "aria-label": `Beri skor ${s} dari 5 untuk ${target.nama}`,
              "aria-pressed": String(s === curScore),
            },
            UI.ikon("star")
          );
          btn.addEventListener("click", () => {
            const hit = state.ratings.find((r) => r.rater_id === raterId && r.ratee_id === target.id);
            if (hit) hit.skor = s;
            else state.ratings.push({ rater_id: raterId, ratee_id: target.id, skor: s });
            renderAll();
            UI.toast(`Penilaian untuk ${target.nama} diperbarui menjadi ${s}/5.`, "success");
          });
          stars.append(btn);
        }

        return el(
          "div",
          { class: "demo-rating-row" },
          el(
            "div",
            { class: "demo-person" },
            K.avatar(target.nama, null),
            el(
              "div",
              { class: "demo-person-meta" },
              el("strong", {}, target.nama),
              el("span", {}, curScore ? `Skor dari ${memberName(raterId)}: ${curScore} / 5` : "Belum dinilai")
            )
          ),
          stars
        );
      })
    );

    tip.textContent =
      "Coba ubah skor Deni Kurniawan hingga seluruh penilainya memberi nilai berdekatan (selisih < 3), lalu cek tab Skor Kontribusi di mode Dosen — peringatan 'Perlu Diperiksa' akan otomatis hilang.";
  }

  function renderIndividual() {
    const wrap = document.getElementById("demoIndList");
    const statusLabel = {
      belum_dikerjakan: { teks: "Belum dikerjakan", kelas: "" },
      sedang_dikerjakan: { teks: "Sedang dikerjakan", kelas: "badge-info" },
      selesai: { teks: "Selesai", kelas: "badge-success" },
    };

    wrap.replaceChildren(
      ...state.individualTasks.map((item) => {
        const st = statusLabel[item.status] || statusLabel.belum_dikerjakan;
        const ul = el("ul", { class: "demo-subtasks" });
        item.subtugas.forEach((sub) => {
          const cb = el("input", { type: "checkbox" });
          cb.checked = Boolean(sub.selesai);
          cb.addEventListener("change", () => {
            sub.selesai = cb.checked;
            const doneCount = item.subtugas.filter((x) => x.selesai).length;
            if (doneCount === item.subtugas.length) item.status = "selesai";
            else if (doneCount > 0) item.status = "sedang_dikerjakan";
            else item.status = "belum_dikerjakan";
            renderAll();
          });
          ul.append(
            el(
              "li",
              {},
              el("label", { class: "demo-subtask-lbl" + (sub.selesai ? " is-done" : "") }, cb, el("span", {}, sub.teks))
            )
          );
        });

        const sel = el("select", { class: "input", "aria-label": `Status ${item.judul}` });
        [
          ["belum_dikerjakan", "Belum dikerjakan"],
          ["sedang_dikerjakan", "Sedang dikerjakan"],
          ["selesai", "Selesai"],
        ].forEach(([val, lbl]) => {
          const opt = el("option", { value: val }, lbl);
          if (item.status === val) opt.selected = true;
          sel.append(opt);
        });
        sel.addEventListener("change", () => {
          item.status = sel.value;
          renderAll();
        });

        return el(
          "article",
          { class: "demo-ind-card" },
          el(
            "div",
            { class: "demo-ind-head" },
            el("h3", {}, item.judul),
            el("span", { class: ("badge " + st.kelas).trim() }, st.teks)
          ),
          el(
            "div",
            { class: "demo-task-meta" },
            el("span", {}, item.mata_kuliah),
            el("span", {}, `Tenggat: ${formatTanggal(item.deadline_tanggal)} ${item.deadline_waktu}`)
          ),
          ul,
          sel
        );
      })
    );
  }

  function exportDemoCsv() {
    const rows = computeContribution();
    const header = [
      "Nama",
      "Peran",
      "Skor Tugas (40%)",
      "Skor Waktu (20%)",
      "Skor Penilaian Rekan (40%)",
      "Skor Total",
      "Perlu Diperiksa",
    ];
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [
      header.map(esc).join(","),
      ...rows.map((a) =>
        [
          a.nama,
          a.peran_proyek,
          a.tugas.skor ?? "-",
          a.waktu.skor ?? "-",
          a.penilaian.tersembunyi_anonim ? "Anonim" : (a.penilaian.skor ?? "-"),
          a.skor_total ?? "-",
          a.penilaian.perlu_diperiksa ? "Ya" : "Tidak",
        ]
          .map(esc)
          .join(",")
      ),
    ];
    const blob = new Blob([lines.join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "simulasi-skor-kontribusiq.csv";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    UI.toast("Ringkasan simulasi CSV diunduh.", "success");
  }

  function renderAll() {
    renderRoleHint();
    renderKpis();
    renderScores();
    renderTasks();
    renderRatings();
    renderIndividual();
  }

  // Inisialisasi event listener
  const roleBtns = [...document.querySelectorAll("#roleSwitcher .demo-role-btn")];
  roleBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.role = btn.dataset.role;
      roleBtns.forEach((b) => b.setAttribute("aria-selected", String(b === btn)));
      renderAll();
    });
  });

  const tabBtns = [...document.querySelectorAll("#demoTabs .demo-tab")];
  const panels = [...document.querySelectorAll(".demo-panel")];
  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.dataset.panel;
      state.activePanel = targetId;
      tabBtns.forEach((b) => b.setAttribute("aria-selected", String(b === btn)));
      panels.forEach((p) => {
        p.hidden = p.id !== targetId;
      });
    });
  });

  document.getElementById("demoRaterSelect").addEventListener("change", (e) => {
    state.selectedRaterId = Number(e.target.value) || 1;
    renderRatings();
  });

  document.getElementById("formTambahTugas").addEventListener("submit", (e) => {
    e.preventDefault();
    const inputJudul = document.getElementById("demoJudulTugas");
    const inputPic = document.getElementById("demoPicTugas");
    const inputBobot = document.getElementById("demoBobotTugas");
    const judul = inputJudul.value.trim();
    const bobot = Math.max(1, Math.min(10, Math.round(Number(inputBobot.value) || 5)));
    const picId = Number(inputPic.value) || 1;
    if (judul.length < 3) {
      UI.toast("Tuliskan judul tugas simulasi minimal 3 karakter.", "warning");
      inputJudul.focus();
      return;
    }
    state.tasks.unshift({
      id: state.nextTaskId++,
      judul,
      pic_id: picId,
      bobot,
      deadline: "2026-12-14",
      persen: 0,
      tepat_waktu: true,
      bukti: "Tugas simulasi baru",
    });
    inputJudul.value = "";
    inputBobot.value = "6";
    renderAll();
    UI.toast(`Tugas "${judul}" ditambahkan ke simulasi.`, "success");
  });

  document.getElementById("btnResetDemo").addEventListener("click", () => {
    const keepPanel = state.activePanel;
    const keepRole = state.role;
    state = createInitialState();
    state.activePanel = keepPanel;
    state.role = keepRole;
    renderAll();
    UI.toast("Data simulasi dikembalikan ke kondisi awal.", "info");
  });

  document.getElementById("btnUnduhCsv").addEventListener("click", exportDemoCsv);

  document.getElementById("btnEksporIcs").addEventListener("click", () => {
    const ok = K.eksporIcs(
      "demo-tugas-individu-kontribusiq.ics",
      state.individualTasks.map((t) => ({
        uid: `demo-ind-${t.id}`,
        tanggal: t.deadline_tanggal,
        waktu: t.deadline_waktu,
        judul: `${t.judul} (${t.mata_kuliah})`,
        deskripsi: `Status: ${t.status} · Simulasi KontribusiQ`,
      }))
    );
    if (ok) UI.toast("Contoh file kalender .ics berhasil diunduh.", "success");
  });

  // Tombol ganti tema
  const btnTema = document.getElementById("btnDemoTema");
  const LABEL_TEMA = { light: "Terang", warm: "Warm", dark: "Gelap" };
  function sinkronTema() {
    const mode = UI.getTheme();
    btnTema.replaceChildren(UI.ikon(mode === "dark" ? "sun" : "moon"), LABEL_TEMA[mode] || "Terang");
  }
  sinkronTema();
  btnTema.addEventListener("click", () => UI.toggleTheme());
  window.addEventListener("kontribusiq:theme", sinkronTema);

  renderAll();
})();
