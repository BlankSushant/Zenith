# AI Time Management Coach (`Zenith`) — Implementation Blueprint

> **Purpose of this file:** Living engineering checklist and architecture handoff document. Any AI assistant or developer picking up this repository should read this file first to understand what is already built, how the backend and frontend communicate, and what remains for future milestones.

---

## 1. Architecture Summary

- **Frontend (`src/`):** React 19 + Vite + TypeScript + Tailwind CSS v4 + shadcn/ui (`Plus Jakarta Sans` + `JetBrains Mono` tabular numerals, `24px` Zen UI spacing). Uses **React Hook Form + Zod** for form validation and **TanStack Query** (`@tanstack/react-query`) for caching and invalidation.
- **Vite Proxy (No CORS):** `vite.config.ts` proxies `/api` and `/api-docs` directly to `http://127.0.0.1:4000` (`BACKEND_PORT`). CORS middleware is intentionally omitted.
- **Backend (`backend/`):** Node.js + Express following **MVC** (`models/`, `controllers/`, `routes/`, `middleware/`, `services/`, `config/`).
- **Database (`MongoDB / Mongoose`):** All 10 domain models are defined as Mongoose schemas (`User`, `Task`, `TaskActivity`, `Habit`, `HabitCompletion`, `Event`, `ScheduleItem`, `Reminder`, `Conversation`, `Message`).
  - When `MONGODB_URI` is provided in `.env`, `dbStore` connects directly to MongoDB via `mongoose.connect()`.
  - When `MONGODB_URI` is omitted (development/testing), `dbStore` validates every write through `new MongooseModel(doc).validateSync()` and persists records atomically to `.data/mock-db.json`.
- **Authentication & Security:** JWT (`jsonwebtoken`) Bearer tokens + `bcryptjs` password hashing. All productivity, analytics, and AI endpoints are protected by `backend/middleware/auth.ts` (`protect`).
- **API Documentation:** Interactive OpenAPI 3.0 Swagger UI served at `/api-docs` (`backend/config/swagger.ts`).
- **AI Layer (`backend/services/geminiCoachService.ts`):** Server-side `@google/genai` (`gemini-4-hydrogen`) with intent classification (`AVAILABILITY`, `PLANNING`, `RESCHEDULING`, `COACHING`, `ANALYTICS`, `DECOMPOSITION`, `GENERAL`), selective context injection, structured JSON `responseSchema`, and mandatory user confirmation before mutations (`POST /api/ai/apply-action`).

---

## 2. Completed Work Checklist (`[x]`)

### Infrastructure & Setup
- [x] Separated `backend/` (Express MVC) and `src/` (Vite React SPA).
- [x] Configured Vite proxy (`/api` and `/api-docs` -> `http://127.0.0.1:4000`) with zero CORS dependency.
- [x] Added `scripts/dev.ts` using pure Node/npm (`npm run dev` starts both servers cleanly; `npm test` runs `tsx --test`).
- [x] Added `.env.example` documenting `GEMINI_API_KEY`, `GEMINI_MODEL` (`gemini-4-hydrogen`), `MONGODB_URI`, `JWT_SECRET`, `PORT`, `BACKEND_PORT`.
- [x] Configured OpenAPI 3.0 Swagger documentation at `/api-docs` and `/api-docs.json`.

### Database & MVC Backend (`backend/`)
- [x] Mongoose schemas & models: `User`, `Task`, `TaskActivity`, `Habit`, `HabitCompletion`, `Event`, `ScheduleItem`, `Reminder`, `Conversation`, `Message`.
- [x] Dual-mode `dbStore` service supporting live MongoDB Atlas/local MongoDB via `MONGODB_URI` or Mongoose-schema-validated mock DB persistence (`.data/mock-db.json`).
- [x] JWT authentication + Bcrypt password hashing (`/api/auth/register`, `/api/auth/login`, `/api/auth/demo`, `/api/auth/me`).
- [x] Zod request validation middleware (`backend/middleware/validate.ts`).
- [x] Deterministic Scheduling Engine (`backend/services/schedulingEngine.ts`) with conflict detection, free-slot extraction, over-scheduling alerts, title sanitization, and recurring habit projection onto today & future calendar dates.
- [x] Deterministic Analytics & Habit Streak Engine (`backend/services/analyticsService.ts`) keeping `OVERDUE` (task deadline passed) separate from `MISSED` (scheduled block missed).
- [x] Shared Gemini API client (`backend/services/geminiClient.ts`) reading `GEMINI_API_KEY` and `GEMINI_MODEL` (default `gemini-4-hydrogen`) from environment configuration across Coach and Voice services.
- [x] Context-aware Gemini AI Coach (`backend/services/geminiCoachService.ts`) + Voice transcription & interpretation (`backend/services/voiceService.ts`, `POST /api/ai/voice`) + user-confirmed action executor (`POST /api/ai/apply-action`).
- [x] Flexible schedule timestamp parsing & slot range resolution (`parseFlexibleDateTime`, `resolveScheduleRange`) + reschedule history preservation (`isRescheduled`, `previousStartTime`, `previousEndTime`).
- [x] Unit tests (`backend/services/schedulingEngine.test.ts` & `backend/services/analyticsService.test.ts`) passing via `npm test`.
- [x] Realistic seeded demo workspace (`sushant@zenith.edu` / `demo1234`, name `"Sushant"`) persisted in MongoDB, while newly registered real accounts start with clean workspaces.

### Zen UI Frontend (`src/`)
- [x] Applied `Plus Jakarta Sans` + `JetBrains Mono` (`tabular-nums`), `24px` (`p-6`) spacing, single-elevation cards, and zero-pill metadata rules.
- [x] shadcn/ui primitives (`Button`, `Card`, `Input`, `Label`, `Textarea`, `Dialog`, `Select`, `Checkbox`) styled with Tailwind CSS.
- [x] Auth screen with Login, Register, Zod validation, and 1-click Demo Workspace entry (`?autostart=1` supported).
- [x] Today Overview dashboard (KPI metrics, quick Coach text + microphone voice prompt, today's timeline with reschedule history, free windows, priority tasks, habit check-ins, upcoming reminders).
- [x] Tasks page (status filters: All/Pending/Overdue/Completed, search, RHF+Zod create/edit dialog with subtle `ⓘ` hints, schedule shortcut).
- [x] Schedule & Availability page (date navigation, recurring daily habits projected on future dates, reschedule dialog + faded strikethrough old timing, enclosed color-coded schedule boxes with spaced indicators, bottom color conventions legend, deterministic free slots, low-opacity `ⓘ` block-type hints).
- [x] Habits page (7-day check-in grid, deterministic Current/Longest streak & Completion Rate, custom day selector).
- [x] Reminders page (in-app reminder management).
- [x] Analytics page (14-day Planned vs Actual stats, 7-day bar chart, category breakdown).
- [x] AI Coach Studio (persistent conversation threads, microphone voice capture & Gemini speech transcription, starter prompts, structured action confirmation cards).

---

## 3. Remaining & Future Roadmap (`[ ]`) — For Next AI / Developer

### Environment & Production Hardening
- [ ] Add `User` settings dialog to allow updating `dailyFocusCapacityMinutes` and waking-hour preferences (`dayStartHour` / `dayEndHour`) dynamically instead of defaulting to `06:00–23:00`.
- [ ] Add refresh-token rotation or HTTP-only cookie option if moving beyond single-token Bearer auth.

### Feature Enhancements
- [ ] **Weekly / Drag-and-Drop Calendar View:** Extend `SchedulePage.tsx` from single-day timeline to a 7-day grid with drag-to-reschedule support.
- [ ] **Automatic Overdue & Missed Sweep:** Add a scheduled background sweep (or login hook) that marks past-uncompleted `ScheduleItem` blocks as `MISSED` and logs `TaskActivity` automatically after midnight.
- [ ] **Task Decomposition UI:** Add a dedicated "Break down with AI" button directly inside `TasksPage.tsx` rows that pre-fills `AiCoachPage` with that task.
- [ ] **React Native Mobile Client & Push Notifications:** Reuse `/api/*` endpoints from a React Native client and connect FCM/APNs for `Reminder` push delivery.
- [x] **Voice Assistant Integration:** Implemented microphone capture (`useAudioRecorder`) + `POST /api/ai/voice` with Gemini speech transcription and Coach intent interpretation.

---

## 4. Key Commands Reference

```bash
npm run dev      # Starts Express MVC API (:4000) + Vite React proxy (:3000)
npm test         # Runs node:test unit tests for scheduling & analytics engines
npm run lint     # Runs TypeScript type checking (tsc --noEmit)
npm run build    # Builds production React bundle into dist/
npm start        # Runs Express API + serves built dist/ in production mode
```
