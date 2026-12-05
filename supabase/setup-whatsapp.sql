
-- Preparacao local: executar somente no projeto exclusivo da Alta Captura Gestao.
begin;
create table public.agency_whatsapp_settings (
 workspace_id uuid primary key references public.agency_workspaces(id) on delete cascade,
 settings jsonb not null default '{"enabled":false,"rules":[]}' check(jsonb_typeof(settings)='object'),
 version integer not null default 1
);
alter table public.agency_whatsapp_settings enable row level security;
create policy "whatsapp members read" on public.agency_whatsapp_settings for select to authenticated using(public.agency_has_role(workspace_id,array['admin','editor','viewer']));
create policy "whatsapp managers insert" on public.agency_whatsapp_settings for insert to authenticated with check(public.agency_has_role(workspace_id,array['admin','editor']));
create policy "whatsapp managers update" on public.agency_whatsapp_settings for update to authenticated using(public.agency_has_role(workspace_id,array['admin','editor'])) with check(public.agency_has_role(workspace_id,array['admin','editor']));
grant select,insert,update on public.agency_whatsapp_settings to authenticated;
revoke all on public.agency_whatsapp_settings from anon;
create table public.agency_whatsapp_events (
 workspace_id uuid not null references public.agency_workspaces(id) on delete cascade,
 event_id text not null,sender_id text not null,channel text not null check(channel in ('direct')),
 rule_name text not null,status text not null check(status in ('processing','sent','failed','limited')),
 created_at timestamptz not null default now(),primary key(workspace_id,event_id)
);
create index whatsapp_sender_time on public.agency_whatsapp_events(workspace_id,sender_id,created_at desc);
alter table public.agency_whatsapp_events enable row level security;
create policy "whatsapp members read events" on public.agency_whatsapp_events for select to authenticated using(public.agency_has_role(workspace_id,array['admin','editor','viewer']));
grant select on public.agency_whatsapp_events to authenticated;
revoke all on public.agency_whatsapp_events from anon;
create table public.agency_whatsapp_handoffs (
 workspace_id uuid not null references public.agency_workspaces(id) on delete cascade,
 sender_id text not null,until_at timestamptz not null,primary key(workspace_id,sender_id)
);
alter table public.agency_whatsapp_handoffs enable row level security;
revoke all on public.agency_whatsapp_handoffs from anon,authenticated;
grant all on public.agency_whatsapp_settings,public.agency_whatsapp_events,public.agency_whatsapp_handoffs to service_role;
revoke all on public.agency_whatsapp_settings,public.agency_whatsapp_events,public.agency_whatsapp_handoffs from public,anon,authenticated;
grant select,insert,update on public.agency_whatsapp_settings to authenticated;
grant select on public.agency_whatsapp_events to authenticated;
commit;
