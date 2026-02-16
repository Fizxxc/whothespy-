-- ==========================================
-- WhoTheSpyY Nusantara (Vercel-friendly)
-- Supabase Realtime + Next.js API routes
-- ==========================================

-- (Opsional) buat extension kalau perlu
-- create extension if not exists "pgcrypto";

-- =================
-- TABLE: rooms
-- =================
create table if not exists public.rooms (
  code text primary key,
  host_token text not null,

  phase text not null default 'lobby', -- lobby | countdown | discussion | voting | results
  round_id int not null default 1,

  min_players int not null default 5,  -- 5 atau 10
  spy_count int not null default 1,

  prompt text,
  location text,

  phase_ends_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- =================
-- TABLE: players
-- =================
create table if not exists public.players (
  id uuid primary key, -- playerId dari client (localStorage)

  room_code text not null references public.rooms(code) on delete cascade,
  name text not null,

  role text,           -- 'spy' | 'crew'
  role_location text,  -- lokasi untuk crew, null untuk spy

  revealed boolean not null default false,
  vote_to uuid,        -- playerId target vote

  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

create index if not exists players_room_idx on public.players(room_code);
create index if not exists players_vote_idx on public.players(room_code, vote_to);

-- =================
-- TABLE: messages (chat)
-- =================
create table if not exists public.messages (
  id bigserial primary key,

  room_code text not null references public.rooms(code) on delete cascade,
  name text not null,
  text text not null,

  created_at timestamptz not null default now()
);

create index if not exists messages_room_idx on public.messages(room_code);
create index if not exists messages_created_idx on public.messages(room_code, created_at);

-- ==========================
-- ENABLE REALTIME (Supabase)
-- ==========================
-- Pastikan tabel masuk publikasi realtime
alter publication supabase_realtime add table public.rooms;
alter publication supabase_realtime add table public.players;
alter publication supabase_realtime add table public.messages;

-- ====================================
-- QUICK DEMO MODE (Tanpa RLS) ✅
-- ====================================
-- Ini paling gampang biar langsung jalan.
-- Nanti kalau sudah beres, bisa kita buat RLS supaya lebih aman.
alter table public.rooms disable row level security;
alter table public.players disable row level security;
alter table public.messages disable row level security;

-- (Opsional) cleanup contoh data
-- delete from public.messages;
-- delete from public.players;
-- delete from public.rooms;
