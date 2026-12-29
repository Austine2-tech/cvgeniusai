# CVGenius AI (rebuilt, first version)

Sign-up and sign-in, a CV form, AI wording help and PDF download.
Not included yet: saved CVs in the database, DOCX, templates, uploads, AI career tools, password reset, subscriptions, M-Pesa.

## Put it online
1. **Neon:** in the Neon console, enable Auth on your branch and copy the Auth URL. Add your website address to the trusted domains (localhost is allowed by default).
2. **OpenAI:** create a key at https://platform.openai.com/api-keys and add credit.
3. **GitHub:** upload the `frontend` and `backend` folders (keep the folders) and `render.yaml`. Never upload `.env`.
4. **Render:** New -> Blueprint -> pick the repository. Fill in the values it asks for:
   - `NEON_AUTH_BASE_URL`, `AI_API_KEY` (secret)
   - `FRONTEND_URL`: the website service address
   - `VITE_NEON_AUTH_URL` (same value as `NEON_AUTH_BASE_URL`), `VITE_API_URL`: the API service address
   If you only learn the addresses after the first deploy, add them and redeploy both.
5. Open `<API address>/api/health`; `authConfigured` and `aiConfigured` should be true.

## Run locally
    cd backend && cp .env.example .env && npm install && npm run dev
    cd frontend && cp .env.example .env && npm install && npm run dev
