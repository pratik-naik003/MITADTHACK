<div align="center">

<h1>AgriSense</h1>

<p>
  <strong>🏆 Winner — MIT-ADT AI Grand Challenge 2026</strong> &nbsp;·&nbsp; <em>AI for Agriculture</em>
</p>

<h3>AI-Based Smart Irrigation System (Dynamic Water Optimization)</h3>

<p>
  Automated zone irrigation, crop health diagnosis, and hands-free AI assistant operations.<br />
  <sub>Team <b>Linear Depression</b> &nbsp;·&nbsp; MIT-ADT University, Pune &nbsp;·&nbsp; 17 April 2026</sub>
</p>

<br />

<p>
  <img src="docs/images/prize-distribution.jpg" alt="Grand Finale Prize Distribution at MIT-ADT AI Grand Challenge 2026" width="46%" />&nbsp;&nbsp;<img src="docs/images/trophy-cheque.jpg" alt="Winner Trophy — MIT-ADT AI Grand Challenge 2026" width="46%" />
  <br />
  <sub><b>Grand Finale Prize Distribution</b> &nbsp;·&nbsp; <b>Winner Trophy &amp; Award</b></sub>
</p>

<p>
  <sub><b>FastAPI</b> &nbsp;·&nbsp; <b>Next.js 16</b> &nbsp;·&nbsp; <b>Python 3.10+</b> &nbsp;·&nbsp; <b>ESP8266</b> &nbsp;·&nbsp; <b>Three.js</b> &nbsp;·&nbsp; <b>Gemini 2.5 Flash</b> &nbsp;·&nbsp; <b>LiveKit + Sarvam AI</b></sub>
</p>

<p>
  <a href="#problem-statement">Problem Statement</a> &nbsp;·&nbsp;
  <a href="#key-features">Features</a> &nbsp;·&nbsp;
  <a href="#how-it-works">How It Works</a> &nbsp;·&nbsp;
  <a href="#high-level-architecture">Architecture</a> &nbsp;·&nbsp;
  <a href="#tech-stack">Tech Stack</a> &nbsp;·&nbsp;
  <a href="#developer-guide">Developer Guide</a> &nbsp;·&nbsp;
  <a href="#team">Team</a>
</p>

</div>

---

## Problem Statement

**AI-Based Smart Irrigation System (Dynamic Water Optimization)**

Most farmers still water crops and check plant health by guesswork, which wastes water and lowers yield:

- **Water waste:** Pumps run on fixed timers instead of actual soil moisture and weather.
- **Late detection:** Plant diseases and nutrient problems are often noticed too late.
- **Hard to use:** Complex English dashboards are difficult to use while working on the farm.

**Solution:** **AgriSense** uses live field sensors and weather data to automate watering, checks leaf photos for problems, and gives farmers a simple AI assistant to turn the pump on or off.

---

## Key Features

- **Live Farm Dashboard** — View real-time soil moisture, temperature, humidity, pH, water usage, charts, and local weather.
- **Smart Watering & 3D Map** — Auto and manual pump control for Zone A & B with a 3D field moisture map.
- **Live AI Decisions** — Shows step by step why the system decides to turn watering ON or OFF in real time.
- **AI Assistant** — Talk hands-free to check sensor readings, open the leaf camera, or turn the pump ON/OFF.
- **Leaf Disease Detection** — Take or upload a leaf photo to see visible symptoms, severity, and simple advice.
- **Farm Chat & Fertilizer Guide** — Ask farming questions, control the pump by text, and get simple fertilizer plans.
- **Crop Guide & Mobile App** — Stage-by-stage crop guides in an installable web app with offline support.

---

## How It Works

1. **Read the field:** Sensors send live soil moisture, temperature, and humidity.
2. **Decide watering:** The AI checks soil moisture, weather, and last watering time to decide if crops need water.
3. **Run the pump:** The pump turns ON or OFF automatically *(with manual control and a safety rule if soil gets too dry)*.
4. **Stay in control:** Farmers view charts and the 3D map in the app, check leaf photos, or control the pump using the AI assistant.

---

## High-Level Architecture

```mermaid
---
config:
  flowchart:
    diagramPadding: 56
---
flowchart LR
    subgraph Field["Farm Hardware (ESP8266)"]
        SENS["Temp, Humidity & Soil Sensors"]
        PUMP["Relay & Water Pump"]
    end

    subgraph Client["Web App (Next.js)"]
        UI["Dashboard, 3D Map & AI Tools"]
    end

    subgraph Backend["Backend (FastAPI)"]
        API["API Server"]
        SCHED["Auto Scheduler"]
        AI["AI Engine"]
        DB[("Database")]
    end

    subgraph External["External APIs"]
        WX["Weather API"]
        LLM["AI Models (Cerebras & Gemini)"]
        LK["LiveKit Audio"]
    end

    subgraph Assistant["AI Assistant"]
        VA["Voice Service"]
    end

    SENS -->|"Sensor data (3s)"| API
    PUMP <-->|"Pump ON/OFF (5s)"| API
    UI <-->|"Live data"| API
    UI <-->|"Voice audio"| LK
    API <--> DB
    SCHED <--> DB
    API --> AI
    AI --> LLM
    API --> WX
    LK <--> VA
    VA -->|"Pump control"| API
    VA -->|"Read sensors"| DB
```

---

## Tech Stack

| Area | Technologies |
| :--- | :--- |
| **Frontend** | Next.js, React, Tailwind CSS, Recharts, Three.js |
| **Backend** | Python, FastAPI, SQLAlchemy |
| **Database** | SQLite, PostgreSQL (Supabase) |
| **AI & Voice** | Gemini, Cerebras, LiveKit, Sarvam AI |
| **Hardware** | ESP8266, DHT11, soil moisture sensor, relay, water pump |
| **Weather** | OpenWeatherMap |

---

## Developer Guide

<details>
<summary><b>Run Locally (Quick Start)</b></summary>

Works locally without hardware or Supabase using built-in SQLite (`smart_farm.db`).

**1. Backend**

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\Activate.ps1 | Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Runs at `http://localhost:8000` (API docs at `/docs`).

**2. Frontend**

```bash
cd frontend
npm install
npm run dev
```

Runs at `http://localhost:3000`. To point to a different backend URL, set `NEXT_PUBLIC_BACKEND_URL` in `frontend/.env.local`.

**3. Voice Assistant *(Optional)***

```bash
cd backend
python -m agents.voice_agent dev
```

**4. ESP8266 Hardware *(Optional)***

Set `SERVER_BASE` in `esp/main.cpp` to `http://<YOUR_LOCAL_IP>:8000` and flash the board.

</details>

<details>
<summary><b>Environment Variables</b></summary>

Create `backend/.env` with the keys below (optional for basic local runs; local SQLite is used by default):

| Variable | Used For |
| :--- | :--- |
| `SUPABASE_DB_URL` | External PostgreSQL / Supabase URI |
| `CEREBRAS_API_KEY` | Watering agent, chatbot, and fertilizer plans |
| `GOOGLE_API_KEY` | Leaf photo disease detection |
| `OPENWEATHER_API_KEY` | Live weather forecast (`OPENWEATHER_CITY`, default `Pune`) |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Voice assistant audio rooms |
| `SARVAM_API_KEY` | Voice speech-to-text, LLM, and text-to-speech |
| `BACKEND_API_BASE` | Backend URL for voice pump control (default `http://127.0.0.1:8000`) |

</details>

<details>
<summary><b>API Endpoints</b></summary>

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `POST` / `GET` | `/sensor-data` | Send or read latest sensor readings |
| `GET` / `PUT` | `/led-command` | Read or set water pump (`ON` / `OFF`) |
| `GET` / `PUT` | `/dashboard/irrigation` | Read or update zone watering and manual override |
| `GET` | `/dashboard/overview` | Latest summary for a farm node |
| `GET` | `/dashboard/weather` | Current weather and forecast |
| `POST` | `/ai/irrigation/run-all` | Run AI watering check for all zones |
| `GET` | `/agent/stream` | Live updates of AI agent decisions |
| `POST` | `/ai/crop-analysis/analyze` | Check an uploaded leaf photo |
| `POST` | `/ai/chat` | Farming chatbot (also supports pump ON/OFF) |
| `POST` | `/ai/fertilizer/recommend` | Fertilizer plan for a crop stage |
| `POST` | `/voice/token` | Start a voice assistant session |

</details>

---

## Team

<div align="center">

**Team Linear Depression** — Winners, *MIT-ADT AI Grand Challenge 2026* (`AI for Agriculture`)

<br />

<img src="docs/images/team-celebration.jpg" alt="Team Linear Depression celebration" width="62%" />
<br />
<sub>MIT-ADT University, Pune · 17 April 2026</sub>

</div>
