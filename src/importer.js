const XLSX = require("xlsx");
const { v5: uuidv5 } = require("uuid");
const config = require("./config");
const { loadCampaign, saveCampaign, addEvent } = require("./storage");

const NAMESPACE = "59846e0a-c5f1-4f89-817a-c1f12c98ad4b";

function clean(value) {
  if (value === undefined || value === null) return "";
  return String(value).replace(/\s+/g, " ").trim();
}

function normalizeEmail(value) {
  const email = clean(value);
  if (!email || email === "-") return "";
  return email === "—" ? "" : email;
}

function formatEmailBody(value) {
  return String(value || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]{2,}/g, "\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/Best regards,\s*/i, "Best regards,\n")
    .replace(/Ali Ahmad\s+CEO/i, "Ali Ahmad\nCEO")
    .trim();
}

function contactFromRow(row) {
  const company = clean(row["Company Name"]);
  const contactPerson = clean(row["Contact Person"]);
  const primaryEmail = normalizeEmail(row["Email 1"]);
  const id = uuidv5(`${company}|${contactPerson}|${primaryEmail}`, NAMESPACE);
  const emails = [row["Email 1"], row["Email 2"], row["Email 3"]].map(normalizeEmail).filter(Boolean);

  return {
    id,
    company,
    code: clean(row.Code),
    rating: clean(row.Rating),
    reviews: clean(row.Reviews),
    corporateGroup: clean(row["Corporate Group"]),
    contactPerson,
    title: clean(row.Title),
    emails,
    confidence: clean(row.Confidence),
    source: clean(row.Source),
    subject: clean(row["Email Subject"]),
    body: formatEmailBody(row["Personalised Email Body"]),
    status: "draft",
    selected: true,
    sentAt: null,
    sentMessageId: null,
    followUpSentAt: null,
    followUpMessageId: null,
    repliedAt: null,
    replyFrom: "",
    replySubject: "",
    lastError: ""
  };
}

function importWorkbook() {
  const workbook = XLSX.readFile(config.workbookPath);
  const sheet = workbook.Sheets["Partnership Outreach"] || workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });
  const importedContacts = rows
    .map(contactFromRow)
    .filter((contact) => contact.company && contact.emails.length && contact.subject && contact.body);

  const existing = loadCampaign();
  const existingById = new Map(existing.contacts.map((contact) => [contact.id, contact]));
  const contacts = importedContacts.map((contact) => {
    const previous = existingById.get(contact.id);
    if (!previous) return contact;

    return {
      ...contact,
      status: previous.status || contact.status,
      selected: previous.selected ?? contact.selected,
      sentAt: previous.sentAt || null,
      sentMessageId: previous.sentMessageId || null,
      followUpSentAt: previous.followUpSentAt || null,
      followUpMessageId: previous.followUpMessageId || null,
      repliedAt: previous.repliedAt || null,
      replyFrom: previous.replyFrom || "",
      replySubject: previous.replySubject || "",
      lastError: previous.lastError || ""
    };
  });

  const campaign = {
    ...existing,
    importedAt: new Date().toISOString(),
    contacts
  };
  addEvent(campaign, "import", null, `Imported ${contacts.length} contacts from workbook.`);
  saveCampaign(campaign);
  return campaign;
}

module.exports = {
  importWorkbook
};
