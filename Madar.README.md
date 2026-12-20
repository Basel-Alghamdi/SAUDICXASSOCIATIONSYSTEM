# Madar · مَدار: CXA membership agents

Prototype for the CX Hackathon, track 2: **Digital operations & member relations**.

Madar runs the CXA member journey with three working agents:

| Agent | What it does in the prototype |
|---|---|
| **Membership Agent** | Asks 2 questions and recommends a membership. Validates every field as you type (catches email typos such as `gmial.com`, checks the Saudi mobile, National ID and password format). Verifies the mobile by OTP and calculates the pro-rated fee for the rest of the financial year. Takes payment (simulated Tap), activates the membership instantly, and issues a downloadable card. Schedules the Ambassador welcome and shows its date, and records referrals. |
| **Member Support Agent** | Answers only from CXA's approved knowledge base and shows the source (the RAG pattern from the workshop). Personal questions need OTP verification first. Questions it can't answer become a ticket for the team, never a guess. Staff answers can be added to the FAQ with one click. |
| **Insights Agent** (Member Health Score) | Scores every member 0–100 from six signals CXA already has. Flags who is likely not to renew months before the renewal date and explains why. Suggests the next action and drafts a personalized renewal message that staff approve before sending. Forecasts renewal revenue, matches bank transfers to applications and upgrades, and keeps an audit log. |

Admins can change plans, prices, score weights, forecast assumptions and the referral rule from the Settings screen, with no code.

## Run it on Replit (5 minutes)

1. In Replit: **Create Repl → Import from upload / blank Node.js repl**.
2. Upload this whole folder (`server.js`, `public/`, `README.md`). No packages are needed.
3. Set the run command to `node server.js` (or use the included `.replit`).
4. Click **Run** and open the web view. The badge in the top right should say **"Saved to server DB"**.
5. *(Optional, makes the Support Agent use an LLM like the workshop notebook)*: add a Secret `OPENAI_API_KEY`. Optionally also add `OPENAI_MODEL` (default `gpt-6-luna`). Without a key, the agent gives the retrieved approved answer word for word.

To start a demo fresh: **Admin → Settings → Reset demo data**.

## How it's built

- **Frontend**: one responsive web page (`public/index.html`) that works as a mobile web app.
- **Backend**: `server.js`, plain Node.js with no dependencies.
  - `GET /api/health`
  - `GET /api/state`
  - `PUT /api/state` (validated, with an atomic write)
  - `DELETE /api/state` (reset)
  - `POST /api/ask` (Support Agent LLM step)
- **Database**: `data/db.json` on the server. When opened without the server (for example as a shared link), the app keeps the data in the browser instead.
- **Member Health Score** is a weighted average of six components, each scored 0–1:

| Signal | How it's measured | Default weight |
|---|---|---|
| Event attendance | events in the last 12 months ÷ 4 | 25 |
| Volunteering | hours ÷ 10 | 15 |
| Service use | services ÷ 3 | 10 |
| Response to messages | 0.6 × open rate + 0.4 × recency | 20 |
| Payment history | on-time ÷ (on-time + late); first year = 0.7 | 20 |
| Profile completeness | share of profile filled in | 10 |

Bands: **Healthy** is 70 or more, **Watch** is 40–69, **At risk** is below 40. Members who joined in the last 60 days are **New** and go through onboarding rather than being scored as a risk. The forecast multiplies each member's fee by an assumed renewal probability per band (90 / 65 / 30 / 70 %), which you can edit in Settings.

## What's real, what's simulated, what's next

| Area | In the prototype | To go live |
|---|---|---|
| Agents' logic, validation, scoring, forecasting, matching, audit log | **Working** | Tune the weights on CXA's real renewal history |
| Data storage | **Working** (JSON file on the server) | Move to CXA's database on Replit (Postgres) with the same fields |
| Members, events, payments | **Demo data** (187 members split 118 / 69 like CXA's real numbers; names and activity invented) | Import from the current site, spreadsheets and Tap records, with duplicate checks |
| Payments (Tap) | **Simulated**, no card data collected | Tap payment links and webhook to activate on success |
| SMS / OTP, email, WhatsApp | **Simulated** (codes shown on screen) | SMS gateway, email service, WhatsApp Business API |
| Accounting (Qoyod) | Not built | Create the customer, issue the invoice, record the payment through the Qoyod API |
| Events system | Demo event list | Read and write registrations and attendance from CXA's events system |
| Support Agent | Keyword retrieval over 12 approved FAQ entries, optional LLM | Embeddings and vector store as in the workshop notebook, fed with CXA's approved content |
| Roles and permissions | Admin / member views | Login, plus roles (admin, finance, staff, board) with permissions per screen |
| QR on the card | Demo pattern | Signed QR that opens a verification page |

Open questions for CXA: the financial-year dates, the minimum fee for joining late in the year, the Ambassador welcome schedule, the referral rule and points, whether installments are allowed, and who approves agent messages.

## Test results (run on 3 Dec 2026, automated in a browser)

| # | Test | Expected | Result |
|---|---|---|---|
| 1 | Open app with server | Badge "Saved to server DB" | ✅ Pass |
| 2 | Individual + "welcome me publicly" | Recommends Ambassador | ✅ Pass |
| 3 | Submit empty form | Blocked, 10 field errors shown | ✅ Pass |
| 4 | Email `mohammed@gmial.com` | Suggests `gmail.com` | ✅ Pass |
| 5 | Accept the suggestion | Both email fields corrected | ✅ Pass |
| 6 | Weak password | Rejected with the rule shown | ✅ Pass |
| 7 | Wrong OTP | Rejected | ✅ Pass |
| 8 | Fee on 2 Dec for Ambassador | SAR 700 × 30/365 = SAR 58 | ✅ Pass |
| 9 | Pay | Active instantly, card issued, welcome date shown (6 Dec) | ✅ Pass |
| 10 | Ask "How much is the ambassador fee?" | Answer with source | ✅ Pass |
| 11 | Ask an unknown question | No guess, ticket created | ✅ Pass |
| 12 | Ask "When does my membership expire?" | Asks for OTP first | ✅ Pass |
| 13 | Enter the correct OTP | Personal status shown | ✅ Pass |
| 14 | Admin overview after the new member | 188 active | ✅ Pass |
| 15 | Open an at-risk member | Score explained by signal | ✅ Pass |
| 16 | Approve the drafted message | Sent and logged with the staff approval | ✅ Pass |
| 17 | Run bank matching | 2 matched (org by unified number, upgrade by member ID), 1 sent to staff | ✅ Pass |
| 18 | Change the referral rule to "application" | Points recalculated (5 counted) | ✅ Pass |
| 19 | Reload in a new tab | Data still there (server DB) | ✅ Pass |
| 20 | Whole run | No console errors | ✅ Pass |
| API | Invalid JSON, missing fields, path traversal (`/../server.js`) | 400, 422, 404 | ✅ Pass |

Known limits: the UI is English only (Arabic/RTL is next). There is no login yet; the role switcher is for demo purposes. Demo data loads on first run.
