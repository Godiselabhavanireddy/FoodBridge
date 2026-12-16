# FoodBridge – Smart Surplus Food Redistribution Platform

FoodBridge is a full-stack web platform connecting **Donors**, **NGOs**, **Volunteers**, **Receivers**, and **Administrators** to rescue surplus food before expiry using live countdowns, Haversine geo-radius matching, WebSocket alerts, QR-verified pickups, and AI demand/surplus forecasting.

## Technology Stack

- **Frontend:** React 19, Vite, Bootstrap 5, Bootstrap Icons, STOMP/SockJS, `qrcode.react`, `html5-qrcode`
- **Backend:** Java 21, Spring Boot 4.2, Spring Security (JWT), Spring Data JPA, Spring WebSocket, Spring Scheduling
- **Database:** MySQL 8+ (auto-creates `foodbridge_db` if missing)

## Prerequisites

- **Java 21+** (`java -version`)
- **MySQL 8+** running on `localhost:3306` (default credentials `root` / `root`, overridable via environment variables)
- **Node.js 20+ & npm** (only needed when rebuilding the frontend)

## Quick Start (Single-Command Executable)

Build and launch the complete full-stack executable JAR (serving both REST APIs/WebSockets and the production React UI at `http://localhost:8080`):

```powershell
# 1. Build frontend + package executable Spring Boot JAR (runs all tests)
.\build-executable.ps1

# 2. Launch the application
.\start-foodbridge.ps1
```

Or double-click `start-foodbridge.bat` on Windows.

Once running, open **http://localhost:8080** in your browser.

### Environment Variable Overrides

| Variable | Default | Description |
|---|---|---|
| `PORT` | `8080` | HTTP server port |
| `DB_URL` | `jdbc:mysql://localhost:3306/foodbridge_db?createDatabaseIfNotExist=true&useSSL=false&allowPublicKeyRetrieval=true` | JDBC connection URL |
| `DB_USERNAME` | `root` | MySQL username |
| `DB_PASSWORD` | `root` | MySQL password |
| `JWT_SECRET` | Built-in dev key | HMAC-SHA256 secret (32+ chars recommended for production) |

## Development Mode (Hot Reload)

```powershell
# Terminal 1: Backend API
cd backend
.\mvnw.cmd spring-boot:run

# Terminal 2: Frontend Dev Server (proxies /api, /uploads, /ws to port 8080)
cd frontend
npm install
npm run dev
```

Frontend dev server runs at **http://localhost:5173**.

## Default Admin Account

On first startup, `DataInitializer` seeds a default system administrator if none exists:
- **Email:** `admin@foodbridge.org`
- **Password:** `Admin@1234`

## Main Features

- **5 Role Workspaces:** Donor, Receiver, NGO, Volunteer, and Admin Governance
- **Geo-Radius Discovery & Live Map Radar:** Haversine distance filtering and neighborhood hubs
- **Real-Time Alerts:** WebSocket (STOMP/SockJS) + in-app toast & notification center
- **Automated Expiry Lifecycle:** Scheduled background sweep marking expired listings & QR tokens
- **2-Stage QR Verification:** Camera & manual token verification for `PICKUP` and `DISTRIBUTION`
- **Trust & Safety Moderation:** End-to-end user reporting and Admin account verification/moderation
- **AI Surplus & Demand Insights:** Historical forecast & smart NGO match scoring
