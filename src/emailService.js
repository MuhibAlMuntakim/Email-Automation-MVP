const nodemailer = require("nodemailer");
const { ImapFlow } = require("imapflow");
const { simpleParser } = require("mailparser");
const config = require("./config");
const { generateFollowUp } = require("./geminiService");

function assertEmailConfigured() {
  if (!config.email.password) {
    const error = new Error("EMAIL_PASSWORD is missing. Add the Hostinger mailbox password to .env.");
    error.code = "EMAIL_NOT_CONFIGURED";
    throw error;
  }
}

function createTransport() {
  assertEmailConfigured();
  return nodemailer.createTransport({
    host: config.email.smtpHost,
    port: config.email.smtpPort,
    secure: config.email.smtpPort === 465,
    auth: {
      user: config.email.address,
      pass: config.email.password
    }
  });
}

function buildFallbackFollowUp(contact) {
  const firstName = contact.contactPerson.split(" ")[0] || contact.contactPerson;
  return {
    subject: `Re: ${contact.subject}`,
    body: `Dear ${firstName},\n\nI wanted to follow up on my previous email regarding a potential partnership between 24baba and ${contact.company}.\n\nWe believe there may be a strong opportunity to connect your fleet with our growing Middle Eastern customer base looking for international car rentals, particularly across Europe.\n\nWould you be open to a short call next week to explore whether this could be a fit?\n\nBest regards,\nAli Ahmad\nCEO, 24baba`
  };
}

async function sendEmail(contact, kind = "initial") {
  const transport = createTransport();
  const followUp = kind === "follow-up" ? await generateFollowUp(contact) : null;
  const info = await transport.sendMail({
    from: `"${config.email.senderName}" <${config.email.address}>`,
    to: contact.emails[0],
    cc: contact.emails.slice(1),
    subject: followUp ? followUp.subject : contact.subject,
    text: followUp ? followUp.body : contact.body,
    replyTo: config.email.address
  });

  if (followUp) {
    info.generatedEmail = followUp;
  }

  return info;
}

async function connectImap() {
  assertEmailConfigured();
  const client = new ImapFlow({
    host: config.email.imapHost,
    port: config.email.imapPort,
    secure: true,
    auth: {
      user: config.email.address,
      pass: config.email.password
    },
    logger: false
  });
  await client.connect();
  return client;
}

function includesAnyEmail(parsed, emails) {
  const haystack = [
    parsed.from?.text,
    parsed.to?.text,
    parsed.cc?.text,
    parsed.replyTo?.text,
    parsed.text,
    parsed.html
  ].filter(Boolean).join(" ").toLowerCase();

  return emails.some((email) => haystack.includes(email.toLowerCase()));
}

async function findReplies(contacts) {
  const client = await connectImap();
  const replies = new Map();
  try {
    const lock = await client.getMailboxLock("INBOX");
    try {
      const since = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000);
      for await (const msg of client.fetch({ since }, { envelope: true, source: true })) {
        const parsed = await simpleParser(msg.source);
        for (const contact of contacts) {
          if (contact.repliedAt || !contact.sentAt) continue;
          if (includesAnyEmail(parsed, contact.emails)) {
            replies.set(contact.id, {
              repliedAt: parsed.date ? parsed.date.toISOString() : new Date().toISOString(),
              replyFrom: parsed.from?.text || "",
              replySubject: parsed.subject || msg.envelope?.subject || ""
            });
          }
        }
      }
    } finally {
      lock.release();
    }
  } finally {
    await client.logout();
  }
  return replies;
}

module.exports = {
  sendEmail,
  findReplies,
  buildFallbackFollowUp,
  assertEmailConfigured
};
