-- Editör Bakış — 039: expose recurrence metadata only to event owners.
-- The workspace summary is intentionally redacted for other editors; this
-- projection makes the owner UI able to select a series scope without
-- revealing another editor's recurrence identifiers or rules.

create or replace view eb_security.workspace_calendar_summary as
select
  ce.id::text as id,
  case when ce.owner_id = eb_security.request_user_id() then ce.title else
    case ce.event_kind
      when 'workshop' then 'Atölye zamanı'
      when 'meeting' then 'Toplantı zamanı'
      when 'delivery' then 'Teslim zamanı'
      when 'blocked' then 'Bloklu çalışma'
      else 'Çalışma zamanı'
    end
  end as title,
  ce.event_kind as "eventKind",
  ce.starts_at as "startsAt",
  ce.ends_at as "endsAt",
  ce.timezone,
  ce.status,
  ce.version,
  case when ce.owner_id = eb_security.request_user_id() then ce.owner_id::text else null end as "ownerId",
  au.display_name as "ownerName",
  case when ce.owner_id = eb_security.request_user_id() then ce.description else null end as description,
  case when ce.owner_id = eb_security.request_user_id() then ce.recurrence_rule else null end as "recurrenceRule",
  case when ce.owner_id = eb_security.request_user_id() then ce.recurrence_series_id::text else null end as "recurrenceSeriesId"
from public.calendar_entry ce
join public.app_user au on au.id = ce.owner_id
where ce.workspace_id = eb_security.request_workspace_id()
  and (ce.owner_id = eb_security.request_user_id() or ce.visibility in ('team_summary', 'workspace'))
  and eb_security.is_workspace_member(ce.workspace_id, eb_security.request_user_id());

