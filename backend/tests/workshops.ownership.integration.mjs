import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const baseUrl = process.env.EDITORBAKIS_WORKSHOPS_BASE_URL ?? 'http://127.0.0.1:4174';
const adminEmail = process.env.EDITORBAKIS_WORKSHOPS_ADMIN_EMAIL;
const adminPassword = process.env.EDITORBAKIS_WORKSHOPS_ADMIN_PASSWORD;
// Davet anahtarı API yanıtında dönmez; test onu yerel posta kutusundan (scripts/yerel-posta.mjs) okur.
const mailboxUrl = process.env.EDITORBAKIS_WORKSHOPS_MAILBOX_URL;
const skipReason = adminEmail && adminPassword && mailboxUrl
  ? undefined
  : 'EDITORBAKIS_WORKSHOPS_ADMIN_EMAIL, EDITORBAKIS_WORKSHOPS_ADMIN_PASSWORD ve EDITORBAKIS_WORKSHOPS_MAILBOX_URL verilmedi';

async function inviteTokenFor(email) {
  const mails = await (await fetch(`${mailboxUrl}/iletiler`)).json();
  const mail = mails.findLast((item) => item.to.includes(email));
  assert.ok(mail?.link, 'davet e-postası posta kutusuna düşmeli');
  return new URL(mail.link).searchParams.get('invite');
}

function cookieFrom(response) {
  const setCookie = response.headers.get('set-cookie') ?? '';
  const match = setCookie.match(/(?:^|,\s*)eb_session=([^;]+)/);
  return match ? `eb_session=${match[1]}` : null;
}

async function api(path, { cookie, ...init } = {}) {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json');
  headers.set('origin', new URL(baseUrl).origin);
  headers.set('referer', `${new URL(baseUrl).origin}/`);
  if (cookie) headers.set('cookie', cookie);
  const response = await fetch(`${baseUrl}${path}`, { ...init, headers });
  const text = await response.text();
  let body = null;
  if (text) {
    try { body = JSON.parse(text); } catch { body = { raw: text }; }
  }
  return { response, body, cookie: cookieFrom(response) ?? cookie };
}

function assertError(result, status, code) {
  assert.equal(result.response.status, status, JSON.stringify(result.body));
  assert.equal(result.body?.error, code, JSON.stringify(result.body));
}

test('workshop owner boundary, private student data, safe team projection, and idempotent schedule writes', { skip: skipReason }, async () => {
  const suffix = randomUUID().replaceAll('-', '');
  const editorEmail = `workshop-owner-${suffix}@example.test`;
  const editorPassword = `WorkshopOwner-${suffix}!`;
  const title = `Sahiplik testi ${suffix}`;

  const adminLogin = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: adminEmail, password: adminPassword }) });
  assert.equal(adminLogin.response.status, 200, JSON.stringify(adminLogin.body));
  const adminCookie = adminLogin.cookie;
  assert.ok(adminCookie);

  const invitation = await api('/api/team/invitations', { method: 'POST', cookie: adminCookie, body: JSON.stringify({ email: editorEmail, role: 'editor' }) });
  assert.equal(invitation.response.status, 201, JSON.stringify(invitation.body));
  assert.equal('inviteToken' in invitation.body, false, 'davet anahtarı API yanıtında dönmemeli');
  const inviteToken = await inviteTokenFor(editorEmail);

  const registration = await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ inviteToken, email: editorEmail, password: editorPassword, displayName: 'Atölye Sahibi' }) });
  assert.equal(registration.response.status, 200, JSON.stringify(registration.body));
  const ownerCookie = registration.cookie;
  assert.ok(ownerCookie);

  const workshopPayload = {
    title,
    kind: 'child',
    ageBand: '8–12',
    location: 'İstanbul · Kadıköy stüdyo',
    description: 'Çocuklar için haftalık yaratıcı yazarlık atölyesi.',
    capacity: 8,
    startsOn: '2030-04-01',
    endsOn: '2030-04-22',
    timezone: 'Europe/Istanbul',
    firstSessionAt: '2030-04-01T10:00:00+03:00',
    weeks: 2,
    durationMinutes: 90,
  };
  const workshopKey = `workshop-${suffix}`;
  const created = await api('/api/workshops', { method: 'POST', cookie: ownerCookie, headers: { 'idempotency-key': workshopKey }, body: JSON.stringify(workshopPayload) });
  assert.equal(created.response.status, 201, JSON.stringify(created.body));
  const cohortId = created.body?.workshop?.id;
  assert.ok(cohortId);

  const replayedWorkshop = await api('/api/workshops', { method: 'POST', cookie: ownerCookie, headers: { 'idempotency-key': workshopKey }, body: JSON.stringify(workshopPayload) });
  assert.equal(replayedWorkshop.response.status, 200, JSON.stringify(replayedWorkshop.body));
  assert.equal(replayedWorkshop.response.headers.get('idempotent-replay'), 'true');
  assert.equal(replayedWorkshop.body?.workshop?.id, cohortId);

  const ownerDetail = await api(`/api/workshops/${cohortId}`, { cookie: ownerCookie });
  assert.equal(ownerDetail.response.status, 200, JSON.stringify(ownerDetail.body));
  assert.equal(ownerDetail.body.workshop.canManage, true);
  assert.equal(ownerDetail.body.workshop.location, workshopPayload.location);
  assert.equal(ownerDetail.body.workshop.description, workshopPayload.description);
  assert.equal(ownerDetail.body.sessions.length, 2);

  const ownerList = await api('/api/workshops', { cookie: ownerCookie });
  assert.equal(ownerList.response.status, 200, JSON.stringify(ownerList.body));
  const ownerSummary = ownerList.body.workshops.find((item) => item.id === cohortId);
  assert.equal(ownerSummary.location, workshopPayload.location);
  assert.equal(ownerSummary.description, workshopPayload.description);

  const teamDetail = await api(`/api/workshops/${cohortId}`, { cookie: adminCookie });
  assert.equal(teamDetail.response.status, 200, JSON.stringify(teamDetail.body));
  // Yönetici her atölyeyi ayrıntısıyla okur; yazma yetkisi yalnız sahibindedir.
  assert.equal(teamDetail.body.workshop.description, workshopPayload.description);
  assert.equal(teamDetail.body.workshop.location, workshopPayload.location);
  assert.equal(teamDetail.body.workshop.canManage, false);
  assert.equal(teamDetail.body.sessions.length, 2);
  assert.notEqual(teamDetail.body.workshop.projection, 'team_summary');

  const teamList = await api('/api/workshops', { cookie: adminCookie });
  assert.equal(teamList.response.status, 200, JSON.stringify(teamList.body));
  const safeSummary = teamList.body.workshops.find((item) => item.id === cohortId);
  assert.ok(safeSummary);
  assert.equal(safeSummary.description, workshopPayload.description);
  assert.equal(safeSummary.location, workshopPayload.location);
  assert.equal(safeSummary.sessionCount, 2);

  const studentPayload = { displayName: 'Gizli Öğrenci', guardianRef: 'guardian-private-ref' };
  const studentKey = `student-${suffix}`;
  const student = await api(`/api/workshops/${cohortId}/students`, { method: 'POST', cookie: ownerCookie, headers: { 'idempotency-key': studentKey }, body: JSON.stringify(studentPayload) });
  assert.equal(student.response.status, 201, JSON.stringify(student.body));
  const studentId = student.body?.student?.id;
  assert.ok(studentId);
  const studentReplay = await api(`/api/workshops/${cohortId}/students`, { method: 'POST', cookie: ownerCookie, headers: { 'idempotency-key': studentKey }, body: JSON.stringify(studentPayload) });
  assert.equal(studentReplay.response.status, 200, JSON.stringify(studentReplay.body));
  assert.equal(studentReplay.body?.student?.id, studentId);

  const adminStudents = await api(`/api/workshops/${cohortId}/students`, { cookie: adminCookie });
  assert.equal(adminStudents.response.status, 200, JSON.stringify(adminStudents.body));
  const ownerStudents = await api(`/api/workshops/${cohortId}/students`, { cookie: ownerCookie });
  assert.equal(ownerStudents.response.status, 200, JSON.stringify(ownerStudents.body));
  const studentVersion = ownerStudents.body.students.find((item) => item.id === studentId)?.version;
  assert.ok(studentVersion);
  const updatedStudent = await api(`/api/workshops/${cohortId}/students/${studentId}`, { method: 'PATCH', cookie: ownerCookie, body: JSON.stringify({ version: studentVersion, displayName: 'Gizli Öğrenci Güncel', status: 'active' }) });
  assert.equal(updatedStudent.response.status, 200, JSON.stringify(updatedStudent.body));
  const refreshedStudents = await api(`/api/workshops/${cohortId}/students`, { cookie: ownerCookie });
  assert.equal(refreshedStudents.response.status, 200, JSON.stringify(refreshedStudents.body));
  assert.equal(refreshedStudents.body.students.find((item) => item.id === studentId)?.displayName, 'Gizli Öğrenci Güncel');
  const adminStudentDetail = await api(`/api/workshops/${cohortId}/students/${studentId}`, { cookie: adminCookie });
  assert.equal(adminStudentDetail.response.status, 200, JSON.stringify(adminStudentDetail.body));

  const latestStudentVersion = refreshedStudents.body.students.find((item) => item.id === studentId)?.version;
  const deniedStudentUpdate = await api(`/api/workshops/${cohortId}/students/${studentId}`, { method: 'PATCH', cookie: adminCookie, body: JSON.stringify({ version: latestStudentVersion, status: 'paused' }) });
  assertError(deniedStudentUpdate, 403, 'WORKSHOP_OWNER_REQUIRED');
  const guardianUpdate = await api(`/api/workshops/${cohortId}/students/${studentId}`, { method: 'PATCH', cookie: ownerCookie, body: JSON.stringify({ version: latestStudentVersion, guardianRef: 'guardian-updated-ref' }) });
  assert.equal(guardianUpdate.response.status, 200, JSON.stringify(guardianUpdate.body));
  assert.equal(JSON.stringify(guardianUpdate.body).includes('guardian-updated-ref'), false);
  const staleStudent = await api(`/api/workshops/${cohortId}/students/${studentId}`, { method: 'DELETE', cookie: ownerCookie, headers: { 'if-match': String(latestStudentVersion) } });
  assertError(staleStudent, 409, 'STUDENT_NOT_FOUND_OR_VERSION_CONFLICT');
  const withdrawnStudent = await api(`/api/workshops/${cohortId}/students/${studentId}?version=${guardianUpdate.body.student.version}`, { method: 'DELETE', cookie: ownerCookie });
  assert.equal(withdrawnStudent.response.status, 200, JSON.stringify(withdrawnStudent.body));
  assert.equal(withdrawnStudent.body.student.status, 'withdrawn');

  const sessionPayload = { weekNumber: 3, startsAt: '2030-04-15T10:00:00+03:00', endsAt: '2030-04-15T11:30:00+03:00', timezone: 'Europe/Istanbul' };
  const sessionKey = `session-${suffix}`;
  const session = await api(`/api/workshops/${cohortId}/sessions`, { method: 'POST', cookie: ownerCookie, headers: { 'idempotency-key': sessionKey }, body: JSON.stringify(sessionPayload) });
  assert.equal(session.response.status, 201, JSON.stringify(session.body));
  const sessionId = session.body?.session?.id;
  assert.ok(sessionId);
  const sessionReplay = await api(`/api/workshops/${cohortId}/sessions`, { method: 'POST', cookie: ownerCookie, headers: { 'idempotency-key': sessionKey }, body: JSON.stringify(sessionPayload) });
  assert.equal(sessionReplay.response.status, 200, JSON.stringify(sessionReplay.body));
  assert.equal(sessionReplay.body?.session?.id, sessionId);
  const concurrentSessionKey = `session-concurrent-${suffix}`;
  const concurrentSessionPayload = { ...sessionPayload, weekNumber: 4, startsAt: '2030-04-22T10:00:00+03:00', endsAt: '2030-04-22T11:30:00+03:00' };
  const concurrentSessions = await Promise.all([
    api(`/api/workshops/${cohortId}/sessions`, { method: 'POST', cookie: ownerCookie, headers: { 'idempotency-key': concurrentSessionKey }, body: JSON.stringify(concurrentSessionPayload) }),
    api(`/api/workshops/${cohortId}/sessions`, { method: 'POST', cookie: ownerCookie, headers: { 'idempotency-key': concurrentSessionKey }, body: JSON.stringify(concurrentSessionPayload) }),
  ]);
  assert.deepEqual(concurrentSessions.map((item) => item.response.status).sort(), [200, 201]);
  assert.equal(concurrentSessions[0].body?.session?.id, concurrentSessions[1].body?.session?.id);
  const deniedSession = await api(`/api/workshops/${cohortId}/sessions`, { method: 'POST', cookie: adminCookie, body: JSON.stringify({ ...sessionPayload, weekNumber: 4 }) });
  assertError(deniedSession, 403, 'WORKSHOP_OWNER_REQUIRED');
  const updatedSession = await api(`/api/workshops/${cohortId}/sessions/${sessionId}`, { method: 'PATCH', cookie: ownerCookie, body: JSON.stringify({ version: 1, status: 'ready', startsAt: '2030-04-15T10:15:00+03:00', endsAt: '2030-04-15T11:45:00+03:00' }) });
  assert.equal(updatedSession.response.status, 200, JSON.stringify(updatedSession.body));
  assert.equal(updatedSession.body.session.status, 'ready');
  const staleSession = await api(`/api/workshops/${cohortId}/sessions/${sessionId}`, { method: 'PATCH', cookie: ownerCookie, body: JSON.stringify({ version: 1, status: 'completed' }) });
  assertError(staleSession, 409, 'VERSION_CONFLICT');

  const planPayload = { weekNumber: 1, objective: 'Hikâye kurma ve karakter çalışması' };
  const planKey = `plan-${suffix}`;
  const plan = await api(`/api/workshops/${cohortId}/plans`, { method: 'POST', cookie: ownerCookie, headers: { 'idempotency-key': planKey }, body: JSON.stringify(planPayload) });
  assert.equal(plan.response.status, 201, JSON.stringify(plan.body));
  const planId = plan.body?.plan?.id;
  assert.ok(planId);
  const planReplay = await api(`/api/workshops/${cohortId}/plans`, { method: 'POST', cookie: ownerCookie, headers: { 'idempotency-key': planKey }, body: JSON.stringify(planPayload) });
  assert.equal(planReplay.response.status, 200, JSON.stringify(planReplay.body));
  assert.equal(planReplay.body?.plan?.id, planId);
  const ownerPlan = await api(`/api/workshops/${cohortId}/plans/${planId}`, { cookie: ownerCookie });
  assert.equal(ownerPlan.response.status, 200, JSON.stringify(ownerPlan.body));
  const updatedPlan = await api(`/api/workshops/${cohortId}/plans/${planId}`, { method: 'PATCH', cookie: ownerCookie, body: JSON.stringify({ version: ownerPlan.body.plan.version, objective: 'Güncel hedef', status: 'closed' }) });
  assert.equal(updatedPlan.response.status, 200, JSON.stringify(updatedPlan.body));
  assert.equal(updatedPlan.body.plan.status, 'closed');
  const deniedPlan = await api(`/api/workshops/${cohortId}/plans`, { method: 'POST', cookie: adminCookie, body: JSON.stringify({ weekNumber: 4, objective: 'Özel plan' }) });
  assertError(deniedPlan, 403, 'WORKSHOP_OWNER_REQUIRED');

  const ownerWorkshopUpdate = await api(`/api/workshops/${cohortId}`, { method: 'PATCH', cookie: ownerCookie, body: JSON.stringify({ version: ownerDetail.body.workshop.version, title: `${title} güncel`, location: 'İstanbul · Beşiktaş stüdyo', description: 'Güncellenmiş atölye açıklaması.' }) });
  assert.equal(ownerWorkshopUpdate.response.status, 200, JSON.stringify(ownerWorkshopUpdate.body));
  assert.equal(ownerWorkshopUpdate.body.workshop.location, 'İstanbul · Beşiktaş stüdyo');
  assert.equal(ownerWorkshopUpdate.body.workshop.description, 'Güncellenmiş atölye açıklaması.');
  const deniedWorkshopUpdate = await api(`/api/workshops/${cohortId}`, { method: 'PATCH', cookie: adminCookie, body: JSON.stringify({ version: ownerDetail.body.workshop.version, title: 'Yetkisiz değişiklik' }) });
  assertError(deniedWorkshopUpdate, 403, 'WORKSHOP_OWNER_REQUIRED');
});
