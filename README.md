# stock'O – Multi-Tenant Inventory & Supply Chain Platform

A full-stack B2B stock management platform connecting local businesses, factories, and delivery partners.

> **This package includes security & quality improvements** applied on top of the original MVP
> (rate limiting, stronger passwords, shorter JWTs, refresh endpoint, security headers, cleaned secrets).

## Tech Stack

- **Backend**: Python 3.11+ / FastAPI / SQLAlchemy 2 / MySQL
- **Frontend**: React 19 / TypeScript / Vite
- **Auth**: JWT (short-lived access + refresh) with rate limiting
- **Multi-tenancy**: Shared schema + `tenant_id`

## Security improvements in this build

| Area | Change |
|------|--------|
| Secrets | `.env` removed from distribution. Use `.env.example` only. |
| JWT | Access token lifetime reduced to **30 minutes**. Refresh endpoint added. |
| Passwords | Minimum 8 chars + upper + lower + digit + special character. |
| Rate limiting | Login (8 / 5 min) and forgot-password (3 / 10 min) per IP. |
| Headers | `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, HSTS (prod). |
| CORS | Explicit methods & headers (no wildcard). |
| Docs | Swagger/ReDoc disabled when `APP_ENV=production`. |
| Frontend | Automatic token refresh interceptor; better 429 handling. |
| Email verification | Registration requires clicking a confirmation link before login. |

> **Still recommended for production**
> - Generate a strong `SECRET_KEY` (`python -c "import secrets; print(secrets.token_urlsafe(64))"`)
> - Use HTTPS + reverse proxy
> - Replace in-memory rate limiter with Redis / SlowAPI
> - Store tokens in httpOnly cookies if you move away from pure Bearer
> - Add Alembic migrations instead of `create_all`
> - Never commit real credentials

## Quick Start

### 1. Database (MySQL)

```sql
CREATE DATABASE stovko CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Run the schema script:

```bash
# File → Open SQL Script → database/stovko_schema.sql
```

### 2. Backend

```bash
cd backend

python -m venv venv
# Windows: venv\Scripts\activate
source venv/bin/activate

pip install -r requirements.txt

# Create your local env file
cp .env.example .env
# Edit .env → set DATABASE_URL and a strong SECRET_KEY

python seed.py
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

API docs: http://localhost:8000/docs

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open: http://localhost:5173

## Demo Accounts

| Role     | Email                   | Password     |
|----------|-------------------------|--------------|
| Admin    | admin@stovko.co.za      | Admin@123    |
| Factory  | factory@stovko.co.za    | Factory@123  |
| Business | shop@stovko.co.za       | Shop@123     |

> Demo passwords meet the new complexity rules. Change them after first login in any shared environment.

## Features

### Admin Portal
- Register / approve Organisations (Business, Factory, Delivery)
- View tenants and platform overview
- Dashboard with platform stats

### Business Portal
- Inventory management with low-stock awareness
- Browse factory product catalog + shopping list
- Place orders to factories
- Track order status
- CSV-friendly product catalog viewing

### Factory Portal
- Manage product catalog + stock levels
- CSV bulk import (name, sku, unit, base_price, cost_price, initial_stock, barcode, description)
- Receive and process orders
- Dashboard with revenue & order stats

### Shared
- JWT authentication with tenant context (`X-Tenant-ID`)
- Role-based navigation
- Modern purple stock'O UI
- Token refresh support

## API Overview

| Method | Endpoint                    | Description                |
|--------|-----------------------------|----------------------------|
| POST   | /api/v1/auth/login          | Login (rate limited)       |
| POST   | /api/v1/auth/refresh        | Refresh access token       |
| GET    | /api/v1/auth/me             | Current user + tenants     |
| POST   | /api/v1/auth/register       | Register (sends verify email)|
| POST   | /api/v1/auth/verify-email   | Confirm email via token    |
| POST   | /api/v1/auth/resend-verification | Resend verification link |
| POST   | /api/v1/auth/forgot-password| Temporary password email   |
| POST   | /api/v1/tenants             | Create org (admin)         |
| GET    | /api/v1/tenants             | List orgs                  |
| POST   | /api/v1/products            | Create product (factory)   |
| POST   | /api/v1/products/import-csv | Bulk CSV import            |
| GET    | /api/v1/products            | List products              |
| GET    | /api/v1/inventory           | List inventory (business)  |
| POST   | /api/v1/inventory/{id}/adjust | Adjust stock             |
| POST   | /api/v1/orders              | Place order (business)     |
| GET    | /api/v1/orders              | List orders                |
| PATCH  | /api/v1/orders/{id}/status  | Update order status        |
| GET    | /api/v1/dashboard/stats     | Dashboard data             |

All authenticated endpoints accept `Authorization: Bearer <token>` and optionally `X-Tenant-ID: <uuid>`.

## Project Structure

```
Stovko/
├── database/
│   └── stovko_schema.sql
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── core/          # config, security
│   │   ├── utils/         # rate_limit
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── api/v1/
│   │   └── db/
│   ├── seed.py
│   ├── requirements.txt
│   └── .env.example       # ← copy to .env (never commit .env)
└── frontend/
    ├── src/
    │   ├── pages/
    │   ├── layouts/
    │   ├── lib/           # api client + auth (with refresh)
    │   └── assets/
    └── package.json
```

## Changelog (security & quality pass)

- Removed committed secrets / real `.env`
- Added `.env.example` with safe placeholders
- Access token TTL → 30 minutes + `/auth/refresh`
- Password strength validation (backend + schema)
- IP-based rate limiting on login & forgot-password
- Security response headers middleware
- Tighter CORS configuration
- Frontend automatic token refresh
- Improved Settings page with security notes
- Email verification flow (register → verify link → login)
- Docs disabled in production mode

---

Built for South African B2B supply-chain workflows.
