# Maate — AI-Powered Personal Health Management Platform

<div align="center">

[![Vercel Deployment](https://img.shields.io/badge/Vercel-Live%20Demo-black?style=for-the-badge&logo=vercel)](https://maate-web.vercel.app)
[![Next.js](https://img.shields.io/badge/Next.js-15.5-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.0-blue?style=for-the-badge&logo=react)](https://react.dev/)
[![NestJS](https://img.shields.io/badge/NestJS-10.0-E0234E?style=for-the-badge&logo=nestjs)](https://nestjs.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-pgvector-336791?style=for-the-badge&logo=postgresql)](https://www.postgresql.org/)
[![Turborepo](https://img.shields.io/badge/Turborepo-Monorepo-EF4444?style=for-the-badge&logo=turborepo)](https://turbo.build/)
[![Compliance](https://img.shields.io/badge/Compliance-HIPAA%20%7C%20DPDP-teal?style=for-the-badge)](https://maate-web.vercel.app)

<br />

**[🚀 Explore the Live Web Application](https://maate-web.vercel.app)** &bull; **[Login Portal](https://maate-web.vercel.app/login)** &bull; **[Registration](https://maate-web.vercel.app/register)**

</div>

---

## 🌟 Overview

**Maate** is an enterprise-grade, HIPAA & DPDP-compliant personal health management platform designed for patients, families, and healthcare providers. It provides unified medical record aggregation, automated clinical report digitization (OCR), AI-driven clinical summarization, semantic record retrieval (RAG), and secure doctor-sharing portals with time-limited cryptographic access tokens.

---

## 🍵 The new front end

`studio/` is a new, plain-files interface for Maate: a kitchen table with four boxes for the day, the papers, the week, family
switches and a door that closes by itself. Run `python3 -m http.server` in this folder and open `studio/`. `node studio/check.mjs`
tests its rules. There is a short film in `studio/film/film.mp4`. The two people in it and everything about them are invented, and
it is not medical advice. The app in `apps/web` now uses the same
look on every screen, by day and by night, and does everything it did before. Earlier screens are on the `classic-ui` branch.

## 🔗 Live Application

The Next.js 15.5 App Router web application is deployed to **Vercel**:

- **Production URL:** [https://maate-web.vercel.app](https://maate-web.vercel.app)
- **Direct Aliases:** [https://maate-web-haus-nous-6479s-projects.vercel.app](https://maate-web-haus-nous-6479s-projects.vercel.app)
- **Features Available in Live Preview:**
  - Modern Health Dashboard with clinical vital trendlines & health cards
  - Digital Document Management with real-time OCR status tracking
  - AI Conversational Assistant with semantic clinical query routing
  - Doctor Sharing Portal with secure tokenized URLs
  - DPDP & HIPAA Data Privacy Consent controls and account erasure mechanisms

---

## 🏗️ Architecture

```
Maate Monorepo (pnpm + Turborepo)
├── apps/
│   ├── web/                     # Next.js 15.5 (App Router), React 19, Tailwind CSS, TanStack Query
│   ├── api/                     # NestJS 10 REST API, BullMQ, Redis, Prisma, Swagger
│   └── mobile/                  # Expo (React Native) cross-platform mobile client
├── services/
│   ├── ai-service/              # Python FastAPI, Sentence-Transformers (bge-small), Groq LLM
│   └── ocr-service/             # Python FastAPI, Tesseract OCR, physiological safety guards
├── packages/
│   ├── database/                # Prisma schema, PostgreSQL migrations + pgvector extension
│   ├── shared-types/            # Shared TypeScript contracts and DTOs
│   ├── eslint-config/           # Monorepo ESLint presets
│   └── tsconfig/                # Strict TypeScript configuration
└── deploy/
    ├── docker-compose.staging.yml # Single-node staging stack with Caddy reverse proxy
    └── DEPLOY.md                # Infrastructure and staging runbook
```

---

## 🛡️ Security & Regulatory Compliance

- **DPDP & HIPAA Readiness:** Explicit, granular consent tracking (`AI_SUMMARIZATION`, `AI_CHAT`, `DATA_PROCESSING`) with default-off toggles during registration.
- **Data Erasure & Soft-Delete:** Automated cascade erasure across relational records (`timeline_events`, `refresh_tokens`, `notifications`) and object storage blobs.
- **PHI Audit Trail:** Comprehensive immutable access logs for patient record lookups, downloads, and emergency caregiver access.
- **Time-Limited Doctor Sharing:** Cryptographically signed, expiring tokenized view links with zero-retention clinician portals.
- **Strict Network Isolation:** Caddy automated TLS termination, Argon2 password hashing, and encrypted refresh token rotation.

---

## 📱 On a real phone

You need a computer or server with Docker and 8 GB of memory. It keeps the records and reads the papers; the phone only shows them.

```bash
./maate.sh start                     # a free, temporary https address
./maate.sh start --tailscale         # a free address that stays the same
./maate.sh start maate.example.com   # or your own domain, on a server with ports 80 and 443 open
```

On a Mac or Windows computer, first give Docker Desktop 8 GB of memory (Settings, Resources) and keep the computer awake: on a Mac, leave `caffeinate -s` running in a second Terminal window, with the charger in. While it sleeps, the phone cannot reach Maate and no reminders go out. After a restart of Docker or the computer, the temporary address is a new one: run `./maate.sh start` again and open `/get-app` on the phone.

If the phone gets no answer, `./maate.sh check` says where it stops.

`--tailscale` avoids that. The first time it prints a link: sign in to a free Tailscale account and approve. The address is then `https://maate.<your-network>.ts.net`, and a plain `./maate.sh start` keeps it. Https ends on your computer, so Tailscale cannot read what passes through. The address is public, like any website, and the login protects the records. Switch off key expiry for `maate` in the [Tailscale console](https://login.tailscale.com/admin/machines), or it stops after 180 days. Tailscale's free plan is for non-commercial use. `./maate.sh start --temporary` goes back.

It prints an address that ends in `/get-app`. Open that on the phone: Android downloads the app there, an iPhone adds Maate to the home screen. `./maate.sh backup` saves all records and papers in one file. On Windows, run it in Git Bash or WSL.

- The free address comes from a Cloudflare quick tunnel. It works while the computer is awake and changes when the tunnel restarts; in the app, hold the icon and tap "Change address". Cloudflare handles the traffic in readable form on its way through. For real patients, use your own domain on your own server.
- Without an email server, a new account works at once, but a forgotten password cannot be reset by email.
- Keys go in `.env.phone`: `GOOGLE_VISION_API_KEY` for handwriting, `GROQ_API_KEY` for free questions to the AI.

The Android app is in `apps/android`. It opens the website full screen in the phone's Chrome. To build it, put `storeFile`, `storePassword` and `keyAlias` in `apps/android/key.properties`, run `gradle assembleRelease` (Gradle 8.11 to 8.14, Android SDK 36) and copy the result to `apps/web/public/maate.apk`. Always sign with the same key: a phone refuses an update signed with another one, and `apps/web/public/.well-known/assetlinks.json` names its fingerprint.

## 🛠️ Local Development Quickstart

### Prerequisites
- Node.js `>= 20.0.0`
- `pnpm >= 9.0.0`
- Python `>= 3.10`
- Docker & Docker Compose

### 1. Clone the Repository
```bash
git clone https://github.com/Raunaq-nous/Maate.git
cd Maate
```

### 2. Install Dependencies
```bash
pnpm install
```

### 3. Spin Up Local Services
```bash
# Starts PostgreSQL (pgvector) and Redis
docker compose up -d
```

### 4. Database Setup
```bash
pnpm --filter @maate/database db:migrate
pnpm --filter @maate/database db:seed
```

### 5. Start Development Servers
```bash
# Run web client
pnpm --filter @maate/web dev

# Run backend API
pnpm --filter @maate/api dev
```

---

## 📄 License
UNLICENSED &copy; 2026 Maate Health. All rights reserved.
