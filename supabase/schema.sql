-- Oeste Combat Club CRM · Postgres (Supabase) schema
--
-- Three kinds of table:
--   1. raw sources (src_*): exactly as received, every column text, never updated
--   2. the person (contact) and its provenance (contact_source_link, merge_log, review_item)
--   3. things that happen (interaction, consent_event), keyed by the source row they came from
--
-- Safe to run more than once: every statement is "if not exists" / "or replace".
-- scripts/db-setup.mjs runs this file and then loads data/*.csv on every deploy.

-- ======================================================================
-- 1. RAW SOURCES: as received, never updated
-- ======================================================================
-- All source columns are text on purpose: typing happens in normalisation, so one bad date
-- cannot block a load, and what the source actually sent is always visible.
-- batch: 'initial' (first export), 'dec-2026' (late batch) or 'website' (the live trial form).

create table if not exists src_billing (            -- front-desk billing, one row per invoice
  invoice_no text primary key, fecha_pago text, nombre text, email text, telefono text,
  localidad text, plan text, importe_eur text, metodo text, acepta_newsletter text,
  batch text not null, loaded_at timestamptz not null default now()
);

create table if not exists src_web_leads (          -- website / Instagram trial-class form
  lead_id text primary key, submitted_at text, name text, email text, phone text,
  discipline_interest text, how_heard text, city text, marketing_optin text, whatsapp_optin text,
  is_minor text, guardian_name text,                 -- only filled by the live form
  batch text not null, loaded_at timestamptz not null default now()
);

create table if not exists src_app_bookings (       -- class booking app: login is the mobile, no email at all
  booking_id text primary key, class_start text, booked_at text, member_name text, mobile text,
  class text, coach text,
  status text,                                       -- attended | no_show | cancelled, as the app reports it
  batch text not null, loaded_at timestamptz not null default now()
);

create table if not exists src_walk_ins (           -- front-desk sheet for people who drop in without booking
  visit_id text primary key, fecha text, nombre text, telefono text, email text, interes text,
  como_nos_conocio text, acepta_whatsapp text, acepta_email text,  -- paper tick boxes: X or blank
  atendido_por text,
  batch text not null, loaded_at timestamptz not null default now()
);

create table if not exists src_social_dms (         -- Instagram / Facebook inbox export: handle, sometimes a phone
  message_id text primary key, received_at text, platform text, handle text, display_name text,
  message text, phone_shared text, email_shared text,
  batch text not null, loaded_at timestamptz not null default now()
);

-- Raw rows are immutable. The only delete is the manager's "restore the initial load",
-- which removes whole late/website batches, never edits a row.
create or replace function forbid_update() returns trigger language plpgsql as $$
begin
  raise exception 'raw source rows are immutable (%.%)', tg_table_name, tg_op;
end $$;
do $$ declare t text; begin
  foreach t in array array['src_billing','src_web_leads','src_app_bookings','src_walk_ins','src_social_dms'] loop
    if not exists (select 1 from pg_trigger where tgname = t || '_immutable') then
      execute format('create trigger %I before update on %I for each row execute function forbid_update()', t || '_immutable', t);
    end if;
  end loop;
end $$;

-- ======================================================================
-- 2. THE PERSON AND ITS PROVENANCE
-- ======================================================================
-- [D1] A customer is a person, not a household.
-- contact_id is minted by the resolver (next free number from 1001, under the crm_state lock),
-- belongs to no source system and is never reused. Merged ids are kept and point at the survivor.
create table if not exists contact (
  contact_id     bigint primary key check (contact_id >= 1001),
  merged_into    bigint references contact(contact_id),
  created_pass   smallint not null check (created_pass between 1 and 5),
  created_reason text,
  created_run    bigint not null,
  created_at     timestamptz not null default now(),
  check (merged_into is null or merged_into <> contact_id)
);
create index if not exists contact_merged_into_idx on contact (merged_into);

-- One row per source row: which contact it was placed on, by which rule, how sure.
-- Source rows never point at a person directly; links are never rewritten (a merge moves the
-- contact, not the link), which is what makes every merge reversible.
create table if not exists contact_source_link (
  source_name   text not null,     -- checked below (contact_source_link_source_name_check)
  source_row_id text not null,
  contact_id    bigint not null references contact(contact_id),  -- contact at link time; follow merged_into
  match_method  text not null,      -- email_exact | phone_exact | held_<reason> | name_city_pending | handle_exact | unmatched_new
  match_score   numeric(3,2),       -- null where no match was made
  pass          smallint not null check (pass between 1 and 5),
  run_id        bigint not null,
  created_at    timestamptz not null default now(),
  primary key (source_name, source_row_id)  -- one link per source row: makes re-runs idempotent
);
create index if not exists link_contact_idx on contact_source_link (contact_id);

create table if not exists merge_log (
  merge_id    bigint primary key,
  survivor_id bigint not null references contact(contact_id),
  loser_id    bigint not null references contact(contact_id),
  method      text not null,        -- phone_shared_diff_email | manual_review:<reason>
  score       numeric(3,2),
  flagged     boolean not null default false,
  basis       text,                 -- the shared value that justified it
  pass        text not null,        -- '3' or 'review'
  run_id      bigint,
  merged_at   timestamptz not null default now(),
  reversed_at timestamptz,
  reversed_by text
);

create table if not exists review_item (
  review_id   bigint primary key,
  sig         text not null unique,  -- reason|contacts|basis: a decided case is never re-queued
  reason      text not null,         -- name_city | shared_email | shared_phone | shared_email_and_phone | ambiguous_* | household_phone
  contact_ids bigint[] not null,
  basis       text,
  score       numeric(3,2),
  pass        smallint not null,
  run_id      bigint not null,
  status      text not null default 'open' check (status in ('open','approved','rejected')),
  decided_by  text,
  decided_at  timestamptz
);

-- [D4] pass order; counts per pass for every run (a re-run reports zeros, which is the point)
create table if not exists resolution_run (
  run_id     bigint primary key,
  label      text not null,
  pass_order text not null,
  counts     jsonb not null,
  started_at timestamptz not null default now()
);

-- Normalised identifiers, one per source row and kind. Not unique: a family can share one.
create table if not exists contact_identifier (
  source_name   text not null,
  source_row_id text not null,
  kind          text not null,      -- email | phone | handle (social account as platform:handle); checked below
  value_norm    text not null,
  contact_id    bigint not null references contact(contact_id),
  primary key (source_name, source_row_id, kind)
);
create index if not exists identifier_value_idx on contact_identifier (kind, value_norm);

-- ======================================================================
-- 3. THINGS THAT HAPPEN
-- ======================================================================
create table if not exists interaction (
  source_name    text not null,
  source_row_id  text not null,
  contact_id     bigint not null references contact(contact_id),
  occurred_at    timestamptz,       -- null when the source date was unreadable (kept, not guessed)
  type           text not null,     -- checked below (interaction_type_check)
  label          text,
  amount_eur     numeric(10,2),
  discipline     text,
  channel        text,
  duplicate_of_content boolean not null default false,  -- [D7] same content, new id: kept, counted once
  primary key (source_name, source_row_id)
);
create index if not exists interaction_contact_idx on interaction (contact_id);

-- Allowed values, re-applied on every run so a database created before walk-ins and social
-- messages were connected (13 Dec 2026) picks up the new values.
alter table contact_source_link drop constraint if exists contact_source_link_source_name_check;
alter table contact_source_link add constraint contact_source_link_source_name_check
  check (source_name in ('billing','web_leads','app_bookings','walk_ins','social'));
alter table contact_identifier drop constraint if exists contact_identifier_kind_check;
alter table contact_identifier add constraint contact_identifier_kind_check check (kind in ('email','phone','handle'));
alter table interaction drop constraint if exists interaction_type_check;
alter table interaction add constraint interaction_type_check
  check (type in ('purchase','trial_request','walk_in','social_message','class','no_show','cancelled'));

-- [D5] consent per channel, as statements; the current state is the latest statement per channel.
-- An unticked web box is "no statement", not a withdrawal, so it creates no row.
create table if not exists consent_event (
  source_name   text not null,
  source_row_id text not null,
  channel       text not null check (channel in ('email','whatsapp')),
  contact_id    bigint not null references contact(contact_id),
  status        text not null check (status in ('granted','withdrawn')),
  captured_at   timestamptz not null,
  primary key (source_name, source_row_id, channel)
);

-- ======================================================================
-- SEGMENTS, STAFF ACTIONS, AUDIT
-- ======================================================================
-- A segment is the rule, never the rows: it is re-evaluated every time it is opened.
create table if not exists segment (
  segment_id text primary key,       -- 'p-react' etc. for the built-in ones
  name       text not null,
  channel    text not null check (channel in ('email','whatsapp')),
  criteria   jsonb not null,
  why        text,
  built_in   boolean not null default false,
  created_by text,
  created_at timestamptz not null default now()
);

-- Every staff decision, who took it and when. Undo marks the row, it never deletes it.
create table if not exists staff_action (
  action_id  bigint generated always as identity primary key,
  kind       text not null check (kind in ('approve','reject','unmerge','ingest','rerun','lead','reset')),
  target_id  bigint,                 -- review_id or merge_id
  detail     jsonb not null default '{}',  -- what it changed, so undo can reverse exactly that
  actor      text not null,          -- role: manager | desk | website
  at         timestamptz not null default now(),
  undone_at  timestamptz,
  undone_by  text
);

-- Front-desk staff labelled by hand who wrote each source row. The resolver never reads this
-- table; it only grades the result (contacts mixing two people, people split across ids).
create table if not exists audit_label (
  source_name   text not null,
  source_row_id text not null,
  person_key    text not null,
  primary key (source_name, source_row_id)
);

-- One row. version is bumped by every write so two staff acting at once cannot interleave.
create table if not exists crm_state (
  id              boolean primary key default true check (id),
  version         bigint not null default 0,
  next_contact_id bigint not null default 1001,
  next_merge_id   bigint not null default 1,
  next_review_id  bigint not null default 1,
  next_run_id     bigint not null default 1
);
insert into crm_state (id) values (true) on conflict do nothing;

-- Fingerprint of the source files the initial load came from. When the exports are replaced by a
-- corrected set, db-setup reloads every raw table from scratch instead of mixing old and new rows.
create table if not exists load_meta (
  id        boolean primary key default true check (id),
  data_hash text,
  loaded_at timestamptz not null default now()
);

-- ======================================================================
-- VIEWS: the data-quality panel's queries, runnable in the SQL editor
-- ======================================================================
-- Every contact id, active or merged, with the active contact it resolves to.
create or replace view contact_root_v as
with recursive r (contact_id, root_id) as (
  select contact_id, contact_id from contact where merged_into is null
  union all
  select c.contact_id, r.root_id from contact c join r on c.merged_into = r.contact_id
)
select contact_id, root_id from r;

-- Reachability per active contact. Consent is a hard floor: every audience ends with this view.
create or replace view contact_reach_v as
with ids as (
  select r.root_id, i.kind, i.value_norm
  from contact_identifier i join contact_root_v r using (contact_id)
), latest as (
  select distinct on (r.root_id, e.channel) r.root_id, e.channel, e.status
  from consent_event e join contact_root_v r using (contact_id)
  order by r.root_id, e.channel, e.captured_at desc, e.source_name || ':' || e.source_row_id desc
), minor as (
  select distinct r.root_id from interaction i join contact_root_v r using (contact_id)
  where i.type = 'class' and i.discipline = 'Kids' and not i.duplicate_of_content
  union
  select r.root_id from src_web_leads w
  join contact_source_link l on l.source_name = 'web_leads' and l.source_row_id = w.lead_id
  join contact_root_v r on r.contact_id = l.contact_id
  where lower(trim(w.is_minor)) in ('true','si','sí','1','yes')
), base as (
  select c.contact_id,
    exists (select 1 from ids where ids.root_id = c.contact_id and kind = 'email') as email_usable,
    exists (select 1 from ids where ids.root_id = c.contact_id and kind = 'phone'
            and (value_norm ~ '^\+34[67]' or value_norm !~ '^\+34')) as wa_usable,
    (select status from latest where latest.root_id = c.contact_id and channel = 'email') as email_consent,
    (select status from latest where latest.root_id = c.contact_id and channel = 'whatsapp') as whatsapp_consent,
    exists (select 1 from minor where minor.root_id = c.contact_id) as is_minor
  from contact c where c.merged_into is null
)
select *, email_usable and email_consent is not distinct from 'granted' as reach_email,
          wa_usable and whatsapp_consent is not distinct from 'granted' as reach_whatsapp
from base;

-- Last real activity per active contact (no-shows, cancellations and duplicates do not count).
create or replace view contact_activity_v as
select r.root_id as contact_id, max(i.occurred_at) as last_activity
from contact_root_v r
left join interaction i on i.contact_id = r.contact_id
  and i.type in ('purchase','trial_request','walk_in','social_message','class') and not i.duplicate_of_content
group by r.root_id;

-- The six health figures, each with its denominator.
create or replace view data_quality_v as
with active as (select count(*)::int n from contact where merged_into is null),
rows_ as (select count(*)::int n from contact_source_link),
v as (select * from contact_reach_v)
select 'usable_email' as metric, (select count(*)::int from v where email_usable) as n, (select n from active) as d, 'active contacts' as denominator
union all select 'consented_reach', (select count(*)::int from v where reach_email or reach_whatsapp), (select n from active), 'active contacts'
union all select 'duplicates_merged', (select count(*)::int from contact where merged_into is not null), (select count(*)::int from contact), 'contact ids ever minted'
union all select 'unresolved_rows',
  (select count(*)::int from contact_source_link l
    where (l.match_method like 'held_%' or l.match_method = 'name_city_pending')
      and exists (select 1 from review_item ri where ri.status = 'open' and l.contact_id = any (ri.contact_ids)))
  + (select count(*)::int from contact_source_link l where l.pass = 5
      and not exists (select 1 from contact_identifier i where i.source_name = l.source_name and i.source_row_id = l.source_row_id)),
  (select n from rows_), 'source rows'
union all select 'no_activity_24m',
  (select count(*)::int from contact_activity_v a
    where coalesce(a.last_activity, '-infinity') < timestamptz '2026-12-12' - interval '730 days'),
  (select n from active), 'active contacts'
union all select 'reachable_on_no_channel', (select count(*)::int from v where not (reach_email or reach_whatsapp)), (select n from active), 'active contacts';

-- ======================================================================
-- ACCESS [D11]
-- ======================================================================
-- Row level security on, and no policy for the public (anon) or signed-in roles: the browser
-- can read nothing directly. The app reads and writes only from server code, through the
-- DATABASE_URL connection, which is never sent to the browser.
do $$ declare t text; begin
  foreach t in array array['src_billing','src_web_leads','src_app_bookings','src_walk_ins','src_social_dms','contact','contact_source_link',
    'merge_log','review_item','resolution_run','contact_identifier','interaction','consent_event','segment',
    'staff_action','audit_label','crm_state','load_meta'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;
