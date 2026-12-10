const assert = require("node:assert/strict");
const { Writable } = require("node:stream");
const test = require("node:test");
const { createCloudinaryStorage } = require("../lib/cloudinary-storage");

test("Cloudinary SDK builds a signed authenticated download endpoint", () => {
  const cloudinary = require("cloudinary").v2;
  cloudinary.config({
    cloud_name: "test-cloud",
    api_key: "test-key",
    api_secret: "test-secret",
    secure: true,
  });
  const url = new URL(
    cloudinary.utils.private_download_url("progress/test-id", "png", {
      resource_type: "image",
      type: "authenticated",
      expires_at: 1900000000,
    })
  );

  assert.equal(url.host, "api.cloudinary.com");
  assert.match(url.pathname, /\/image\/download$/);
  assert.equal(url.searchParams.get("type"), "authenticated");
  assert.equal(url.searchParams.get("expires_at"), "1900000000");
  assert.ok(url.searchParams.get("signature"));
});

test("uploads screenshot bytes as an authenticated Cloudinary image", async () => {
  const uploaded = [];
  let uploadOptions;
  const storage = createCloudinaryStorage({
    getClient: () => ({
      uploader: {
        upload_stream(options, callback) {
          uploadOptions = options;
          return new Writable({
            write(chunk, encoding, done) {
              uploaded.push(chunk);
              done();
            },
            final(done) {
              callback(null, { public_id: options.public_id, format: options.format });
              done();
            },
          });
        },
      },
    }),
  });
  const bytes = Buffer.from("mock screenshot");

  const asset = await storage.upload(bytes, { publicId: "progress/test-id", format: "png" });

  assert.deepEqual(Buffer.concat(uploaded), bytes);
  assert.equal(uploadOptions.resource_type, "image");
  assert.equal(uploadOptions.type, "authenticated");
  assert.equal(asset.publicId, "progress/test-id");
  assert.equal(asset.format, "png");
});

test("downloads through a short-lived private URL with AbortSignal timeout without exposing URL", async () => {
  let signedUrl;
  let signingOptions;
  let passedSignal;
  const storage = createCloudinaryStorage({
    getClient: () => ({
      utils: {
        private_download_url(publicId, format, options) {
          assert.equal(publicId, "progress/private-id");
          assert.equal(format, "webp");
          signingOptions = options;
          signedUrl = "https://private-delivery.example/signed";
          return signedUrl;
        },
      },
    }),
    fetchImpl: async (url, init) => {
      assert.equal(url, signedUrl);
      passedSignal = init && init.signal;
      return new Response(Buffer.from("private screenshot"), { status: 200 });
    },
  });

  const file = await storage.download("progress/private-id", "webp");
  const chunks = [];
  for await (const chunk of file.stream) chunks.push(chunk);

  assert.ok(passedSignal instanceof AbortSignal, "fetchImpl must receive AbortSignal timeout");
  assert.ok(signingOptions.expires_at > Math.floor(Date.now() / 1000));
  assert.equal(signingOptions.type, "authenticated");
  assert.equal(Buffer.concat(chunks).toString(), "private screenshot");
  assert.equal(Object.values(file).includes(signedUrl), false);
});

test("reports a missing authenticated image without returning a URL", async () => {
  const storage = createCloudinaryStorage({
    getClient: () => ({ utils: { private_download_url: () => "https://private-delivery.example/signed" } }),
    fetchImpl: async () => new Response(null, { status: 404 }),
  });

  assert.equal(await storage.download("progress/missing", "png"), null);
});
