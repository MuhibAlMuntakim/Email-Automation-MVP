# 24baba Outreach Dashboard

Local dashboard for sending personalized car-rental partnership outreach from the Excel workbook, monitoring replies, and queueing follow-ups after 3 days.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env` from the example:

   ```bash
   copy .env.example .env
   ```

3. Fill `EMAIL_PASSWORD` once Ali provides the Hostinger mailbox password, and fill `GEMINI_API_KEY` for AI-generated follow-up emails.

   The current `.env` already contains the non-secret Hostinger settings. Only the password should be changed.

4. Import the workbook:

   ```bash
   npm run import
   ```

5. Start the dashboard:

   ```bash
   npm start
   ```

   On Windows, you can also double-click `start-dashboard.cmd`.

6. Open:

   ```text
   http://localhost:3100
   ```

## Email Flow

- Initial emails are sent from rows in `24baba car rental outreach.xlsx`.
- Replies are monitored through IMAP.
- If no reply is detected after `FOLLOW_UP_DAYS`, the contact becomes follow-up due.
- Follow-ups are generated with Gemini at send time using `GEMINI_API_KEY`. The default model is `gemini-2.5-flash`, with `GEMINI_FALLBACK_MODELS` used if the primary model is unavailable.
- Follow-ups are not sent unless triggered from the dashboard or `AUTO_SEND_ENABLED=true`.
- By default, the first email address is the main recipient and Email 2/Email 3 are CC'd.

## Hostinger Defaults

```env
SMTP_HOST=smtp.hostinger.com
SMTP_PORT=465
IMAP_HOST=imap.hostinger.com
IMAP_PORT=993
```

Keep `.env` private.
