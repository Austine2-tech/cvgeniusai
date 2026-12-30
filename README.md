# CVGenius AI

CV builder with free AI review, CV templates, a PDF Studio (edit, sign, annotate, arrange, convert) and saved documents.

## Modules
- **CV Builder:** professional or freelancing CV, four templates, AI suggestions you accept one by one, PDF download.
- **CV Templates:** Classic, Modern, Minimal, Accent.
- **PDF Studio:** edit existing text; add text, dates, images, signatures, shapes, highlights, comments; rotate, reorder, delete, duplicate, insert and append pages; merge, split, compress, remove a known password; convert between PDF, Word, pictures and text.
- **My Documents:** saved CVs and PDFs, visible only to their owner.

## Downloads and payment
- Free PDF Studio download: faint "Designed by GazaDev" line on every page.
- Clean download: KES 30 by M-Pesa STK Push through Paylor. The server unlocks it only after Paylor's signed webhook or status API confirms the amount. A payment covers that exact version of the file.
- CVs downloaded from the CV Builder are free and not watermarked.

## Set up
1. **Neon:** enable Auth on your branch and copy the Auth URL. Add your website address to the trusted domains.
2. **Database:** run `database/001_documents_and_payments.sql` in the Neon SQL editor (safe to run again).
3. **Environment:** copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`, then fill them in.
4. **AI:** any OpenAI-compatible provider (`AI_API_KEY`, `AI_MODEL`, `AI_BASE_URL`).
5. **Paylor:** set `PAYLOR_API_KEY` and `PAYLOR_CHANNEL_ID`.

## Email codes (Nodemailer)
Neon Auth creates sign-up and password reset codes. To send them from your own address:
1. Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM` on the API.
2. After the API is deployed, in Neon go to Settings -> Better Auth -> Webhooks: URL `<your API address>/api/webhooks/neon-auth`, event `send.otp` only.
3. To require a code at sign-up, turn on "Verify at Sign-up" with "Verification code".

Without the webhook, Neon sends the codes from its own shared address, which is for testing only. Once it is on, codes are only delivered while your API is reachable.

## Paylor webhook
- URL: `<your API address>/api/webhooks/paylor`
- Events: `payment.success`, `payment.failed`, `transaction.updated`
- Set `PAYLOR_WEBHOOK_SECRET` to the Webhook ID (Secret) from Paylor, and `PUBLIC_API_URL` to your API address.

On localhost Paylor cannot reach the webhook; the app checks the payment status itself while the payment window is open.

## Run locally (Node 20+)
    cd backend && npm install && npm run dev
    cd frontend && npm install && npm run dev

Tests: `cd backend && npm test`

`<API address>/api/health` shows whether auth, AI, database and payments are configured.

## Deploy
Render: New -> Blueprint -> pick this repository, then fill in the values it asks for.

## Limits
- PDF text editing works on real text. A subset font only holds the letters already in the file, so new letters or a new style use the closest standard font (Helvetica, Times or Courier).
- Scanned pages have no text to edit and OCR is not included. Use Cover, then Add text.
- Text inside grouped form objects may not be selectable.
- "Cover" hides content visually only; it is not secure redaction.
- PDF to Word and Word to PDF keep text and basic structure, not the exact design.
- Added and generated text supports Latin characters.
- PDFs up to 10 MB can be edited and saved; 30 documents and 80 MB per user.
- The editor holds the file in the browser, so the watermark and payment control the app's downloads; they are not copy protection.
