# InfraConnect – Government Information Portal

**SDG 9 – Industry, Innovation and Infrastructure**

A frontend-based government information portal with live API integration for startup schemes, MSME programs, and infrastructure data.

## Features
- Real-time search across all schemes, ministries, descriptions
- Filter by category: Startup, MSME, Infrastructure, Digital India, Rural Dev, Export
- Sort alphabetically or by ministry
- Detailed scheme cards with apply links to official portals
- Infrastructure highlights (PM Gati Shakti, BharatNet, Smart Cities, UDAN, etc.)
- MSME support programs (CGTMSE, Udyam, PMEGP, TReDS, etc.)
- Feedback form (localStorage + optional PHP backend)
- Fully responsive – mobile, tablet, desktop

## Tech Stack
- HTML5, CSS3, JavaScript (ES6+)
- `fetch()` + REST APIs (MyScheme.gov.in, data.gov.in)
- JSON local fallback data
- PHP (optional, for feedback backend)

## GitHub Pages Deployment

### Step 1 – Create Repository
Go to github.com → New Repository → Name it `infraconnect` → Public → Create.

### Step 2 – Upload Files
In your repository: `Add file` → `Upload files` → Drag all project files → Commit.

### Step 3 – Enable Pages
`Settings` → `Pages` → Source: `Deploy from a branch` → Branch: `main` / `root` → Save.

### Step 4 – Live in ~60 seconds
```
https://yourusername.github.io/infraconnect
```

### Git CLI Method
```bash
git init
git add .
git commit -m "InfraConnect SDG9 Portal"
git remote add origin https://github.com/yourusername/infraconnect.git
git branch -M main
git push -u origin main
```
Then enable Pages in Settings.

## Project Structure
```
infraconnect/
├── index.html      # Main portal
├── feedback.html   # Feedback form
├── style.css       # Full stylesheet
├── app.js          # JS logic (API, search, filter, render)
├── schemes.json    # 16 fallback schemes
├── feedback.php    # Optional PHP backend
└── README.md
```

## API Integration

Primary API (no key needed):
```
https://api.myscheme.gov.in/search/v4/schemes?keyword=startup&lang=en&consumerCode=website
```

For data.gov.in, register free at https://data.gov.in/user/register and update in app.js:
```js
DATA_GOV_API_KEY: 'your-api-key-here'
```

If API fails (CORS/rate limit), portal auto-falls back to schemes.json.

## Adding Schemes (schemes.json)
```json
{
  "id": "17",
  "icon": "🎯",
  "category": "startup",
  "title": "Scheme Name",
  "ministry": "Ministry Name",
  "description": "Description here.",
  "beneficiary": "Target group",
  "status": "Active",
  "deadline": "Rolling",
  "funding": "Amount",
  "link": "https://scheme-url.gov.in"
}
```
Categories: `startup` | `msme` | `infrastructure` | `digital` | `rural` | `export`

## Data Sources
- MyScheme.gov.in – Unified scheme search
- data.gov.in – Open Government Data Platform
- startupindia.gov.in – Startup schemes
- msme.gov.in – MSME ministry

---
Built for SDG 9 · MIT License