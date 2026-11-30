-- Five KPI categories, shared measurable positive contributions, private RPCs.
create or replace function public.marketizo_employee_kpi_read(p_actor text)
returns jsonb language plpgsql stable security invoker set search_path='' set statement_timeout='5s' as $$
declare access jsonb; doc jsonb; stamp timestamptz; records jsonb; staff jsonb; clients jsonb; activities jsonb;
begin
 access=public.marketizo_employee_kpi_scope(p_actor);
 if access is null then return jsonb_build_object('ok',false,'status',403);end if;
 select payload,updated_at into doc,stamp from public.agency_crm_state where id='marketizo-employee-kpi-v1';
 select coalesce(jsonb_agg(e-'intent' order by e->>'date' desc,e->>'createdAt' desc),'[]') into records
 from jsonb_array_elements(coalesce(doc->'entries','[]')) e where access->'ids' ? (e->>'employeeId');
 select coalesce(jsonb_agg(jsonb_build_object('id',e->>'id','name',e->>'name','position',e->>'position','positions',e->'positions','status',e->>'status','active',coalesce(e->'active','true'::jsonb),'isLeader',coalesce(e->'isLeader','false'::jsonb))),'[]') into staff
 from public.agency_crm_state s,jsonb_array_elements(s.payload->'employees') e where s.id='marketizo-main' and access->'ids' ? (e->>'id');
 select coalesce(jsonb_agg(jsonb_build_object('id',c->>'id','name',c->>'name') order by c->>'name'),'[]') into clients from public.agency_crm_state s,jsonb_array_elements(coalesce(s.payload->'clients','[]')) c where s.id='marketizo-main' and coalesce(c->>'status','') not in ('Arhiviran','Neaktivan');
 select coalesce(jsonb_agg(jsonb_build_object('id',a->>'id','name',a->>'name','category',coalesce(a->>'category','communication'),'guidance',coalesce(a->>'guidance',''),'aliases',coalesce(a->'aliases','[]'::jsonb),'polarity',coalesce(a->>'polarity','negative'),'revision',coalesce((a->>'revision')::integer,1),'deleted',a->>'deletedAt' is not null) order by a->>'name'),'[]') into activities from jsonb_array_elements(coalesce(doc->'activities','[]')) a where (access->>'owner')::boolean or a->>'deletedAt' is null;
 return jsonb_build_object('ok',true,'canManageActivities',(access->>'owner')::boolean,'clients',clients,'activities',activities,'entries',records,'employeeIds',access->'ids','employees',staff,'scope',case when (access->>'owner')::boolean then 'all' else 'team' end,'viewer',jsonb_build_object('id',p_actor,'name',access->>'actorName'),'updatedAt',stamp);
end $$;

create or replace function public.marketizo_employee_kpi_save(p_actor text,p_action text,p_request_id uuid,p_entry jsonb)
returns jsonb language plpgsql security invoker set search_path='' set lock_timeout='2s' set statement_timeout='5s' as $$
declare catalog_item jsonb; category text; access jsonb; doc jsonb; entry jsonb; prior jsonb; op jsonb; idx integer; event_date date; n integer; stamp timestamptz:=clock_timestamp(); target text; desired text; request text:=p_request_id::text;
begin
 access=public.marketizo_employee_kpi_scope(p_actor);
 if access is null then return jsonb_build_object('ok',false,'status',403);end if;
 if p_request_id is null or jsonb_typeof(p_entry) is distinct from 'object' or octet_length(p_entry::text)>14000 or coalesce(p_action,'') not in ('create','status') then return jsonb_build_object('ok',false,'status',400);end if;
 if p_action='create' then
  if exists(select 1 from jsonb_object_keys(p_entry) k where k not in ('employeeId','kind','date','clientId','clientName','activity','category','severity','score','expected','actual','cause','evidence','correction','deadline','status')) then return jsonb_build_object('ok',false,'status',400);end if;
  target=p_entry->>'employeeId';
  if not (access->'ids' ? target) then return jsonb_build_object('ok',false,'status',403);end if;
  if coalesce(p_entry->>'kind','') not in ('incident','rating','positive') or coalesce(p_entry->>'date','') !~ '^\d{4}-\d{2}-\d{2}$' then return jsonb_build_object('ok',false,'status',400);end if;
  if exists(select 1 from jsonb_each(p_entry) x where x.key not in ('severity','score') and jsonb_typeof(x.value)<>'string') then return jsonb_build_object('ok',false,'status',400);end if;
  if p_entry ? 'category' and coalesce(p_entry->>'category','') not in ('content','communication','media_buyer','filming','editing') then return jsonb_build_object('ok',false,'status',400);end if;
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
  select a into catalog_item from jsonb_array_elements(coalesce(doc->'activities','[]')) a where a->>'name'=p_entry->>'activity' and a->>'deletedAt' is null;
  category=coalesce(p_entry->>'category',nullif(catalog_item->>'category','all'),'communication');
  if p_entry ? 'category' and (catalog_item is null or coalesce(catalog_item->>'category','communication') not in ('all',category)) then return jsonb_build_object('ok',false,'status',400);end if;
  entry=p_entry||jsonb_build_object('category',category)||jsonb_build_object('id',request,'createdAt',stamp,'createdBy',p_actor,'createdByName',access->>'actorName','employeeName',(select e->>'name' from public.agency_crm_state s,jsonb_array_elements(s.payload->'employees') e where s.id='marketizo-main' and e->>'id'=target),'clientName',coalesce(nullif(p_entry->>'clientName',''),(select c->>'name' from public.agency_crm_state s,jsonb_array_elements(s.payload->'clients') c where s.id='marketizo-main' and c->>'id'=p_entry->>'clientId'),''),'revision',1,'intent',p_entry,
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

create or replace function public.marketizo_employee_kpi_activity_save(p_actor text,p_request_id uuid,p_entry jsonb)
returns jsonb language plpgsql security invoker set search_path='' set lock_timeout='2s' set statement_timeout='5s' as $$
declare access jsonb; doc jsonb; prior jsonb; item jsonb; label text; stamp timestamptz:=clock_timestamp();
begin
 access=public.marketizo_employee_kpi_scope(p_actor);
 if access is null or access->>'owner' is distinct from 'true' then return jsonb_build_object('ok',false,'status',403);end if;
 if p_request_id is null or jsonb_typeof(p_entry) is distinct from 'object' or exists(select 1 from jsonb_object_keys(p_entry) k where k not in ('name','polarity','category')) or jsonb_typeof(p_entry->'name') is distinct from 'string' then return jsonb_build_object('ok',false,'status',400);end if;
 if p_entry ? 'category' and coalesce(p_entry->>'category','') not in ('content','communication','media_buyer','filming','editing','all') then return jsonb_build_object('ok',false,'status',400);end if;
  if p_entry ? 'polarity' and coalesce(p_entry->>'polarity','') not in ('positive','negative') then return jsonb_build_object('ok',false,'status',400);end if;
 label=regexp_replace(btrim(p_entry->>'name'),'\s+',' ','g');
 if char_length(label) not between 2 and 120 then return jsonb_build_object('ok',false,'status',400);end if;
 insert into public.agency_crm_state(id,payload,updated_at) values('marketizo-employee-kpi-v1','{"format":"marketizo-employee-kpi-v1","entries":[],"activities":[]}',stamp) on conflict(id) do nothing;
 select payload into doc from public.agency_crm_state where id='marketizo-employee-kpi-v1' for update;
 if doc->>'format' is distinct from 'marketizo-employee-kpi-v1' then raise exception 'Invalid KPI storage format';end if;
 select a into prior from jsonb_array_elements(coalesce(doc->'activities','[]')) a where a->>'id'=p_request_id::text;
 if prior is not null then
  if prior->>'createdBy' is distinct from p_actor or prior->>'name' is distinct from label or coalesce(prior->>'category','communication') is distinct from coalesce(p_entry->>'category','communication') or coalesce(prior->>'polarity','negative') is distinct from coalesce(p_entry->>'polarity','negative') then return jsonb_build_object('ok',false,'status',409);end if;
  return jsonb_build_object('ok',true,'duplicate',true,'entry',jsonb_build_object('id',prior->>'id','name',prior->>'name','category',coalesce(prior->>'category','communication'),'guidance',coalesce(prior->>'guidance',''),'aliases',coalesce(prior->'aliases','[]'::jsonb),'polarity',coalesce(prior->>'polarity','negative'),'revision',coalesce((prior->>'revision')::integer,1),'deleted',prior->>'deletedAt' is not null));
 end if;
 select a into prior from jsonb_array_elements(coalesce(doc->'activities','[]')) a where lower(a->>'name')=lower(label) and a->>'deletedAt' is null;
 if prior is not null and (coalesce(prior->>'category','communication') is distinct from coalesce(p_entry->>'category','communication') or coalesce(prior->>'polarity','negative') is distinct from coalesce(p_entry->>'polarity','negative')) then return jsonb_build_object('ok',false,'status',409);end if;
 if prior is not null then return jsonb_build_object('ok',true,'duplicate',true,'entry',jsonb_build_object('id',prior->>'id','name',prior->>'name','category',coalesce(prior->>'category','communication'),'guidance',coalesce(prior->>'guidance',''),'aliases',coalesce(prior->'aliases','[]'::jsonb),'polarity',coalesce(prior->>'polarity','negative'),'revision',coalesce((prior->>'revision')::integer,1),'deleted',prior->>'deletedAt' is not null));end if;
 item=jsonb_build_object('id',p_request_id,'name',label,'category',coalesce(p_entry->>'category','communication'),'polarity',coalesce(p_entry->>'polarity','negative'),'revision',1,'createdAt',stamp,'createdBy',p_actor);
 update public.agency_crm_state set payload=jsonb_set(doc,'{activities}',coalesce(doc->'activities','[]')||jsonb_build_array(item)),updated_at=stamp where id='marketizo-employee-kpi-v1';
 return jsonb_build_object('ok',true,'entry',jsonb_build_object('id',p_request_id,'name',label,'category',coalesce(p_entry->>'category','communication'),'polarity',coalesce(p_entry->>'polarity','negative'),'revision',1,'deleted',false));
end $$;

create or replace function public.marketizo_employee_kpi_activity_change(p_actor text,p_action text,p_request_id uuid,p_entry jsonb)
returns jsonb language plpgsql security invoker set search_path='' set lock_timeout='2s' set statement_timeout='5s' as $$
declare access jsonb; doc jsonb; prior jsonb; item jsonb; op jsonb; idx integer; label text; rev integer; stamp timestamptz:=clock_timestamp();
begin
 access=public.marketizo_employee_kpi_scope(p_actor);
 if access is null or access->>'owner' is distinct from 'true' then return jsonb_build_object('ok',false,'status',403);end if;
 if p_request_id is null or coalesce(p_action,'') not in ('update','delete','restore') or jsonb_typeof(p_entry) is distinct from 'object' then return jsonb_build_object('ok',false,'status',400);end if;
 if exists(select 1 from jsonb_object_keys(p_entry) k where k not in ('id','revision','name','polarity','category')) or jsonb_typeof(p_entry->'id') is distinct from 'string' or coalesce(p_entry->>'revision','') !~ '^\d{1,9}$' then return jsonb_build_object('ok',false,'status',400);end if;
 if p_action='update' then
  if p_entry ? 'category' and coalesce(p_entry->>'category','') not in ('content','communication','media_buyer','filming','editing','all') then return jsonb_build_object('ok',false,'status',400);end if;
  if p_entry ? 'polarity' and coalesce(p_entry->>'polarity','') not in ('positive','negative') then return jsonb_build_object('ok',false,'status',400);end if;
  if jsonb_typeof(p_entry->'name') is distinct from 'string' then return jsonb_build_object('ok',false,'status',400);end if;
  label=regexp_replace(btrim(p_entry->>'name'),'\s+',' ','g');
  if char_length(label) not between 2 and 120 then return jsonb_build_object('ok',false,'status',400);end if;
 elsif p_entry ? 'name' or p_entry ? 'polarity' or p_entry ? 'category' then return jsonb_build_object('ok',false,'status',400);end if;
 select payload into doc from public.agency_crm_state where id='marketizo-employee-kpi-v1' for update;
 if doc is null then return jsonb_build_object('ok',false,'status',404);end if;
 if doc->>'format' is distinct from 'marketizo-employee-kpi-v1' then raise exception 'Invalid KPI storage format';end if;
 select a,(ord-1)::integer into prior,idx from jsonb_array_elements(coalesce(doc->'activities','[]')) with ordinality x(a,ord) where a->>'id'=p_entry->>'id';
 if prior is null then return jsonb_build_object('ok',false,'status',404);end if;
 if exists(select 1 from jsonb_array_elements(coalesce(doc->'activities','[]')) a,jsonb_array_elements(coalesce(a->'history','[]')) h where h->>'requestId'=p_request_id::text and a->>'id'<>p_entry->>'id') then return jsonb_build_object('ok',false,'status',409);end if;
 select h into op from jsonb_array_elements(coalesce(prior->'history','[]')) h where h->>'requestId'=p_request_id::text;
 if op is not null then
  if op->>'actorId' is distinct from p_actor or op->>'action' is distinct from p_action or op->'intent' is distinct from p_entry then return jsonb_build_object('ok',false,'status',409);end if;
  return jsonb_build_object('ok',true,'duplicate',true,'entry',jsonb_build_object('id',prior->>'id','name',prior->>'name','category',coalesce(prior->>'category','communication'),'guidance',coalesce(prior->>'guidance',''),'aliases',coalesce(prior->'aliases','[]'::jsonb),'polarity',coalesce(prior->>'polarity','negative'),'revision',(prior->>'revision')::integer,'deleted',prior->>'deletedAt' is not null));
 end if;
 rev=coalesce((prior->>'revision')::integer,1);
 if (p_entry->>'revision')::integer<>rev then return jsonb_build_object('ok',false,'status',409);end if;
 if (p_action in ('update','delete') and prior->>'deletedAt' is not null) or (p_action='restore' and prior->>'deletedAt' is null) then return jsonb_build_object('ok',false,'status',409);end if;
 if p_action='restore' then label=prior->>'name';end if;
 if p_action in ('update','restore') and exists(select 1 from jsonb_array_elements(doc->'activities') a where a->>'id'<>p_entry->>'id' and a->>'deletedAt' is null and lower(a->>'name')=lower(label)) then return jsonb_build_object('ok',false,'status',409);end if;
 item=prior||jsonb_build_object('revision',rev+1,'updatedAt',stamp,'history',coalesce(prior->'history','[]')||jsonb_build_array(jsonb_build_object('requestId',p_request_id,'actorId',p_actor,'action',p_action,'intent',p_entry,'at',stamp)));
 if p_action='update' then item=item||jsonb_build_object('name',label,'category',coalesce(p_entry->>'category',prior->>'category','communication'),'polarity',coalesce(p_entry->>'polarity',prior->>'polarity','negative'));elsif p_action='delete' then item=item||jsonb_build_object('deletedAt',stamp);else item=item-'deletedAt';end if;
 update public.agency_crm_state set payload=jsonb_set(doc,array['activities',idx::text],item),updated_at=stamp where id='marketizo-employee-kpi-v1';
 return jsonb_build_object('ok',true,'entry',jsonb_build_object('id',item->>'id','name',item->>'name','category',coalesce(item->>'category','communication'),'guidance',coalesce(item->>'guidance',''),'aliases',coalesce(item->'aliases','[]'::jsonb),'polarity',coalesce(item->>'polarity','negative'),'revision',rev+1,'deleted',item->>'deletedAt' is not null));
end $$;
revoke all on function public.marketizo_employee_kpi_read(text) from public,anon,authenticated;
revoke all on function public.marketizo_employee_kpi_save(text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.marketizo_employee_kpi_scope(text),public.marketizo_employee_kpi_read(text),public.marketizo_employee_kpi_save(text,text,uuid,jsonb) to service_role;
revoke all on function public.marketizo_employee_kpi_activity_save(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.marketizo_employee_kpi_activity_save(text,uuid,jsonb) to service_role;
revoke all on function public.marketizo_employee_kpi_activity_change(text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.marketizo_employee_kpi_activity_change(text,text,uuid,jsonb) to service_role;

-- Idempotent catalog update; historical entries and their audit trails are never rewritten.
do $catalog$
declare doc jsonb; items jsonb; def jsonb; prior jsonb; idx integer; stamp timestamptz:=clock_timestamp();
begin
 insert into public.agency_crm_state(id,payload,updated_at) values('marketizo-employee-kpi-v1','{"format":"marketizo-employee-kpi-v1","entries":[],"activities":[]}',stamp) on conflict(id) do nothing;
 select payload into doc from public.agency_crm_state where id='marketizo-employee-kpi-v1' for update;
 if doc->>'format' is distinct from 'marketizo-employee-kpi-v1' then raise exception 'Invalid KPI storage format';end if;
 items=coalesce(doc->'activities','[]');
 for def in select value from jsonb_array_elements('[{"code":"N1","category":"content","name":"Statike za plaćenu reklamu nisu završene u dogovorenom roku","guidance":"Upiši dogovoreni rok, stvarni datum predaje i posledicu. Proveriti da li su materijal i instrukcije stigli na vreme.","aliases":[],"polarity":"negative"},{"code":"N2","category":"content","name":"Scenario nije poslat u dogovorenom roku","guidance":"Navedi dogovoreni rok i datum slanja scenarija, uz razlog kašnjenja.","aliases":[],"polarity":"negative"},{"code":"N3","category":"communication","name":"Kašnjenje na dogovoreni sastanak","guidance":"Navedi zakazano vreme, vreme dolaska i da li je kašnjenje najavljeno.","aliases":[],"polarity":"negative"},{"code":"N4","category":"filming","name":"Kašnjenje na dogovoreno snimanje","guidance":"Navedi termin, stvarni dolazak, najavu kašnjenja i uticaj na snimanje.","aliases":[],"polarity":"negative"},{"code":"N5","category":"communication","name":"Obavezni izveštaj nije unet u dogovorenom roku","guidance":"Navedi koji izveštaj je obavezan, rok i šta nedostaje.","aliases":["Nema izvestaj nakon snimanja"],"polarity":"negative"},{"code":"N6","category":"communication","name":"Dogovoreni zadatak nije izvršen nakon prvog zahteva","guidance":"Navedi zadatak, prvi zahtev i dogovoreni rok. Za isti zadatak izaberi samo jedan odgovarajući nivo ponavljanja.","aliases":[],"polarity":"negative"},{"code":"N7","category":"communication","name":"Dogovoreni zadatak nije izvršen ni nakon drugog zahteva","guidance":"Navedi datume oba zahteva i rokove. Ne unosi isti propust ponovo kao prvi i drugi zahtev.","aliases":[],"polarity":"negative"},{"code":"N8","category":"communication","name":"Dogovoreni zadatak nije izvršen ni nakon trećeg zahteva","guidance":"Navedi datume sva tri zahteva i rokove. Jedan zadatak evidentira se jednom, sa odgovarajućim nivoom ponavljanja.","aliases":[],"polarity":"negative"},{"code":"N9","category":"communication","name":"Nije odgovoreno niti potvrđen prijem poslovne poruke koja zahteva reakciju","guidance":"Navedi poruku, kome je upućena i dogovoreni rok za odgovor. Ako je odgovoreno, sam nedostatak reakcije nije propust.","aliases":["Nije odgovoreno klijentu na poruku"],"polarity":"negative"},{"code":"N10","category":"editing","name":"Montirani klipovi nisu isporučeni u dogovorenom roku","guidance":"Navedi rok, stvarnu predaju i da li je editor na vreme dobio kompletan materijal.","aliases":[],"polarity":"negative"},{"code":"N11","category":"content","name":"Dogovorene informacije o klijentu nisu evidentirane u ClickUp-u","guidance":"Navedi koje informacije su dogovorene, gde je trebalo da budu upisane i posledicu izostanka.","aliases":[],"polarity":"negative"},{"code":"N12","category":"content","name":"Priprema za klijentski sastanak nije urađena","guidance":"Navedi šta je dogovoreno da se pripremi i šta je nedostajalo na sastanku.","aliases":[],"polarity":"negative"},{"code":"N13","category":"content","name":"Termin sastanka ili snimanja nije pravilno evidentiran ili ažuriran","guidance":"Navedi dogovoreni termin, pogrešan ili izostavljen zapis i ko je trebalo da ga ažurira.","aliases":[],"polarity":"negative"},{"code":"N14","category":"filming","name":"Materijal sa snimanja nije potpuno predat timu","guidance":"Navedi šta nedostaje, rok i dogovoreno mesto predaje.","aliases":[],"polarity":"negative"},{"code":"N15","category":"content","name":"Objava nije proverena na dogovorenim platformama","guidance":"Navedi platforme i konkretnu propuštenu proveru ili grešku.","aliases":[],"polarity":"negative"},{"code":"N16","category":"media_buyer","name":"Prekoračen je odobreni budžet za reklame bez prethodne saglasnosti","guidance":"Navedi odobreni i potrošeni iznos, period i proveri postoji li naknadna ili ranija saglasnost.","aliases":[],"polarity":"negative"},{"code":"N17","category":"media_buyer","name":"Klijent ili odgovorna osoba nisu obavešteni da je kampanja stala","guidance":"Navedi kada je kampanja stala, kada je problem primećen i kada je trebalo obavestiti odgovornu osobu. Slab rezultat sam po sebi nije propust.","aliases":[],"polarity":"negative"},{"code":"N18","category":"editing","name":"Preskočena je dogovorena završna kontrola materijala","guidance":"Navedi dogovorenu kontrolu, ko je bio zadužen i konkretnu posledicu.","aliases":[],"polarity":"negative"},{"code":"P1","category":"all","name":"Uspešno realizovan dodatni projekat van dogovorenih zaduženja","guidance":"Samo van redovnog posla: npr. content manager dodatno izradi sajt. Navedi prihvaćen rezultat, obim i korist za firmu.","aliases":[],"polarity":"positive"},{"code":"P2","category":"all","name":"Uveden način rada koji dokazano skraćuje izradu","guidance":"Samo poboljšanje van redovnih zaduženja: vreme pre i posle, isti kvalitet, broj primena i ušteda. Primer: montaža sa 50 na 30 minuta.","aliases":[],"polarity":"positive"},{"code":"P3","category":"all","name":"Testiran i uveden novi softver koji unapređuje rad","guidance":"Nije dovoljna ideja ili pronađen alat: navedi primenu, poređenje vremena ili kvaliteta, trošak i ostvarenu korist van redovnog posla.","aliases":[],"polarity":"positive"},{"code":"P4","category":"all","name":"Automatizovan ponavljajući posao van redovnih zaduženja","guidance":"Navedi uklonjene korake, učestalost, vreme pre i posle i dokaz da tim koristi automatizaciju.","aliases":[],"polarity":"positive"}]'::jsonb) loop
  prior=null;idx=null;
  select a,(ord-1)::integer into prior,idx from jsonb_array_elements(items) with ordinality x(a,ord) where a->>'code'=def->>'code' or lower(a->>'name')=lower(def->>'name') or def->'aliases' ? (a->>'name') limit 1;
  if prior is null then items=items||jsonb_build_array(def||jsonb_build_object('id',gen_random_uuid(),'revision',1,'createdAt',stamp,'createdBy','catalog-migration'));
  elsif not (prior @> def) then items=jsonb_set(items,array[idx::text],prior||def||jsonb_build_object('revision',coalesce((prior->>'revision')::integer,1)+1,'updatedAt',stamp));end if;
 end loop;
 if items is distinct from doc->'activities' then update public.agency_crm_state set payload=jsonb_set(doc,'{activities}',items),updated_at=stamp where id='marketizo-employee-kpi-v1';end if;
end $catalog$;
