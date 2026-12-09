# PERIMETER Architecture & OS Implementation Document

**System Title:** PERIMETER — Raspberry Pi Intrusion Detection & Alert System  
**Document Version:** 1.0.0  
**Status:** Approved Architecture Specification  

---

## 1. System Overview

PERIMETER is an industrial-grade intrusion detection and monitoring platform designed for Raspberry Pi edge deployments. It monitors physical sensor states (GPIO inputs), system telemetry, and security zone events in real time.

The system is built as a clean, modular monorepo featuring a Python FastAPI backend powering a virtual GPIO simulation engine and an event-streaming pipeline, alongside a React + TypeScript + Vite web dashboard adhering to a strict industrial security design system.

---

## 2. Updated Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Backend Framework** | Python 3.10+ / FastAPI / Uvicorn | Async REST API & WebSocket server |
| **Concurrency & IPC** | Python `multiprocessing`, `threading`, `queue.Queue`, `threading.Event`, `threading.Lock` | Isolated process simulation, thread-safe event queueing, thread synchronization |
| **Persistent Storage** | SQLite (embedded) | Local, zero-config event, sensor state, and audit log persistence |
| **Real-time Pipeline** | FastAPI WebSockets (`/api/v1/ws`) | Low-latency bi-directional event broadcasting to frontend clients |
| **Frontend Framework** | React 18+ / TypeScript / Vite | Modern, lightweight, fast-bundling UI layer |
| **Styling & Design** | Tailwind CSS | Utility-first styling with strict 60-30-10 industrial colour design system |
| **Testing** | `pytest` (Backend) / `vitest` (Frontend) | Automated unit & integration verification |

---

## 3. Monorepo Directory Structure

```
perimeter/
├── docs/                       # Architecture, OS design, and API specs
│   └── architecture.md
├── config/                     # Configuration files (YAML / JSON / .env templates)
│   ├── settings.json           # Default system settings
│   └── logging.json            # Logging configuration
├── backend/                    # Python FastAPI service & hardware engine
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py             # FastAPI entrypoint & lifespan context
│   │   ├── config.py           # Application environment configuration
│   │   ├── api/                # REST endpoints & WebSocket handlers
│   │   │   ├── __init__.py
│   │   │   ├── health.py       # Health check API (`/api/v1/health`)
│   │   │   ├── websocket.py    # WebSocket endpoint (`/api/v1/ws`)
│   │   │   └── router.py       # Main API router aggregator
│   │   ├── core/               # Core business logic & OS primitives
│   │   │   ├── __init__.py
│   │   │   ├── concurrency.py  # Threading, Process, Queue, & Lock wrappers
│   │   │   └── gpio_engine.py  # Virtual GPIO hardware simulation worker
│   │   ├── db/                 # Database connection & SQLite schema
│   │   │   ├── __init__.py
│   │   │   └── database.py     # SQLite init & connection management
│   │   └── models/             # Pydantic schemas & data types
│   │       ├── __init__.py
│   │       ├── health.py
│   │       └── events.py
│   ├── tests/                  # Pytest backend test suite
│   │   ├── __init__.py
│   │   └── test_health.py      # Health & connectivity test
│   ├── pyproject.toml          # Python project & dependency configuration
│   └── requirements.txt        # Backend dependencies
├── frontend/                   # React + TypeScript + Vite web dashboard
│   ├── src/
│   │   ├── main.tsx            # React application entrypoint
│   │   ├── App.tsx             # Root component with health & WS status
│   │   ├── index.css           # Tailwind CSS directives & color tokens
│   │   ├── vite-env.d.ts
│   │   ├── components/         # Clean UI component library
│   │   │   └── ConnectionBadge.tsx # Visual status badge
│   │   └── services/           # WebSocket & HTTP API client abstractions
│   │       ├── api.ts          # Axios / Fetch client
│   │       └── websocket.ts    # Reconnecting WebSocket client
│   ├── index.html              # Single page app container
│   ├── package.json            # Frontend node dependencies & scripts
│   ├── tsconfig.json           # TypeScript configuration
│   ├── vite.config.ts          # Vite build & dev server config
│   ├── tailwind.config.js      # Custom theme (Midnight Black, Pure White, Lime Green)
│   └── postcss.config.js       # PostCSS plugins setup
├── scripts/                    # Helper setup & run scripts
│   └── run_dev.sh              # Dev launcher script
├── .gitignore                  # Global Git ignore rules
└── README.md                   # Project overview & developer guide
```

---

## 4. OS Concepts & Implementation Strategy

### 4.1 Process Isolation & Multiprocessing
- **GPIO Hardware Simulation Process (`multiprocessing.Process`):** Runs the low-level virtual pin edge detection loop in a dedicated OS process to emulate hardware interrupt isolation.
- **IPC Event Queue (`multiprocessing.Queue`):** Hardware events detected by the simulation process are pushed into an IPC queue consumed by the main FastAPI asyncio event loop thread.

### 4.2 Multi-Threading & Thread Synchronization
- **Background Event Worker (`threading.Thread`):** A daemon thread monitors incoming hardware queues, writes events into SQLite, and queues them for WebSocket broadcast.
- **State Mutual Exclusion (`threading.Lock`):** Read/write operations to shared in-memory sensor pin state dictionaries are protected by mutex locks to prevent race conditions.
- **Worker Execution Control (`threading.Event`):** Lifecycle stop/pause signals utilize thread events for clean shutdown without zombie threads or resource leaks.

### 4.3 Embedded SQLite Storage
- **WAL Mode (Write-Ahead Logging):** SQLite is initialized with `PRAGMA journal_mode=WAL;` to allow non-blocking concurrent reads while the event worker performs writes.
- **Transaction Safety:** All security alerts and system events are written within strict transactions ensuring zero data loss on abrupt power cuts.

---

## 5. Visual Identity & Design System Rules

PERIMETER adheres to a strict 60-30-10 colour hierarchy tailored for high-contrast industrial security software:

- **Midnight Black (`#0B0B0C`, 60% dominant):** Deep canvas backgrounds, sidebars, and structural container grounds.
- **Pure White (`#FFFFFF`, 30% structural):** Crisp typographic headers, high-contrast borders, panel frames, and key structural elements.
- **Lime Green (`#C6F432`, 10% accent):** Functional highlights only — active alerts, sensor triggers, live WebSocket status indicators.

### Forbidden Elements:
- ❌ Glassmorphism / backdrop blurs.
- ❌ Blue, purple, or generic SaaS gradients.
- ❌ Excessively rounded card borders (max `rounded-sm` or crisp `rounded-none`).
- ❌ Unnecessary decorative animations or ambient glowing shadows.

---

## 6. API Specification Summary

### Health Check Endpoint
- **URL:** `GET /api/v1/health`
- **Response Structure:**
```json
{
  "status": "online",
  "system": "PERIMETER",
  "version": "1.0.0",
  "database": "connected",
  "timestamp": "2026-12-07T20:30:00Z"
}
```

### Real-Time WebSocket Endpoint
- **URL:** `WS /api/v1/ws`
- **Client Message Protocol:** Ping / Subscribe / Pin Trigger Simulation.
- **Server Message Protocol:** Live sensor event feed (`type: "SENSOR_EVENT"`), System Telemetry (`type: "TELEMETRY"`), Heartbeat (`type: "PONG"`).

---

## 7. Next Steps & Verification Plan

1. Initialize `backend/` with FastAPI app, SQLite database setup, health endpoint, and WebSocket handler.
2. Initialize `frontend/` with React, TypeScript, Vite, Tailwind CSS, and WebSocket connection indicator.
3. Validate backend using `pytest` and direct HTTP/WS requests.
4. Validate frontend using `npm run build` and `tsc` checks.
