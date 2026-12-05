-- Teste transacional isolado: nenhum usuario ou documento persiste.
begin;
do $$
declare owner_id uuid:=gen_random_uuid(); employee_id uuid:=gen_random_uuid(); other_id uuid:=gen_random_uuid(); workspace uuid:=gen_random_uuid();
begin
 insert into auth.users(id,email,email_confirmed_at) values(owner_id,owner_id::text||'@example.invalid',now()),(employee_id,employee_id::text||'@example.invalid',now()),(other_id,other_id::text||'@example.invalid',now());
 insert into public.agency_workspaces(id,name) values(workspace,'TEST employee access rollback');
 insert into public.agency_members(workspace_id,user_id,role,team_member_id) values(workspace,owner_id,'admin',null),(workspace,employee_id,'employee','person-a'),(workspace,other_id,'employee','person-b');
 insert into public.agency_documents(workspace_id,data) values(workspace,'{"schemaVersion":1,"clients":[{"id":"client-a","name":"Visible client","monthlyFee":99999,"notes":"PRIVATE FINANCE"},{"id":"client-b","name":"Other client"}],"entries":[{"id":"money","type":"income","title":"PRIVATE","amount":10000,"dueDate":"2026-10-01"}],"team":[{"id":"person-a","name":"A","amount":99999},{"id":"person-b","name":"B"}],"subscriptions":[],"tasks":[{"id":"task-a","title":"My task","assigneeId":"person-a","clientId":"client-a","status":"todo"},{"id":"task-b","title":"Other task","assigneeId":"person-b","clientId":"client-b","status":"todo"}]}');
 perform set_config('test.workspace',workspace::text,true);perform set_config('test.employee',employee_id::text,true);perform set_config('test.owner',owner_id::text,true);perform set_config('test.other',other_id::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',employee_id,'role','authenticated')::text,true);
end $$;
set local role authenticated;
do $$
declare result jsonb; blocked boolean:=false; workspace uuid:=current_setting('test.workspace')::uuid;
begin
 if exists(select 1 from public.agency_documents where workspace_id=workspace) then raise exception 'Employee read full document'; end if;
 if (select count(*) from public.agency_members where workspace_id=workspace)<>1 then raise exception 'Employee read other memberships'; end if;
 result:=public.agency_employee_document(workspace);
 if jsonb_array_length(result->'data'->'tasks')<>1 or result->'data'->'tasks'->0->>'id'<>'task-a' then raise exception 'Task projection failed';end if;
 if jsonb_array_length(result->'data'->'clients')<>1 or result::text like '%99999%' or result::text like '%PRIVATE%' or result::text like '%Other task%' then raise exception 'Private data leaked';end if;
 perform public.agency_employee_status(workspace,'task-a','done',0);
 result:=public.agency_employee_document(workspace);
 if result->'data'->'tasks'->0->>'status'<>'done' then raise exception 'Own task update failed';end if;
 begin perform public.agency_employee_status(workspace,'task-b','done',1);exception when others then blocked:=true;end;
 if not blocked then raise exception 'Other task writable';end if;
 blocked:=false;begin perform public.agency_grant_employee(workspace,'fake@example.invalid','person-a');exception when others then blocked:=true;end;
 if not blocked then raise exception 'Employee can grant access';end if;
 blocked:=false;begin perform public.agency_employee_status(workspace,'task-a','todo',0);exception when others then blocked:=true;end;
 if not blocked then raise exception 'Conflict not rejected';end if;
 update public.agency_documents set data='{}' where workspace_id=workspace;
 if found then raise exception 'Employee can write full document';end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('test.owner'),'role','authenticated')::text,true);
 if (select (data->'entries'->0->>'amount')::integer from public.agency_documents where workspace_id=workspace)<>10000 then raise exception 'Finance altered';end if;
 perform public.agency_grant_employee(workspace,current_setting('test.employee')||'@example.invalid','person-a');
 perform public.agency_revoke_employee(workspace,current_setting('test.employee')::uuid);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('test.employee'),'role','authenticated')::text,true);
 blocked:=false;begin perform public.agency_employee_document(workspace);exception when others then blocked:=true;end;
 if not blocked then raise exception 'Revoked employee still reads';end if;
end $$;
rollback;
