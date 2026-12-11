const nodemailer = require("nodemailer");
const { isValidEmail } = require("./security");

function stripHeaderControls(value) {
  return typeof value === "string" ? value.replace(/[\r\n\x00]+/g, "").trim() : "";
}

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
    const cleanTo = stripHeaderControls(to);
    if (!isValidEmail(cleanTo)) {
      throw new Error("Alamat email tujuan tidak valid.");
    }
    const cleanSubject = stripHeaderControls(subject);
    const rawCleanReplyTo = stripHeaderControls(replyTo);
    const cleanReplyTo = rawCleanReplyTo && !/[,;<>]/.test(rawCleanReplyTo) ? rawCleanReplyTo : "";
    const validAttachments = Array.isArray(attachments)
      ? attachments
          .filter((item) => item && typeof item.filename === "string" && item.content)
          .map((item) => ({
            ...item,
            filename: stripHeaderControls(item.filename) || "lampiran",
          }))
      : [];

    if (isSmtpConfigured(env)) {
      const user = stripHeaderControls(env.SMTP_USER);
      const host = stripHeaderControls(env.SMTP_HOST || "smtp.gmail.com") || "smtp.gmail.com";
      const rawPass = String(env.SMTP_PASS || "");
      const pass = host.toLowerCase().includes("gmail") ? rawPass.replace(/\s+/g, "") : rawPass.trim();
      const parsedPort = env.SMTP_PORT !== undefined && String(env.SMTP_PORT).trim() !== "" ? Number(env.SMTP_PORT) : 465;
      const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 465;
      const secure =
        env.SMTP_SECURE !== undefined && env.SMTP_SECURE !== ""
          ? String(env.SMTP_SECURE).toLowerCase() === "true"
          : port === 465;
      const from = stripHeaderControls(env.EMAIL_FROM || "") || `KontribusiQ <${user}>`;

      const transporter = createTransportImpl({
        host,
        port,
        secure,
        auth: { user, pass },
        connectionTimeout: timeoutMs,
        greetingTimeout: timeoutMs,
        socketTimeout: timeoutMs,
      });

      const mailOptions = { from, to: cleanTo, subject: cleanSubject, text, html };
      if (cleanReplyTo) mailOptions.replyTo = cleanReplyTo;
      if (validAttachments.length) {
        mailOptions.attachments = validAttachments.map((item) => ({
          filename: item.filename,
          content: item.content,
          ...(item.contentType ? { contentType: item.contentType } : {}),
        }));
      }

      try {
        await transporter.sendMail(mailOptions);
      } finally {
        if (transporter && typeof transporter.close === "function") {
          try {
            transporter.close();
          } catch {}
        }
      }
      return { sent: true, provider: "smtp" };
    }

    if (isHttpApiConfigured(env)) {
      const apiUrl = String(env.EMAIL_API_URL).trim();
      const apiKey = String(env.EMAIL_API_KEY).trim();
      const from = stripHeaderControls(env.EMAIL_FROM || "") || "KontribusiQ <noreply@kontribusiq.local>";

      const signal =
        typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
          ? AbortSignal.timeout(timeoutMs)
          : undefined;

      const payload = { from, to: cleanTo, subject: cleanSubject, text, html };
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
