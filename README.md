<div align="center">

<img src="docs/images/banner.svg" alt="AgriSense — AI-Based Smart Irrigation and Dynamic Water Optimization" width="100%" />

<br />
<br />

<p>
  <img src="https://img.shields.io/badge/WINNER-MIT--ADT_AI_Grand_Challenge_2026-D4AF37?style=for-the-badge&labelColor=1F1A08" alt="Winner MIT-ADT AI Grand Challenge 2026" />
  <img src="https://img.shields.io/badge/Track-AI_for_Agriculture-16A34A?style=for-the-badge&labelColor=092213" alt="Track AI for Agriculture" />
  <img src="https://img.shields.io/badge/Team-Linear_Depression-0F766E?style=for-the-badge&labelColor=08201E" alt="Team Linear Depression" />
</p>

<p>
  <em>IoT + AI platform for automated zone irrigation, crop intelligence, and Marathi voice-first field operations.</em>
</p>

<p>
  <img src="docs/images/prize-distribution.jpg" alt="Grand Finale Prize Distribution at MIT-ADT AI Grand Challenge 2026" width="55%" />&nbsp;&nbsp;<img src="docs/images/trophy-cheque.jpg" alt="Winner Trophy — MIT-ADT AI Grand Challenge 2026" width="41.2%" />
  <br />
  <sub><b>Grand Finale Prize Distribution</b> (MIT-ADT University, Pune · 17 April 2026) &nbsp;·&nbsp; <b>Winner Trophy &amp; Award</b></sub>
</p>

<p>
  <img src="https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/Next.js_16-111111?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/Python_3.10%2B-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python 3.10+" />
  <img src="https://img.shields.io/badge/ESP8266-E7352C?style=flat-square&logo=espressif&logoColor=white" alt="ESP8266" />
  <img src="https://img.shields.io/badge/Three.js-18181B?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/Gemini_2.5_Flash-4285F4?style=flat-square&logo=googlegemini&logoColor=white" alt="Gemini 2.5 Flash" />
  <img src="https://img.shields.io/badge/LiveKit_%2B_Sarvam_AI-16A34A?style=flat-square" alt="LiveKit + Sarvam AI" />
</p>

<p>
  <a href="#problem-statement">Problem Statement</a> &nbsp;·&nbsp;
  <a href="#high-level-architecture">Architecture</a> &nbsp;·&nbsp;
  <a href="#key-features">Features</a> &nbsp;·&nbsp;
  <a href="#tech-stack">Tech Stack</a> &nbsp;·&nbsp;
  <a href="#quick-start">Quick Start</a> &nbsp;·&nbsp;
  <a href="#core-api-endpoints">API</a> &nbsp;·&nbsp;
  <a href="#team">Team</a>
</p>

</div>

---

## Problem Statement

**AI-Based Smart Irrigation System (Dynamic Water Optimization)**

Farmers still rely on manual intuition for irrigation, crop health, and fertilizer dosing, leading to avoidable water waste and yield loss:

- **Blind irrigation:** Pumps run on fixed schedules without real-time soil moisture or rain forecast awareness.
- **Late disease detection:** Leaf stress and nutrient issues are often spotted too late for low-cost intervention.
- **Usability gap:** Complex English-only dashboards are impractical hands-free in the field.

**Solution:** **AgriSense** combines an ESP8266 sensor/pump node with a FastAPI AI backend and an installable Next.js PWA featuring automated ReAct irrigation, leaf photo diagnosis, and a Marathi voice assistant that directly controls the water pump.

---

## High-Level Architecture

```mermaid
flowchart LR
    subgraph Field["IoT Field Node - ESP8266"]
        SENS["DHT11 + Soil Moisture"]
        PUMP["Relay + Water Pump"]
    end

    subgraph Backend["FastAPI Backend :8000"]
        API["REST API + SSE Stream"]
        SCHED["Scheduler Loops - Sim + Auto Control"]
        AI["AI Modules - ReAct, Chat, NPK, Vision"]
        DB[("SQLite / PostgreSQL")]
    end

    subgraph Voice["Voice Worker"]
        VA["LiveKit + Sarvam AI + Silero VAD"]
    end

    subgraph External["Cloud Services"]
        LLM["Cerebras Llama 3.3 70B & Gemini 2.5 Flash"]
        WX["OpenWeatherMap"]
        LK["LiveKit Cloud"]
    end

    subgraph Client["Next.js 16 PWA :3000"]
        UI["Dashboard, 3D Zone Map, Voice & AI Tools"]
    end

    SENS -->|"POST /sensor-data (3s)"| API
    API -->|"GET /led-command (5s)"| PUMP
    API <--> DB
    SCHED <--> DB
    API --> AI
    AI --> LLM
    API --> WX
    UI <-->|"REST + SSE"| API
    UI <-->|"WebRTC Audio"| LK
    LK <--> VA
    VA -->|"PUT /led-command"| API
    VA -->|"Latest Readings"| DB
```

**Data Flow:**
1. **Hardware / Sim Loop:** ESP8266 pushes temperature, humidity, and soil moisture every 3s and polls pump state every 5s. Without hardware, built-in backend loops simulate `node_1` (Zone A) and `node_2` (Zone B).
2. **Decision Loop:** A ReAct agent evaluates soil moisture, weather forecast, and irrigation intervals to toggle zones automatically (with a `< 20%` soil moisture fallback and manual override).
3. **Client & Voice Loop:** The PWA consumes REST + SSE (`/agent/stream`) updates, while the LiveKit worker lets farmers speak in Marathi to check sensors, open the leaf camera, or toggle the motor.

---

## Key Features

- **Live Telemetry & Weather** — Real-time soil moisture, temperature, humidity, pH, water usage, trend charts, and OpenWeatherMap forecasts.
- **Smart Irrigation & 3D Zone Map** — Manual/auto control for Zone A & B with an interactive Three.js moisture visualization.
- **ReAct Irrigation Agent** — Transparent step-by-step (`Thought -> Action -> Observation`) decisions streamed live over SSE.
- **Marathi Voice Assistant** — Hands-free LiveKit + Sarvam AI assistant for sensor queries, camera capture triggers, and pump control.
- **Leaf Disease Detection** — Upload/capture a leaf image for structured Gemini 2.5 Flash symptom & severity analysis (with optional sensor context).
- **AI Chatbot & NPK Advisor** — Sensor-aware farming chat (supports motor ON/OFF commands) and stage-based fertilizer dosage plans.
- **Crop Advisor & PWA Support** — Stage-wise crop lifecycle data, guides, and installable offline-capable mobile UI.

---

## Tech Stack

| Layer | Stack |
| --- | --- |
| **Hardware** | ESP8266, DHT11 (`D2`), Soil Moisture (`A0`), Active-LOW Relay (`D6`), LEDs (`D1`, `D5`), WiFiManager |
| **Backend** | Python 3.10+, FastAPI, SQLAlchemy, SQLite (default) / PostgreSQL (Supabase compatible) |
| **AI & Voice** | Cerebras (`llama-3.3-70b`), Google Gemini 2.5 Flash, LiveKit Agents, Sarvam AI (`saaras:v3`, `sarvam-30b`, `bulbul:v3`), Silero VAD |
| **Frontend** | Next.js 16, React 19, Tailwind CSS v4, Recharts, Three.js, LiveKit Client, PWA |

---

## Project Structure

```text
MITADTHACK/
├── backend/
│   ├── agents/voice_agent.py      # LiveKit + Sarvam voice worker
│   ├── ai/                        # ReAct irrigation agent & Gemini crop analyzer
│   ├── api/                       # REST + SSE routers (AI, chat, crop, fertilizer, voice)
│   ├── config/settings.py         # Environment-backed app settings
│   ├── data/crop_lifecycle.json   # Stage-wise crop dataset
│   ├── db/                        # SQLAlchemy models, session, init/seed
│   ├── services/                  # Sensor, irrigation & weather services
│   ├── streaming/                 # AG-UI SSE bridge
│   └── main.py                    # FastAPI entrypoint & background loops
├── docs/images/                   # README banner & hackathon photos
├── esp/
│   └── main.cpp                   # ESP8266 firmware
└── frontend/
    └── src/app/                   # Next.js App Router pages (PWA)
```

---

## Quick Start

> Works locally **without ESP8266 hardware or Supabase** using built-in SQLite (`smart_farm.db`) and simulated sensor data.

### 1. Backend (`:8000`)

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\Activate.ps1  |  Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

API docs: `http://localhost:8000/docs`

### 2. Frontend (`:3000`)

```bash
cd frontend
npm install
npm run dev
```

App URL: `http://localhost:3000` *(defaults to `http://localhost:8000`; override via `NEXT_PUBLIC_BACKEND_URL` in `frontend/.env.local`)*.

### 3. Voice Worker *(Optional)*

Requires LiveKit and Sarvam keys in `backend/.env`:

```bash
cd backend
python -m agents.voice_agent dev
```

### 4. ESP8266 Firmware *(Optional)*

Update `SERVER_BASE` in `esp/main.cpp` to your backend machine's local IP (`http://<YOUR_IP>:8000`) and flash onto ESP8266.

---

## Environment Variables (`backend/.env`)

All keys are optional for basic dashboard/simulation runs (AI endpoints include fallbacks).

| Variable | Purpose | Required For |
| --- | --- | --- |
| `SUPABASE_DB_URL` | PostgreSQL URI (defaults to `sqlite:///./smart_farm.db`) | External Postgres / Supabase |
| `CEREBRAS_API_KEY` | Cerebras LLM (`CEREBRAS_MODEL`, default `llama-3.3-70b`) | ReAct agent, Chatbot, Fertilizer |
| `GOOGLE_API_KEY` | Gemini 2.5 Flash vision | Leaf disease analysis |
| `OPENWEATHER_API_KEY` | Live weather (`OPENWEATHER_CITY`, default `Pune`) | Weather widget & rain skip |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | WebRTC voice room & dispatch | Voice assistant |
| `SARVAM_API_KEY` | Sarvam STT / LLM / TTS (`VOICE_LANGUAGE_CODE`, default `mr-IN`) | Voice assistant |
| `BACKEND_API_BASE` | Backend URL for voice worker (default `http://127.0.0.1:8000`) | Voice motor control |

---

## Core API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` / `GET` | `/sensor-data` | Ingest or read latest node telemetry |
| `GET` / `PUT` | `/led-command` | Poll or set pump state (`ON` / `OFF`) |
| `GET` / `PUT` | `/dashboard/irrigation` | Read or update zone irrigation & manual override |
| `GET` | `/dashboard/overview` | Current KPIs for a device |
| `GET` | `/dashboard/weather` | Cached OpenWeatherMap current + forecast |
| `POST` | `/ai/irrigation/run-all` | Run ReAct irrigation agent across zones |
| `GET` | `/agent/stream` | Live SSE stream of agent state & events |
| `POST` | `/ai/crop-analysis/analyze` | Analyze uploaded leaf image |
| `POST` | `/ai/chat` | Sensor-aware farming chatbot (with motor command support) |
| `POST` | `/ai/fertilizer/recommend` | NPK dosage & product recommendations |
| `POST` | `/voice/token` | Issue LiveKit token & dispatch voice worker |

---

## Team

<div align="center">

**Team Linear Depression** — Winners, *MIT-ADT AI Grand Challenge 2026* (`AI for Agriculture`)

<br />

<img src="docs/images/team-celebration.jpg" alt="Team Linear Depression celebration" width="62%" />
<br />
<sub>MIT-ADT University, Pune · 17 April 2026</sub>

</div>
