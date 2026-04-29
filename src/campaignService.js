const config = require("./config");
const { loadCampaign, saveCampaign, addEvent } = require("./storage");
const { sendEmail, findReplies } = require("./emailService");

function daysBetween(startIso, end = new Date()) {
  if (!startIso) return 0;
  return (end.getTime() - new Date(startIso).getTime()) / (24 * 60 * 60 * 1000);
}

function decorateContact(contact) {
  const followUpDue = contact.status === "sent"
    && !contact.repliedAt
    && !contact.followUpSentAt
    && daysBetween(contact.sentAt) >= config.followUpDays;

  return {
    ...contact,
    followUpDue
  };
}

function getDashboard() {
  const campaign = loadCampaign();
  const contacts = campaign.contacts.map(decorateContact);
  const stats = {
    total: contacts.length,
    drafts: contacts.filter((c) => c.status === "draft").length,
    sent: contacts.filter((c) => c.sentAt).length,
    replied: contacts.filter((c) => c.repliedAt).length,
    followUpDue: contacts.filter((c) => c.followUpDue).length,
    followUpsSent: contacts.filter((c) => c.followUpSentAt).length,
    failed: contacts.filter((c) => c.status === "failed").length
  };

  return {
    importedAt: campaign.importedAt,
    updatedAt: campaign.updatedAt,
    emailConfigured: Boolean(config.email.password),
    geminiConfigured: Boolean(config.gemini.apiKey),
    sender: config.email.address,
    followUpDays: config.followUpDays,
    autoSendEnabled: config.autoSendEnabled,
    stats,
    contacts,
    events: campaign.events
  };
}

async function sendInitial(contactId) {
  const campaign = loadCampaign();
  const contact = campaign.contacts.find((item) => item.id === contactId);
  if (!contact) throw new Error("Contact not found.");
  if (contact.sentAt) throw new Error("Initial email was already sent.");

  try {
    const info = await sendEmail(contact, "initial");
    contact.status = "sent";
    contact.sentAt = new Date().toISOString();
    contact.sentMessageId = info.messageId || "";
    contact.lastError = "";
    addEvent(campaign, "sent", contact.id, `Sent initial email to ${contact.company}.`, { messageId: info.messageId });
  } catch (error) {
    contact.status = "failed";
    contact.lastError = error.message;
    addEvent(campaign, "error", contact.id, `Failed sending initial email to ${contact.company}: ${error.message}`);
    throw error;
  } finally {
    saveCampaign(campaign);
  }

  return decorateContact(contact);
}

async function sendFollowUp(contactId) {
  const campaign = loadCampaign();
  const contact = campaign.contacts.find((item) => item.id === contactId);
  if (!contact) throw new Error("Contact not found.");
  const decorated = decorateContact(contact);
  if (!decorated.followUpDue) throw new Error("Follow-up is not due for this contact.");

  try {
    const info = await sendEmail(contact, "follow-up");
    contact.status = "followed-up";
    contact.followUpSentAt = new Date().toISOString();
    contact.followUpMessageId = info.messageId || "";
    contact.followUpSubject = info.generatedEmail?.subject || "";
    contact.followUpBody = info.generatedEmail?.body || "";
    contact.followUpModel = info.generatedEmail?.model || "";
    contact.lastError = "";
    addEvent(campaign, "follow-up", contact.id, `Sent follow-up email to ${contact.company}.`, { messageId: info.messageId });
  } catch (error) {
    contact.status = "failed";
    contact.lastError = error.message;
    addEvent(campaign, "error", contact.id, `Failed sending follow-up to ${contact.company}: ${error.message}`);
    throw error;
  } finally {
    saveCampaign(campaign);
  }

  return decorateContact(contact);
}

async function checkReplies() {
  const campaign = loadCampaign();
  const active = campaign.contacts.filter((contact) => contact.sentAt && !contact.repliedAt);
  const replies = await findReplies(active);

  for (const contact of campaign.contacts) {
    const reply = replies.get(contact.id);
    if (!reply) continue;
    contact.status = "replied";
    contact.repliedAt = reply.repliedAt;
    contact.replyFrom = reply.replyFrom;
    contact.replySubject = reply.replySubject;
    contact.lastError = "";
    addEvent(campaign, "reply", contact.id, `Detected reply from ${contact.company}.`, reply);
  }

  saveCampaign(campaign);
  return { detected: replies.size };
}

async function sendDueFollowUps() {
  const campaign = loadCampaign();
  const due = campaign.contacts.map(decorateContact).filter((contact) => contact.followUpDue).slice(0, config.maxSendsPerRun);
  const results = [];

  for (const contact of due) {
    try {
      const result = await sendFollowUp(contact.id);
      results.push({ id: contact.id, ok: true, contact: result });
    } catch (error) {
      results.push({ id: contact.id, ok: false, error: error.message });
    }
  }

  return results;
}

function updateContact(contactId, patch) {
  const campaign = loadCampaign();
  const contact = campaign.contacts.find((item) => item.id === contactId);
  if (!contact) throw new Error("Contact not found.");
  const allowed = ["selected", "status"];
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(patch, key)) {
      contact[key] = patch[key];
    }
  }
  addEvent(campaign, "update", contact.id, `Updated ${contact.company}.`);
  saveCampaign(campaign);
  return decorateContact(contact);
}

module.exports = {
  getDashboard,
  sendInitial,
  sendFollowUp,
  checkReplies,
  sendDueFollowUps,
  updateContact
};
