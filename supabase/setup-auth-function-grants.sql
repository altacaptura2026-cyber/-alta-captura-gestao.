-- Ja aplicado no projeto da gestao como agency_auth_function_grants.
revoke execute on function public.agency_has_role(uuid,text[]),public.create_agency_workspace(text) from public,anon;
grant execute on function public.agency_has_role(uuid,text[]),public.create_agency_workspace(text) to authenticated;
