const config = require("./config");

function assertGeminiConfigured() {
  if (!config.gemini.apiKey) {
    const error = new Error("GEMINI_API_KEY is missing. Add the Gemini API key to .env before sending follow-ups.");
    error.code = "GEMINI_NOT_CONFIGURED";
    throw error;
  }
}

function extractJson(text) {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1] : trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Gemini response did not contain JSON.");
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

function extractEmailText(text, contact) {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error("Gemini returned an empty follow-up.");
  }

  const subjectMatch = trimmed.match(/^subject:\s*(.+)$/im);
  const bodyLabelMatch = trimmed.match(/^body:\s*$/im);
  if (subjectMatch && bodyLabelMatch) {
    return {
      subject: subjectMatch[1].trim(),
      body: trimmed.slice(bodyLabelMatch.index + bodyLabelMatch[0].length).trim()
    };
  }

  const firstLine = trimmed.split(/\r?\n/).find(Boolean) || "";
  const looksLikeSubject = /^re:/i.test(firstLine) && !firstLine.includes("Dear ");
  return {
    subject: looksLikeSubject ? firstLine.trim() : `Re: ${contact.subject}`,
    body: looksLikeSubject ? trimmed.slice(trimmed.indexOf(firstLine) + firstLine.length).trim() : trimmed
  };
}

function buildPrompt(contact) {
  const firstName = (contact.contactPerson || "").split(" ")[0] || contact.contactPerson || "there";
  return `
Write a concise B2B sales follow-up email for 24baba.

Context:
- Sender: Ali Ahmad, CEO, 24baba
- 24baba is a car rental marketplace with a growing Middle Eastern customer base.
- Goal: explore a partnership so ${contact.company} can provide B2B pricing and list fleet/inventory on 24baba.
- Recipient: ${contact.contactPerson || "Unknown"}${contact.title ? `, ${contact.title}` : ""}
- Company: ${contact.company}
- Original subject: ${contact.subject}
- Original email:
${contact.body}

Rules:
- Address the recipient as "Dear ${firstName},"
- Keep it professional, warm, and direct.
- Do not invent meetings, replies, metrics, or prior conversations.
- Ask for a short call at their convenience.
- Include the exact signature:
Best regards,
Ali Ahmad
CEO, 24baba
- Return only JSON with keys "subject" and "body".
- The subject should start with "Re: ".
`.trim();
}

async function callGemini(modelName, prompt, contact) {
  const model = modelName.replace(/^models\//, "");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.gemini.apiKey)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [{ text: prompt }]
        }
      ],
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 500,
        responseMimeType: "application/json"
      }
    })
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload.error?.message || `Gemini request failed with status ${response.status}.`;
    throw new Error(message);
  }

  const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("").trim();
  if (!text) {
    throw new Error("Gemini returned an empty follow-up.");
  }

  let generated;
  try {
    generated = extractJson(text);
  } catch (error) {
    generated = extractEmailText(text, contact);
  }
  if (!generated.subject || !generated.body) {
    throw new Error("Gemini response must include subject and body.");
  }

  return {
    subject: String(generated.subject).trim(),
    body: String(generated.body).trim(),
    model
  };
}

async function generateFollowUp(contact) {
  assertGeminiConfigured();

  const prompt = buildPrompt(contact);
  const models = [config.gemini.model, ...config.gemini.fallbackModels]
    .map((model) => model.replace(/^models\//, ""))
    .filter((model, index, list) => model && list.indexOf(model) === index);
  const errors = [];

  for (const model of models) {
    try {
      return await callGemini(model, prompt, contact);
    } catch (error) {
      errors.push(`${model}: ${error.message}`);
    }
  }

  throw new Error(`Gemini follow-up generation failed. ${errors.join(" | ")}`);
}

module.exports = {
  assertGeminiConfigured,
  generateFollowUp
};
