const fs = require("fs");
const path = require("path");
const config = require("./config");

function emptyCampaign() {
  return {
    importedAt: null,
    updatedAt: null,
    contacts: [],
    events: []
  };
}

function ensureDataDir() {
  fs.mkdirSync(path.dirname(config.dataPath), { recursive: true });
}

function loadCampaign() {
  ensureDataDir();
  if (!fs.existsSync(config.dataPath)) {
    return emptyCampaign();
  }

  return JSON.parse(fs.readFileSync(config.dataPath, "utf8"));
}

function saveCampaign(campaign) {
  ensureDataDir();
  campaign.updatedAt = new Date().toISOString();
  fs.writeFileSync(config.dataPath, JSON.stringify(campaign, null, 2));
  return campaign;
}

function addEvent(campaign, type, contactId, message, meta = {}) {
  campaign.events.unshift({
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    at: new Date().toISOString(),
    type,
    contactId,
    message,
    meta
  });
  campaign.events = campaign.events.slice(0, 250);
}

module.exports = {
  loadCampaign,
  saveCampaign,
  addEvent
};
