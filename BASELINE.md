# Conduit Baseline State

## Environment

- Node.js: v23.10.0
- npm: 10.9.2
- PostgreSQL: 18 on port 8189
- Backend: http://localhost:3001
- Frontend: http://localhost:3000

## Database

- Dev DB: `conduit_development` (PostgreSQL, port 8189)
- Test DB: `conduit_testing` (PostgreSQL, port 8189)
- Seed data: 10 users, 55 articles (seeder ran twice, first run partially failed)

## Servers

- Backend (Express): `node --watch index.js` in `backend/`
- Frontend (Vite): `node ../node_modules/vite/bin/vite.js` in `frontend/`

## Lint Baseline

**No lint command configured.** None of the package.json files define a `lint` script.
There is also no ESLint config in the project root.

## Test Baseline

**Status: FAILING — missing `jsdom` peer dependency**

```
MISSING DEPENDENCY: Cannot find dependency 'jsdom'
```

vitest.config.js specifies `environment: "jsdom"` but `jsdom` is not installed.
Fix: run `npm install -D jsdom` in the project root.

Test files discovered:
- `frontend/src/helpers/errorHandler.test.js`
- `frontend/src/helpers/dateFormatter.test.js`
- `backend/helper/helpers.test.js`

## API Verification

`GET http://localhost:3001/api/articles` returns 110 articles (55 articles × 2 duplicate seeds).
Backend connects to `conduit_development` successfully.
