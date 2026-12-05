-- Executar exclusivamente no projeto Supabase destinado à Alta Captura Gestão.
create table public.agency_workspaces(id uuid primary key default gen_random_uuid(), name text not null, created_at timestamptz not null default now());
create table public.agency_members(workspace_id uuid not null references public.agency_workspaces on delete cascade, user_id uuid not null references auth.users on delete cascade, role text not null check(role in ('admin','editor','viewer')), primary key(workspace_id,user_id));
create table public.agency_documents(workspace_id uuid primary key references public.agency_workspaces on delete cascade, data jsonb not null check(jsonb_typeof(data)='object'), version integer not null default 0, updated_at timestamptz not null default now());
create index agency_members_user on public.agency_members(user_id);
create function public.agency_has_role(workspace uuid, allowed text[]) returns boolean language sql stable security definer set search_path=public as $$select exists(select 1 from public.agency_members where workspace_id=workspace and user_id=(select auth.uid()) and role=any(allowed));$$;
revoke all on function public.agency_has_role(uuid,text[]) from public;
grant execute on function public.agency_has_role(uuid,text[]) to authenticated;
alter table public.agency_workspaces enable row level security;
alter table public.agency_members enable row level security;
alter table public.agency_documents enable row level security;
create policy "workspace members can read workspace" on public.agency_workspaces for select to authenticated using(public.agency_has_role(id,array['admin','editor','viewer']));
create policy "members can read memberships" on public.agency_members for select to authenticated using(public.agency_has_role(workspace_id,array['admin','editor','viewer']));
create policy "members can read document" on public.agency_documents for select to authenticated using(public.agency_has_role(workspace_id,array['admin','editor','viewer']));
create policy "managers can update document" on public.agency_documents for update to authenticated using(public.agency_has_role(workspace_id,array['admin','editor'])) with check(public.agency_has_role(workspace_id,array['admin','editor']));
create function public.create_agency_workspace(workspace_name text) returns uuid language plpgsql security definer set search_path=public as $$
declare workspace uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if length(trim(workspace_name)) < 2 or length(workspace_name)>150 then raise exception 'Invalid workspace name'; end if;
 insert into public.agency_workspaces(name) values(trim(workspace_name)) returning id into workspace;
 insert into public.agency_members(workspace_id,user_id,role) values(workspace,auth.uid(),'admin');
 insert into public.agency_documents(workspace_id,data) values(workspace,'{"schemaVersion":1,"clients":[],"entries":[],"subscriptions":[],"team":[],"tasks":[]}');
 return workspace;
end;$$;
revoke all on function public.create_agency_workspace(text) from public;
grant execute on function public.create_agency_workspace(text) to authenticated;
grant select on public.agency_workspaces, public.agency_members to authenticated;
grant select,update on public.agency_documents to authenticated;
-- Não conceder escrita direta em agency_members ao cliente.
-- Administradores do projeto podem adicionar pessoas previamente autorizadas usando UUIDs de auth.users.
-- Todos os membros autorizados veem o documento completo: reservar acesso a gestores/financeiro.
