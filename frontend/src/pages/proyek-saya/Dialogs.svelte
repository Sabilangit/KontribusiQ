<dialog class="dialog invite-join-dialog" id="dlgGabungKode" aria-labelledby="judulGabungKode" aria-modal="true">
    <div class="dialog-head">
      <h2 id="judulGabungKode">Gabung proyek via kode</h2>
      <button class="icon-btn" id="tutupGabungKode" type="button" aria-label="Tutup">
        <svg class="icon" aria-hidden="true"><use href="icons.svg#x"/></svg>
      </button>
    </div>
    <form id="formGabungKode" novalidate>
      <div class="dialog-body">
        <div id="pesanGabungKode" role="alert"></div>
        <div class="field">
          <label class="field-label" for="inputKodeGabung">Kode undangan (6 karakter)</label>
          <input class="input invite-code-input" id="inputKodeGabung" name="kode" type="text" maxlength="10" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Contoh: K7M9P2" required>
          <p class="field-hint">Minta kode undangan dari ketua kelompok pada tab Anggota di halaman proyek.</p>
        </div>
      </div>
      <div class="dialog-foot">
        <button class="btn btn-secondary" id="batalGabungKode" type="button">Batal</button>
        <button class="btn btn-primary" type="submit">Gabung proyek</button>
      </div>
    </form>
  </dialog>
