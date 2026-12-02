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
  async function sendEmail({ to, subject, text, html, replyTo, attachments }) {
    const cleanReplyTo = typeof replyTo === "string" ? replyTo.replace(/[\r\n]+/g, "").trim() : "";
    const validAttachments = Array.isArray(attachments)
      ? attachments.filter((item) => item && typeof item.filename === "string" && item.content)
      : [];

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

      const mailOptions = { from, to, subject, text, html };
      if (cleanReplyTo) mailOptions.replyTo = cleanReplyTo;
      if (validAttachments.length) {
        mailOptions.attachments = validAttachments.map((item) => ({
          filename: item.filename,
          content: item.content,
          ...(item.contentType ? { contentType: item.contentType } : {}),
        }));
      }

      await transporter.sendMail(mailOptions);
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

      const payload = { from, to, subject, text, html };
      if (cleanReplyTo) payload.reply_to = cleanReplyTo;
      if (validAttachments.length) {
        payload.attachments = validAttachments.map((item) => ({
          filename: item.filename,
          content: Buffer.isBuffer(item.content) ? item.content.toString("base64") : String(item.content),
          ...(item.contentType ? { content_type: item.contentType } : {}),
        }));
      }

      const response = await fetchImpl(apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(payload),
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
