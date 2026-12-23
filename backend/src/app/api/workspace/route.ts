import { withAuthenticatedRequest } from '../../../api-utils.js';
import { query } from '../../../db.js';

export const dynamic = 'force-dynamic';

type WorkshopRow = {
  id: string;
  title: string;
  ageBand: string | null;
  capacity: number;
  startsOn: string;
  endsOn: string | null;
  timezone: string;
  status: string;
  location: string | null;
  description: string | null;
  ownerId: string;
  ownerName: string;
  studentCount: number;
  sessionCount: number;
};

function projectWorkshop(row: WorkshopRow, userId: string) {
  const safe = {
    id: row.id,
    title: row.title,
    capacity: row.capacity,
    startsOn: row.startsOn,
    endsOn: row.endsOn,
    timezone: row.timezone,
    status: row.status,
    ownerId: row.ownerId,
    ownerName: row.ownerName,
    studentCount: row.studentCount,
    sessionCount: row.sessionCount,
  };
  if (row.ownerId !== userId) return safe;
  return {
    ...safe,
    ...(row.ageBand === null ? {} : { ageBand: row.ageBand }),
    ...(row.location === null ? {} : { location: row.location }),
    ...(row.description === null ? {} : { description: row.description }),
  };
}

export async function GET(request: Request) {
  return withAuthenticatedRequest(request, async (context, workspaceId) => {
    const [profile, team, teamLoad, services, works, calendar, workshops] = await Promise.all([
      query(`
        select ep.id::text, ep.display_name as "displayName", ep.headline, ep.bio, ep.timezone, ep.status, ep.version,
               case when ep.avatar_data is null then null else json_build_object(
                 'url', '/api/profile?asset=avatar',
                 'contentType', ep.avatar_content_type,
                 'bytes', ep.avatar_bytes,
                 'sha256', ep.avatar_sha256,
                 'updatedAt', ep.avatar_updated_at
               ) end as avatar,
               coalesce(json_agg(json_build_object(
                 'id', ea.id::text, 'weekday', ea.weekday, 'startsLocal', ea.starts_local::text,
                 'endsLocal', ea.ends_local::text, 'label', ea.label, 'isActive', ea.is_active
               ) order by ea.weekday, ea.starts_local) filter (where ea.id is not null), '[]') as availability
        from editor_profile ep
        left join editor_availability ea on ea.profile_id = ep.id
        where ep.workspace_id = $1::uuid and ep.user_id = $2::uuid
        group by ep.id
      `, [workspaceId, context.userId]),
      query(`
        select "editorId" as id, "displayName", role, status, "profileStatus", "workCount", "workshopCount"
        from eb_security.workspace_team_summary
        where workspace_id = $1::uuid
        order by "displayName"
      `, [workspaceId]),
      query(`
        select editor_id as "editorId", display_name as "displayName",
               scheduled_minutes as "scheduledMinutes", capacity_minutes as "capacityMinutes"
        from eb_security.team_load_summary
        where workspace_id = $1::uuid
        order by display_name
      `, [workspaceId]),
      query(`
        select id::text, code, canonical_name as "name", domain, item_kind as "kind", data_class as "dataClass"
        from service_catalog_item
        where active = true
          and publicly_selectable = true
        order by domain, canonical_name
      `),
      query(`
        select id, title, "authorDisplayName", status, version, "committedDue",
               "primaryEditorId", "primaryEditorName", "canManage", "taskCount", "completedTaskCount", services
        from eb_security.workspace_work_summary
        order by "committedDue" nulls last
      `, []),
      query(`
        select id, title, "eventKind", "startsAt", "endsAt", timezone, status, version, "ownerId", "ownerName", description
        from eb_security.workspace_calendar_summary
        order by "startsAt" asc
        limit 200
      `, []),
      query<WorkshopRow>(`
        select id, title, "ageBand", capacity,
               to_char("startsOn"::date, 'YYYY-MM-DD') as "startsOn",
               case when "endsOn" is null then null else to_char("endsOn"::date, 'YYYY-MM-DD') end as "endsOn",
               timezone, status, location,
               description, "ownerId", "ownerName", "studentCount", "sessionCount"
        from eb_security.workspace_workshop_summary
        order by "startsOn" desc
      `, []),
    ]);

    const calendarRows = calendar.rows.map((row) => {
      const { description, ...safe } = row as { description?: string | null; ownerId: string };
      return row.ownerId === context.userId && description !== null && description !== undefined
        ? { ...safe, description }
        : safe;
    });
    const workshopRows = workshops.rows.map((row) => projectWorkshop(row, context.userId));
    const workRows = works.rows.map((row) => {
      const work = row as { canManage?: boolean; authorDisplayName?: string | null } & Record<string, unknown>;
      if (work.canManage) {
        const { authorDisplayName: _authorDisplayName, ...safe } = work;
        return safe;
      }
      return { ...work, authorDisplayName: null };
    });
    return Response.json({
      user: context.user,
      workspaceId,
      profile: profile.rows[0] ?? null,
      team: team.rows,
      teamLoad: teamLoad.rows.map((row) => ({
        ...row,
        occupancyPercent: row.capacityMinutes ? Math.min(100, Math.round((row.scheduledMinutes / row.capacityMinutes) * 100)) : 0,
      })),
      services: services.rows,
      works: workRows,
      calendar: calendarRows,
      workshops: workshopRows,
    });
  });
}
