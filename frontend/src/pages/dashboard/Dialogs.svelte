<dialog class="dialog" id="dlgProyek" aria-labelledby="judulDlgProyek">
    <div class="dialog-head">
      <h2 id="judulDlgProyek">Proyek baru</h2>
      <button class="icon-btn" id="tutupProyek" type="button" aria-label="Tutup"><svg class="icon" aria-hidden="true"><use href="icons.svg#x"/></svg></button>
    </div>
    <form id="formProyek" novalidate>
      <div class="dialog-body">
        <div id="pesanProyek" role="alert"></div>
        <div class="field">
          <label class="field-label" for="proyekNama">Nama proyek</label>
          <input class="input" id="proyekNama" name="nama" type="text" maxlength="100" autocomplete="off" required autofocus>
        </div>
        <div class="field">
          <label class="field-label" for="proyekDeskripsi">Deskripsi <span class="opsional">(opsional)</span></label>
          <textarea class="input" id="proyekDeskripsi" name="deskripsi" rows="3"></textarea>
        </div>
        <div class="field">
          <label class="field-label" for="proyekDeadline">Deadline <span class="opsional">(opsional)</span></label>
          <input class="input" id="proyekDeadline" name="deadline" type="date">
        </div>
        <div class="field">
          <label class="field-label" for="proyekCourse">Mata kuliah <span class="opsional">(opsional)</span></label>
          <select class="input" id="proyekCourse" name="course_id">
            <option value="">Belum dipilih</option>
          </select>
        </div>
      </div>
      <div class="dialog-foot">
        <button class="btn btn-secondary" id="batalProyek" type="button">Batal</button>
        <button class="btn btn-primary" type="submit">Buat proyek</button>
      </div>
    </form>
  </dialog>
