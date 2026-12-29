<script>
  import { getOptionalRuntimeApi, getRuntimeApi } from "../../lib/runtime-api.js";
  import { onMount } from "svelte";
  import {
    DEMO_MEMBERS,
    INITIAL_TASKS,
    INITIAL_RATINGS,
    INITIAL_INDIVIDUAL,
    ROLE_HINTS,
    LABEL_TEMA,
    STATUS_INDIVIDU,
    OPSI_STATUS_INDIVIDU,
    TIP_PENILAIAN,
    TUGAS_ID_AWAL,
    salin,
  } from "./demo-data.js";
  import {
    viewerFor,
    hitungKontribusi,
    hitungProgresProyek,
    statusDariPersen,
    lebarBar,
    formatTanggal,
    inisial,
    buildCsv,
    avatarTone,
  } from "./demo-utils.js";

  // State simulasi. Reset mengembalikan semuanya ke kondisi awal, kecuali peran dan tab yang sedang dibuka.
  let members = $state(salin(DEMO_MEMBERS));
  const namaAnggota = (id) => members.find((m) => m.id === id)?.nama || "?";
  const labelAnggota = (m) => `${m.nama} (${m.peran_proyek})`;
  let role = $state("dosen");
  let activePanel = $state("panelSkor");
  let selectedRaterId = $state(1);
  let nextTaskId = $state(TUGAS_ID_AWAL);
  let tasks = $state(salin(INITIAL_TASKS));
  let ratings = $state(salin(INITIAL_RATINGS));
  let individualTasks = $state(salin(INITIAL_INDIVIDUAL));

  // Form tambah tugas.
  let judulBaru = $state("");
  let picBaru = $state("1");
  let bobotBaru = $state(6);
  let inputJudul = $state(null);

  // Tema tampilan.
  let theme = $state(getOptionalRuntimeApi("UI")?.getTheme() ?? "light");

  onMount(() => {
    const params = new URLSearchParams(window.location.search);
    const namaTamu = (params.get("nama") || "").trim().slice(0, 28);
    const peranTamu = params.get("peran") || "";
    if (namaTamu) {
      const slot = peranTamu === "lead" ? 0 : 1;
      members[slot].nama = namaTamu;
      role = peranTamu === "lead" ? "ketua" : "anggota";
      getOptionalRuntimeApi("UI")?.toast(`Kartu #05 atas nama ${namaTamu} aktif di ruang demo.`, "success");
    }
    const sinkronTema = () => {
      theme = getRuntimeApi("UI").getTheme();
    };
    window.addEventListener("kontribusiq:theme", sinkronTema);
    return () => window.removeEventListener("kontribusiq:theme", sinkronTema);
  });

  const viewer = $derived(viewerFor(role));
  const raterId = $derived(role === "ketua" ? 1 : role === "anggota" ? 2 : selectedRaterId);
  const rows = $derived(hitungKontribusi(members, tasks, ratings, viewer));
  const adaTersembunyi = $derived(rows.some((r) => r.penilaian.tersembunyi_anonim));
  const proyek = $derived(hitungProgresProyek(tasks));
  const selesaiCount = $derived(tasks.filter((t) => t.persen >= 100).length);
  const terlambatCount = $derived(tasks.filter((t) => !t.tepat_waktu).length);
  const indSelesai = $derived(individualTasks.filter((t) => t.status === "selesai").length);

  const kpiCards = $derived([
    {
      label: "Progres Proyek",
      value: `${proyek.progres}%`,
      sub: `Total bobot ${proyek.totalBobot} dari ${tasks.length} tugas`,
    },
    {
      label: "Tugas Selesai",
      value: `${selesaiCount} / ${tasks.length}`,
      sub: "Diperbarui real-time dari slider",
    },
    {
      label: "Perlu Perhatian",
      value: `${terlambatCount}`,
      sub: terlambatCount > 0 ? "Ada tugas melewati tenggat" : "Semua tugas tepat waktu",
    },
    {
      label: "Tugas Individu",
      value: `${indSelesai} / ${individualTasks.length}`,
      sub: "Selesai di ruang kerja pribadi",
    },
  ]);

  const others = $derived(members.filter((m) => m.id !== raterId));

  function nilaiDari(targetId) {
    return ratings.find((r) => r.rater_id === raterId && r.ratee_id === targetId)?.skor ?? 0;
  }

  function beriNilai(target, skor) {
    const hit = ratings.find((r) => r.rater_id === raterId && r.ratee_id === target.id);
    if (hit) hit.skor = skor;
    else ratings.push({ rater_id: raterId, ratee_id: target.id, skor });
    getRuntimeApi("UI").toast(`Penilaian untuk ${target.nama} diperbarui menjadi ${skor}/5.`, "success");
  }

  function setPersen(task, persen) {
    task.persen = persen;
  }

  function gantiWaktu(task) {
    task.tepat_waktu = !task.tepat_waktu;
  }

  // Status item individu mengikuti jumlah sub-tugas yang sudah selesai.
  function ubahSubtugas(item, sub, selesai) {
    sub.selesai = selesai;
    const doneCount = item.subtugas.filter((x) => x.selesai).length;
    if (doneCount === item.subtugas.length) item.status = "selesai";
    else if (doneCount > 0) item.status = "sedang_dikerjakan";
    else item.status = "belum_dikerjakan";
  }

  function tambahTugas(event) {
    event.preventDefault();
    const judul = judulBaru.trim();
    const bobot = Math.max(1, Math.min(10, Math.round(Number(bobotBaru) || 5)));
    const picId = Number(picBaru) || 1;
    if (judul.length < 3) {
      getRuntimeApi("UI").toast("Tuliskan judul tugas simulasi minimal 3 karakter.", "warning");
      inputJudul?.focus();
      return;
    }
    tasks.unshift({
      id: nextTaskId++,
      judul,
      pic_id: picId,
      bobot,
      deadline: "2026-12-14",
      persen: 0,
      tepat_waktu: true,
      bukti: "Tugas simulasi baru",
    });
    judulBaru = "";
    bobotBaru = 6;
    getRuntimeApi("UI").toast(`Tugas "${judul}" ditambahkan ke simulasi.`, "success");
  }

  function resetSimulasi() {
    selectedRaterId = 1;
    nextTaskId = TUGAS_ID_AWAL;
    tasks = salin(INITIAL_TASKS);
    ratings = salin(INITIAL_RATINGS);
    individualTasks = salin(INITIAL_INDIVIDUAL);
    getRuntimeApi("UI").toast("Data simulasi dikembalikan ke kondisi awal.", "info");
  }

  function unduhCsv() {
    const blob = new Blob([buildCsv(rows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "simulasi-skor-kontribusiq.csv";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    getRuntimeApi("UI").toast("Ringkasan simulasi CSV diunduh.", "success");
  }

  function unduhIcs() {
    const ok = getRuntimeApi("K").eksporIcs(
      "demo-tugas-individu-kontribusiq.ics",
      individualTasks.map((t) => ({
        uid: `demo-ind-${t.id}`,
        tanggal: t.deadline_tanggal,
        waktu: t.deadline_waktu,
        judul: `${t.judul} (${t.mata_kuliah})`,
        deskripsi: `Status: ${t.status} · Simulasi KontribusiQ`,
      }))
    );
    if (ok) getRuntimeApi("UI").toast("Contoh file kalender .ics berhasil diunduh.", "success");
  }
</script>

{#snippet bar(label, valueText, pct, fillClass = "")}
  <div class="demo-bar-row">
    <div class="demo-bar-meta">
      <span>{label}</span>
      <strong>{valueText}</strong>
    </div>
    <div class="demo-track" aria-hidden="true">
      <span class="demo-fill {fillClass} {lebarBar(pct)}"></span>
    </div>
  </div>
{/snippet}

<a class="skip-link" href="#konten">Lewati ke konten utama</a>

<header class="demo-bar">
  <div class="demo-bar-in">
    <div class="demo-bar-left">
      <a class="demo-brand" href="/" aria-label="KontribusiQ, kembali ke beranda">
        <img class="demo-mark" src="/logo.svg" alt="" width="32" height="32" aria-hidden="true" />
        <span class="demo-word">Kontribusi<b>Q</b></span>
      </a>
      <span class="badge badge-info demo-pill-tag">Mode Demo · Data Simulasi</span>
    </div>
    <div class="demo-bar-actions">
      <button class="btn btn-quiet btn-sm" id="btnDemoTema" type="button" aria-label="Ganti tema tampilan" onclick={() => getRuntimeApi("UI").toggleTheme()}>
        <svg class="icon" aria-hidden="true" focusable="false"><use href={`/icons.svg#${theme === "dark" ? "sun" : "moon"}`}></use></svg>
        {LABEL_TEMA[theme] || "Terang"}
      </button>
      <button class="btn btn-secondary btn-sm" id="btnResetDemo" type="button" onclick={resetSimulasi}>Reset simulasi</button>
      <a class="btn btn-quiet btn-sm" href="/masuk">Masuk</a>
      <a class="btn btn-primary btn-sm" href="/daftar">Buat akun</a>
    </div>
  </div>
</header>

<main id="konten" class="demo-main">
  <section class="demo-hero">
    <div class="demo-hero-head">
      <div>
        <p class="demo-eyebrow">IF305 · Rekayasa Perangkat Lunak · Simulasi Ruang Kerja</p>
        <h1>Coba Dashboard &amp; Skor 40/20/40 Tanpa Daftar</h1>
        <p class="demo-lead">
          Geser progres tugas, ubah ketepatan waktu, atau beri penilaian rekan di bawah ini. Seluruh angka dihitung langsung di browser memakai rumus asli KontribusiQ — tanpa menyentuh database.
        </p>
      </div>
      <div class="demo-role-box">
        <span class="demo-role-label" id="labelRoleSwitcher">Lihat sebagai peran:</span>
        <div class="demo-role-tabs" role="tablist" aria-labelledby="labelRoleSwitcher" id="roleSwitcher">
          <button type="button" class="demo-role-btn" role="tab" aria-selected={String(role === "dosen")} onclick={() => (role = "dosen")}>Dosen Pengampu</button>
          <button type="button" class="demo-role-btn" role="tab" aria-selected={String(role === "ketua")} onclick={() => (role = "ketua")}>Ketua Kelompok</button>
          <button type="button" class="demo-role-btn" role="tab" aria-selected={String(role === "anggota")} onclick={() => (role = "anggota")}>Anggota</button>
        </div>
      </div>
    </div>
    <div class="demo-role-note" id="demoRoleHint" role="status" aria-live="polite">
      <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#info"></use></svg>
      <span>{ROLE_HINTS[role] || ROLE_HINTS.dosen}</span>
    </div>
  </section>

  <section class="demo-kpi-grid" aria-label="Ringkasan proyek simulasi" id="demoKpi">
    {#each kpiCards as card (card.label)}
      <article class="demo-kpi">
        <span class="demo-kpi-label">{card.label}</span>
        <strong class="demo-kpi-val">{card.value}</strong>
        <span class="demo-kpi-sub">{card.sub}</span>
      </article>
    {/each}
  </section>

  <section class="demo-workspace">
    <div class="demo-tabs" role="tablist" aria-label="Bagian ruang kerja demo" id="demoTabs">
      <button type="button" class="demo-tab" role="tab" id="tabSkor" aria-controls="panelSkor" aria-selected={String(activePanel === "panelSkor")} onclick={() => (activePanel = "panelSkor")}>Skor Kontribusi 40/20/40</button>
      <button type="button" class="demo-tab" role="tab" id="tabTugas" aria-controls="panelTugas" aria-selected={String(activePanel === "panelTugas")} onclick={() => (activePanel = "panelTugas")}>Proyek &amp; Tugas Berbobot</button>
      <button type="button" class="demo-tab" role="tab" id="tabNilai" aria-controls="panelNilai" aria-selected={String(activePanel === "panelNilai")} onclick={() => (activePanel = "panelNilai")}>Penilaian Rekan Anonim</button>
      <button type="button" class="demo-tab" role="tab" id="tabIndividu" aria-controls="panelIndividu" aria-selected={String(activePanel === "panelIndividu")} onclick={() => (activePanel = "panelIndividu")}>Tugas Individu &amp; .ics</button>
    </div>

    <div class="demo-panel" id="panelSkor" role="tabpanel" aria-labelledby="tabSkor" hidden={activePanel !== "panelSkor"}>
      <div class="demo-panel-head">
        <div>
          <h2>Rekomendasi Skor Kontribusi (40 / 20 / 40)</h2>
          <p class="demo-sub">
            {adaTersembunyi
              ? "Skor ini hanya rekomendasi (bukan nilai akhir). Sebagian penilaian rekan disembunyikan untuk menjaga anonimitas pada tampilan Ketua."
              : "Skor ini hanya rekomendasi, bukan nilai akhir. Keputusan nilai akhir tetap ada pada dosen pengampu."}
          </p>
        </div>
        <div class="demo-panel-actions">
          <button type="button" class="btn btn-secondary btn-sm" id="btnUnduhCsv" onclick={unduhCsv}>Unduh rekap CSV</button>
        </div>
      </div>
      <div class="demo-score-grid" id="demoScoreList" aria-live="polite">
        {#each rows as a (a.id)}
          <article class="demo-score-card{a.penilaian.perlu_diperiksa ? ' is-warn' : ''}">
            <div class="demo-score-top">
              <div class="demo-person">
                <span class="avatar {avatarTone(a.nama)}" aria-hidden="true">{inisial(a.nama)}</span>
                <div class="demo-person-meta">
                  <strong>{a.nama}</strong>
                  <span>{a.peran_proyek === "ketua" ? "Ketua Kelompok" : "Anggota Mahasiswa"}</span>
                </div>
              </div>
              <div class="demo-total-pill">
                <small>Skor Total</small>
                <strong>{a.skor_total === null ? "-" : String(a.skor_total)}</strong>
              </div>
            </div>
            <div class="demo-bars">
              {@render bar(`Tugas Berbobot 40% (${a.tugas.jumlah} tugas)`, a.tugas.skor === null ? "-" : `${a.tugas.skor}`, a.tugas.skor || 0)}
              {@render bar(`Ketepatan Waktu 20% (${a.waktu.tepat} tepat, ${a.waktu.terlambat} telat)`, a.waktu.skor === null ? "-" : `${a.waktu.skor}`, a.waktu.skor || 0, "is-time")}
              {@render bar(
                "Penilaian Rekan 40%",
                a.penilaian.tersembunyi_anonim
                  ? "Disembunyikan (anonim)"
                  : a.penilaian.rata_rata === null
                    ? `${a.penilaian.jumlah_penilai} penilai (min. 2)`
                    : `${a.penilaian.skor} (${a.penilaian.rata_rata}/5 · ${a.penilaian.jumlah_penilai} penilai)`,
                a.penilaian.skor || 0,
                "is-peer"
              )}
            </div>
            {#if a.penilaian.perlu_diperiksa || a.penilaian.tersembunyi_anonim || !a.lengkap}
              <div class="demo-card-alerts">
                {#if a.penilaian.perlu_diperiksa}
                  <span class="badge badge-warning">
                    <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#alert-triangle"></use></svg>
                    Perlu diperiksa: selisih penilaian rekan &gt;= 3
                  </span>
                {/if}
                {#if a.penilaian.tersembunyi_anonim}
                  <span class="badge badge-info">
                    <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#shield"></use></svg>
                    Anonimitas dilindungi (&lt; 2 penilai lain)
                  </span>
                {/if}
                {#if !a.lengkap}
                  <span class="badge">Dihitung dari komponen tersedia</span>
                {/if}
              </div>
            {/if}
          </article>
        {/each}
      </div>
      <div class="demo-formula-card">
        <h3>Bagaimana rumus 40 / 20 / 40 bekerja?</h3>
        <div class="demo-formula-cols">
          <div>
            <strong>40% Tugas Berbobot</strong>
            <p>Rata-rata tertimbang progres tiap tugas sesuai bobot (1–10) yang dipegang anggota sebagai PIC.</p>
          </div>
          <div>
            <strong>20% Ketepatan Waktu</strong>
            <p>Persentase tugas ber-deadline yang diselesaikan tepat waktu dibanding total tugas tepat + terlambat.</p>
          </div>
          <div>
            <strong>40% Penilaian Rekan</strong>
            <p>Skor rata-rata bintang 1–5 dari rekan satu tim. Tampil setelah minimal 2 penilai dan dilindungi anonimitasnya.</p>
          </div>
        </div>
      </div>
    </div>

    <div class="demo-panel" id="panelTugas" role="tabpanel" aria-labelledby="tabTugas" hidden={activePanel !== "panelTugas"}>
      <div class="demo-panel-head">
        <div>
          <h2>Proyek: Aplikasi Perpustakaan Kampus</h2>
          <p class="demo-sub">Geser slider progres atau ubah ketepatan waktu untuk langsung melihat perubahan skor kontribusi.</p>
        </div>
      </div>

      <form class="demo-add-form" id="formTambahTugas" novalidate onsubmit={tambahTugas}>
        <div class="demo-add-fields">
          <div class="field">
            <label class="field-label" for="demoJudulTugas">Tambah tugas simulasi</label>
            <input class="input" id="demoJudulTugas" name="judul" type="text" maxlength="100" placeholder="Misal: Uji integrasi peminjaman buku" bind:this={inputJudul} bind:value={judulBaru}>
          </div>
          <div class="field">
            <label class="field-label" for="demoPicTugas">Penanggung jawab (PIC)</label>
            <select class="input" id="demoPicTugas" name="pic_id" bind:value={picBaru}>
              {#each members as m (m.id)}
                <option value={String(m.id)}>{labelAnggota(m)}</option>
              {/each}
            </select>
          </div>
          <div class="field">
            <label class="field-label" for="demoBobotTugas">Bobot (1–10)</label>
            <input class="input" id="demoBobotTugas" name="bobot" type="number" min="1" max="10" bind:value={bobotBaru}>
          </div>
          <div class="demo-add-submit">
            <button type="submit" class="btn btn-primary btn-sm">Tambah tugas</button>
          </div>
        </div>
      </form>

      <div class="demo-task-list" id="demoTaskList">
        {#each tasks as task (task.id)}
          {@const st = statusDariPersen(task.persen)}
          <article class="demo-task-card">
            <div class="demo-task-top">
              <div>
                <h3 class="demo-task-title">{task.judul}</h3>
                <div class="demo-task-meta">
                  <span>PIC: {namaAnggota(task.pic_id)}</span>
                  <span>Bobot: {task.bobot}</span>
                  <span>Deadline: {formatTanggal(task.deadline)}</span>
                  <span>Bukti: {task.bukti}</span>
                </div>
              </div>
              <span class="badge {st.kelas}">{st.label}</span>
            </div>
            <div class="demo-task-controls">
              <div class="demo-slider-wrap">
                <input id="slider-task-{task.id}" class="demo-slider" type="range" min="0" max="100" step="5" bind:value={task.persen} aria-label="Progres {task.judul}">
                <span class="demo-slider-val">{task.persen}%</span>
              </div>
              <div class="demo-quick-btns">
                {#each [0, 50, 100] as preset (preset)}
                  <button type="button" class="btn btn-quiet btn-sm" onclick={() => setPersen(task, preset)}>{preset}%</button>
                {/each}
              </div>
              <button type="button" class="btn btn-sm {task.tepat_waktu ? 'btn-secondary' : 'btn-danger'}" aria-pressed={String(!task.tepat_waktu)} onclick={() => gantiWaktu(task)}>
                {task.tepat_waktu ? "Tepat waktu" : "Lewat deadline"}
              </button>
            </div>
          </article>
        {/each}
      </div>
    </div>

    <div class="demo-panel" id="panelNilai" role="tabpanel" aria-labelledby="tabNilai" hidden={activePanel !== "panelNilai"}>
      <div class="demo-panel-head">
        <div>
          <h2>Simulasi Penilaian Rekan Anonim</h2>
          <p class="demo-sub">
            {role === "dosen"
              ? "Di aplikasi asli hanya mahasiswa yang menilai rekan. Di mode demo ini kamu bisa memilih penilai untuk menguji perubahan skor & deteksi selisih."
              : `Memberi penilaian rekan sebagai ${namaAnggota(raterId)}. Perubahan langsung memengaruhi skor 40% penilaian rekan.`}
          </p>
        </div>
        <div class="demo-rater-picker" id="raterPickerWrap" hidden={role !== "dosen"}>
          <label class="field-label" for="demoRaterSelect">Simulasikan penilai:</label>
          <select class="input" id="demoRaterSelect" value={String(raterId)} onchange={(e) => (selectedRaterId = Number(e.currentTarget.value) || 1)}>
            {#each members as m (m.id)}
              <option value={String(m.id)}>{labelAnggota(m)}</option>
            {/each}
          </select>
        </div>
      </div>
      <div class="demo-rating-list" id="demoRatingList">
        {#each others as target (target.id)}
          {@const curScore = nilaiDari(target.id)}
          <div class="demo-rating-row">
            <div class="demo-person">
              <span class="avatar {avatarTone(target.nama)}" aria-hidden="true">{inisial(target.nama)}</span>
              <div class="demo-person-meta">
                <strong>{target.nama}</strong>
                <span>{curScore ? `Skor dari ${namaAnggota(raterId)}: ${curScore} / 5` : "Belum dinilai"}</span>
              </div>
            </div>
            <div class="demo-stars" role="group" aria-label="Nilai untuk {target.nama}">
              {#each [1, 2, 3, 4, 5] as s (s)}
                <button
                  type="button"
                  class="demo-star-btn{s <= curScore ? ' is-on' : ''}"
                  aria-label="Beri skor {s} dari 5 untuk {target.nama}"
                  aria-pressed={String(s === curScore)}
                  onclick={() => beriNilai(target, s)}
                >
                  <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#star"></use></svg>
                </button>
              {/each}
            </div>
          </div>
        {/each}
      </div>
      <div class="demo-tip-box" id="demoRatingTip">{TIP_PENILAIAN}</div>
    </div>

    <div class="demo-panel" id="panelIndividu" role="tabpanel" aria-labelledby="tabIndividu" hidden={activePanel !== "panelIndividu"}>
      <div class="demo-panel-head">
        <div>
          <h2>Ruang Tugas Individu Mahasiswa</h2>
          <p class="demo-sub">Centang sub-tugas, ubah status pengerjaan, atau uji ekspor jadwal ke kalender (.ics).</p>
        </div>
        <div class="demo-panel-actions">
          <button type="button" class="btn btn-secondary btn-sm" id="btnEksporIcs" onclick={unduhIcs}>Unduh contoh .ics</button>
        </div>
      </div>
      <div class="demo-ind-grid" id="demoIndList">
        {#each individualTasks as item (item.id)}
          {@const st = STATUS_INDIVIDU[item.status] || STATUS_INDIVIDU.belum_dikerjakan}
          <article class="demo-ind-card">
            <div class="demo-ind-head">
              <h3>{item.judul}</h3>
              <span class="badge {st.kelas}">{st.teks}</span>
            </div>
            <div class="demo-task-meta">
              <span>{item.mata_kuliah}</span>
              <span>Tenggat: {formatTanggal(item.deadline_tanggal)} {item.deadline_waktu}</span>
            </div>
            <ul class="demo-subtasks">
              {#each item.subtugas as sub (sub.id)}
                <li>
                  <label class="demo-subtask-lbl{sub.selesai ? ' is-done' : ''}">
                    <input type="checkbox" checked={sub.selesai} onchange={(e) => ubahSubtugas(item, sub, e.currentTarget.checked)}>
                    <span>{sub.teks}</span>
                  </label>
                </li>
              {/each}
            </ul>
            <select class="input" aria-label="Status {item.judul}" bind:value={item.status}>
              {#each OPSI_STATUS_INDIVIDU as [val, lbl] (val)}
                <option value={val}>{lbl}</option>
              {/each}
            </select>
          </article>
        {/each}
      </div>
    </div>
  </section>

  <section class="demo-cta">
    <div>
      <h2>Siap memakai KontribusiQ untuk kelompok atau kelasmu?</h2>
      <p>Daftar gratis dalam 30 detik untuk mulai mencatat progres berbukti, komentar tugas, dan laporan PDF/Excel asli.</p>
    </div>
    <div class="demo-cta-acts">
      <a class="btn btn-primary" href="/daftar">Buat akun gratis</a>
      <a class="btn btn-secondary" href="/">Kembali ke beranda</a>
    </div>
  </section>
</main>
