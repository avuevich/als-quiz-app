# ALS-Con-201 Team Practice Quiz
### Salesforce Agentforce Life Sciences Consultant Exam Prep

A full-stack team quiz app backed by **Supabase** (free PostgreSQL database) and deployed to **GitHub Pages** (free static hosting). Supports 20+ concurrent participants, shared leaderboard, and an instructor dashboard.

---

## Architecture

```
Participants (browser / iPhone Safari)
        ↕  HTTPS REST
  Supabase (Postgres + REST API)   ← free, hosted, no server needed
        ↕
GitHub Pages (static React app)   ← free, public URL
```

---

## PART 1 — Supabase setup (~10 minutes)

### Step 1.1 — Create a free Supabase account

1. Go to **https://supabase.com** and click **Start your project**
2. Sign up with GitHub (easiest) or email
3. Click **New project**
4. Fill in:
   - **Name:** `als-quiz` (or anything you like)
   - **Database password:** choose a strong password and save it somewhere
   - **Region:** choose the one closest to your team (e.g. Frankfurt for Europe)
5. Click **Create new project** — wait ~2 minutes for it to spin up

### Step 1.2 — Run the database schema

1. In your Supabase project, click **SQL Editor** in the left sidebar
2. Click **New query**
3. Open the file `supabase_schema.sql` from this repo
4. **Copy the entire contents** and paste into the SQL editor
5. Click **Run** (or press Cmd+Enter / Ctrl+Enter)
6. You should see: `Success. No rows returned`

This creates 3 tables (`participants`, `sessions`, `wrong_questions`) and a `leaderboard` view.

### Step 1.3 — Get your API credentials

1. In Supabase, click **Settings** (gear icon, bottom left)
2. Click **API** in the settings menu
3. You need two values — copy them somewhere:

```
Project URL:   https://xxxxxxxxxxxxxxxxxxxx.supabase.co
anon public:   eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9....(very long string)
```

> ⚠️ The **anon key** is safe to expose in a public frontend — it's read-only by default
> and Supabase's Row Level Security (already configured in the schema) restricts what
> anonymous users can do.

---

## PART 2 — Local development setup (~5 minutes)

### Step 2.1 — Clone or download this repo

```bash
# If you're starting fresh:
git clone https://github.com/YOUR_USERNAME/als-quiz-app.git
cd als-quiz-app

# Or if you downloaded the zip:
cd als-quiz-app
```

### Step 2.2 — Install dependencies

```bash
npm install
```

This installs React, the Supabase JS client, and the GitHub Pages deploy tool.

### Step 2.3 — Create your local environment file

```bash
cp .env.example .env.local
```

Open `.env.local` in any text editor and fill in your values:

```env
REACT_APP_SUPABASE_URL=https://xxxxxxxxxxxxxxxxxxxx.supabase.co
REACT_APP_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
REACT_APP_INSTRUCTOR_PIN=your-chosen-pin
```

> ✅ `.env.local` is in `.gitignore` — it will NEVER be committed to GitHub.
> Your credentials stay private.

### Step 2.4 — Test locally

```bash
npm start
```

Opens http://localhost:3000. Try:
- Enter a name → confirm you land on the home screen (means Supabase is connected)
- Complete a quick quiz session
- Open the app again in a different browser tab, use the instructor PIN, and verify the leaderboard shows your score

---

## PART 3 — Deploy to GitHub Pages (~5 minutes)

### Step 3.1 — Create a GitHub repository

1. Go to **https://github.com/new**
2. Name it `als-quiz-app` (or anything)
3. Set it to **Public** (required for free GitHub Pages)
4. Click **Create repository**
5. Follow the instructions to push your local code:

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/als-quiz-app.git
git push -u origin main
```

### Step 3.2 — Add Supabase credentials as GitHub Secrets

> This is the key step that allows GitHub Actions to build the app with your
> real credentials, without ever committing them to the repo.

1. In your GitHub repo, click **Settings** → **Secrets and variables** → **Actions**
2. Click **New repository secret** for each of the following:

| Secret name | Value |
|---|---|
| `REACT_APP_SUPABASE_URL` | Your Supabase project URL |
| `REACT_APP_SUPABASE_ANON_KEY` | Your Supabase anon key |
| `REACT_APP_INSTRUCTOR_PIN` | Your chosen instructor PIN |

### Step 3.3 — Create the GitHub Actions deploy workflow

Create the file `.github/workflows/deploy.yml` with this content:

```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: [main]

jobs:
  build-and-deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Build
        env:
          REACT_APP_SUPABASE_URL: ${{ secrets.REACT_APP_SUPABASE_URL }}
          REACT_APP_SUPABASE_ANON_KEY: ${{ secrets.REACT_APP_SUPABASE_ANON_KEY }}
          REACT_APP_INSTRUCTOR_PIN: ${{ secrets.REACT_APP_INSTRUCTOR_PIN }}
        run: npm run build

      - name: Deploy to GitHub Pages
        uses: peaceiris/actions-gh-pages@v3
        with:
          github_token: ${{ secrets.GITHUB_TOKEN }}
          publish_dir: ./build
```

Commit and push this file:

```bash
git add .github/workflows/deploy.yml
git commit -m "Add GitHub Actions deploy workflow"
git push
```

### Step 3.4 — Enable GitHub Pages

1. In your GitHub repo, go to **Settings** → **Pages**
2. Under **Source**, select **Deploy from a branch**
3. Select branch: **gh-pages**, folder: **/ (root)**
4. Click **Save**

Wait ~2 minutes. Your app will be live at:
```
https://YOUR_USERNAME.github.io/als-quiz-app/
```

> Every time you push to `main`, GitHub Actions automatically rebuilds and redeploys.

---

## PART 4 — Sharing with your team

### What to send participants

Send them the GitHub Pages URL. That's it. No login, no app install.

**On iPhone:** open the URL in Safari → tap the Share button → **Add to Home Screen**
— it will appear as a full-screen app icon on their home screen.

### Instructor access

Open the same URL. On the landing screen, enter the instructor PIN (bottom card).
You'll see the full team dashboard with:
- Participant names, last score, best score, session count, last activity time
- Domain difficulty heatmap (team average per topic, weakest topics at the top)
- Most-missed questions ranked by how many participants got them wrong

**Refresh button** in the instructor dashboard pulls the latest data from Supabase.

---

## PART 5 — Recommended team workflow

```
Week before exam:
┌─────────────────────────────────────────────────────┐
│  1. Share the URL with your team                    │
│  2. Everyone completes "Full exam simulation"       │
│  3. You open instructor dashboard → note weaknesses │
└─────────────────────────────────────────────────────┘

Day of your webinar:
┌─────────────────────────────────────────────────────┐
│  4. Open instructor dashboard → Most-missed section │
│  5. Run your webinar covering those exact topics    │
└─────────────────────────────────────────────────────┘

After webinar:
┌─────────────────────────────────────────────────────┐
│  6. Team selects the domains you just covered       │
│  7. Everyone runs "Missed questions only" mode      │
│  8. You refresh the dashboard to see improvement   │
└─────────────────────────────────────────────────────┘
```

---

## PART 6 — Customisation

### Changing the instructor PIN
Update the `REACT_APP_INSTRUCTOR_PIN` secret in GitHub → the workflow redeploys automatically on next push.

### Adding questions
Edit `src/lib/questions.js`. Each question follows this format:
```js
{
  tags: ["Primary domain", "Optional secondary domain"],
  q: "Question text",
  opts: ["Option A", "Option B", "Option C"],
  ans: 0,   // 0 = A, 1 = B, 2 = C
  exp: "Explanation shown after answering"
}
```

Commit and push — the app rebuilds in ~2 minutes.

### Resetting the leaderboard
In Supabase → **Table Editor** → select `sessions` → **Delete all rows**.
Do the same for `participants` and `wrong_questions` if you want a full reset.

---

## Troubleshooting

| Problem | Likely cause | Fix |
|---|---|---|
| "Could not connect to database" on login | Missing or wrong env vars | Check `.env.local` values match Supabase project |
| Leaderboard is empty in instructor view | No sessions saved yet | Complete at least one quiz session as a participant |
| GitHub Actions build fails | Secrets not set | Check Settings → Secrets → Actions in your repo |
| App at GitHub Pages URL shows blank page | Pages not enabled | Settings → Pages → select gh-pages branch |
| Score not saved after quiz | RLS policy issue | Re-run the full `supabase_schema.sql` in SQL Editor |

---

## Security notes

- The Supabase **anon key** in the built JS is intentionally public — it's designed for this
- Row Level Security ensures participants can only read/write their own wrong-question lists
- The instructor PIN is a lightweight gate — it's not cryptographic security, it's a deterrent
- If you want stronger access control, Supabase supports JWT auth — overkill for 20 people
