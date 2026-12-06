<script>
  import AppShell from "../../components/AppShell.svelte";
</script>

<AppShell>
    <nav class="crumbs" aria-label="Breadcrumb">
      <span>Akunku</span><span aria-hidden="true">/</span><span aria-current="page">Profil</span>
    </nav>
    <div class="head-row">
      <div>
        <h1 class="dash-title">Profil saya.</h1>
        <p class="dash-lead">Kelola identitas akademik, foto profil, keamanan, dan preferensi tampilanmu.</p>
      </div>
    </div>

    <section class="panel profile-card" aria-label="Ringkasan akun">
      <div class="profile-banner" aria-hidden="true"></div>
      <div class="profile-card-body">
        <div class="profile-top-row">
          <div class="profile-identity">
            <div class="profile-avatar-wrap">
              <span class="profile-avatar" id="profilAvatar" aria-hidden="true">?</span>
              <button class="profile-avatar-cam" id="btnKameraFoto" type="button" aria-label="Ganti foto profil" title="Ganti foto profil">
                <svg class="icon" aria-hidden="true"><use href="icons.svg#camera"/></svg>
              </button>
            </div>
            <div class="profile-heading">
              <div class="profile-name-row">
                <h2 id="profilNama">Memuat...</h2>
                <span class="badge badge-primary" id="profilPeran">Akun</span>
                <span class="badge" id="profilVerifBadge" hidden></span>
              </div>
              <p class="profile-email" id="profilEmail"></p>
              <p class="profile-academic" id="profilAkademik" hidden></p>
              <p class="profile-bio-text" id="profilBioTeks" hidden></p>
            </div>
          </div>
          <div class="profile-head-actions">
            <input id="inputAvatar" type="file" accept="image/png,image/jpeg,image/webp" hidden>
            <button class="btn btn-quiet btn-sm" id="btnVerifEmail" type="button" hidden>Verifikasi email</button>
            <button class="btn btn-secondary btn-sm" id="btnGantiFoto" type="button">Ganti foto</button>
            <button class="btn btn-quiet btn-danger btn-sm" id="btnHapusFoto" type="button" hidden>Hapus foto</button>
          </div>
        </div>
        <div class="profile-hero-alert" id="pesanFoto" role="alert"></div>
        <dl class="profile-stats" id="profilStats" aria-label="Ringkasan aktivitas akun" hidden></dl>
      </div>
    </section>

    <div class="profile-grid">
      <section class="panel" aria-labelledby="hProfil">
        <div class="panel-head">
          <div>
            <h2 id="hProfil">Informasi profil</h2>
            <p class="panel-sub">Data ini membantu teman kelompok dan dosen mengenalimu.</p>
          </div>
        </div>
        <div class="panel-body panel-form">
          <div id="pesanProfil" role="alert"></div>
          <form id="formProfil" novalidate>
            <div class="field">
              <label class="field-label" for="nama">Nama lengkap</label>
              <input class="input" id="nama" name="nama" type="text" maxlength="100" required>
            </div>
            <div class="field">
              <label class="field-label" for="email">Email</label>
              <div class="email-field-row">
                <input class="input" id="email" type="email" disabled>
                <button class="btn btn-secondary btn-sm" id="btnGantiEmail" type="button">Ganti email</button>
              </div>
              <p class="field-hint">Mengganti email memerlukan konfirmasi password dan perlu verifikasi ulang.</p>
            </div>
            <div class="field-row-2">
              <div class="field">
                <label class="field-label" for="nim" id="labelNim">NIM / NIDN <span class="opsional">(opsional)</span></label>
                <input class="input" id="nim" name="nim" type="text" maxlength="30" autocomplete="off" placeholder="Contoh: 2301010042">
              </div>
              <div class="field">
                <label class="field-label" for="prodi">Program studi <span class="opsional">(opsional)</span></label>
                <input class="input" id="prodi" name="prodi" type="text" maxlength="100" autocomplete="off" placeholder="Contoh: Teknik Informatika">
              </div>
            </div>
            <div class="field">
              <div class="field-label-row">
                <label class="field-label" for="bio">Bio singkat / keahlian <span class="opsional">(opsional)</span></label>
                <span class="char-count" id="bioCount">0/240</span>
              </div>
              <textarea class="input" id="bio" name="bio" rows="3" maxlength="240" placeholder="Contoh: Fokus di Frontend, UI/UX, dan dokumentasi proyek."></textarea>
            </div>
            <button class="btn btn-primary" type="submit">Simpan profil</button>
          </form>
        </div>
      </section>

      <div class="profile-side">
        <section class="panel" id="password" aria-labelledby="hPassword">
          <div class="panel-head">
            <div>
              <h2 id="hPassword">Keamanan akun</h2>
              <p class="panel-sub">Mengubah password otomatis mengeluarkan sesi di perangkat lain.</p>
            </div>
          </div>
          <div class="panel-body panel-form">
            <div id="pesanPassword" role="alert"></div>
            <form id="formPassword" method="post" novalidate>
              <div class="field">
                <label class="field-label" for="passwordLama">Password lama</label>
                <input class="input" id="passwordLama" name="password_lama" type="password" autocomplete="current-password" required>
              </div>
              <div class="field">
                <label class="field-label" for="passwordBaru">Password baru</label>
                <input class="input" id="passwordBaru" name="password_baru" type="password" autocomplete="new-password" minlength="8" aria-describedby="hintPasswordBaru" required>
                <p class="field-hint" id="hintPasswordBaru">Minimal 8 karakter. Campur huruf besar, angka, atau simbol agar lebih kuat.</p>
                <div class="pw-meter" id="pwMeter" data-level="0" hidden>
                  <div class="pw-bars" aria-hidden="true">
                    <span class="pw-bar"></span>
                    <span class="pw-bar"></span>
                    <span class="pw-bar"></span>
                  </div>
                  <span class="pw-label" id="pwLabel"></span>
                </div>
              </div>
              <div class="field">
                <label class="field-label" for="konfirmasiPassword">Ulangi password baru</label>
                <input class="input" id="konfirmasiPassword" name="konfirmasi_password" type="password" autocomplete="new-password" required>
              </div>
              <button class="btn btn-secondary" type="submit">Ubah password</button>
            </form>
          </div>
        </section>

        <section class="panel" aria-labelledby="hTampilan">
          <div class="panel-head">
            <div>
              <h2 id="hTampilan">Tampilan & kenyamanan</h2>
              <p class="panel-sub">Sesuaikan nuansa warna ruang kerjamu.</p>
            </div>
          </div>
          <div class="panel-body panel-form">
            <div class="pref-group">
              <p class="pref-title">Nuansa tema</p>
              <div class="pref-theme-grid" id="prefTema" role="group" aria-label="Pilih nuansa tema"></div>
            </div>
            <div class="pref-group">
              <p class="pref-title">Warna aksen</p>
              <div class="pref-accent-grid" id="prefAksen" role="group" aria-label="Pilih warna aksen"></div>
            </div>
          </div>
        </section>

        <section class="panel" id="panelPengingatEmail" aria-labelledby="hPengingatEmail" hidden>
          <div class="panel-head">
            <div>
              <h2 id="hPengingatEmail">Pengingat email harian</h2>
              <p class="panel-sub">Ringkasan tenggat otomatis tiap pagi (07.00 WITA).</p>
            </div>
          </div>
          <div class="panel-body panel-form">
            <label class="toggle-row" for="toggleEmailHarian">
              <input id="toggleEmailHarian" type="checkbox">
              <span class="toggle-copy">
                <strong>Aktifkan ringkasan email harian</strong>
                <small id="hintEmailHarian">Hanya mengirim jika ada tugas proyek atau tugas individu yang mendesak/terlambat.</small>
              </span>
            </label>
          </div>
        </section>
      </div>
    </div>
  
  {#snippet dialogs()}
<dialog class="dialog crop-dialog" id="dlgCropAvatar" aria-labelledby="judulCropAvatar" aria-modal="true">
    <div class="dialog-head">
      <h2 id="judulCropAvatar">Sesuaikan foto profil</h2>
      <button class="icon-btn" id="tutupCropAvatar" type="button" aria-label="Tutup">
        <svg class="icon" aria-hidden="true"><use href="icons.svg#x"/></svg>
      </button>
    </div>
    <div class="dialog-body">
      <div id="pesanCrop" role="alert"></div>
      <div class="crop-stage-wrap">
        <div class="crop-stage" id="cropStage">
          <canvas id="cropCanvas" width="280" height="280" aria-label="Area pemotongan foto profil"></canvas>
          <div class="crop-ring" aria-hidden="true"></div>
        </div>
        <p class="crop-help">Geser foto untuk mengatur posisi, lalu atur zoom sesuai keinginan.</p>
      </div>
      <div class="crop-controls">
        <label class="field-label" for="cropZoom">Perbesar</label>
        <input class="crop-slider" id="cropZoom" type="range" min="1" max="3" step="0.02" value="1">
        <span class="crop-zoom-val tnum" id="cropZoomVal">1.0×</span>
        <button class="btn btn-quiet btn-sm" id="btnResetCrop" type="button">Reset</button>
      </div>
    </div>
    <div class="dialog-foot">
      <button class="btn btn-secondary" id="batalCropAvatar" type="button">Batal</button>
      <button class="btn btn-primary" id="simpanCropAvatar" type="button">Simpan foto</button>
    </div>
  </dialog>

  <dialog class="dialog email-dialog" id="dlgGantiEmail" aria-labelledby="judulGantiEmail" aria-modal="true">
    <div class="dialog-head">
      <h2 id="judulGantiEmail">Ganti alamat email</h2>
      <button class="icon-btn" id="tutupGantiEmail" type="button" aria-label="Tutup">
        <svg class="icon" aria-hidden="true"><use href="icons.svg#x"/></svg>
      </button>
    </div>
    <form id="formGantiEmail" novalidate>
      <div class="dialog-body">
        <div id="pesanGantiEmail" role="alert"></div>
        <p class="email-current-note">Email saat ini: <strong id="emailSaatIniTeks"></strong></p>
        <div class="field">
          <label class="field-label" for="emailBaru">Email baru</label>
          <input class="input" id="emailBaru" name="email_baru" type="email" maxlength="254" autocomplete="email" placeholder="nama@gmail.com" required>
        </div>
        <div class="field">
          <label class="field-label" for="passwordKonfirmEmail">Password saat ini</label>
          <input class="input" id="passwordKonfirmEmail" name="password" type="password" autocomplete="current-password" required>
          <p class="field-hint">Konfirmasi password diperlukan untuk menjaga keamanan akunmu.</p>
        </div>
        <label class="check-row" for="kirimVerifBaru">
          <input id="kirimVerifBaru" name="kirim_verifikasi" type="checkbox" checked>
          <span>Langsung kirim tautan verifikasi ke email baru</span>
        </label>
      </div>
      <div class="dialog-foot">
        <button class="btn btn-secondary" id="batalGantiEmail" type="button">Batal</button>
        <button class="btn btn-primary" type="submit">Simpan email baru</button>
      </div>
    </form>
  </dialog>
  {/snippet}
</AppShell>
