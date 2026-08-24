# Shipshape

Shipshape is a small release dashboard for teams that want one place to track what is moving toward production.

The demo intentionally uses an in-memory repository so the release workflow stays easy to run and review.

## Run locally

```bash
npm install
npm test
npm run dev
```

Open `http://localhost:3000`.

## API

- `GET /api/releases` lists releases.
- `POST /api/releases` creates a release.
- `POST /api/releases/:id/approval-requests` starts an environment approval.
- `POST /api/approval-requests/:id/decisions` records a reviewer decision.
- `POST /api/approval-requests/:id/promote` promotes an approved release.
- `GET /api/releases/:id/audit` returns the release decision history.

Promotion policies live in `src/config/approval-policies.ts`. Staging requires one approval; production requires two. Every request and decision is retained in an append-only audit stream.
