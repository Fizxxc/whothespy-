# WhoTheSpyY (Vercel-friendly, no Socket.IO)

Realtime game state uses **Supabase Realtime (Postgres changes)** + Next.js **API routes** (serverless).
No `server.js`, no Socket.IO, works on Vercel.

## 1) Install
```bash
npm install
```

## 2) Create Supabase project + set env
Create `.env.local`:
```env
NEXT_PUBLIC_SUPABASE_URL=YOUR_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SUPABASE_SERVICE_ROLE_KEY
```

> In Vercel: Project Settings → Environment Variables → set the same keys.

## 3) Run SQL schema
Open Supabase → SQL Editor → run `supabase/schema.sql`

## 4) Run locally
```bash
npm run dev
```

Open:
- Control (host): `http://localhost:3000/control`
- Player: `http://localhost:3000/play?room=XXXX`
- OBS overlays:
  - HUD: `http://localhost:3000/overlay/hud?room=XXXX`
  - QR:  `http://localhost:3000/overlay/qr?room=XXXX`
  - Votes: `http://localhost:3000/overlay/votes?room=XXXX`

## Notes
- Timer is derived from `rooms.phase_ends_at` so all clients can render countdown consistently.
- Phase transitions are triggered by the host **control page** (auto-advance when timer hits 0).
