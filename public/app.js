let dashboard = null;
let selectedId = null;

const els = {
  configBanner: document.querySelector("#configBanner"),
  importBtn: document.querySelector("#importBtn"),
  checkRepliesBtn: document.querySelector("#checkRepliesBtn"),
  sendFollowupsBtn: document.querySelector("#sendFollowupsBtn"),
  searchInput: document.querySelector("#searchInput"),
  statusFilter: document.querySelector("#statusFilter"),
  confidenceFilter: document.querySelector("#confidenceFilter"),
  contactsBody: document.querySelector("#contactsBody"),
  recordCount: document.querySelector("#recordCount"),
  activityList: document.querySelector("#activityList"),
  previewEmpty: document.querySelector("#previewEmpty"),
  previewContent: document.querySelector("#previewContent"),
  previewMeta: document.querySelector("#previewMeta"),
  previewTo: document.querySelector("#previewTo"),
  previewSubject: document.querySelector("#previewSubject"),
  previewBody: document.querySelector("#previewBody"),
  sendSelectedBtn: document.querySelector("#sendSelectedBtn"),
  followSelectedBtn: document.querySelector("#followSelectedBtn"),
  toast: document.querySelector("#toast")
};

function formatDate(value) {
  if (!value) return "";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.remove("hidden");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => els.toast.classList.add("hidden"), 4200);
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Request failed.");
  }
  return data;
}

function selectedContact() {
  return dashboard?.contacts.find((contact) => contact.id === selectedId);
}

function filteredContacts() {
  const query = els.searchInput.value.trim().toLowerCase();
  const status = els.statusFilter.value;
  const confidence = els.confidenceFilter.value;

  return dashboard.contacts.filter((contact) => {
    const blob = [
      contact.company,
      contact.contactPerson,
      contact.title,
      contact.emails.join(" "),
      contact.status
    ].join(" ").toLowerCase();
    return (!query || blob.includes(query))
      && (!status || contact.status === status)
      && (!confidence || contact.confidence === confidence);
  });
}

function actionButton(contact) {
  if (contact.repliedAt) return `<span class="subtle">Reply received</span>`;
  if (contact.followUpDue) {
    const disabled = !dashboard.emailConfigured || !dashboard.geminiConfigured ? "disabled" : "";
    return `<button class="button secondary row-follow" data-id="${contact.id}" ${disabled}>Follow up</button>`;
  }
  if (!contact.sentAt) return `<button class="button primary row-send" data-id="${contact.id}">Send</button>`;
  return `<span class="subtle">Waiting</span>`;
}

function statusBadge(contact) {
  if (contact.followUpDue) return `<span class="badge due">Follow-up due</span>`;
  return `<span class="badge ${contact.status}">${contact.status}</span>`;
}

function renderStats() {
  const { stats } = dashboard;
  document.querySelector("#statTotal").textContent = stats.total;
  document.querySelector("#statDrafts").textContent = stats.drafts;
  document.querySelector("#statSent").textContent = stats.sent;
  document.querySelector("#statReplies").textContent = stats.replied;
  document.querySelector("#statFollowUpDue").textContent = stats.followUpDue;
  document.querySelector("#statFollowUpsSent").textContent = stats.followUpsSent;

  const configMessages = [];
  if (!dashboard.emailConfigured) {
    configMessages.push("Email sending is disabled until EMAIL_PASSWORD is added to .env.");
  }
  if (!dashboard.geminiConfigured) {
    configMessages.push("Follow-up sending is disabled until GEMINI_API_KEY is added to .env.");
  }
  els.configBanner.classList.toggle("hidden", configMessages.length === 0);
  els.configBanner.textContent = configMessages.join(" ");
  els.sendFollowupsBtn.disabled = !dashboard.emailConfigured || !dashboard.geminiConfigured || stats.followUpDue === 0;
}

function renderContacts() {
  const contacts = filteredContacts();
  els.recordCount.textContent = `${contacts.length} contacts`;
  els.contactsBody.innerHTML = contacts.map((contact) => `
    <tr data-id="${contact.id}" class="${contact.id === selectedId ? "selected" : ""}">
      <td>
        <div class="company">
          <strong>${contact.company}</strong>
          <span>${contact.corporateGroup || contact.code}</span>
        </div>
      </td>
      <td>
        <div class="company">
          <strong>${contact.contactPerson}</strong>
          <span>${contact.title}</span>
        </div>
      </td>
      <td>${contact.emails[0] || ""}</td>
      <td><span class="badge">${contact.confidence || "Unknown"}</span></td>
      <td>${statusBadge(contact)}</td>
      <td>${actionButton(contact)}</td>
    </tr>
  `).join("");
}

function renderPreview() {
  const contact = selectedContact();
  els.previewEmpty.classList.toggle("hidden", Boolean(contact));
  els.previewContent.classList.toggle("hidden", !contact);

  if (!contact) {
    els.previewMeta.textContent = "Select a recipient";
    return;
  }

  els.previewMeta.textContent = `${contact.company} · ${contact.confidence || "No confidence"} confidence`;
  els.previewTo.textContent = contact.emails.join(", ");
  els.previewSubject.textContent = contact.subject;
  els.previewBody.textContent = contact.body;
  els.sendSelectedBtn.disabled = !dashboard.emailConfigured || Boolean(contact.sentAt);
  els.followSelectedBtn.disabled = !dashboard.emailConfigured || !dashboard.geminiConfigured || !contact.followUpDue;
}

function renderActivity() {
  const events = dashboard.events || [];
  els.activityList.innerHTML = events.length ? events.slice(0, 12).map((event) => `
    <div class="activity-item">
      <strong>${event.message}</strong>
      <span>${formatDate(event.at)}</span>
    </div>
  `).join("") : `<div class="empty-state">No activity yet. Import the workbook to begin.</div>`;
}

function render() {
  renderStats();
  renderContacts();
  renderPreview();
  renderActivity();
}

async function refresh() {
  dashboard = await api("/api/dashboard");
  if (!selectedId && dashboard.contacts.length) {
    selectedId = dashboard.contacts[0].id;
  }
  render();
}

async function runAction(button, label, fn) {
  const original = button.textContent;
  button.disabled = true;
  button.textContent = label;
  try {
    const result = await fn();
    await refresh();
    return result;
  } catch (error) {
    showToast(error.message);
  } finally {
    button.disabled = false;
    button.textContent = original;
  }
}

els.importBtn.addEventListener("click", () => runAction(els.importBtn, "Importing", async () => {
  const result = await api("/api/import", { method: "POST" });
  showToast(`Imported ${result.count} contacts.`);
}));

els.checkRepliesBtn.addEventListener("click", () => runAction(els.checkRepliesBtn, "Checking", async () => {
  const result = await api("/api/check-replies", { method: "POST" });
  showToast(`Detected ${result.detected} replies.`);
}));

els.sendFollowupsBtn.addEventListener("click", () => runAction(els.sendFollowupsBtn, "Sending", async () => {
  const result = await api("/api/send-due-followups", { method: "POST" });
  showToast(`Processed ${result.length} follow-ups.`);
}));

els.sendSelectedBtn.addEventListener("click", () => {
  const contact = selectedContact();
  if (!contact) return;
  runAction(els.sendSelectedBtn, "Sending", async () => {
    await api(`/api/contacts/${contact.id}/send`, { method: "POST" });
    showToast(`Sent initial email to ${contact.company}.`);
  });
});

els.followSelectedBtn.addEventListener("click", () => {
  const contact = selectedContact();
  if (!contact) return;
  runAction(els.followSelectedBtn, "Sending", async () => {
    await api(`/api/contacts/${contact.id}/follow-up`, { method: "POST" });
    showToast(`Sent follow-up to ${contact.company}.`);
  });
});

els.contactsBody.addEventListener("click", (event) => {
  const row = event.target.closest("tr");
  if (!row) return;
  selectedId = row.dataset.id;

  if (event.target.matches(".row-send")) {
    const button = event.target;
    runAction(button, "Sending", async () => {
      const contact = dashboard.contacts.find((item) => item.id === button.dataset.id);
      await api(`/api/contacts/${button.dataset.id}/send`, { method: "POST" });
      showToast(`Sent initial email to ${contact.company}.`);
    });
    return;
  }

  if (event.target.matches(".row-follow")) {
    const button = event.target;
    runAction(button, "Sending", async () => {
      const contact = dashboard.contacts.find((item) => item.id === button.dataset.id);
      await api(`/api/contacts/${button.dataset.id}/follow-up`, { method: "POST" });
      showToast(`Sent follow-up to ${contact.company}.`);
    });
    return;
  }

  render();
});

els.searchInput.addEventListener("input", renderContacts);
els.statusFilter.addEventListener("change", renderContacts);
els.confidenceFilter.addEventListener("change", renderContacts);

refresh().catch((error) => showToast(error.message));
