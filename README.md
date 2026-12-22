<<<<<<< HEAD
# PathFinder — Discover Opportunities. Develop Skills. Build Your Future.

Full-stack, multilingual, AI-powered student opportunity discovery platform built with **React.js + Vite** and a **Node.js + Express.js REST API** engineered for **Firebase Authentication, Firestore, Cloud Storage, and Cloud Messaging**.

*(The previous Flask prototype is archived cleanly under `backend-flask-legacy/` for reference.)*

---

## Live Architecture

```
smart platform/
├── backend/                     # Node.js + Express.js REST API (port 5000)
│   ├── src/
│   │   ├── config/              # environment.js, firebase.js
│   │   ├── controllers/         # auth, profile, opportunity, application, resume, notification, admin
│   │   ├── routes/              # Modular Express routers
│   │   ├── models/              # Canonical Firestore collection names & enums
│   │   ├── services/            # dataStore, AI TF-IDF, eligibility, skillGap, translation, resume, verification, notification, activityLog, seed
│   │   ├── middleware/          # authenticate, authorize, validateRequest (Zod), errorHandler
│   │   ├── validators/          # Zod schemas
│   │   ├── utils/               # crypto (scrypt), dates, logger (redacted), AppError
│   │   ├── jobs/                # deadlineReminderJob.js
│   │   └── app.js               # Helmet, CORS, rate limiting, morgan, routes
│   ├── tests/api.test.js        # Automated Node test suite (9/9 passing)
│   ├── docs/                    # API_DOCUMENTATION.md & PathFinder.postman_collection.json
│   ├── firestore.rules          # Firestore role-based security rules
│   ├── firestore.indexes.json   # Composite indexes
│   ├── storage.rules            # Firebase Cloud Storage rules (PDF/DOC/DOCX <= 200 MB)
│   ├── render.yaml              # Render Node.js deployment blueprint
│   ├── server.js
│   └── package.json
└── frontend/                    # React.js + Vite SPA (port 5173)
```

---

## Quick Start (Local Development)

### 1. Start Backend (`http://127.0.0.1:5000`)
```powershell
cd backend
npm.cmd install
npm.cmd start
```

### 2. Start Frontend (`http://127.0.0.1:5173`)
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

Or double-click `start.bat` from the project root to launch both.

### Demo Credentials
- **Student:** `demo@opportunityhub.edu` / `Demo@1234`
- **Admin:** `admin@opportunityhub.edu` / `Admin@1234`

---

## Automated Tests & API Docs
- Run automated tests: `cd backend && npm.cmd test` (`9/9` passing)
- Full REST API reference: [backend/docs/API_DOCUMENTATION.md](backend/docs/API_DOCUMENTATION.md)
- Postman collection: [backend/docs/PathFinder.postman_collection.json](backend/docs/PathFinder.postman_collection.json)

---

## Connecting Firebase, Translation, & External Services

Copy `backend/.env.example` to `backend/.env` and supply real credentials to switch from local development mode to live cloud services:
- **Firebase Auth + Firestore + Cloud Storage:** Set `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`, and either `FIREBASE_CREDENTIALS_PATH` or `FIREBASE_SERVICE_ACCOUNT_JSON`. Deploy `backend/firestore.rules`, `backend/firestore.indexes.json`, and `backend/storage.rules`.
- **Firebase Cloud Messaging (Push):** Set `FCM_ENABLED=true` with Firebase Admin credentials.
- **Translation API:** Set `TRANSLATION_API_URL` (and optional `TRANSLATION_API_KEY`). Without it, curated English/Telugu/Hindi/Tamil/Kannada translations and tech-term preservation remain active.
- **Resume Size Policy:** Set `MAX_RESUME_SIZE_MB` (`200` default; set `100` to enforce a 100 MB limit).
- **SMTP Email:** Configure `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD` and attach your mail transport in `src/services/notificationService.js`.
- **Python ML Microservice Hook:** Optional `PYTHON_ML_SERVICE_URL`; Node TF-IDF + cosine similarity runs natively by default.

## Deployment
- **Backend (Render):** Use `backend/render.yaml` (`node server.js`, health check `/api/health`).
- **Frontend (Vercel):** Deploy `frontend/` with `VITE_API_BASE_URL=https://your-render-api.onrender.com`.
=======
# smartplatform
>>>>>>> f348b76cb0bf6310428611480d6bd16a6b642467
