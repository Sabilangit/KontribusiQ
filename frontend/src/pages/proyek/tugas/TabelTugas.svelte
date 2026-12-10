<script>
  import BarisTugas from "./BarisTugas.svelte";

  let { tugas } = $props();
</script>

<div class="panel table-panel table-panel-tugas">
  <table class="table tugas-table">
    <thead>
      <tr>
        <th scope="col">Tugas</th>
        <th scope="col">PIC</th>
        <th scope="col">Bobot</th>
        <th scope="col">Deadline</th>
        <th scope="col" class="col-progres">Progres</th>
        <th scope="col">Status</th>
        <th scope="col" aria-label="Aksi"></th>
      </tr>
    </thead>
    <tbody>
      {#each tugas as t (t.id)}
        <BarisTugas {t} />
      {/each}
    </tbody>
  </table>
</div>
