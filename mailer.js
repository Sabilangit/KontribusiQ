const nodemailer = require("nodemailer");

function isSmtpConfigured(env = process.env) {
  return Boolean(String(env.SMTP_USER || "").trim() && String(env.SMTP_PASS || "").trim());
}

function isHttpApiConfigured(env = process.env) {
  return Boolean(String(env.EMAIL_API_URL || "").trim() && String(env.EMAIL_API_KEY || "").trim());
}

function isEmailConfigured(env = process.env) {
  return isSmtpConfigured(env) || isHttpApiConfigured(env);
}

function createMailer({
  fetchImpl = (...args) => fetch(...args),
  createTransportImpl = (...args) => nodemailer.createTransport(...args),
  timeoutMs = 10000,
  env = process.env,
} = {}) {
  async function sendEmail({ to, subject, text, html }) {
    if (isSmtpConfigured(env)) {
      const user = String(env.SMTP_USER).trim();
      const pass = String(env.SMTP_PASS).replace(/\s+/g, "");
      const host = String(env.SMTP_HOST || "smtp.gmail.com").trim();
      const port = Number(env.SMTP_PORT || 465);
      const secure =
        env.SMTP_SECURE !== undefined && env.SMTP_SECURE !== ""
          ? String(env.SMTP_SECURE).toLowerCase() === "true"
          : port === 465;
      const from = String(env.EMAIL_FROM || "").trim() || `KontribusiQ <${user}>`;

      const transporter = createTransportImpl({
        host,
        port,
        secure,
        auth: { user, pass },
        connectionTimeout: timeoutMs,
        greetingTimeout: timeoutMs,
        socketTimeout: timeoutMs,
      });

      await transporter.sendMail({ from, to, subject, text, html });
      return { sent: true, provider: "smtp" };
    }

    if (isHttpApiConfigured(env)) {
      const apiUrl = String(env.EMAIL_API_URL).trim();
      const apiKey = String(env.EMAIL_API_KEY).trim();
      const from = String(env.EMAIL_FROM || "").trim() || "KontribusiQ <noreply@kontribusiq.local>";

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
      return { sent: true, provider: "http" };
    }

    return { sent: false, reason: "unconfigured" };
  }

  return {
    isEmailConfigured: () => isEmailConfigured(env),
    sendEmail,
  };
}

module.exports = { ...createMailer(), createMailer };
