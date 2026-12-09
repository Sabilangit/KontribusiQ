<dialog class="dialog" id="dlgAdminAlihKetua" aria-labelledby="judulAdminAlihKetua" aria-modal="true">
    <div class="dialog-head">
      <h2 id="judulAdminAlihKetua">Alihkan ketua proyek</h2>
      <button class="icon-btn" id="tutupAdminAlihKetua" type="button" aria-label="Tutup">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#x"/></svg>
      </button>
    </div>
    <form id="formAdminAlihKetua" novalidate>
      <div class="dialog-body">
        <div id="pesanAdminAlihKetua" role="alert"></div>
        <p id="infoAdminAlihKetua"></p>
        <div class="field">
          <label class="field-label" for="selectAdminKetuaBaru">Pilih ketua pengganti</label>
          <select class="input" id="selectAdminKetuaBaru" name="new_leader_id" required></select>
        </div>
      </div>
      <div class="dialog-foot">
        <button class="btn btn-secondary" id="batalAdminAlihKetua" type="button">Batal</button>
        <button class="btn btn-primary" id="simpanAdminAlihKetua" type="submit">Alihkan ketua</button>
      </div>
    </form>
  </dialog>
