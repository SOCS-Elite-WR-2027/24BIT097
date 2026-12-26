# CareConnect — Setup & Launch Guide

Full-stack community childcare exchange platform built with **React + Vite** (`client/`) and **Express 5 + SQLite** (`server/`).

## Prerequisites

- **Node.js 22+** (uses built-in `node:sqlite`, zero external database server required)
- **npm**

## Folder Structure

```text
Source-Code/
  package.json          # Convenience runner for both client & server
  client/               # React + Vite frontend (http://localhost:5173)
  server/               # Express 5 API + SQLite DB (http://localhost:5000)
    data/app.db         # Auto-created local SQLite database (gitignored)
    src/
      db.js             # Schema, migrations & default admin seed
      auth.js           # Salted scrypt hashing & validation
      session.js        # HttpOnly session cookies & RBAC middleware
      index.js          # Core auth, directory, connections & requests API
      extendedRoutes.js # Caregiver offers, messaging, calendar, reviews, safety & admin
      seed.js           # Idempotent sample data loader
```

## Quick Start

1. **Install dependencies** (from `Source-Code/`):
   ```powershell
   npm run install:all
   npm install
   ```

2. **Environment files**:
   - Copy `server/.env.example` → `server/.env` (already configured locally).
   - Copy `client/.env.example` → `client/.env` (already configured locally).

3. **Load sample data** (safe to re-run):
   ```powershell
   npm --prefix server run seed
   ```

4. **Run both client & server together**:
   ```powershell
   npm run dev
   ```
   - Website: http://localhost:5173
   - API Server: http://localhost:5000
   - Health check: http://localhost:5000/api/health

## Demo Accounts

| Role | Email | Password |
| :--- | :--- | :--- |
| Administrator | `admin@careconnect.org` | `Admin!2026` |
| Parent | `ananya.sharma@careconnect.local` | `Care!2026` |
| Caregiver | `priya.nair@careconnect.local` | `Care!2026` |

## Key Features

- **Design system & responsive landing page** (phone, tablet, desktop; light & dark mode)
- **Auth & RBAC**: registration with strength meter, email/password login, remembered `HttpOnly` sessions, password reset, logout, and protected dashboards for Parents, Caregivers, and Admins
- **Profiles & Directory**: editable profiles with photo upload, password change, searchable community directory (hides private email/phone)
- **Connections & Requests**: duplicate/self-connect blocking, full request create/edit/delete with review step, role-aware request details page
- **Explore Caregivers**: post, edit, delete, and filter caregiver offers of help
- **Exchange Lifecycle**: `pending` → `accepted` → `in_progress` → `completed` (plus `rejected` / `cancelled`) with timestamps
- **Private Messaging**: conversation list, timestamps, unread badges (connected members & accepted exchange partners only)
- **Notifications Bell**: unread count badge, polling history, single & bulk mark-as-read
- **Availability Calendar**: weekly/monthly views with automatic overlap prevention
- **Reviews & Ratings**: 1–5 star ratings and comments once per completed exchange
- **Safety, Privacy & Admin**: verification badges, contact-sharing consent, user blocking, safety reports, admin overview charts, account suspend/restore, listing moderation, and full audit log

## Production Build

```powershell
npm run build:client
npm run start:server
```
