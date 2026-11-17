// Menjalankan KontribusiQ secara lokal: `netlify dev`, atau `node server.js`
// dengan variabel database Netlify yang sudah diset.
const app = require("./app");

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`KontribusiQ jalan di http://localhost:${PORT}`);
});
