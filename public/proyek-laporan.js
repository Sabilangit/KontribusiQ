/* Tab Penilaian, Kontribusi, dan Aktivitas. Didaftarkan ke window.Proyek.tabs (dimuat setelah proyek.js). */
(() => {
  const P = window.Proyek;
  const { badge, progres, skeleton, kosong, alertGalat, formatWaktu, unduh } = P.komponen;

  const LABEL_SKOR = ["", "Sangat kurang", "Kurang", "Cukup", "Baik", "Sangat baik"];
  const teksSkor = (s) => (s === null ? "Belum dinilai" : `Skor ${s} (${LABEL_SKOR[s]})`);
  const toolbar = (judul, aksi) => el("div", { class: "panel-toolbar" }, el("h2", {}, judul), aksi || null);

  function tombolUlang(label, fungsi) {
    const t = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, label);
    t.addEventListener("click", fungsi);
    return t;
  }

  // ---------- Penilaian rekan ----------
  function barisNilai(r, ctx) {
    const info = el("span", { class: "nilai-status", "aria-live": "polite" }, teksSkor(r.skor));
    const tombol = [];
    const gambar = (skor) => {
      tombol.forEach((b, i) => {
        b.classList.toggle("aktif", skor !== null && i < skor);
        b.setAttribute("aria-pressed", String(skor !== null && i + 1 === skor));
      });
      info.textContent = teksSkor(skor);
    };

    const grup = el("div", { class: "bintang-baris", role: "group", "aria-label": "Skor untuk " + r.nama });
    for (let n = 1; n <= 5; n++) {
      const b = el("button", {
        type: "button", class: "bintang", "aria-label": `Beri skor ${n} untuk ${r.nama}`,
      }, UI.ikon("star"));
      b.addEventListener("click", async () => {
        tombol.forEach((x) => (x.disabled = true));
        try {
          await api(`/api/projects/${ctx.id}/ratings/${r.id}`, { method: "PUT", body: { skor: n } });
          r.skor = n;
          gambar(n);
          ctx.tandaiKotor(["kontribusi"]);
          UI.toast(`Skor ${n}/5 untuk ${r.nama} tersimpan.`, "success");
        } catch (e) {
          UI.toast(e.message, "error");
        } finally {
          tombol.forEach((x) => (x.disabled = false));
        }
      });
      b.addEventListener("keydown", (e) => {
        let targetIdx = -1;
        if (e.key === "ArrowRight" || e.key === "ArrowUp") targetIdx = Math.min(4, n);
        else if (e.key === "ArrowLeft" || e.key === "ArrowDown") targetIdx = Math.max(0, n - 2);
        else if (e.key === "Home") targetIdx = 0;
        else if (e.key === "End") targetIdx = 4;
        if (targetIdx >= 0) {
          e.preventDefault();
          tombol[targetIdx].focus();
        }
      });
      tombol.push(b);
      grup.append(b);
    }
    gambar(r.skor);

    return el("div", { class: "nilai-baris" }, el("div", {}, el("strong", {}, r.nama), info), grup);
  }

  async function renderPenilaian(panel, ctx) {
    const kepala = [
      toolbar("Nilai rekan kelompok"),
      el("p", { class: "panel-intro" },
        "Penilaianmu anonim: rekanmu tidak akan tahu siapa yang memberi skor. Pilih bintang 1 sampai 5. Kamu bisa mengubahnya kapan saja."),
    ];
    panel.replaceChildren(...kepala, skeleton(3));
    try {
      const { rekan } = await api(`/api/projects/${ctx.id}/ratings/mine`);
      panel.replaceChildren(...kepala,
        rekan.length
          ? el("div", { class: "nilai-list" }, ...rekan.map((r) => barisNilai(r, ctx)))
          : el("div", { class: "panel" }, kosong("users", "Belum ada rekan lain di proyek ini.")));
    } catch (e) {
      panel.replaceChildren(...kepala, alertGalat(e.message, tombolUlang("Coba lagi", () => renderPenilaian(panel, ctx))));
    }
  }

  // ---------- Kontribusi ----------
  function tabelKontribusi(data) {
    const b = data.bobot;
    const baris = data.anggota.map((a) => {
      const catatan = [];
      if (a.penilaian.perlu_diperiksa) {
        catatan.push(el("p", { class: "note warn" }, UI.ikon("alert-triangle"),
          "Penilaian rekan sangat berbeda satu sama lain (selisih skor 3 atau lebih). Mohon diperiksa."));
      }
      if (a.tugas.jumlah === 0) catatan.push(el("p", { class: "note" }, "Belum punya tugas sebagai PIC."));
      if (!a.lengkap) catatan.push(el("p", { class: "note" }, "Data belum lengkap, skor dihitung dari komponen yang tersedia."));

      const sel = (skor, ket) =>
        el("div", { class: "skor-sel" }, el("strong", {}, skor === null ? "—" : String(skor)), el("small", {}, ket));
      const ketNilai = a.penilaian.tersembunyi_anonim
        ? "disembunyikan (menjaga anonimitas)"
        : a.penilaian.rata_rata === null
          ? `${a.penilaian.jumlah_penilai} penilai (minimal ${data.min_penilai})`
          : `rata-rata ${a.penilaian.rata_rata.toFixed(2)} dari 5, ${a.penilaian.jumlah_penilai} penilai`;

      return el("tr", {},
        el("th", { scope: "row", class: "cell-nama" },
          el("strong", {}, a.nama),
          a.peran_proyek === "ketua" ? badge("Ketua", "badge-primary") : null,
          a.penilaian.perlu_diperiksa ? badge("Perlu diperiksa", "badge-warning", "alert-triangle") : null,
          ...catatan),
        el("td", { "data-label": `Tugas (${b.tugas}%)` }, sel(a.tugas.skor, `${a.tugas.jumlah} tugas`)),
        el("td", { "data-label": `Ketepatan waktu (${b.waktu}%)` },
          sel(a.waktu.skor, `${a.waktu.tepat} tepat, ${a.waktu.terlambat} terlambat`)),
        el("td", { "data-label": `Penilaian rekan (${b.penilaian}%)` }, sel(a.penilaian.skor, ketNilai)),
        el("td", { "data-label": "Skor total", class: "col-total" },
          a.skor_total === null
            ? el("span", { class: "muted" }, "—")
            : progres(a.skor_total, "skor total " + a.nama, "")));
    });

    const th = (teks, kelas) => {
      const attrs = { scope: "col" };
      if (kelas) attrs.class = kelas;
      return el("th", attrs, teks);
    };
    return el("div", { class: "panel table-panel" },
      el("table", { class: "table" },
        el("thead", {}, el("tr", {},
          th("Anggota"),
          th(`Tugas (${b.tugas}%)`),
          th(`Ketepatan waktu (${b.waktu}%)`),
          th(`Penilaian rekan (${b.penilaian}%)`),
          th("Skor total", "col-total"))),
        el("tbody", {}, ...baris)));
  }

  function kartuBobot(b) {
    const seg = (kelas, bobot) => {
      const s = el("span", { class: "weight-seg " + kelas });
      s.style.flexGrow = String(Number(bobot) || 0);
      return s;
    };
    const item = (kelas, label, bobot) =>
      el("span", { class: "weight-leg-item" },
        el("span", { class: "weight-dot " + kelas, "aria-hidden": "true" }),
        `${label} ${bobot}%`);
    return el("div", { class: "panel weight-card" },
      el("div", { class: "weight-head" },
        el("strong", {}, "Komposisi skor rekomendasi"),
        el("span", { class: "tnum" }, "Total 100%")),
      el("div", { class: "weight-bar", "aria-hidden": "true" },
        seg("weight-tugas", b.tugas),
        seg("weight-waktu", b.waktu),
        seg("weight-nilai", b.penilaian)),
      el("div", { class: "weight-legend" },
        item("weight-tugas", "Tugas", b.tugas),
        item("weight-waktu", "Ketepatan waktu", b.waktu),
        item("weight-nilai", "Penilaian rekan", b.penilaian)));
  }

  async function renderKontribusi(panel, ctx) {
    const mahasiswa = ctx.user.role === "mahasiswa" && ctx.project.peran_proyek !== "ketua";
    const aksi = el("div", { class: "aksi" },
      tombolUlang("Hitung ulang", () => renderKontribusi(panel, ctx)),
      mahasiswa ? null : unduh(ctx.id));
    const judul = mahasiswa ? "Ringkasan kontribusi saya" : "Laporan kontribusi";
    const kepala = toolbar(judul, aksi);
    panel.replaceChildren(kepala, skeleton(4));
    try {
      const data = await api(`/api/projects/${ctx.id}/contribution`);
      panel.replaceChildren(
        kepala,
        el("div", { class: "alert alert-info kontribusi-info" }, UI.ikon("info"), el("p", {}, data.catatan)),
        kartuBobot(data.bobot),
        tabelKontribusi(data));
    } catch (e) {
      panel.replaceChildren(kepala, alertGalat(e.message, tombolUlang("Coba lagi", () => renderKontribusi(panel, ctx))));
    }
  }

  // ---------- Aktivitas ----------
  const JUMLAH = 30;
  const LABEL_JENIS = { progres: "Progres", tugas: "Tugas", anggota: "Anggota" };

  async function renderAktivitas(panel, ctx) {
    const kepala = [
      toolbar("Riwayat aktivitas", unduh(ctx.id)),
      el("p", { class: "panel-intro" },
        "Mencatat progres yang dikirim, perubahan tugas, dan anggota yang bergabung. Penilaian rekan tidak dicatat per orang."),
    ];
    panel.replaceChildren(...kepala, skeleton(4));
    try {
      const lap = await api(`/api/projects/${ctx.id}/report`);
      const semua = lap.aktivitas;
      if (!semua.length) {
        panel.replaceChildren(...kepala, el("div", { class: "panel" }, kosong("clock", "Belum ada aktivitas.")));
        return;
      }
      let tampil = JUMLAH;
      const daftar = el("ol", { class: "timeline" });
      const wadahLagi = el("div", { class: "timeline-lagi" });

      function gambar() {
        daftar.replaceChildren(...semua.slice(0, tampil).map((a) => {
          const teks = a.jenis === "anggota" ? a.ringkas : `${a.oleh}${a.tugas ? " · " + a.tugas : ""}: ${a.ringkas}`;
          return el("li", {},
            el("time", {}, formatWaktu(a.waktu)),
            el("div", { class: "timeline-isi" }, badge(LABEL_JENIS[a.jenis] || a.jenis), teks));
        }));
        wadahLagi.replaceChildren();
        if (tampil < semua.length) {
          const sisa = semua.length - tampil;
          const t = el("button", { type: "button", class: "btn btn-secondary btn-sm" },
            `Tampilkan ${Math.min(JUMLAH, sisa)} lagi (sisa ${sisa})`);
          t.addEventListener("click", () => {
            tampil += JUMLAH;
            gambar();
          });
          wadahLagi.append(t);
        }
      }
      gambar();
      panel.replaceChildren(...kepala, daftar, wadahLagi);
    } catch (e) {
      panel.replaceChildren(...kepala, alertGalat(e.message, tombolUlang("Coba lagi", () => renderAktivitas(panel, ctx))));
    }
  }

  const bolehLaporan = (ctx) =>
    ctx.project.peran_proyek === "ketua" || ctx.user.role === "dosen" || ctx.user.role === "admin";

  P.tabs.penilaian = { boleh: (ctx) => ctx.project.peran_proyek !== null, render: renderPenilaian };
  P.tabs.kontribusi = {
    boleh: (ctx) => ctx.project.peran_proyek !== null || ctx.user.role === "dosen" || ctx.user.role === "admin",
    render: renderKontribusi,
  };
  P.tabs.aktivitas = { boleh: bolehLaporan, render: renderAktivitas };
})();