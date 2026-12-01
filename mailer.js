function isEmailConfigured() {
  return Boolean(process.env.EMAIL_API_URL && process.env.EMAIL_API_KEY);
}

function createMailer({ fetchImpl = (...args) => fetch(...args), timeoutMs = 10000 } = {}) {
  async function sendEmail({ to, subject, text, html }) {
    const apiUrl = process.env.EMAIL_API_URL;
    const apiKey = process.env.EMAIL_API_KEY;
    const from = process.env.EMAIL_FROM || "KontribusiQ <noreply@kontribusiq.local>";

    if (!apiUrl || !apiKey) {
      return { sent: false, reason: "unconfigured" };
    }

    const signal =
      typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
        ? AbortSignal.timeout(timeoutMs)
        : undefined;

    const response = await fetchImpl(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ from, to, subject, text, html }),
      ...(signal ? { signal } : {}),
    });

    if (!response.ok) {
      throw new Error(`Layanan email gagal mengirim (${response.status}).`);
    }
    return { sent: true };
  }

  return { isEmailConfigured, sendEmail };
}

module.exports = { ...createMailer(), createMailer };
