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
  function upload(buffer, { publicId, format, overwrite = false }) {
    const cloudinary = getClient();
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          resource_type: "image",
          type: "authenticated",
          public_id: publicId,
          format,
          overwrite,
          unique_filename: false,
        },
        (error, result) => {
          if (error) return reject(error);
          if (!result || !result.public_id) return reject(new Error("Cloudinary tidak mengembalikan ID gambar."));
          resolve({ publicId: result.public_id, format: result.format || format });
        }
      );
      Readable.from([buffer]).pipe(stream);
    });
  }

  async function download(publicId, format) {
    const cloudinary = getClient();
    const url = cloudinary.utils.private_download_url(publicId, format, {
      resource_type: "image",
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

  async function destroy(publicId) {
    const result = await getClient().uploader.destroy(publicId, {
      resource_type: "image",
      type: "authenticated",
      invalidate: true,
    });
    if (result.result !== "ok" && result.result !== "not found") {
      throw new Error("Cloudinary screenshot cleanup failed.");
    }
  }

  return { upload, download, destroy };
}

module.exports = { ...createCloudinaryStorage(), createCloudinaryStorage };
