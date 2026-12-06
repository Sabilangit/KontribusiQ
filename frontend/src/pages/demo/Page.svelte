<a class="skip-link" href="#konten">Lewati ke konten utama</a>

  <header class="demo-bar">
    <div class="demo-bar-in">
      <div class="demo-bar-left">
        <a class="demo-brand" href="/" aria-label="KontribusiQ, kembali ke beranda">
          <span class="demo-mark" aria-hidden="true">Q</span>
          <span class="demo-word">Kontribusi<b>Q</b></span>
        </a>
        <span class="badge badge-info demo-pill-tag">Mode Demo · Data Simulasi</span>
      </div>
      <div class="demo-bar-actions">
        <button class="btn btn-quiet btn-sm" id="btnDemoTema" type="button" aria-label="Ganti tema tampilan"></button>
        <button class="btn btn-secondary btn-sm" id="btnResetDemo" type="button">Reset simulasi</button>
        <a class="btn btn-quiet btn-sm" href="/masuk.html">Masuk</a>
        <a class="btn btn-primary btn-sm" href="/daftar.html">Buat akun</a>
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
            <button type="button" class="demo-role-btn" role="tab" aria-selected="true" data-role="dosen">Dosen Pengampu</button>
            <button type="button" class="demo-role-btn" role="tab" aria-selected="false" data-role="ketua">Ketua Kelompok</button>
            <button type="button" class="demo-role-btn" role="tab" aria-selected="false" data-role="anggota">Anggota</button>
          </div>
        </div>
      </div>
      <div class="demo-role-note" id="demoRoleHint" role="status" aria-live="polite"></div>
    </section>

    <section class="demo-kpi-grid" aria-label="Ringkasan proyek simulasi" id="demoKpi"></section>

    <section class="demo-workspace">
      <div class="demo-tabs" role="tablist" aria-label="Bagian ruang kerja demo" id="demoTabs">
        <button type="button" class="demo-tab" role="tab" id="tabSkor" aria-controls="panelSkor" aria-selected="true" data-panel="panelSkor">Skor Kontribusi 40/20/40</button>
        <button type="button" class="demo-tab" role="tab" id="tabTugas" aria-controls="panelTugas" aria-selected="false" data-panel="panelTugas">Proyek &amp; Tugas Berbobot</button>
        <button type="button" class="demo-tab" role="tab" id="tabNilai" aria-controls="panelNilai" aria-selected="false" data-panel="panelNilai">Penilaian Rekan Anonim</button>
        <button type="button" class="demo-tab" role="tab" id="tabIndividu" aria-controls="panelIndividu" aria-selected="false" data-panel="panelIndividu">Tugas Individu &amp; .ics</button>
      </div>

      <div class="demo-panel" id="panelSkor" role="tabpanel" aria-labelledby="tabSkor">
        <div class="demo-panel-head">
          <div>
            <h2>Rekomendasi Skor Kontribusi (40 / 20 / 40)</h2>
            <p class="demo-sub" id="skorCatatan"></p>
          </div>
          <div class="demo-panel-actions">
            <button type="button" class="btn btn-secondary btn-sm" id="btnUnduhCsv">Unduh rekap CSV</button>
          </div>
        </div>
        <div class="demo-score-grid" id="demoScoreList" aria-live="polite"></div>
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

      <div class="demo-panel" id="panelTugas" role="tabpanel" aria-labelledby="tabTugas" hidden>
        <div class="demo-panel-head">
          <div>
            <h2>Proyek: Aplikasi Perpustakaan Kampus</h2>
            <p class="demo-sub">Geser slider progres atau ubah ketepatan waktu untuk langsung melihat perubahan skor kontribusi.</p>
          </div>
        </div>

        <form class="demo-add-form" id="formTambahTugas" novalidate>
          <div class="demo-add-fields">
            <div class="field">
              <label class="field-label" for="demoJudulTugas">Tambah tugas simulasi</label>
              <input class="input" id="demoJudulTugas" name="judul" type="text" maxlength="100" placeholder="Misal: Uji integrasi peminjaman buku">
            </div>
            <div class="field">
              <label class="field-label" for="demoPicTugas">Penanggung jawab (PIC)</label>
              <select class="input" id="demoPicTugas" name="pic_id"></select>
            </div>
            <div class="field">
              <label class="field-label" for="demoBobotTugas">Bobot (1–10)</label>
              <input class="input" id="demoBobotTugas" name="bobot" type="number" min="1" max="10" value="6">
            </div>
            <div class="demo-add-submit">
              <button type="submit" class="btn btn-primary btn-sm">Tambah tugas</button>
            </div>
          </div>
        </form>

        <div class="demo-task-list" id="demoTaskList"></div>
      </div>

      <div class="demo-panel" id="panelNilai" role="tabpanel" aria-labelledby="tabNilai" hidden>
        <div class="demo-panel-head">
          <div>
            <h2>Simulasi Penilaian Rekan Anonim</h2>
            <p class="demo-sub" id="nilaiSub"></p>
          </div>
          <div class="demo-rater-picker" id="raterPickerWrap">
            <label class="field-label" for="demoRaterSelect">Simulasikan penilai:</label>
            <select class="input" id="demoRaterSelect"></select>
          </div>
        </div>
        <div class="demo-rating-list" id="demoRatingList"></div>
        <div class="demo-tip-box" id="demoRatingTip"></div>
      </div>

      <div class="demo-panel" id="panelIndividu" role="tabpanel" aria-labelledby="tabIndividu" hidden>
        <div class="demo-panel-head">
          <div>
            <h2>Ruang Tugas Individu Mahasiswa</h2>
            <p class="demo-sub">Centang sub-tugas, ubah status pengerjaan, atau uji ekspor jadwal ke kalender (.ics).</p>
          </div>
          <div class="demo-panel-actions">
            <button type="button" class="btn btn-secondary btn-sm" id="btnEksporIcs">Unduh contoh .ics</button>
          </div>
        </div>
        <div class="demo-ind-grid" id="demoIndList"></div>
      </div>
    </section>

    <section class="demo-cta">
      <div>
        <h2>Siap memakai KontribusiQ untuk kelompok atau kelasmu?</h2>
        <p>Daftar gratis dalam 30 detik untuk mulai mencatat progres berbukti, komentar tugas, dan laporan PDF/Excel asli.</p>
      </div>
      <div class="demo-cta-acts">
        <a class="btn btn-primary" href="/daftar.html">Buat akun gratis</a>
        <a class="btn btn-secondary" href="/">Kembali ke beranda</a>
      </div>
    </section>
  </main>
