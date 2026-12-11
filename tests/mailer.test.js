const test = require("node:test");
const assert = require("node:assert/strict");
const { createMailer } = require("../lib/mailer");

test("mailer returns unconfigured when neither SMTP nor HTTP email API is set", async () => {
  const mailer = createMailer({ env: {} });
  assert.equal(mailer.isEmailConfigured(), false);
  const res = await mailer.sendEmail({
    to: "user@kampus.ac.id",
    subject: "Tes",
    text: "Halo",
    html: "<p>Halo</p>",
  });
  assert.deepEqual(res, { sent: false, reason: "unconfigured" });
});

test("mailer sends via Gmail SMTP defaults and strips spaces from App Password", async () => {
  let transportOpts = null;
  let sentPayload = null;
  const mailer = createMailer({
    env: {
      SMTP_USER: "kontribusiq.app@gmail.com",
      SMTP_PASS: "abcd efgh ijkl mnop",
    },
    createTransportImpl(opts) {
      transportOpts = opts;
      return {
        async sendMail(payload) {
          sentPayload = payload;
        },
      };
    },
  });

  assert.equal(mailer.isEmailConfigured(), true);
  const res = await mailer.sendEmail({
    to: "mhs@kampus.ac.id",
    subject: "Reset Password",
    text: "Link reset",
    html: "<p>Link reset</p>",
  });

  assert.deepEqual(res, { sent: true, provider: "smtp" });
  assert.equal(transportOpts.host, "smtp.gmail.com");
  assert.equal(transportOpts.port, 465);
  assert.equal(transportOpts.secure, true);
  assert.deepEqual(transportOpts.auth, {
    user: "kontribusiq.app@gmail.com",
    pass: "abcdefghijklmnop",
  });
  assert.equal(sentPayload.from, "KontribusiQ <kontribusiq.app@gmail.com>");
  assert.equal(sentPayload.to, "mhs@kampus.ac.id");
});

test("mailer falls back to HTTP email API when EMAIL_API_URL and EMAIL_API_KEY are set", async () => {
  let calledUrl = null;
  let calledInit = null;
  const mailer = createMailer({
    env: {
      EMAIL_API_URL: "https://api.resend.com/emails",
      EMAIL_API_KEY: "re_test_123",
      EMAIL_FROM: "KontribusiQ <noreply@kontribusiq.id>",
    },
    async fetchImpl(url, init) {
      calledUrl = url;
      calledInit = init;
      return { ok: true, status: 200 };
    },
  });

  assert.equal(mailer.isEmailConfigured(), true);
  const res = await mailer.sendEmail({
    to: "dosen@kampus.ac.id",
    subject: "Verifikasi",
    text: "Halo",
    html: "<p>Halo</p>",
  });

  assert.deepEqual(res, { sent: true, provider: "http" });
  assert.equal(calledUrl, "https://api.resend.com/emails");
  assert.equal(calledInit.headers.Authorization, "Bearer re_test_123");
  const parsed = JSON.parse(calledInit.body);
  assert.equal(parsed.from, "KontribusiQ <noreply@kontribusiq.id>");
  assert.equal(parsed.to, "dosen@kampus.ac.id");
});

test("mailer forwards replyTo and attachments for SMTP and HTTP providers", async () => {
  const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  let smtpPayload = null;
  const smtpMailer = createMailer({
    env: { SMTP_USER: "kontribusiq@gmail.com", SMTP_PASS: "abcd efgh" },
    createTransportImpl() {
      return {
        async sendMail(payload) {
          smtpPayload = payload;
        },
      };
    },
  });

  await smtpMailer.sendEmail({
    to: "kontribusiq@gmail.com",
    subject: "[KontribusiQ][BUG] Tes",
    text: "Detail",
    html: "<p>Detail</p>",
    replyTo: "mhs@kampus.ac.id\r\nBcc:evil@x.com",
    attachments: [{ filename: "bug.png", content: pngBuf, contentType: "image/png" }],
  });

  assert.equal(smtpPayload.replyTo, "mhs@kampus.ac.idBcc:evil@x.com");
  assert.equal(smtpPayload.attachments.length, 1);
  assert.equal(smtpPayload.attachments[0].filename, "bug.png");
  assert.equal(smtpPayload.attachments[0].contentType, "image/png");
  assert.deepEqual(smtpPayload.attachments[0].content, pngBuf);

  let httpBody = null;
  const httpMailer = createMailer({
    env: { EMAIL_API_URL: "https://api.resend.com/emails", EMAIL_API_KEY: "re_123" },
    async fetchImpl(_url, init) {
      httpBody = JSON.parse(init.body);
      return { ok: true, status: 200 };
    },
  });

  await httpMailer.sendEmail({
    to: "kontribusiq@gmail.com",
    subject: "[KontribusiQ][SARAN] Ide",
    text: "Detail",
    html: "<p>Detail</p>",
    replyTo: "dosen@kampus.ac.id",
    attachments: [{ filename: "bug.png", content: pngBuf, contentType: "image/png" }],
  });

  assert.equal(httpBody.reply_to, "dosen@kampus.ac.id");
  assert.equal(httpBody.attachments.length, 1);
  assert.equal(httpBody.attachments[0].filename, "bug.png");
  assert.equal(httpBody.attachments[0].content, pngBuf.toString("base64"));
  assert.equal(httpBody.attachments[0].content_type, "image/png");
});
