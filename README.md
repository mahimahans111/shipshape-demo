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
- `POST /api/releases/:id/promote` moves a release to its next environment.

