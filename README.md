# PERIMETER — Raspberry Pi Intrusion Detection & Alert System

PERIMETER is an industrial-grade intrusion detection and monitoring platform designed for Raspberry Pi edge deployments. It monitors physical sensor states (GPIO inputs), system telemetry, and security zone events in real time with a premium 3D architectural visualization.

## Features

- **Real-time Intrusion Detection** — PIR motion sensor simulation with immediate alert activation
- **Security State Machine** — DISARMED → ARMING (exit delay) → ARMED → ALARM → ACKNOWLEDGED
- **Hardware Actuation** — Green/Red LEDs, buzzer patterns, GPIO pin state monitoring
- **Event Persistence** — SQLite database with full event history
- **Live WebSocket Streaming** — Real-time telemetry to dashboard with auto-reconnection
- **3D Isometric Building Visualization** — Interactive facility topology with sensor positions and floor selection
- **OS-Level Concurrency** — Multiprocessing worker process, threading, IPC queues, synchronization primitives

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      FRONTEND (React + TypeScript)              │
│  ┌─────────────────┐ ┌──────────────────────┐ ┌──────────────┐  │
│  │ Security        │ │ 3D Building          │ │ Event History│  │
│  │ Controls        │ │ Visualization        │ │ & WebSocket  │  │
│  └────────┬────────┘ └──────────┬───────────┘ └──────┬───────┘  │
└───────────┼─────────────────────┼──────────────────────┼──────────┘
            │                     │                      │
            ▼                     ▼                      ▼
┌─────────────────────────────────────────────────────────────────┐
│                      BACKEND (FastAPI + Python)                 │
│  ┌──────────────┐ ┌────────────────┐ ┌──────────────────────┐  │
│  │ REST API     │ │ WebSocket      │ │ Concurrency Manager  │  │
│  │ (/api/v1/*)  │ │ (/api/v1/ws)   │ │ ┌──────────────────┐ │  │
│  └──────┬───────┘ └───────┬────────┘ │ │ Sensor Worker    │ │  │
└─────────┼─────────────────┼──────────┘ │ │ (multiprocessing)│ │  │
          │                 │            │ ├──────────────────┤ │  │
          ▼                 ▼            │ │ Alert Processor  │ │  │
┌─────────────────────────────────────┐ │ │ (threading)      │ │  │
│  Hardware Abstraction Layer         │ │ ├──────────────────┤ │  │
│  ┌──────┐ ┌──────┐ ┌──────┐ ┌─────┐ │ │ │ Event Consumer   │ │  │
│  │ PIR  │ │Green │ │ Red  │ │Buzz │ │ │ │ (threading)      │ │  │
│  │Sensor│ │ LED  │ │ LED  │ │er   │ │ │ └──────────────────┘ │  │
│  └──┬───┘ └──┬───┘ └──┬───┘ └──┬──┘ │ └──────────────────────┘  │
│     │        │        │        │    │         │                 │
│     ▼        ▼        ▼        ▼    ▼         ▼                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ Virtual GPIO Engine (Thread-safe pin state simulation)   │  │
│  └──────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
                    │
                    ▼
         ┌─────────────────────┐
         │ SQLite Database     │
         │ (Events + Logs)     │
         └─────────────────────┘
```

## OS Concepts Implemented

| Concept | Implementation | Location |
|---------|---------------|----------|
| **Process Isolation** | `multiprocessing.Process` for sensor worker | `app/core/concurrency.py:96` |
| **IPC (Inter-Process Communication)** | `multiprocessing.Queue` for event passing | `app/core/concurrency.py:29` |
| **Threading** | Alert processor + Event consumer threads | `app/core/concurrency.py:150,166` |
| **Thread Synchronization** | `threading.Lock` for shared state | `app/core/concurrency.py:34,35` |
| **Thread Coordination** | `threading.Event` for lifecycle signals | `app/core/concurrency.py:36,37` |
| **Graceful Shutdown** | Signal handlers + join with timeout | `app/core/concurrency.py:230` |
| **Process Health Monitoring** | PID tracking, alive checks, queue metrics | `app/core/concurrency.py:270` |

## Quick Start

### Prerequisites
- **Python 3.10+** (tested on 3.14)
- **Node.js 18+** with npm
- **Windows 10/11** (PowerShell) or Linux/macOS (Bash)

### Backend Setup

```powershell
# Windows PowerShell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

```bash
# Linux/macOS / Git Bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Backend runs at: **http://localhost:8000**
- Health check: `GET /api/v1/health`
- WebSocket: `ws://localhost:8000/api/v1/ws`
- API docs: `http://localhost:8000/docs`

### Frontend Setup

```powershell
# Windows PowerShell
cd frontend
npm install
npm run dev
```

```bash
# Linux/macOS / Git Bash
cd frontend
npm install
npm run dev
```

Frontend runs at: **http://localhost:5173** (Vite dev server)

### Running Both Simultaneously

Open two terminal windows:

**Terminal 1 (Backend):**
```powershell
cd C:\Users\Roshan Gowda J\projects\perimeter\backend
.\venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --port 8000
```

**Terminal 2 (Frontend):**
```powershell
cd C:\Users\Roshan Gowda J\projects\perimeter\frontend
npm run dev
```

## API Endpoints

### System Health
- `GET /api/v1/health` — System health & database status

### Security Control
- `GET /api/v1/hardware/state` — Complete hardware & security state
- `POST /api/v1/hardware/arm` — Arm system (body: `{immediate: true/false}`)
- `POST /api/v1/hardware/disarm` — Disarm system
- `POST /api/v1/hardware/acknowledge` — Acknowledge/silence active alarm

### Simulation & Testing
- `POST /api/v1/hardware/motion` — Trigger motion (body: `{duration: 3.0}`)
- `POST /api/v1/hardware/motion/stop` — Stop motion
- `POST /api/v1/hardware/test/intrusion` — Test intrusion (armed only)

### Hardware GPIO
- `GET /api/v1/hardware/gpio` — All pin states
- `GET /api/v1/hardware/gpio/{pin}` — Specific pin state
- `POST /api/v1/hardware/gpio/{pin}/output` — Set output pin
- `GET /api/v1/hardware/pir` — PIR sensor state
- `GET /api/v1/hardware/leds` — LED states
- `GET /api/v1/hardware/buzzer` — Buzzer state
- `POST /api/v1/hardware/buzzer/pattern/{pattern}` — Play buzzer pattern

### Events & History
- `GET /api/v1/hardware/events?limit=50` — Recent security events

### Process & Concurrency
- `GET /api/v1/process/status` — Process/thread status & uptime
- `GET /api/v1/process/health` — Concurrency health check
- `GET /api/v1/process/events/queue` — IPC queue metrics
- `POST /api/v1/process/start` — Start concurrency manager
- `POST /api/v1/process/stop` — Stop concurrency manager
- `POST /api/v1/process/restart` — Restart sensor worker

### WebSocket
- `WS /api/v1/ws` — Real-time event stream
  - Client → Server: `{"type": "PING"}`
  - Server → Client: `{"type": "CONNECTION_ESTABLISHED", ...}`
  - Server → Client: `{"type": "STATE_CHANGE", "data": {...}}`
  - Server → Client: `{"type": "ALERT", "data": {...}}`

## Intrusion Workflow

```
1. SYSTEM STARTS (DISARMED)
   ├── Green LED: OFF
   ├── Red LED: OFF
   ├── Buzzer: OFF
   └── PIR: Monitoring (ignored while disarmed)

2. ARM SYSTEM (immediate=true)
   ├── POST /api/v1/hardware/arm {"immediate": true}
   ├── State: ARMED
   ├── Green LED: ON (solid)
   └── Ready for intrusion detection

3. MOTION DETECTED (while ARMED)
   ├── POST /api/v1/hardware/motion {"duration": 3.0}
   ├── PIR triggers callback → SecurityController
   ├── Cooldown check (30s default)
   ├── State: ALARM
   ├── Red LED: BLINKING (fast)
   ├── Buzzer: ALERT pattern
   ├── Green LED: OFF
   ├── Intrusion event saved to SQLite
   └── WebSocket broadcasts: STATE_CHANGE + ALERT

4. ACKNOWLEDGE ALARM
   ├── POST /api/v1/hardware/acknowledge
   ├── State: ARMED (alarm silenced)
   ├── Red LED: OFF
   ├── Buzzer: OFF
   └── Green LED: ON

5. DISARM SYSTEM
   ├── POST /api/v1/hardware/disarm
   ├── State: DISARMED
   ├── All hardware OFF
   └── Confirmation chirp
```

## Project Structure

```
perimeter/
├── docs/
│   └── architecture.md          # Architecture & OS design specification
├── config/
│   ├── settings.json            # System defaults
│   └── logging.json             # Logging configuration
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI entrypoint & lifespan
│   │   ├── api/
│   │   │   ├── router.py        # API router aggregator
│   │   │   ├── health.py        # Health check endpoint
│   │   │   ├── hardware.py      # Hardware control endpoints
│   │   │   ├── process.py       # Process/thread management
│   │   │   └── websocket.py     # WebSocket handler
│   │   ├── core/
│   │   │   └── concurrency.py   # Multiprocessing + threading core
│   │   ├── db/
│   │   │   └── database.py      # SQLite connection & init
│   │   ├── hardware/
│   │   │   ├── virtual_gpio.py  # Thread-safe GPIO simulation
│   │   │   ├── pir_sensor.py    # PIR sensor with callback chain
│   │   │   ├── led.py           # LED with blink patterns
│   │   │   ├── buzzer.py        # Buzzer with alert patterns
│   │   │   └── security_controller.py  # State machine + cooldown
│   │   └── models/
│   │       ├── health.py        # Health response schema
│   │       └── events.py        # Event schemas
│   ├── tests/
│   │   ├── test_hardware.py     # Hardware simulation tests
│   │   ├── test_health.py       # Health endpoint tests
│   │   └── test_e2e_integration.py  # Full pipeline integration
│   ├── requirements.txt
│   └── pyproject.toml
├── frontend/
│   ├── src/
│   │   ├── App.tsx              # Main dashboard (3-column layout)
│   │   ├── main.tsx             # React entrypoint
│   │   ├── index.css            # Tailwind + design tokens
│   │   └── components/
│   │       └── BuildingViz.tsx  # Three.js 3D isometric building
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   └── postcss.config.js
├── .gitignore
└── README.md
```

## Design System

PERIMETER uses a strict **60-30-10 industrial security colour hierarchy**:

| Role | Colour | Usage |
|------|--------|-------|
| **Dominant (60%)** | `#0B0B0C` Midnight Black | Backgrounds, containers, structural grounds |
| **Structural (30%)** | `#FFFFFF` Pure White | Typography, borders, panel frames |
| **Accent (10%)** | `#C6F432` Lime Green | Active alerts, live indicators, sensor triggers |
| **Danger** | `#FF0000` Red | Alarm state, breach indicators |

**Typography**: `font-mono` (system monospace) throughout for technical precision.

## Testing

### Backend Tests
```powershell
cd backend
.\venv\Scripts\Activate.ps1
python -m pytest -v
```

```bash
cd backend
source venv/bin/activate
python -m pytest -v
```

Expected: **51 tests passed** (hardware, health, e2e integration)

### Frontend Build
```powershell
cd frontend
npm run build
```

```bash
cd frontend
npm run build
```

Expected: **Successful TypeScript compilation + Vite production build**

## Configuration Files

### `backend/requirements.txt`
```txt
fastapi>=0.109.0
uvicorn[standard]>=0.27.0
pydantic>=2.6.0
websockets>=12.0
pytest>=8.0.0
httpx>=0.26.0
```

### `backend/pyproject.toml`
```toml
[project]
name = "perimeter-backend"
version = "1.0.0"
description = "PERIMETER backend service"
requires-python = ">=3.10"
dependencies = [
    "fastapi>=0.109.0",
    "uvicorn[standard]>=0.27.0",
    "pydantic>=2.6.0",
    "websockets>=12.0",
]

[tool.pytest.ini_options]
testpaths = ["tests"]
python_files = ["test_*.py"]
python_functions = ["test_*"]
```

### `frontend/package.json`
```json
{
  "name": "perimeter-frontend",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^18.2.0",
    "react-dom": "^18.2.0",
    "three": "^0.160.0"
  },
  "devDependencies": {
    "@types/react": "^18.2.0",
    "@types/react-dom": "^18.2.0",
    "@types/three": "^0.160.0",
    "@vitejs/plugin-react": "^4.2.0",
    "autoprefixer": "^10.4.16",
    "postcss": "^8.4.32",
    "tailwindcss": "^3.4.0",
    "typescript": "^5.3.0",
    "vite": "^5.0.0"
  }
}
```

### `frontend/tailwind.config.js`
```js
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        perimeter: {
          black: '#0B0B0C',
          white: '#FFFFFF',
          lime: '#C6F432',
          gray: {
            900: '#18181A',
            800: '#27272A',
            700: '#3F3F46',
            500: '#71717A',
            400: '#A1A1AA',
          }
        }
      },
      fontFamily: {
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
}
```

## Windows-Specific Notes

- **PowerShell Execution Policy**: If scripts fail, run: `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser`
- **Virtual Environment Activation**: Use `.\venv\Scripts\Activate.ps1` (not `activate.bat`)
- **Port Conflicts**: Ensure ports 8000 (backend) and 5173 (frontend) are available
- **SQLite Database**: `perimeter.db` is created in the working directory on first run

## Verification Checklist

- [x] All 51 backend tests pass
- [x] Frontend builds without TypeScript errors
- [x] ARM → MOTION → ALARM → ACKNOWLEDGE → DISARM workflow verified
- [x] Multiprocessing sensor worker process spawns correctly
- [x] IPC queues transfer events between process and threads
- [x] Thread synchronization (Lock, Event) protects shared state
- [x] Graceful shutdown stops all processes/threads
- [x] WebSocket auto-reconnection on disconnect
- [x] 3D BuildingViz renders with floor selection
- [x] Sensor positions in BuildingViz match backend pin assignments
- [x] Event history shows latest 6 events with "Load Older" capability
- [x] No duplicate event generation in PIR sensor

## License

Academic demonstration project — PERIMETER Security Monitoring System.