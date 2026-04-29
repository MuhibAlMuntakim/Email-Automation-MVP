const { importWorkbook } = require("../src/importer");

const campaign = importWorkbook();
console.log(`Imported ${campaign.contacts.length} contacts.`);
