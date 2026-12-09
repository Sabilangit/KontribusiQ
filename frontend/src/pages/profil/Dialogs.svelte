<dialog class="dialog crop-dialog" id="dlgCropAvatar" aria-labelledby="judulCropAvatar" aria-modal="true">
    <div class="dialog-head">
      <h2 id="judulCropAvatar">Sesuaikan foto profil</h2>
      <button class="icon-btn" id="tutupCropAvatar" type="button" aria-label="Tutup">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#x"/></svg>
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
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#x"/></svg>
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
