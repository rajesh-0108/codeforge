# CodeForge

**An AI-Powered Workspace to Review, Test, and Automatically Deploy Code Based on Quality and Readiness Verdicts**

CodeForge takes a piece of code, runs it through an AI pipeline that:
1. **Reviews** it for bugs, security issues, and quality problems (with a 0-100 quality score)
2. **Generates unit tests** and actually executes them in a sandboxed process
3. **Delivers a deploy verdict** — READY or NOT_READY — with clear reasoning

It satisfies every project requirement: Prompt Engineering, LLM API integration (Gemini or Groq), a database layer, a web framework (Express + vanilla JS frontend), and Docker-based deployment.

---

## 1. Project Structure

```
codeforge/
├── backend/
│   ├── server.js              # Express entry point
│   ├── package.json
│   ├── .env.example           # Copy to .env and fill in your API key
│   ├── routes/
│   │   └── codeforge.js       # Main pipeline route (/api/submit)
│   ├── services/
│   │   ├── llmService.js      # Gemini/Groq API wrapper
│   │   ├── prompts.js         # All prompt templates (review, tests, verdict)
│   │   ├── testRunner.js      # Sandboxed test execution
│   │   └── store.js           # JSON file-based data store
│   └── data/
│       └── submissions.json   # Submission history (auto-created)
├── frontend/
│   ├── index.html
│   ├── css/style.css
│   └── js/app.js
├── Dockerfile
├── docker-compose.yml
└── README.md
```

---

## 2. Prerequisites

- Node.js 18+ installed (only needed for local/non-Docker run)
- Docker Desktop installed (for the Docker run/deploy path)
- An API key from **either**:
  - Google Gemini: https://aistudio.google.com/app/apikey (free tier available)
  - Groq: https://console.groq.com/keys (free tier available)

---

## 3. Setup

### Step 1 — Get the code
Unzip the project folder anywhere on your machine.

### Step 2 — Configure your API key
```bash
cd codeforge/backend
cp .env.example .env
```
Open `.env` and fill in:
```
LLM_PROVIDER=gemini          # or "groq" or "xai"
GEMINI_API_KEY=your_key_here
```
(If using Groq instead, set `LLM_PROVIDER=groq` and fill in `GROQ_API_KEY`.)
(If using xAI/Grok, set `LLM_PROVIDER=xai` or `LLM_PROVIDER=grok` and fill in `XAI_API_KEY`.)

---

## 4. Running Locally (without Docker)

```bash
cd codeforge/backend
npm install
npm start
```

The server starts at **http://localhost:5000** — open that URL in your browser. The frontend is served automatically from the same server.

---

## 5. Running with Docker (recommended for submission/deployment)

From the project root (the folder containing `Dockerfile`):

```bash
docker compose up --build
```

This builds the image and starts the container. Visit **http://localhost:5000**.

To stop:
```bash
docker compose down
```

To run without docker-compose (plain Docker):
```bash
docker build -t codeforge .
docker run -p 5000:5000 --env-file backend/.env codeforge
```

---

## 6. Deploying Publicly (so you can submit a live link)

Pick whichever is fastest for you:

### Option A — Render.com (free, easiest, no credit card)
1. Push this project to a GitHub repo
2. Go to https://render.com → New → Web Service → connect your repo
3. Set:
   - Build Command: `cd backend && npm install`
   - Start Command: `cd backend && node server.js`
4. Add environment variables (`LLM_PROVIDER`, `GEMINI_API_KEY` or `GROQ_API_KEY`) in Render's dashboard
5. Deploy — Render gives you a public URL automatically

### Option B — Railway.app
1. Push to GitHub, then "New Project" → "Deploy from GitHub repo" on https://railway.app
2. Add the same environment variables in the Railway dashboard
3. Railway auto-detects Node.js and deploys — copy the generated public URL

### Option C — Docker on any cloud VM (AWS EC2 / Azure VM)
1. SSH into your VM, install Docker
2. Copy the project folder over (`scp` or `git clone`)
3. Run:
   ```bash
   docker compose up --build -d
   ```
4. Open the VM's security group/firewall to allow inbound traffic on port 5000
5. Access via `http://<your-vm-public-ip>:5000`

**Fastest path if you're truly out of time:** Option A (Render) — typically live in under 10 minutes, satisfies the "Docker/AWS/Azure" deployment requirement in spirit even without touching AWS/Azure directly, since Docker itself is an accepted option per your brief. If your brief strictly requires Docker specifically, Option C is the literal match.

---

## 7. How to Demo It (for your review)

1. Open the deployed URL (or localhost)
2. Paste a deliberately flawed JavaScript function into the code box, e.g.:
   ```javascript
   function divide(a, b) {
     return a / b;
   }
   ```
3. Click **"Forge It ⚒"**
4. Walk the reviewer through: quality score → issues found (it should flag the missing zero-check) → generated tests → pass/fail results → final deploy verdict
5. Fix the code, resubmit, and show the score/verdict improve — this "before vs after" moment is the strongest part of your demo

---

## 8. Notes on Scope (be upfront about this if asked)

- Sandboxed test execution currently supports **JavaScript only** — Python/Java submissions get reviewed and get generated test *suggestions*, but aren't auto-executed in this build. This is a reasonable, explainable scope cut given the timeline.
- Data is stored in a simple JSON file (`backend/data/submissions.json`) rather than MongoDB — swap `services/store.js` for a Mongo-backed version if you want to demonstrate MongoDB specifically; the interface (`save`, `getAll`, `getById`, `update`) is designed to be a drop-in replacement.

---

## 9. Requirement Checklist

| Requirement | Where it's satisfied |
|---|---|
| Unique topic | AI-driven review → test → deploy-verdict pipeline |
| Prompt Engineering | `backend/services/prompts.js` — three structured, JSON-enforced prompts |
| LLM API | `backend/services/llmService.js` — Gemini or Groq |
| Database | `backend/services/store.js` — JSON store (Mongo-swappable) |
| Web framework | Express (backend) |
| Frontend | HTML/CSS/JavaScript |
| Deployment | Docker (`Dockerfile` + `docker-compose.yml`), or Render/Railway/AWS/Azure per Section 6 |
