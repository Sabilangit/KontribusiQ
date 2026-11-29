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

  const SVG_NS = "http://www.w3.org/2000/svg";
  function svgEl(tag, attrs = {}, ...anak) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    for (const a of anak) if (a) node.append(a);
    return node;
  }

  function rataRata(angka) {
    const valid = angka.filter((n) => typeof n === "number" && Number.isFinite(n));
    if (!valid.length) return null;
    return Math.round((valid.reduce((s, n) => s + n, 0) / valid.length) * 10) / 10;
  }

  function hitungSegmenAnggota(a, b) {
    const komponen = [
      { kunci: "tugas", label: "Tugas", kelas: "weight-tugas", bobot: Number(b.tugas) || 0, skor: a.tugas.skor },
      { kunci: "waktu", label: "Ketepatan waktu", kelas: "weight-waktu", bobot: Number(b.waktu) || 0, skor: a.waktu.skor },
      {
        kunci: "nilai",
        label: "Penilaian rekan",
        kelas: "weight-nilai",
        bobot: Number(b.penilaian) || 0,
        skor: a.penilaian.tersembunyi_anonim ? null : a.penilaian.skor,
      },
    ];
    const tersedia = komponen.filter((k) => typeof k.skor === "number" && k.bobot > 0);
    const totalBobot = tersedia.reduce((s, k) => s + k.bobot, 0);
    if (!totalBobot) return [];
    return tersedia.map((k) => {
      const porsi = Math.round(((k.skor * k.bobot) / totalBobot) * 10) / 10;
      return { ...k, porsi };
    });
  }

  function kartuDonutKontribusi(data, tunggal) {
    const b = data.bobot;
    const avgTotal = rataRata(data.anggota.map((a) => a.skor_total));
    const avgTugas = rataRata(data.anggota.map((a) => a.tugas.skor));
    const avgWaktu = rataRata(data.anggota.map((a) => a.waktu.skor));
    const avgNilai = rataRata(
      data.anggota.map((a) => (a.penilaian.tersembunyi_anonim ? null : a.penilaian.skor))
    );

    const r = 50;
    const keliling = 2 * Math.PI * r;
    const segs = [
      { label: "Tugas", bobot: Number(b.tugas) || 0, skor: avgTugas, kelas: "donut-tugas", dot: "weight-tugas" },
      { label: "Ketepatan waktu", bobot: Number(b.waktu) || 0, skor: avgWaktu, kelas: "donut-waktu", dot: "weight-waktu" },
      { label: "Penilaian rekan", bobot: Number(b.penilaian) || 0, skor: avgNilai, kelas: "donut-nilai", dot: "weight-nilai" },
    ];
    const totalBobot = segs.reduce((s, x) => s + x.bobot, 0) || 100;

    let offset = 0;
    const arcs = segs.map((s) => {
      const porsiMax = (s.bobot / totalBobot) * keliling;
      const terisi = s.skor === null ? 0 : (Math.max(0, Math.min(100, s.skor)) / 100) * porsiMax;
      const panjang = Math.max(0, terisi - 2);
      const circle = svgEl("circle", {
        class: "donut-seg " + s.kelas,
        cx: 68,
        cy: 68,
        r,
        "stroke-dasharray": `${panjang.toFixed(2)} ${(keliling - panjang).toFixed(2)}`,
        "stroke-dashoffset": (-offset).toFixed(2),
      });
      offset += porsiMax;
      return circle;
    });

    const svg = svgEl(
      "svg",
      { class: "donut-svg", viewBox: "0 0 136 136", role: "img", "aria-label": `Komposisi skor rekomendasi ${avgTotal ?? 0} dari 100` },
      svgEl("circle", { class: "donut-track", cx: 68, cy: 68, r }),
      ...arcs
    );

    const legend = segs.map((s) =>
      el("div", { class: "donut-leg-row" },
        el("span", { class: "weight-leg-item" },
          el("span", { class: "weight-dot " + s.dot, "aria-hidden": "true" }),
          `${s.label} (${s.bobot}%)`),
        el("strong", { class: "tnum" }, s.skor === null ? "—" : String(s.skor)))
    );

    return el("section", { class: "panel chart-card", "aria-label": "Komposisi skor 40/20/40" },
      el("div", { class: "weight-head" },
        el("strong", {}, "Komposisi 40 / 20 / 40"),
        el("span", { class: "tnum" }, tunggal ? "Skor saya" : "Rata-rata tim")),
      el("div", { class: "donut-wrap" },
        el("div", { class: "donut-box" },
          svg,
          el("div", { class: "donut-center" },
            el("strong", { class: "tnum" }, avgTotal === null ? "—" : String(avgTotal)),
            el("span", {}, "dari 100"))),
        el("div", { class: "donut-legend" }, ...legend)));
  }

  function kartuBandingAnggota(data, tunggal) {
    const b = data.bobot;
    if (tunggal && data.anggota.length === 1) {
      const a = data.anggota[0];
      const baris = [
        { label: `Tugas (${b.tugas}%)`, skor: a.tugas.skor, kelas: "weight-tugas", ket: `${a.tugas.jumlah} tugas` },
        { label: `Ketepatan waktu (${b.waktu}%)`, skor: a.waktu.skor, kelas: "weight-waktu", ket: `${a.waktu.tepat} tepat, ${a.waktu.terlambat} telat` },
        {
          label: `Penilaian rekan (${b.penilaian}%)`,
          skor: a.penilaian.tersembunyi_anonim ? null : a.penilaian.skor,
          kelas: "weight-nilai",
          ket: a.penilaian.tersembunyi_anonim ? "disembunyikan (anonim)" : `${a.penilaian.jumlah_penilai} penilai`,
        },
      ].map((item) => {
        const fill = el("span", { class: "cmp-seg " + item.kelas });
        fill.style.width = (item.skor === null ? 0 : Math.max(0, Math.min(100, item.skor))) + "%";
        return el("div", { class: "cmp-row" },
          el("div", { class: "cmp-meta" },
            el("strong", {}, item.label),
            el("span", { class: "cmp-val tnum" }, item.skor === null ? "—" : `${item.skor}`)),
          el("div", { class: "cmp-track" }, fill),
          el("small", { class: "muted" }, item.ket));
      });
      return el("section", { class: "panel chart-card", "aria-label": "Rincian komponen kontribusi" },
        el("div", { class: "weight-head" },
          el("strong", {}, "Rincian komponen saya"),
          el("span", { class: "tnum" }, a.skor_total === null ? "Belum lengkap" : `Total ${a.skor_total}`)),
        el("div", { class: "cmp-list" }, ...baris));
    }

    const urut = [...data.anggota].sort((x, y) => {
      if (x.skor_total === null && y.skor_total === null) return x.nama.localeCompare(y.nama, "id");
      if (x.skor_total === null) return 1;
      if (y.skor_total === null) return -1;
      return y.skor_total - x.skor_total || x.nama.localeCompare(y.nama, "id");
    });
    const avg = rataRata(urut.map((a) => a.skor_total));

    const baris = urut.map((a) => {
      const segs = hitungSegmenAnggota(a, b);
      const track = el("div", { class: "cmp-track" });
      for (const seg of segs) {
        const bar = el("span", {
          class: "cmp-seg " + seg.kelas,
          title: `${seg.label}: ${seg.skor} (kontribusi ${seg.porsi} poin)`,
        });
        bar.style.width = Math.max(0, Math.min(100, seg.porsi)) + "%";
        track.append(bar);
      }
      if (avg !== null) {
        const marker = el("span", {
          class: "cmp-avg-line",
          title: `Rata-rata kelompok: ${avg}`,
          "aria-hidden": "true",
        });
        marker.style.left = Math.max(0, Math.min(100, avg)) + "%";
        track.append(marker);
      }
      const detailTeks = segs.length
        ? segs.map((s) => `${s.label}: ${s.skor} (${s.porsi} poin)`).join(" · ")
        : "Belum ada komponen skor yang tercatat.";
      const detailBox = el("div", { class: "cmp-detail", hidden: "" }, detailTeks);
      const rowBtn = el(
        "button",
        { type: "button", class: "cmp-row-btn", "aria-expanded": "false" },
        el("div", { class: "cmp-meta" },
          el("span", { class: "cmp-name" },
            el("strong", {}, a.nama),
            a.peran_proyek === "ketua" ? badge("Ketua", "badge-primary") : null),
          el("span", { class: "cmp-val tnum" }, a.skor_total === null ? "—" : String(a.skor_total))),
        track
      );
      rowBtn.addEventListener("click", () => {
        const buka = detailBox.hidden;
        detailBox.hidden = !buka;
        rowBtn.setAttribute("aria-expanded", String(buka));
      });
      return el("div", { class: "cmp-row" }, rowBtn, detailBox);
    });

    return el("section", { class: "panel chart-card", "aria-label": "Perbandingan kontribusi anggota" },
      el("div", { class: "weight-head" },
        el("strong", {}, "Perbandingan kontribusi anggota"),
        el("span", { class: "tnum" }, avg === null ? `${urut.length} anggota` : `Rata-rata ${avg}`)),
      el("div", { class: "cmp-list" }, ...baris),
      el("div", { class: "weight-legend" },
        el("span", { class: "weight-leg-item" }, el("span", { class: "weight-dot weight-tugas", "aria-hidden": "true" }), `Tugas ${b.tugas}%`),
        el("span", { class: "weight-leg-item" }, el("span", { class: "weight-dot weight-waktu", "aria-hidden": "true" }), `Waktu ${b.waktu}%`),
        el("span", { class: "weight-leg-item" }, el("span", { class: "weight-dot weight-nilai", "aria-hidden": "true" }), `Rekan ${b.penilaian}%`)));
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
      const grafik = data.anggota.length
        ? el("div", { class: "chart-grid" },
            kartuDonutKontribusi(data, mahasiswa),
            kartuBandingAnggota(data, mahasiswa))
        : null;
      panel.replaceChildren(
        kepala,
        el("div", { class: "alert alert-info kontribusi-info" }, UI.ikon("info"), el("p", {}, data.catatan)),
        grafik,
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