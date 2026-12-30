-- CVGeniusAI: saved documents and Paylor payments (Neon Postgres).
-- Needs Neon Auth enabled on the branch (it creates neon_auth."user"). Safe to run more than once.

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references neon_auth."user"(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('cv','pdf')),
  template text,
  data jsonb,
  file bytea,
  file_size integer not null default 0,
  file_hash text,
  pages integer,
  free_exported_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists documents_user_idx on public.documents (user_id, updated_at desc);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references neon_auth."user"(id) on delete set null,
  document_id uuid references public.documents(id) on delete set null,
  file_hash text not null,          -- the exact file version that was paid for
  amount integer not null,          -- KES
  phone text not null,
  reference text not null unique,
  provider_id text,
  receipt text,
  status text not null default 'pending' check (status in ('pending','success','failed','expired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payments_user_file_idx on public.payments (user_id, file_hash);
create index if not exists payments_document_idx on public.payments (document_id, file_hash);
-- Only one payment prompt can be waiting for the same file at a time.
create unique index if not exists payments_one_pending on public.payments (document_id, file_hash) where status = 'pending';
