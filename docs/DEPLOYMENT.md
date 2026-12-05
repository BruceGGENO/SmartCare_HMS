# SmartCare HMS — Hosting & Deployment Guide

## Option 1: Docker Compose (Cloud VM / VPS)
1. Set production secrets in `.env` (never commit `.env`):
   - `MSSQL_SA_PASSWORD=<strong-password>`
   - `JWT_SIGNING_KEY=<at-least-32-character-random-secret>`
   - `FRONTEND_ORIGIN=https://your-domain.com`
2. Build and start all services:
   ```bash
   docker compose up -d --build
   ```
3. Apply SQL migrations (`000_create_database.sql` + `reset_and_seed.sql`) against the `db` container.

## Option 2: PaaS (Railway / Render / Azure)
- **Backend (`back-end/Dockerfile`):** Deploy as a Web Service with `ASPNETCORE_ENVIRONMENT=Production`, `ConnectionStrings__DefaultConnection`, `Jwt__SigningKey`, and `Cors__AllowedOrigins__0`.
- **Frontend (`front-end/Dockerfile` or static build `npm run build`):** Deploy to Render Static Site / Vercel / Netlify with `VITE_API_URL=https://<your-api-url>/api`.
