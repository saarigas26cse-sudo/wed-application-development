# TraceBack — Lost & Found Matcher

A full-stack **Lost and Found Matcher** web application built with **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS**, and **Node.js built-in SQLite (`node:sqlite`)**.

It implements structured reporting, item media management, an automated multi-factor matching engine, role-based authentication, private ownership verification, full status lifecycle tracking with audit logs, and real-time in-app notifications.

---

## Core Features

1. **User Authentication & Role-Based Access (`USER`, `MODERATOR`, `ADMIN`)**
   - Salted `crypto.scrypt` password hashing with constant-time `timingSafeEqual` verification.
   - HMAC-SHA256 signed `HttpOnly` session cookies configured via `SESSION_SECRET`.
   - Role-based permissions protecting report edits, private evidence media, claim reviews, and the Admin/Moderator console.

2. **Structured Item Reporting (`ItemReport`)**
   - Dedicated lost/found reporting workflow capturing title, category, brand/model, primary & secondary color, description, distinguishing marks, private serial/locker note, location zone, specific spot, incident date/time, optional reward, and contact reveal preference.
   - Input validation via `zod` on every mutating API endpoint.

3. **Item Media Management (`ItemMedia`)**
   - Multi-image upload (JPG, PNG, WebP, GIF, validated MIME type & size limit).
   - Supports **private evidence media** served exclusively through authenticated `/api/media/[id]` authorization checks.
   - Includes clean, offline-ready SVG illustrations in `public/demo-media/` for seeded demo items.

4. **Automated Matching Engine**
   - Runs automatically when reports are created or updated, plus on-demand via **Re-run Matcher** (per-report, user scope, or global staff scan).
   - Weighted 100-point scoring across **6 factors**:
     - Category match / related category (25 pts)
     - Description, title & marks keyword + bigram overlap (25 pts)
     - Primary / secondary color & color-family similarity (15 pts)
     - Location zone & adjacency graph proximity (15 pts)
     - Temporal plausibility & day proximity (10 pts)
     - Brand / model match (10 pts)
   - Stores detailed score breakdowns, promotes `OPEN` items to `MATCHED`, and notifies both parties automatically.

5. **Search & Filtering**
   - Full-text search across title, description, brand, category, zone, room detail, and distinguishing marks.
   - Filters for Lost/Found type, category, color, location zone, lifecycle status, date range, sorting, and "My Reports".

6. **Private Ownership Verification (`Claim`)**
   - Finders attach secret verification questions; expected answers are normalized and stored as salted `scrypt` + HMAC token hashes (never exposed publicly).
   - Claimants submit private answers, proof descriptions, and optional private photo evidence.
   - Reviewers see a private answer similarity score and can **Approve**, **Request More Info**, or **Reject**. Contact details are unlocked *only* upon approval.

7. **Status Lifecycle & Notifications**
   - Complete item lifecycle: `OPEN` → `MATCHED` → `UNDER_REVIEW` → `CLAIMED` → `RETURNED` → `CLOSED` / `ARCHIVED`.
   - Every transition records an immutable `status_events` audit entry and triggers targeted in-app notifications with live unread badge counts.

---

## Project Structure

```text
├── public/
│   └── demo-media/          # Offline SVG illustrations for seeded reports
├── src/
│   ├── app/
│   │   ├── api/             # REST API route handlers (auth, items, media, matches, claims, notifications, admin, stats)
│   │   ├── admin/           # Staff analytics, global matcher & role management console
│   │   ├── claims/          # Private ownership verification inbox
│   │   ├── items/           # Search/filter explorer & item detail page ([id])
│   │   ├── login/           # Sign-in page (+ local demo account quick-fill)
│   │   ├── matches/         # Automated matching engine dashboard
│   │   ├── notifications/   # Notification center
│   │   ├── register/        # Account registration
│   │   ├── report/          # Structured item reporting wizard
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx         # Landing page with live metrics
│   ├── components/          # AuthProvider, Navbar, Footer, ItemCard, MatchScoreCard, StatusBadge
│   └── lib/                 # db, seed-data, matcher, security, auth, notifications, serializers, validation, constants, types
├── .env.example
├── .gitignore
├── next.config.ts
├── package.json
├── tailwind.config.ts
└── tsconfig.json
```

---

## Local Setup

### Prerequisites
- **Node.js `>= 22.13.0`** (uses Node's built-in `node:sqlite` — no native C++ compilation or external DB required)
- **npm**

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and set a strong `SESSION_SECRET`:
```bash
cp .env.example .env.local
```
Generate a secret with Node:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

| Variable | Default | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_NAME` | `TraceBack` | Display name for the app |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` | Public base URL |
| `SESSION_SECRET` | *(required in prod)* | HMAC secret for signing session cookies |
| `SESSION_TTL_HOURS` | `168` | Session lifetime in hours |
| `DATABASE_PATH` | `./data/lostfound.db` | Local SQLite database file path |
| `UPLOAD_DIR` | `./data/uploads` | Directory for user-uploaded item media |
| `MAX_UPLOAD_MB` | `5` | Max allowed image upload size (MB) |
| `MATCH_MIN_SCORE` | `30` | Minimum score to persist a candidate match |
| `MATCH_MEDIUM_SCORE` | `48` | Medium-confidence threshold |
| `MATCH_HIGH_SCORE` | `70` | High-confidence threshold |

### 3. Run the Application
The SQLite schema and realistic sample dataset initialize automatically on the first request.

```bash
# Development server
npm run dev

# Type-check & production build
npm run typecheck
npm run build
npm run start
```

Open **http://localhost:3000** in your browser.

---

## Local Seeded Evaluation Accounts

On a fresh database, these sample accounts are seeded automatically for testing all roles and workflows (also available as quick-fill buttons on `/login`):

| Role | Email | Password |
| --- | --- | --- |
| `ADMIN` | `admin@traceback.local` | `AdminPass123!` |
| `MODERATOR` | `mod@traceback.local` | `ModPass123!` |
| `USER` | `maya@traceback.local` | `UserPass123!` |
| `USER` | `liam@traceback.local` | `UserPass123!` |

> **Security Note:** These sample credentials are strictly for local evaluation. Remove or change them before deploying to a public environment.
