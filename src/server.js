const express = require("express");
const path = require("path");
const config = require("./config");
const { importWorkbook } = require("./importer");
const {
  getDashboard,
  sendInitial,
  sendFollowUp,
  checkReplies,
  sendDueFollowUps,
  updateContact
} = require("./campaignService");

const app = express();

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(config.rootDir, "public")));

function asyncRoute(handler) {
  return async (req, res, next) => {
    try {
      await handler(req, res, next);
    } catch (error) {
      next(error);
    }
  };
}

app.get("/api/dashboard", (req, res) => {
  res.json(getDashboard());
});

app.post("/api/import", (req, res) => {
  const campaign = importWorkbook();
  res.json({ ok: true, count: campaign.contacts.length });
});

app.patch("/api/contacts/:id", (req, res) => {
  res.json(updateContact(req.params.id, req.body || {}));
});

app.post("/api/contacts/:id/send", asyncRoute(async (req, res) => {
  res.json(await sendInitial(req.params.id));
}));

app.post("/api/contacts/:id/follow-up", asyncRoute(async (req, res) => {
  res.json(await sendFollowUp(req.params.id));
}));

app.post("/api/check-replies", asyncRoute(async (req, res) => {
  res.json(await checkReplies());
}));

app.post("/api/send-due-followups", asyncRoute(async (req, res) => {
  res.json(await sendDueFollowUps());
}));

app.use((error, req, res, next) => {
  const expectedConfigError = error.code === "EMAIL_NOT_CONFIGURED" || error.code === "GEMINI_NOT_CONFIGURED";
  res.status(expectedConfigError ? 400 : 500).json({
    ok: false,
    error: error.message
  });
});

app.listen(config.port, () => {
  console.log(`24baba outreach dashboard running at http://localhost:${config.port}`);
});
