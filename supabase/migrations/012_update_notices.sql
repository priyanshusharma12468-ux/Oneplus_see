-- Keep existing preferences and announcement history. Change only first check-in
-- defaults and the prompt condition in the service-only function from migration 010.
do $migration$
declare
  definition text := pg_get_functiondef('public.release_check(text,jsonb)'::regprocedure);
  first_check text := $q$coalesce((info->>'notifications')::boolean,false)$q$;
  shown text := 'n.shown_at is null or n.shown_at<n.remind_at';
begin
  if strpos(definition, first_check) = 0 or strpos(definition, shown) = 0 then
    raise exception 'Unexpected release_check definition. Review before applying.';
  end if;
  definition := replace(definition, first_check, $q$coalesce((info->>'notifications')::boolean,true)$q$);
  definition := replace(definition, shown, shown || $q$ or exists (
    select 1 from public.admin_audit_logs audit where audit.release_id=r.id
      and audit.action='resume' and audit.created_at>n.shown_at
  )$q$);
  execute definition;
end
$migration$;
