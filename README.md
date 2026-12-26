# CareConnect

> Student repository — Rahul M (`24BIT097`)

---

## 1. Application Name

**CareConnect** — Community Childcare Exchange & Volunteering Platform (*"Together, we care."*)

---

## 2. Application ID

`com.careconnect.app`

---

## 3. Application Features

- **Responsive Design System & Landing Page**
  - Consistent buttons, form fields, cards, modals (bottom sheets on mobile, centered dialogs on tablet/desktop), loading skeletons, and empty/error states.
  - Light & dark theme support across phones, tablets, and computers.
  - Sticky top navigation bar linking to Home, About, Opportunities, How it Works, and Contact, with community benefits, testimonials, and footer contact details.
- **Registration, Sign In & Role-Based Access**
  - Parent and caregiver sign-up with full name, email, phone, password (live strength meter), neighbourhood, role, and optional photo upload (PNG/JPEG/WebP up to 2 MB).
  - Salted `scrypt` password hashing and duplicate email blocking.
  - Email/password login, remembered `HttpOnly` sessions (30 days or 12 hours), logout, and single-use password reset flow.
  - Separate protected dashboards for **Parents**, **Caregivers**, and **Administrators**.
- **Parent Dashboard**
  - Live counters for total, pending, accepted, active, and completed childcare exchanges.
  - Recent updates, new caregiver offers (`Accept` / `Decline`), notifications, and quick **+ Post New Request** button.
- **Caregiver Dashboard**
  - Live counters for total offers, open parent requests, pending replies, active and completed exchanges.
  - Calendar preview, recent activity, **Send Offer** workflow, and quick **+ Share Availability** button.
- **User Profiles & Community Directory**
  - View and edit name, email, phone, photo, neighbourhood, bio, experience, skills, availability, and password.
  - Searchable, filterable directory cards showing photo, role, neighbourhood, intro, experience, availability, and verification badge while keeping private email and phone hidden.
- **Connections**
  - Send, accept, reject, cancel, and remove connection requests with duplicate prevention and self-connect blocking.
- **Childcare Requests & Explore Opportunities**
  - Full request form (title, description, date, start/end times, number of children, age range, neighbourhood, type of help needed, special notes) with a confirmation review step and owner-only edit/delete.
  - Searchable, sortable, filterable (date, location, status) opportunities page with **Load More** pagination and a role-aware **Request Details** page.
- **Explore Caregivers (Caregiver Help Offers)**
  - Caregivers can post, edit, and remove offers of help with dates, time slots, neighbourhood, experience, skills, preferred ages, and notes, displayed with verified badges and average star ratings.
- **Exchange Lifecycle Management**
  - Smooth stage transitions (`pending` → `accepted` → `in_progress` → `completed`, plus `rejected` and `cancelled`) with saved timestamps and dual-dashboard sync.
- **Private Messaging & Notifications**
  - Conversation list with timestamps and unread indicators, restricted to connected members or accepted exchange partners (respecting user blocks).
  - Notification bell with unread badge, update history, and single/bulk mark-as-read.
- **Availability Calendar**
  - Weekly and monthly views for caregiver availability slots with automatic time-overlap prevention.
- **Reviews & Ratings**
  - Post-exchange 1–5 star ratings and written feedback (once per completed exchange), aggregated on caregiver profiles.
- **Safety, Privacy & Administrator Console**
  - Caregiver verification badges, reporting tool for suspicious profiles/requests/offers, user blocking, safety guidelines page, contact-sharing consent toggle, and child privacy reminders (exact addresses and children's personal info are never shown publicly).
  - Admin overview with live platform counts, activity breakdown chart, searchable/filterable user management, suspend/restore accounts, verification toggles, unsafe listing removal, report queue resolution, and full action audit log.

---

## 4. End Users

| Role | Purpose |
| :--- | :--- |
| **Parents** | Post childcare requests, browse verified caregivers and availability calendars, review offers, connect and chat privately, manage exchange stages, and leave ratings after completed exchanges. |
| **Caregivers** | Browse open parent requests, send offers, publish availability slots and help offers, manage connections and private chats, track active/completed exchanges, and build trust through verification and ratings. |
| **Administrators** | Monitor live platform statistics and activity charts, search/filter users, verify caregivers, suspend or restore accounts, moderate/remove unsafe listings, resolve safety reports, and review the audit log. |
| **Visitors (Guests)** | Explore the landing page, safety overview, community directory (public fields only), and open opportunities before registering or signing in. |

---

## 5. Technical Flow

```mermaid
flowchart LR
    User["Mobile APK (Capacitor WebView) / Web Browser"] --> UI["React 19 + Vite Frontend (Source-Code/client)"]
    UI -->|"/api/* (JSON + HttpOnly Session Cookie)"| API["Express 5 REST API (Source-Code/server)"]
    API --> Auth["Auth & RBAC Middleware (scrypt + SHA-256 Sessions)"]
    Auth --> DB["SQLite Database (node:sqlite · app.db)"]
```

1. **Client Layer (`Source-Code/client/`):**
   - Built with **React 19**, **Vite 6**, and a responsive CSS token-based design system (`tokens.css`, `global.css`, `landing.css`).
   - All API requests go through `src/api.js` with `credentials: 'include'` so session cookies are sent automatically.
   - In local dev, Vite proxies `/api` requests to `http://localhost:5000`.
   - Packaged into an installable Android APK (`apk/careconnect-1.0.0.apk`, package ID `com.careconnect.app`) via **Capacitor**.
2. **Server Layer (`Source-Code/server/`):**
   - **Express 5** server organized across `src/index.js` (core auth, profiles, directory, connections, requests, dashboards) and `src/extendedRoutes.js` (caregiver offers, lifecycle, messaging, notifications, calendar, reviews, safety/privacy, admin console).
   - Security handled by `src/auth.js` (salted `scrypt` password hashing + timing-safe verification) and `src/session.js` (opaque tokens hashed with SHA-256, `HttpOnly; SameSite=Lax` cookies, `requireAuth` and `requireRole` middleware, automatic revocation on logout/password reset/suspension).
3. **Database Layer (`Source-Code/server/data/app.db`):**
   - Powered by Node's built-in **`node:sqlite`** (`DatabaseSync`) with WAL mode and foreign keys enabled.
   - Core tables: `users`, `sessions`, `password_resets`, `care_requests`, `care_offers`, `caregiver_help_offers`, `caregiver_availability`, `connections`, `messages`, `notifications`, `activity_updates`, `reviews`, `reports`, `blocks`, and `admin_audit_logs`.
   - Schema initialization and safe migrations run automatically on startup via `src/db.js`, and demo records are loaded idempotently via `npm --prefix Source-Code/server run seed`.
4. **End-to-End Request Lifecycle:**
   - User signs up / logs in → server creates a hashed session in `sessions` and sets an `HttpOnly` cookie → client routes the user to their role-protected dashboard (**Parent**, **Caregiver**, or **Admin**).
   - Parent posts a request (`pending`) → Caregiver sends an offer → Parent accepts (`accepted`) → private messaging unlocks → exchange moves to `in_progress` and `completed` (saving timestamps & updating both dashboards) → participants submit a 1–5 star review.

---

### Quick Start & APK Location

- **Run locally:** `cd Source-Code && npm run dev` (Web: `http://localhost:5173`, API: `http://localhost:5000`)
- **Full setup guide:** [Source-Code/SETUP_GUIDE.md](Source-Code/SETUP_GUIDE.md)
- **Built Android APK:** `apk/careconnect-1.0.0.apk` (`com.careconnect.app`, 4.64 MB)
