-- Aplicar somente no projeto da gestao, depois de conferir o schema existente.
begin;
alter table public.agency_members drop constraint agency_members_role_check;
alter table public.agency_members add constraint agency_members_role_check check(role in ('admin','editor','viewer','employee'));
alter table public.agency_members add column team_member_id text;
create unique index agency_employee_team_link on public.agency_members(workspace_id,team_member_id) where role='employee';
create policy "employees read own membership" on public.agency_members for select to authenticated using(user_id=(select auth.uid()) and role='employee');
create schema if not exists agency_private;
revoke all on schema agency_private from public,anon;
grant usage on schema agency_private to authenticated;
create function agency_private.employee_document(target uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare team_id text; doc jsonb; revision integer; own_tasks jsonb; own_clients jsonb;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select m.team_member_id into team_id from public.agency_members m where m.workspace_id=target and m.user_id=auth.uid() and m.role='employee';
 if team_id is null then raise exception 'Employee access required'; end if;
 select d.data,d.version into doc,revision from public.agency_documents d where d.workspace_id=target;
 if doc is null then raise exception 'Workspace unavailable'; end if;
 select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',t->>'id','title',t->>'title','status',t->>'status','dueDate',t->>'dueDate','clientId',t->>'clientId','assigneeId',team_id,'notes',t->>'notes'))),'[]'::jsonb) into own_tasks from jsonb_array_elements(doc->'tasks') t where t->>'assigneeId'=team_id and coalesce((t->>'archived')::boolean,false)=false;
 select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',c->>'id','name',c->>'name','service',c->>'service'))),'[]'::jsonb) into own_clients from jsonb_array_elements(doc->'clients') c where exists(select 1 from jsonb_array_elements(own_tasks) t where t->>'clientId'=c->>'id');
 return jsonb_build_object('data',jsonb_build_object('schemaVersion',1,'clients',own_clients,'tasks',own_tasks,'entries','[]'::jsonb,'subscriptions','[]'::jsonb,'team','[]'::jsonb),'version',revision);
end $$;
create function public.agency_employee_document(target uuid) returns jsonb language sql security invoker set search_path='' as $$select agency_private.employee_document(target)$$;
create function agency_private.employee_status(target uuid,task_id text,next_status text,expected_version integer) returns void language plpgsql security definer set search_path='' as $$
declare team_id text; doc jsonb; revision integer; changed jsonb;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if next_status not in ('todo','doing','done') or next_status is null then raise exception 'Invalid status'; end if;
 select m.team_member_id into team_id from public.agency_members m where m.workspace_id=target and m.user_id=auth.uid() and m.role='employee';
 if team_id is null then raise exception 'Employee access required'; end if;
 select d.data,d.version into doc,revision from public.agency_documents d where d.workspace_id=target for update;
 if revision is distinct from expected_version then raise exception 'Version conflict'; end if;
 if not exists(select 1 from jsonb_array_elements(doc->'tasks') t where t->>'id'=task_id and t->>'assigneeId'=team_id and coalesce((t->>'archived')::boolean,false)=false) then raise exception 'Task unavailable'; end if;
 select jsonb_agg(case when t->>'id'=task_id then jsonb_set(t,'{status}',to_jsonb(next_status)) else t end order by n) into changed from jsonb_array_elements(doc->'tasks') with ordinality as x(t,n);
 update public.agency_documents set data=jsonb_set(doc,'{tasks}',changed),version=revision+1,updated_at=now() where workspace_id=target;
end $$;
create function public.agency_employee_status(target uuid,task_id text,next_status text,expected_version integer) returns void language sql security invoker set search_path='' as $$select agency_private.employee_status(target,task_id,next_status,expected_version)$$;
create function agency_private.grant_employee(target uuid,employee_email text,team_id text) returns void language plpgsql security definer set search_path='' as $$
declare employee_id uuid; doc jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.agency_members where workspace_id=target and user_id=auth.uid() and role='admin') then raise exception 'Owner access required'; end if;
 select data into doc from public.agency_documents where workspace_id=target for update;
 if not exists(select 1 from jsonb_array_elements(doc->'team') t where t->>'id'=team_id and coalesce((t->>'archived')::boolean,false)=false) then raise exception 'Team member unavailable'; end if;
 select id into employee_id from auth.users where lower(email)=lower(trim(employee_email)) and email_confirmed_at is not null;
 if employee_id is null then raise exception 'Employee must register and confirm email first'; end if;
 if employee_id=auth.uid() or exists(select 1 from public.agency_members where workspace_id=target and user_id=employee_id and role<>'employee') then raise exception 'Existing management access cannot be replaced'; end if;
 insert into public.agency_members(workspace_id,user_id,role,team_member_id) values(target,employee_id,'employee',team_id) on conflict(workspace_id,user_id) do update set team_member_id=excluded.team_member_id where public.agency_members.role='employee';
end $$;
create function public.agency_grant_employee(target uuid,employee_email text,team_id text) returns void language sql security invoker set search_path='' as $$select agency_private.grant_employee(target,employee_email,team_id)$$;
create function agency_private.revoke_employee(target uuid,employee_id uuid) returns void language plpgsql security definer set search_path='' as $$begin
 if auth.uid() is null or not exists(select 1 from public.agency_members where workspace_id=target and user_id=auth.uid() and role='admin') then raise exception 'Owner access required'; end if;
 delete from public.agency_members where workspace_id=target and user_id=employee_id and role='employee';
end $$;
create function public.agency_revoke_employee(target uuid,employee_id uuid) returns void language sql security invoker set search_path='' as $$select agency_private.revoke_employee(target,employee_id)$$;
revoke all on function agency_private.employee_document(uuid),agency_private.employee_status(uuid,text,text,integer),agency_private.grant_employee(uuid,text,text),agency_private.revoke_employee(uuid,uuid) from public,anon;
grant execute on function agency_private.employee_document(uuid),agency_private.employee_status(uuid,text,text,integer),agency_private.grant_employee(uuid,text,text),agency_private.revoke_employee(uuid,uuid) to authenticated;
revoke all on function public.agency_employee_document(uuid),public.agency_employee_status(uuid,text,text,integer),public.agency_grant_employee(uuid,text,text),public.agency_revoke_employee(uuid,uuid) from public,anon;
grant execute on function public.agency_employee_document(uuid),public.agency_employee_status(uuid,text,text,integer),public.agency_grant_employee(uuid,text,text),public.agency_revoke_employee(uuid,uuid) to authenticated;
commit;
