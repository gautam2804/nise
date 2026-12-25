# NISE Digital Knowledge Platform

Standalone **React + Node.js/Express + MySQL** web platform for the **National Institute of Skill Education (NISE)**, built to run completely independently from the WordPress site (`https://niseskill.com/`) with zero plugin or database conflicts.

## Architecture Overview
- **`client/`** — React + Vite + React Router + `pdfjs-dist` (deploys to **Cloudflare Pages** via GitHub).
- **`server/`** — Node.js + Express + `mysql2` + `pdf-lib` DRM Engine (connects to **Hostinger MySQL**).
- **`server/storage/materials/`** — Private PDF storage directory (never exposed as public static files).

## Key Features Implemented
1. **Storefront & Dual-Track Navigation** (matching `niseskill.com` branding):
   - **MSBTE Academic Track** (`FR`, `FS`, `ADIS`, `EZ`) and **Industries Track** + all **16 Knowledge Categories**.
2. **DRM-Protected Web Reader** (Free, Zero 3rd-Party SaaS Fees):
   - No raw `.pdf` download links.
   - Pages are extracted singly on the server via `pdf-lib` with **dynamic per-student watermarks** (Name, Student ID, Email, Mobile, Timestamp) burned into the page bytes and streamed with short-lived HMAC tokens.
   - Rendered to HTML5 `<canvas>` in React (`pdfjs-dist`), with copy/print/save-as/context-menu blocked, window-blur privacy protection, license expiry dates, and max-device active session limits (`user_sessions`).
3. **Unified Student Account + Smart Mock Test Flow**:
   - Students register once for purchases and MCQ Mock Tests.
   - If an already-registered student tries to register again on the Mock Test portal, they are prompted to proceed directly to Mock Test Login (with CAPTCHA) using their existing credentials.
   - Timed MCQ Exam Runner with Question Palette (`Not Answered`, `Answered`, `Current Question`, `Marked for Review`) and instant detailed review.
4. **Admin Dashboard**:
   - KPI overview, 16 Categories view, Material CRUD with private PDF upload, Orders/Payments view, Customer Device Session Reset, DRM License Expiry/Revocation controls, Reader Audit Trail, and Mock Test Question Bank management.

---

## Quick Setup (Zero-Config Local Testing — No MySQL Required Yet)

By default, the backend uses Node's built-in local SQLite database (`server/storage/nise_local.db`) and auto-seeds everything on first start:
```bash
cd e:\NISE
npm run dev
```
This launches **both** the Express API (`http://localhost:5000`) and React frontend (`http://localhost:5173`) together!
- **Test Student**: `student@niseskill.com` / `Student@123`
- **Test Admin**: `admin@niseskill.com` / `Admin@123`

---

## Connecting Hostinger MySQL Later (Production)

### 1. Configure Hostinger MySQL
1. In **Hostinger hPanel -> Databases -> Management**, create a MySQL database (e.g., `u123456_nise`).
2. In **Remote MySQL** (if running the Node server locally or on Render/Railway), allow your IP or `%`.
3. Copy `server/.env.example` to `server/.env`, set `DB_CLIENT=mysql`, and fill in your Hostinger MySQL credentials:
   ```env
   PORT=5000
   CLIENT_ORIGIN=http://localhost:5173
   DB_HOST=your_hostinger_mysql_host
   DB_PORT=3306
   DB_USER=your_hostinger_db_user
   DB_PASSWORD=your_hostinger_db_password
   DB_NAME=your_hostinger_db_name
   JWT_SECRET=replace_with_random_64_char_secret
   DRM_TOKEN_SECRET=replace_with_different_64_char_secret
   ```

### 2. Initialize Database Schema, Sample PDFs & Test Accounts
```bash
cd server
npm install
npm run db:init
npm run dev
```
This automatically applies `server/src/db/schema.sql`, generates sample multi-page PDFs in `server/storage/materials/`, seeds all 16 categories, sample materials, 2 mock tests, and creates:
- **Test Student**: `student@niseskill.com` / `Student@123` (pre-unlocked with 1 demo handout so you can test the DRM reader immediately!)
- **Test Admin**: `admin@niseskill.com` / `Admin@123`

### 3. Run the React Frontend
```bash
cd client
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## Free Deployment Guide

### Frontend -> Cloudflare Pages (via GitHub)
1. Push this repo to GitHub.
2. In **Cloudflare Dashboard -> Workers & Pages -> Create -> Pages -> Connect to Git**, select your repo:
   - **Framework preset**: `Vite`
   - **Root directory**: `client`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
   - **Environment variable**: `VITE_API_URL=https://your-backend-api-url/api`
3. Attach your custom subdomain (e.g., `portal.niseskill.com` via Cloudflare DNS CNAME).
4. `client/public/_redirects` is already included for clean SPA routing.

### Backend API -> Free Node Host (e.g., Render / Hostinger Node / Railway)
- Root directory: `server`
- Start command: `npm start`
- Set `CLIENT_ORIGIN=https://portal.niseskill.com` and your Hostinger MySQL env vars.

### WordPress Header Integration (`https://niseskill.com/`)
In WordPress Admin -> **Appearance -> Menus** (or **Royal Elementor Addons** header template):
- Add a Custom Link menu item:
  - **URL**: `https://portal.niseskill.com/`
  - **Navigation Label**: `Knowledge Platform`
