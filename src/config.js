const path = require("path");
require("dotenv").config();

const rootDir = path.resolve(__dirname, "..");

function numberFromEnv(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) ? value : fallback;
}

function secretFromEnv(name) {
  const value = process.env[name] || "";
  const normalized = value.trim().toLowerCase();
  if (!normalized || normalized.includes("hostinger mailbox password") || normalized.includes("paste_")) {
    return "";
  }
  return value.trim();
}

const config = {
  rootDir,
  port: numberFromEnv("APP_PORT", 3000),
  workbookPath: path.resolve(rootDir, process.env.WORKBOOK_PATH || "24baba car rental outreach.xlsx"),
  dataPath: path.resolve(rootDir, "data", "campaign.json"),
  email: {
    address: process.env.EMAIL_ADDRESS || "Ali@24baba.com",
    password: secretFromEnv("EMAIL_PASSWORD"),
    smtpHost: process.env.SMTP_HOST || "smtp.hostinger.com",
    smtpPort: numberFromEnv("SMTP_PORT", 465),
    imapHost: process.env.IMAP_HOST || "imap.hostinger.com",
    imapPort: numberFromEnv("IMAP_PORT", 993),
    senderName: process.env.SENDER_NAME || "Ali Ahmad"
  },
  gemini: {
    apiKey: secretFromEnv("GEMINI_API_KEY"),
    model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
    fallbackModels: (process.env.GEMINI_FALLBACK_MODELS || "gemini-2.0-flash,gemini-flash-latest")
      .split(",")
      .map((model) => model.trim())
      .filter(Boolean)
  },
  followUpDays: numberFromEnv("FOLLOW_UP_DAYS", 3),
  maxSendsPerRun: numberFromEnv("MAX_SENDS_PER_RUN", 20),
  autoSendEnabled: String(process.env.AUTO_SEND_ENABLED || "false").toLowerCase() === "true"
};

module.exports = config;
