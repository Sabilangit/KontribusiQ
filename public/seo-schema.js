/* Metadata terstruktur Schema.org (JSON-LD) untuk SEO tanpa inline script (patuh CSP ketat). */
(() => {
  const origin =
    typeof location !== "undefined" && /^https?:$/i.test(location.protocol) && location.hostname !== "localhost"
      ? location.origin
      : "https://kontribusi-q.vercel.app";

  const faqNodes = [...document.querySelectorAll(".fq details")];
  const faqEntities = faqNodes
    .map((node) => {
      const q = node.querySelector("summary")?.textContent?.trim();
      const a = node.querySelector("p")?.textContent?.trim();
      if (!q || !a) return null;
      return {
        "@type": "Question",
        name: q,
        acceptedAnswer: {
          "@type": "Answer",
          text: a,
        },
      };
    })
    .filter(Boolean);

  const graph = [
    {
      "@type": "SoftwareApplication",
      name: "KontribusiQ",
      url: `${origin}/`,
      image: `${origin}/og-image.png`,
      applicationCategory: "EducationalApplication",
      operatingSystem: "Web, PWA (Android, iOS, Desktop)",
      inLanguage: "id-ID",
      description:
        "Ruang kerja akademik yang menyatukan proyek kelompok berbobot, rekomendasi skor kontribusi 40/20/40, laporan PDF/Excel, serta pengelola tugas individu mahasiswa.",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "IDR",
      },
      featureList: [
        "Pembagian tugas kelompok berbobot (1-10) dan penanggung jawab (PIC)",
        "Catatan progres dengan bukti tautan atau screenshot privat",
        "Rekomendasi skor kontribusi transparan 40% tugas, 20% ketepatan waktu, 40% penilaian rekan anonim",
        "Ekspor laporan kontribusi ke PDF dan Excel",
        "Pengelola Tugas Individu dengan Kanban, sub-tugas, jadwal berulang, dan ekspor kalender .ics",
        "Mode Demo interaktif tanpa perlu mendaftar akun",
      ],
    },
    {
      "@type": "WebSite",
      name: "KontribusiQ",
      url: `${origin}/`,
      inLanguage: "id-ID",
    },
  ];

  if (faqEntities.length) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: faqEntities,
    });
  }

  const ld = document.createElement("script");
  ld.type = "application/ld+json";
  ld.textContent = JSON.stringify({ "@context": "https://schema.org", "@graph": graph });
  document.head.append(ld);
})();
