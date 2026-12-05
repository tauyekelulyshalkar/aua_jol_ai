create table if not exists public.simulations (
  id text primary key,
  created_at timestamptz not null default now(),
  parcel_id text not null,
  parcel_name text not null,
  building_name text not null,
  parameters jsonb not null,
  wind_result jsonb not null,
  emergency_result jsonb not null,
  overall_safety_score numeric not null,
  risk_level text not null
);

create table if not exists public.ai_reports (
  id text primary key,
  simulation_id text references public.simulations(id) on delete cascade,
  created_at timestamptz not null default now(),
  language text not null check (language in ('kz', 'ru', 'en')),
  provider text not null,
  used_live_llm boolean not null default false,
  report_json jsonb not null
);

alter table public.simulations enable row level security;
alter table public.ai_reports enable row level security;

drop policy if exists "Allow public read simulations" on public.simulations;
create policy "Allow public read simulations" on public.simulations for select using (true);

drop policy if exists "Allow public insert simulations" on public.simulations;
create policy "Allow public insert simulations" on public.simulations for insert with check (true);

drop policy if exists "Allow public read ai_reports" on public.ai_reports;
create policy "Allow public read ai_reports" on public.ai_reports for select using (true);

drop policy if exists "Allow public insert ai_reports" on public.ai_reports;
create policy "Allow public insert ai_reports" on public.ai_reports for insert with check (true);
