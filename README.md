# CasaBatangueño — Apartment & Dormitory Rental Management System

A full-stack web application for browsing verified apartment, dormitory, boarding house, and room rentals around Alangilan, Batangas City, submitting online rental applications with email confirmation, and managing properties, tenants, billing, expenses, and financial reports.

---

## Features

### Public Marketplace & Application Flow
- **Multi-page public site**: Home (`/`), Find a Rental (`/rentals.html`), How it Works (`/how-it-works.html`), and About / FAQ (`/about.html`).
- **Search, Filters & Interactive Map**: Filter listings by keyword, property type, monthly price range, occupant capacity, amenities, and room availability alongside an interactive Leaflet map.
- **Property Details & Room Availability**: View photo galleries, amenities, house rules, live bed/room availability, and mini-map locations.
- **Online Rental Application**: Fixed `+63` Philippine mobile prefix (`9** *** ****`) formatting, pre-filled details for signed-in customers, and automatic confirmation email delivery with single-use verification links and a resend option.

### Unified Authentication & User Profiles
- **Navbar Login Overlay & Standalone Login (`/login.html`)**: Unified sign-in modal and page supporting email/password login, customer `@gmail.com` registration, password visibility toggles (`Show` / `Hide`), and **Sign in with Google** (verified on the server via Firebase ID tokens).
- **Role-Based Routing**: Automatically routes `customer` accounts to `/customer.html` and `owner`, `admin`, and `staff` accounts to `/owner.html`.
- **Navbar Profile Menu**: Replaces the Login button after sign-in with the user's avatar (using their Google profile photo when available, or `/assets/aistudio/image_20c07129.png` by default), role badge, portal shortcuts, and log out.

### Customer Portal (`/customer.html`)
- **My Applications**: Track application statuses (`Pending`, `Approved`, `Reserved`, `Rejected`, `Completed`, `Cancelled`), inspect assigned rooms, and cancel `Pending` or `Approved` applications.
- **My Payments**: View rent billing records, balances, payment statuses, and open printable official receipts.
- **My Profile**: Update display name and contact number, and change or set a local account password.

### Owner · Admin · Staff Portal (`/owner.html`)
- **Dashboard & Analytics**: Occupancy, expected rent, collected revenue, pending/overdue balances, expenses, and net income KPIs with Chart.js visualizations and date-range filters (`today`, `week`, `month`, `year`, `custom`).
- **Operations Management**:
  - **Properties & Buildings** *(Owner / Admin)*: Create, edit, publish/unpublish, and delete properties and buildings.
  - **Rooms**: Manage room types, floors, bed capacities, monthly rates, and maintenance statuses with automatic bed recalculation.
  - **Tenants**: Track active and former tenants, room assignments, move-ins, and move-outs.
  - **Applications**: Review applicant details, assign rooms, update statuses, and convert approved/reserved applications into active tenants.
  - **Billing & Expenses**: Record monthly rent payments (auto-computing `Paid`, `Partial`, `Pending`, `Overdue`), generate printable receipts, and log property expenses.
  - **Financial Reports**: Export summaries to PDF (`jsPDF`) and Excel (`SheetJS`).
  - **System Users & Demo Reset**: Manage portal users (`Admin`) and reset sample data (`Owner` / `Admin`).

---

## Tech Stack

- **Frontend**: Semantic HTML5, CSS3, Vanilla JavaScript, Leaflet, Chart.js, jsPDF, SheetJS (`xlsx`)
- **Backend**: Node.js, Express
- **Authentication & Email**: `jsonwebtoken`, `bcryptjs`, `firebase-admin`, `nodemailer`
- **Persistence**: JSON file store (`server/db.js` seeded from `server/seed.json` into `server/data/store.json`), plus reference MySQL schema and seed scripts in `database/`

---

## Project Structure

```text
.
├── .env.example                 # Environment variable template
├── package.json                 # Scripts and dependencies
├── firebase-applet-config.json  # Firebase web configuration for Google Sign-In
├── database/
│   ├── schema.sql               # Reference SQL schema
│   └── seed.sql                 # Reference SQL seed data
├── server/
│   ├── server.js                # HTTP server entry point (port 3000)
│   ├── app.js                   # Express API routes and middleware
│   ├── db.js                    # JSON store loader, auto-increment IDs, room recalculation
│   ├── mailer.js                # Nodemailer SMTP confirmation email sender
│   └── seed.json                # Initial demo properties, rooms, tenants, payments, users
└── public/
    ├── index.html               # Landing page and featured rentals
    ├── rentals.html             # Searchable rentals catalog & interactive map
    ├── how-it-works.html        # Step-by-step rental guide
    ├── about.html               # About & FAQ page
    ├── login.html               # Standalone unified login & customer registration page
    ├── customer.html            # Customer portal
    ├── owner.html               # Staff / Owner / Admin management portal
    ├── assets/aistudio/         # Default user avatar image
    ├── images/                  # Property & hero images
    ├── css/                     # Shared, public, customer, and owner stylesheets
    └── js/                      # Client modules (common, layout, site, login, customer, owner)
```

---

## Setup & Running Locally

### 1. Install Dependencies
Requires **Node.js 18+**.

```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and fill in your values:

```env
PORT=3000
JWT_SECRET=replace-with-a-strong-random-secret
APP_URL=http://localhost:3000

# Optional SMTP settings for application confirmation emails
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
SMTP_FROM=CasaBatangueño <your-email@gmail.com>
```

> **Note:** If `SMTP_*` variables are left empty, rental applications still save normally, and email confirmation delivery will wait until SMTP credentials are configured. For Google Sign-In, ensure `firebase-applet-config.json` is present at the project root with Firebase Authentication (Google provider) enabled.

### 3. Start the Server

```bash
# Development (auto-reloads on server changes)
npm run dev

# Production
npm start

# Syntax verification
npm run build
```

Open `http://localhost:3000` in your browser.

---

## Demo Accounts

| Role | Email | Password | Portal |
| :--- | :--- | :--- | :--- |
| **Customer** | `customer@gmail.com` | `Papi123!` | `/customer.html` |
| **Owner** | `owner@casa-bat.com` | `Owner123!` | `/owner.html` |
| **Admin** | `admin@casa-bat.com` | `Admin123!` | `/owner.html` |
| **Staff** | `staff@casa-bat.com` | `Staff123!` | `/owner.html` |

---

## API Overview

- **Auth**: `POST /api/auth/login`, `POST /api/auth/register`, `POST /api/auth/google`, `GET /api/auth/firebase-config`, `GET /api/auth/me`
- **Public**: `GET /api/public/properties`, `GET /api/public/properties/:id`, `POST /api/public/applications`, `GET /api/public/applications/confirm`, `POST /api/public/applications/resend-confirmation`
- **Customer**: `GET /api/customer/applications`, `PATCH /api/customer/applications/:id/cancel`, `GET /api/customer/payments`, `PUT /api/customer/profile`, `PUT /api/customer/password`
- **Management**: `/api/dashboard/summary`, `/api/properties`, `/api/buildings`, `/api/rooms`, `/api/tenants`, `/api/applications`, `/api/payments`, `/api/expenses`, `/api/reports/financial`, `/api/users`, `POST /api/demo/reset`
