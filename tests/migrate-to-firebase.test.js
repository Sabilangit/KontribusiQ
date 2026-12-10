process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "test-project";

const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { documentId, uploadProgressFiles, writeRows } = require("../scripts/migrate-to-firebase");

test("migrates each legacy screenshot once and stores its Cloudinary ID and format", async () => {
  const image = Buffer.from("legacy image bytes");
  const rows = [
    { id: 10, bukti_file: "old-shot.png" },
    { id: 11, bukti_file: "old-shot.png" },
  ];
  const uploads = [];
  await uploadProgressFiles(rows, {
    fsImpl: {
      existsSync: (file) => file === path.join(__dirname, "..", "data", "uploads", "old-shot.png"),
      readFileSync: () => image,
    },
    upload: async (buffer, options) => {
      uploads.push({ buffer, options });
      return { publicId: options.publicId, format: options.format };
    },
  });

  assert.equal(uploads.length, 1);
  assert.equal(uploads[0].options.format, "png");
  assert.equal(uploads[0].options.overwrite, true);
  assert.match(rows[0].bukti_file, /^progress\/legacy_[a-f0-9]{64}$/);
  assert.equal(rows[1].bukti_file, rows[0].bukti_file);
  assert.equal(rows[0].bukti_format, "png");
  assert.equal(documentId("progress_logs", rows[0]), "10");
  assert.equal(documentId("progress_logs", rows[1]), "11");

  const saved = [];
  const database = {
    collection: (name) => ({
      doc: (id) => ({ collection: name, id }),
    }),
    batch: () => ({
      set: (ref, value) => saved.push({ ref, value }),
      commit: async () => {},
    }),
  };
  await writeRows("progress_logs", rows, database);
  assert.deepEqual(saved.map(({ ref }) => ref.id), ["10", "11"]);
  assert.equal(saved[0].value.bukti_file, rows[0].bukti_file);
  assert.equal(saved[0].value.id, 10);
});

test("fails migration when a legacy screenshot file is missing", async () => {
  await assert.rejects(
    uploadProgressFiles([{ bukti_file: "missing.jpg" }], {
      fsImpl: { existsSync: () => false },
      upload: async () => assert.fail("must not upload a missing file"),
    }),
    /File bukti lokal tidak ditemukan/
  );
});
