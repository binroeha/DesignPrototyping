-- 웹의 전원 스위치 상태. upload.py가 읽어서 블루투스로 아두이노에 ON/OFF를 보낸다.
-- Supabase 대시보드 → SQL Editor에 붙여 넣고 Run.

create table if not exists public.device_state (
  device_id  text primary key,
  led_on     boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.device_state enable row level security;

-- 프로토타입이라 anon 키로 읽기·쓰기를 허용한다.
drop policy if exists "device_state read" on public.device_state;
create policy "device_state read" on public.device_state
  for select to anon, authenticated using (true);

drop policy if exists "device_state insert" on public.device_state;
create policy "device_state insert" on public.device_state
  for insert to anon, authenticated with check (true);

drop policy if exists "device_state update" on public.device_state;
create policy "device_state update" on public.device_state
  for update to anon, authenticated using (true) with check (true);

insert into public.device_state (device_id, led_on)
values ('lamp-01', true)
on conflict (device_id) do nothing;
