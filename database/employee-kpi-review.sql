begin;
set local lock_timeout='2s';
create or replace function public.marketizo_employee_kpi_save(p_actor text,p_action text,p_request_id uuid,p_entry jsonb)
returns jsonb language plpgsql security invoker set search_path='' set lock_timeout='2s' set statement_timeout='5s' as $$
declare access jsonb; doc jsonb; entry jsonb; prior jsonb; op jsonb; idx integer; event_date date; n integer; stamp timestamptz:=clock_timestamp(); target text; desired text; request text:=p_request_id::text;
begin
 access=public.marketizo_employee_kpi_scope(p_actor);
 if access is null then return jsonb_build_object('ok',false,'status',403);end if;
 if p_request_id is null or jsonb_typeof(p_entry) is distinct from 'object' or octet_length(p_entry::text)>14000 or coalesce(p_action,'') not in ('create','status') then return jsonb_build_object('ok',false,'status',400);end if;
 if p_action='create' then
  if exists(select 1 from jsonb_object_keys(p_entry) k where k not in ('employeeId','kind','date','clientId','clientName','activity','severity','score','expected','actual','cause','evidence','correction','deadline','status')) then return jsonb_build_object('ok',false,'status',400);end if;
  target=p_entry->>'employeeId';
  if not (access->'ids' ? target) then return jsonb_build_object('ok',false,'status',403);end if;
  if coalesce(p_entry->>'kind','') not in ('incident','rating','positive') or coalesce(p_entry->>'date','') !~ '^\d{4}-\d{2}-\d{2}$' then return jsonb_build_object('ok',false,'status',400);end if;
  if exists(select 1 from jsonb_each(p_entry) x where x.key not in ('severity','score') and jsonb_typeof(x.value)<>'string') then return jsonb_build_object('ok',false,'status',400);end if;
  event_date=(p_entry->>'date')::date;
  if event_date<'2000-01-01'::date or event_date>(stamp at time zone 'Europe/Vienna')::date then return jsonb_build_object('ok',false,'status',400);end if;
  if char_length(coalesce(p_entry->>'actual','')) not between 3 and 2000 or char_length(coalesce(p_entry->>'activity','')) not between 1 and 120
   or char_length(coalesce(p_entry->>'expected',''))>2000 or char_length(coalesce(p_entry->>'correction',''))>500
   or char_length(coalesce(p_entry->>'clientName',''))>200 or char_length(coalesce(p_entry->>'cause',''))>120 or char_length(coalesce(p_entry->>'evidence',''))>1500 then return jsonb_build_object('ok',false,'status',400);end if;
  if coalesce(p_entry->>'evidence','')<>'' and p_entry->>'evidence' !~ '^https?://' then return jsonb_build_object('ok',false,'status',400);end if;
  if coalesce(p_entry->>'clientId','')<>'' and not exists(select 1 from public.agency_crm_state s,jsonb_array_elements(s.payload->'clients') c where s.id='marketizo-main' and c->>'id'=p_entry->>'clientId') then return jsonb_build_object('ok',false,'status',400);end if;
  if coalesce(p_entry->>'deadline','')<>'' then
   if p_entry->>'deadline' !~ '^\d{4}-\d{2}-\d{2}$' or (p_entry->>'deadline')::date<event_date then return jsonb_build_object('ok',false,'status',400);end if;
  end if;
  if p_entry->>'kind'='incident' then
   if coalesce(p_entry->>'severity','') !~ '^[1-5]$' or coalesce(p_entry->>'status','') not in ('pending','confirmed') then return jsonb_build_object('ok',false,'status',400);end if;
   if p_entry->>'status'='confirmed' and p_entry->>'cause' is distinct from 'Propust zaposlenog' then return jsonb_build_object('ok',false,'status',400);end if;
  elsif p_entry->>'kind'='positive' then
   if coalesce(p_entry->>'status','') not in ('pending','active') or p_entry ? 'score' or p_entry ? 'severity' then return jsonb_build_object('ok',false,'status',400);end if;
  else
   if coalesce(p_entry->>'score','') !~ '^[1-5]$' or p_entry->>'status' is distinct from 'active' then return jsonb_build_object('ok',false,'status',400);end if;
  end if;
 else
  if exists(select 1 from jsonb_object_keys(p_entry) k where k not in ('id','status','note','revision')) or char_length(coalesce(p_entry->>'note','')) not between 3 and 1000 then return jsonb_build_object('ok',false,'status',400);end if;
 end if;
 -- Only this separate row is ever locked or written. Work logging has a different key.
 insert into public.agency_crm_state(id,payload,updated_at) values('marketizo-employee-kpi-v1','{"format":"marketizo-employee-kpi-v1","entries":[]}',stamp) on conflict(id) do nothing;
 select payload into doc from public.agency_crm_state where id='marketizo-employee-kpi-v1' for update;
 if doc->>'format' is distinct from 'marketizo-employee-kpi-v1' then raise exception 'Invalid KPI storage format';end if;
 if exists(select 1 from jsonb_array_elements(doc->'entries') e,jsonb_array_elements(e->'history') h where h->>'requestId'=request and e->>'id' is distinct from case when p_action='create' then request else p_entry->>'id' end) then return jsonb_build_object('ok',false,'status',409);end if;
 if p_action='create' then
  select e into prior from jsonb_array_elements(doc->'entries') e where e->>'id'=request;
  if prior is not null then
   if prior->>'createdBy' is distinct from p_actor or prior->'intent' is distinct from p_entry then return jsonb_build_object('ok',false,'status',409);end if;
   return jsonb_build_object('ok',true,'duplicate',true,'entry',prior-'intent');
  end if;
  if p_entry->>'kind'='positive' and not exists(select 1 from jsonb_array_elements(coalesce(doc->'activities','[]')) a where a->>'name'=p_entry->>'activity' and a->>'deletedAt' is null and a->>'polarity'='positive') then return jsonb_build_object('ok',false,'status',400);end if;
  if p_entry->>'kind'='incident' and exists(select 1 from jsonb_array_elements(coalesce(doc->'activities','[]')) a where a->>'name'=p_entry->>'activity' and a->>'deletedAt' is null and a->>'polarity'='positive') then return jsonb_build_object('ok',false,'status',400);end if;
  entry=p_entry||jsonb_build_object('id',request,'createdAt',stamp,'createdBy',p_actor,'createdByName',access->>'actorName','employeeName',(select e->>'name' from public.agency_crm_state s,jsonb_array_elements(s.payload->'employees') e where s.id='marketizo-main' and e->>'id'=target),'clientName',coalesce(nullif(p_entry->>'clientName',''),(select c->>'name' from public.agency_crm_state s,jsonb_array_elements(s.payload->'clients') c where s.id='marketizo-main' and c->>'id'=p_entry->>'clientId'),''),'revision',1,'intent',p_entry,
   'history',jsonb_build_array(jsonb_build_object('requestId',request,'actorId',p_actor,'actorName',access->>'actorName','at',stamp,'revision',1,'status',p_entry->>'status','note','Kreiran unos')));
  if entry->>'kind' in ('incident','positive') then
   entry=entry||jsonb_build_object('status','pending','history',jsonb_build_array(jsonb_build_object('requestId',request,'actorId',p_actor,'actorName',access->>'actorName','at',stamp,'revision',1,'status','pending','note','Prijavljeno; čeka zasebnu proveru')));
   if entry->>'kind'='incident' then entry=entry||jsonb_build_object('cause','Još nije potvrđen');end if;
  end if;
  doc=jsonb_set(doc,'{entries}',(doc->'entries')||jsonb_build_array(entry));
 else
  select e,(ord-1)::integer into prior,idx from jsonb_array_elements(doc->'entries') with ordinality x(e,ord) where e->>'id'=p_entry->>'id';
  if prior is null then return jsonb_build_object('ok',false,'status',404);end if;
  if not(access->'ids' ? (prior->>'employeeId')) then return jsonb_build_object('ok',false,'status',403);end if;
  select h into op from jsonb_array_elements(prior->'history') h where h->>'requestId'=request;
  if op is not null then
   if op->>'actorId' is distinct from p_actor or op->>'status' is distinct from p_entry->>'status' or op->>'note' is distinct from p_entry->>'note' then return jsonb_build_object('ok',false,'status',409);end if;
   return jsonb_build_object('ok',true,'duplicate',true,'entry',prior-'intent');
  end if;
  if coalesce(p_entry->>'revision','') !~ '^\d+$' or (p_entry->>'revision')::integer<>(prior->>'revision')::integer then return jsonb_build_object('ok',false,'status',409);end if;
  desired=coalesce(p_entry->>'status','');
  if prior->>'kind'='incident' then
   if not ((prior->>'status'='pending' and desired in ('pending','confirmed','dismissed')) or (prior->>'status'='confirmed' and desired in ('pending','resolved','dismissed')) or (prior->>'status'='resolved' and desired in ('pending','confirmed','dismissed')) or (prior->>'status'='dismissed' and desired='pending')) then return jsonb_build_object('ok',false,'status',400);end if;
  elsif prior->>'kind'='positive' then
   if not ((prior->>'status'='pending' and desired in ('pending','active','void')) or (prior->>'status'='active' and desired in ('pending','void')) or (prior->>'status'='void' and desired='pending')) then return jsonb_build_object('ok',false,'status',400);end if;
  elsif not((prior->>'status'='active' and desired='void') or (prior->>'status'='void' and desired='active')) then return jsonb_build_object('ok',false,'status',400);end if;
  n=(prior->>'revision')::integer+1;
  entry=prior||jsonb_build_object('status',desired,'updatedAt',stamp,'revision',n,'history',(prior->'history')||jsonb_build_array(jsonb_build_object('requestId',request,'actorId',p_actor,'actorName',access->>'actorName','at',stamp,'revision',n,'status',desired,'note',p_entry->>'note')));
  if desired='confirmed' then entry=entry||jsonb_build_object('cause','Propust zaposlenog');elsif desired='pending' and prior->>'kind'='incident' then entry=entry||jsonb_build_object('cause','Još nije potvrđen');end if;
  doc=jsonb_set(doc,array['entries',idx::text],entry);
 end if;
 update public.agency_crm_state set payload=doc,updated_at=stamp where id='marketizo-employee-kpi-v1';
 return jsonb_build_object('ok',true,'entry',entry-'intent');
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then return jsonb_build_object('ok',false,'status',400);
end $$;
revoke all on function public.marketizo_employee_kpi_save(text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.marketizo_employee_kpi_save(text,text,uuid,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
