(async () => {
  const params = new URLSearchParams(location.search);
  const judul = (params.get("judul") || "Fitur belum tersedia").trim();
  const alasan = (params.get("alasan") || "Halaman ini belum tersedia dalam versi aplikasi saat ini.").trim();

  await Topbar.pasang({
    aktif: "",
    konteks: ["KontribusiQ", judul],
  });

  document.title = `${judul} — KontribusiQ`;
  document.getElementById("breadcrumb").textContent = judul;
  document.getElementById("judulPlaceholder").textContent = judul;
  document.getElementById("alasanPlaceholder").textContent = alasan;
})();
