# YoTrack — Vehicle Tracking Platform

> Master project documentation. Keep this file concise. It contains stable architecture, product rules, and permanent project context.
>
> **AI rule:** Do not turn this file into a history log. Record completed work in `CHANGELOG.md`, active state in `CURRENT_STATE.md`, known bugs in `KNOWN_ISSUES.md`, and architectural decisions in `DECISIONS.md`.

## 1. Overview

YoTrack is a professional vehicle tracking and fleet management SaaS platform for the Pakistani market. It operates as a GPS tracking service provider, offering B2B fleet tracking solutions.

### B2B Model

`YoTrack → Organization → Users → Vehicles`

Organizations have multiple users/roles and strict tenant isolation. One organization must never access another organization's data.

## 2. Current Product Scope

- GPS vehicle tracking (live + history)
- Vehicle/fleet management
- B2B multi-tenant organizations
- Role-based access (internal staff + client org users)
- Live vehicle state
- Historical telemetry data and trip detection
- Admin portal (production)
- Client portal (org users, permission-controlled)
- Driver behavior scoring
- Alerts and geofences
- POIs
- Vehicle maintenance service history and due reminders
- Mobile client app (Expo SDK 57)
- Public website planned

## 3. Device

| Field | Value |
|---|---|
| Brand | Auto Telematics Pvt. Ltd. |
| Model Label | ATS-GO |
| Protocol Model | GT06 (verified against captured production frames) |
| Test IMEI | 352312094973289 |
| SIM Operator | Ufone (Postpaid) |
| Voltage | 9-90V |
| Connection | Direct hardwire (3 wires) |
| Positioning | GPS + BDS + LBS |

### GT06 Protocol

- Transport: TCP over GPRS
- Format: Binary short frames, header `0x7878`
- CRC: CRC-ITU/X-25 (`0x8408`, initial/final XOR `0xFFFF`)
- Gateway port: `5023`
- CRC covers the length field through the packet serial number; checksum bytes are high-byte first.

### Device Reconfiguration SMS

```text
SERVER,1,[your-domain],5023,0#
```

## 4. Architecture

```text
ATS-GO Device
    ↓ TCP / GT06 / Port 5023
apps/gateway — TCP Gateway + GT06 Decoder
    ↓
apps/api — NestJS REST API + WebSocket
    ↓              ↓
PostgreSQL       Redis
(all data)       (live state/cache)
    ↓
apps/admin  — React Admin Portal (Vercel)
apps/portal — React Client Portal (Vercel, same build)
apps/mobile — React Native + Expo client app
apps/website — Next.js (planned)
```

### Core architectural rules

- PostgreSQL is the persistent source of truth.
- Redis is for live state/cache only.
- Tenant isolation must be enforced at API + database level.
- Gateway validates device IMEI before processing.
- All API input must be validated.
- `synchronize: false` — all schema changes via SQL migration files.
- Do not change core architecture without recording the decision in `DECISIONS.md`.

## 5. Tech Stack

| Layer | Technology |
|---|---|
| TCP Gateway | Node.js 22 (`net`) |
| API | NestJS 10 |
| Database | PostgreSQL |
| Cache / Live State | Redis |
| Real-time | Socket.io via NestJS |
| Admin / Portal | React 18 + Vite + TypeScript |
| Map | react-leaflet v4 + OpenStreetMap |
| Mobile | React Native + Expo SDK 57 |
| Website | Next.js (planned) |
| Package Manager | pnpm workspaces |
| Language | TypeScript |

## 6. Project Structure

```text
yotrack/
├── apps/
│   ├── gateway/
│   ├── api/
│   │   └── migrations/  ← SQL migration files (0NN_description.sql)
│   ├── admin/
│   └── portal/
├── packages/
│   ├── types/           ← resolves from src/index.ts (not dist)
│   ├── protocol/
│   └── utils/
├── PROJECT.md
├── AI_RULES.md
├── CURRENT_STATE.md
├── CHANGELOG.md
├── DECISIONS.md
└── KNOWN_ISSUES.md
```

## 7. UI / Design System

| Decision | Value |
|---|---|
| Theme | Clean Light |
| Brand Color | Red — `#dc2626` |
| Icon Library | Tabler Icons (outline only) |
| Status Style | Colored left border + colored text (no pills/badges) |
| Map | react-leaflet v4, OpenStreetMap tiles |
| Sidebar | Icon-only, 56px |
| Tables | Simple border, no alternating rows |
| Mobile | Responsive |
| Language | English only in all UI copy |
| Emoji | Never used as UI icons or decorations |

## 8. Roles & Permissions

### Internal Staff (admin portal)

| Role | Access |
|---|---|
| `super_admin` | Everything — all orgs, all data |
| `admin` | YoTrack operations — orgs, devices |
| `ops` | Operational access |
| `live_ops` | Live map, live state |
| `agent` | Customer-facing support |
| `chat_support` | Chat/support access |
| `viewer` | Read-only |

### Client Organization Users (client portal)

| Role | Access |
|---|---|
| `client_owner` | B2B primary login with fixed full-org access |
| `client_super_admin` | Full org access |
| `client_admin` | Most org features |
| `client_user` | Assigned features only (controlled via DB role_portal_permissions); B2C Individual organizations use this for their single primary login |

**Rule:** Client portal page access is controlled by the `role_portal_permissions` DB table. Every new feature must add default rows for all client roles and the separate `client_user_b2c` profile in the migration. Organization type is fixed at creation because it determines the primary login and permission profile.

## 9. Infrastructure (Production)

| Component | Platform |
|---|---|
| API | Oracle Cloud VM, PM2 process `trackvee-api`, port 3000 |
| Gateway | Oracle Cloud VM, port 5023 |
| PostgreSQL | Oracle Cloud VM |
| Redis | Oracle Cloud VM |
| Nginx | Reverse proxy on Oracle Cloud VM |
| Admin/Portal | Vercel (auto-deploy from main) |
| DNS | Hostinger, trackvee.com |

**Deploy procedure:** GitHub Actions deploys API changes from `main` to `/root/yotrack`, applies pending SQL migrations, builds the API, and restarts PM2 process `trackvee-api`. GitHub Actions uses a dedicated SSH key and verified host key stored in repository secrets; production `.env` stays on the VM. Admin and portal deploy independently through Vercel. The internal Admin Server page can manually dispatch only the same allowlisted API deployment workflow; keep push-triggered deployment enabled and do not expose arbitrary server commands or credentials to the frontend.

## 10. Security Requirements

- JWT authentication (access + refresh tokens)
- Password hashing (bcrypt)
- Tenant isolation at API + DB level
- No secrets in source code; use `.env`
- HTTPS in production
- Gateway validates IMEI
- Input validation on all API endpoints
- INTERNAL_API_KEY for gateway→API communication (env only)

## 11. Phase Status

| Phase | Status |
|---|---|
| 0 — Discovery | Complete |
| 1 — Architecture | Complete |
| 2 — Foundation | Complete |
| 3 — Device Integration | Complete |
| 4 — Core API + Auth | Complete |
| 5 — Admin Portal | Complete |
| 6 — Client Portal | Complete |
| 7 — Driver Behavior | Complete |
| Feature Backlog | Ongoing |
| 8 — Mobile App | In Progress |
| 9 — Public Website | Planned |

## 12. Documentation System

- `AI_RULES.md` — how AI should work in this repository.
- `CURRENT_STATE.md` — what is working, in progress, blocked, and next.
- `CHANGELOG.md` — concise record of completed features/fixes.
- `DECISIONS.md` — important technical/product decisions and their reasons.
- `KNOWN_ISSUES.md` — known bugs, limitations, and warnings.

**Important:** When a change is implemented, update only the relevant documentation file. Keep entries short and factual.
