const { Readable } = require("stream");

function configuredCloudinary() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, dan CLOUDINARY_API_SECRET wajib diatur.");
  }

  const cloudinary = require("cloudinary").v2;
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
  return cloudinary;
}

function createCloudinaryStorage({
  getClient = configuredCloudinary,
  fetchImpl = (...args) => fetch(...args),
  timeoutMs = 15000,
} = {}) {
  function upload(buffer, { publicId, format, overwrite = false, resourceType = "image" }) {
    const cloudinary = getClient();
    const resType = resourceType === "raw" ? "raw" : "image";
    const opts = {
      resource_type: resType,
      type: "authenticated",
      public_id: publicId,
      overwrite,
      unique_filename: false,
    };
    if (resType === "image" && format) {
      opts.format = format;
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (fn, val) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        fn(val);
      };
      const stream = cloudinary.uploader.upload_stream(
        opts,
        (error, result) => {
          if (error) return finish(reject, error);
          if (!result || !result.public_id) return finish(reject, new Error("Cloudinary tidak mengembalikan ID berkas."));
          finish(resolve, {
            publicId: result.public_id,
            format: result.format || format,
            resourceType: result.resource_type || resType,
          });
        }
      );
      const timer = setTimeout(() => {
        if (stream && typeof stream.destroy === "function") stream.destroy();
        finish(reject, new Error("Unggah berkas ke Cloudinary melewati batas waktu."));
      }, timeoutMs);
      if (typeof timer.unref === "function") timer.unref();
      if (stream && typeof stream.on === "function") {
        stream.on("error", (err) => finish(reject, err));
      }
      Readable.from([buffer]).pipe(stream);
    });
  }

  async function download(publicId, format, { resourceType = "image" } = {}) {
    const cloudinary = getClient();
    const resType = resourceType === "raw" ? "raw" : "image";
    const url = cloudinary.utils.private_download_url(publicId, resType === "raw" ? "" : format, {
      resource_type: resType,
      type: "authenticated",
      expires_at: Math.floor(Date.now() / 1000) + 60,
    });
    let response;
    try {
      const signal =
        typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
          ? AbortSignal.timeout(timeoutMs)
          : undefined;
      response = await fetchImpl(url, signal ? { signal } : undefined);
    } catch {
      throw new Error("Cloudinary screenshot delivery failed.");
    }
    if (response.status === 404) return null;
    if (!response.ok || !response.body) {
      throw new Error(`Cloudinary screenshot delivery failed (${response.status}).`);
    }
    return { stream: Readable.fromWeb(response.body) };
  }

  async function destroy(publicId, { resourceType = "image" } = {}) {
    const resType = resourceType === "raw" ? "raw" : "image";
    const result = await getClient().uploader.destroy(publicId, {
      resource_type: resType,
      type: "authenticated",
      invalidate: true,
    });
    if (!result || (result.result !== "ok" && result.result !== "not found")) {
      throw new Error("Cloudinary screenshot cleanup failed.");
    }
  }

  return { upload, download, destroy };
}

module.exports = { ...createCloudinaryStorage(), createCloudinaryStorage };
