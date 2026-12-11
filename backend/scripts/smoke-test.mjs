#!/usr/bin/env node
const BASE = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5000';
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL || 'admin@menya.local';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD || 'Admin123!';

let pass = 0;
let fail = 0;
const failures = [];

function ok(name) { pass++; console.log('  PASS  ' + name); }
function bad(name, detail) { fail++; failures.push(name); console.error('  FAIL  ' + name + (detail ? ' — ' + detail : '')); }
function check(name, cond, detail) { cond ? ok(name) : bad(name, detail); }

async function req(method, path, { token, body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data };
}

const uid = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const password = 'SmokeTest123!';
const emails = {
  a: `smoke.a.${uid}@menya.test`,
  b: `smoke.b.${uid}@menya.test`,
  t: `smoke.t.${uid}@menya.test`,
};
const tokenFromUrl = (url) => {
  try { return new URL(url).searchParams.get('token'); } catch { return null; }
};

async function main() {
  console.log(`MENYA smoke test → ${BASE}\n`);

  let health;
  try { health = await req('GET', '/health'); } catch (e) {
    console.error(`Cannot reach API at ${BASE}: ${e.message}`);
    process.exit(1);
  }
  check('health endpoint responds', health.status === 200 && health.data?.status === 'ok', JSON.stringify(health.data));

  const regA = await req('POST', '/api/auth/register', { body: { name: 'Smoke Learner A', email: emails.a, password, role: 'user', level: 'Primary' } });
  check('register learner A', regA.status === 200 && !!regA.data?.token, JSON.stringify(regA.data));
  const regB = await req('POST', '/api/auth/register', { body: { name: 'Smoke Learner B', email: emails.b, password, role: 'user' } });
  check('register learner B', regB.status === 200 && !!regB.data?.token, JSON.stringify(regB.data));
  const regT = await req('POST', '/api/auth/register', { body: { name: 'Smoke Tutor', email: emails.t, password, role: 'tutor', subject: 'Mathematics' } });
  check('register tutor', regT.status === 200 && !!regT.data?.token, JSON.stringify(regT.data));

  const tokenA = regA.data?.token;
  const tokenB = regB.data?.token;
  const tokenT = regT.data?.token;
  const idA = regA.data?.user?.id;
  const idB = regB.data?.user?.id;
  const idT = regT.data?.user?.id;
  if (!tokenA || !tokenB || !tokenT) { summary(); process.exit(1); }

  check('new accounts are unverified', regA.data?.user?.email_verified === false);

  if (regA.data?.devVerifyUrl) {
    const vt = tokenFromUrl(regA.data.devVerifyUrl);
    const ver = await req('POST', '/api/auth/verify-email', { body: { token: vt } });
    check('verify email with token', ver.status === 200 && ver.data?.success === true, JSON.stringify(ver.data));
    const me = await req('GET', '/api/auth/me', { token: tokenA });
    check('email_verified reflected in /me', me.data?.email_verified === true, JSON.stringify(me.data));
  } else {
    console.log('  SKIP  email verification (SMTP configured, no dev link returned)');
  }

  const badLogin = await req('POST', '/api/auth/login', { body: { email: emails.a, password: 'wrong-password' } });
  check('wrong password rejected', badLogin.status === 400, String(badLogin.status));

  const intake = await req('POST', '/api/intake', {
    token: tokenA,
    body: {
      level: 'Primary',
      main_difficulty: 'Focus and concentration',
      goal: 'Build reading confidence and finish homework independently',
      current_performance: 'Below expected level',
      confidence: 'Low',
      learning_style: 'Practice and repetition',
      preferred_days: 'Weekday afternoons',
      preferred_time: 'Afternoon',
      location: 'Kacyiru, Gasabo',
      languages: 'English + Kinyarwanda',
      tutor_preference: 'Patient and encouraging',
      notes: 'Needs a calm tutor.',
    },
  });
  check('learner submits professional intake', intake.status === 200 && !!intake.data?.id, JSON.stringify(intake.data));
  const myIntake = await req('GET', '/api/intake/mine', { token: tokenA });
  check('learner reads own intake', Array.isArray(myIntake.data) && myIntake.data.some(i => String(i.id) === String(intake.data?.id)), JSON.stringify(myIntake.data));

  const unassignedContacts = await req('GET', '/api/chat/contacts', { token: tokenA });
  const unassignedTutor = (unassignedContacts.data || []).find(c => c.role === 'tutor' && c.email === emails.t);
  check('learner cannot see unassigned tutor in contacts', !unassignedTutor, JSON.stringify(unassignedContacts.data));

  const preAdminLogin = await req('POST', '/api/auth/login', { body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  if (preAdminLogin.status === 200 && preAdminLogin.data?.token) {
    const adminIntakes = await req('GET', '/api/admin/intake-requests', { token: preAdminLogin.data.token });
    const learnerIntake = (adminIntakes.data || []).find(r => String(r.learner_user_id) === String(idA));
    check('admin sees learner intake answers', !!learnerIntake && learnerIntake.main_difficulty === 'Focus and concentration' && learnerIntake.location === 'Kacyiru, Gasabo', JSON.stringify(learnerIntake));
    const adminTutors = await req('GET', '/api/tutors', { token: preAdminLogin.data.token });
    const smokeTutor = (adminTutors.data || []).find(t => t.email === emails.t);
    check('admin can find registered tutor', !!smokeTutor, JSON.stringify(adminTutors.data));
    if (smokeTutor) {
      const assignment = await req('POST', '/api/admin/tutor-assignments', {
        token: preAdminLogin.data.token,
        body: {
          learner_user_id: idA,
          tutor_id: smokeTutor.id,
          subject: 'Mathematics',
          level: 'Primary',
          meeting_at: new Date(Date.now() + 86400000).toISOString(),
          duration: 60,
          price: 10000,
          currency: 'RWF',
          negotiable: true,
        },
      });
      check('admin assigns tutor to learner', assignment.status === 200 && !!assignment.data?.id, JSON.stringify(assignment.data));
    }
  } else {
    console.log('  SKIP  admin tutor assignment (admin login failed with ' + preAdminLogin.status + ')');
  }

  const contacts = await req('GET', '/api/chat/contacts', { token: tokenA });
  const tutorContact = (contacts.data || []).find(c => c.role === 'tutor' && c.email === emails.t);
  check('learner sees assigned tutor in contacts', !!tutorContact, JSON.stringify(contacts.data));

  let convId = null;
  if (tutorContact) {
    const conv = await req('POST', '/api/conversations', { token: tokenA, body: { tutor_id: tutorContact.tutor_id } });
    convId = conv.data?.id;
    check('learner starts conversation', conv.status === 200 && !!convId, JSON.stringify(conv.data));
  }

  if (convId) {
    const sent = await req('POST', `/api/conversations/${convId}/messages`, { token: tokenA, body: { body: 'Hello from learner' } });
    check('learner sends message', sent.status === 200, JSON.stringify(sent.data));

    const tutorConvs = await req('GET', '/api/conversations', { token: tokenT });
    const tc = (tutorConvs.data || []).find(c => String(c.id) === String(convId));
    check('tutor sees conversation', !!tc, JSON.stringify(tutorConvs.data));
    check('tutor has unread message badge', Number(tc?.unread_count) >= 1, String(tc?.unread_count));

    const tutorMsgs = await req('GET', `/api/conversations/${convId}/messages`, { token: tokenT });
    check('tutor reads messages', Array.isArray(tutorMsgs.data) && tutorMsgs.data.length >= 1, String(tutorMsgs.data?.length));

    const reply = await req('POST', `/api/conversations/${convId}/messages`, { token: tokenT, body: { body: 'Hello from tutor' } });
    check('tutor replies', reply.status === 200, JSON.stringify(reply.data));

    const counts = await req('GET', '/api/notifications/unread-count', { token: tokenA });
    check('learner unread messages counted', Number(counts.data?.unreadMessages) >= 1, JSON.stringify(counts.data));

    const learnerMsgs = await req('GET', `/api/conversations/${convId}/messages`, { token: tokenA });
    check('learner sees both messages', Array.isArray(learnerMsgs.data) && learnerMsgs.data.length >= 2, String(learnerMsgs.data?.length));

    const outsider = await req('GET', `/api/conversations/${convId}/messages`, { token: tokenB });
    check('outsider cannot read conversation', outsider.status === 403 || outsider.status === 404, String(outsider.status));

    const outsiderSend = await req('POST', `/api/conversations/${convId}/messages`, { token: tokenB, body: { body: 'intrusion' } });
    check('outsider cannot post to conversation', outsiderSend.status === 403 || outsiderSend.status === 404, String(outsiderSend.status));

    const tutorLearners = await req('GET', '/api/learners', { token: tokenT });
    const tutorEmails = (tutorLearners.data || []).map(l => l.email);
    check('tutor sees related learner only', tutorEmails.includes(emails.a) && !tutorEmails.includes(emails.b), JSON.stringify(tutorEmails));

    const tutorContacts = await req('GET', '/api/chat/contacts', { token: tokenT });
    const contactEmails = (tutorContacts.data || []).map(c => c.email);
    check('tutor contacts are privacy limited', contactEmails.includes(emails.a) && !contactEmails.includes(emails.b), JSON.stringify(contactEmails));
  }

  const ownLearners = await req('GET', '/api/learners', { token: tokenA });
  check('learner only sees own learner profile', Array.isArray(ownLearners.data) && ownLearners.data.length === 1 && String(ownLearners.data[0].user_id) === String(idA), JSON.stringify(ownLearners.data));

  const report = await req('POST', '/api/reports', { token: tokenA, body: { title: 'Smoke report ' + uid, description: 'Isolation check' } });
  check('learner creates report', report.status === 200 && !!report.data?.id, JSON.stringify(report.data));
  const reportId = report.data?.id;

  const bReports = await req('GET', '/api/reports', { token: tokenB });
  check('other learner cannot see report', !(bReports.data || []).some(r => String(r.id) === String(reportId)), JSON.stringify(bReports.data));
  const aReports = await req('GET', '/api/reports', { token: tokenA });
  check('report owner sees report', (aReports.data || []).some(r => String(r.id) === String(reportId)));

  const tReports = await req('GET', '/api/reports', { token: tokenT });
  check('tutor cannot see learner report', !(tReports.data || []).some(r => String(r.id) === String(reportId)));

  let tokenAdmin = null;
  const adminLogin = await req('POST', '/api/auth/login', { body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  if (adminLogin.status === 200 && adminLogin.data?.token) {
    tokenAdmin = adminLogin.data.token;
    ok('admin login');
    const adminReports = await req('GET', '/api/reports', { token: tokenAdmin });
    check('admin sees all reports', (adminReports.data || []).some(r => String(r.id) === String(reportId)));

    const notif = await req('POST', '/api/notifications', { token: tokenAdmin, body: { title: 'Smoke notice ' + uid, message: 'Isolation check' } });
    const notifId = notif.data?.id;
    check('admin creates broadcast notification', !!notifId, JSON.stringify(notif.data));
    const aNotifs1 = await req('GET', '/api/notifications', { token: tokenA });
    const bNotifs1 = await req('GET', '/api/notifications', { token: tokenB });
    check('both learners see broadcast notification',
      (aNotifs1.data || []).some(n => String(n.id) === String(notifId)) && (bNotifs1.data || []).some(n => String(n.id) === String(notifId)));

    const aRead = await req('PUT', `/api/notifications/${notifId}/read`, { token: tokenA });
    const bAfterRead = await req('GET', '/api/notifications', { token: tokenB });
    check('learner marks notification read independently',
      aRead.status === 200 && bAfterRead.data?.find(n => String(n.id) === String(notifId))?.is_read === false);

    const aDel = await req('DELETE', `/api/notifications/${notifId}`, { token: tokenA });
    const aNotifs2 = await req('GET', '/api/notifications', { token: tokenA });
    const bNotifs2 = await req('GET', '/api/notifications', { token: tokenB });
    check('learner dismissal only affects own view',
      aDel.status === 200 &&
      !(aNotifs2.data || []).some(n => String(n.id) === String(notifId)) &&
      (bNotifs2.data || []).some(n => String(n.id) === String(notifId)));

    const targeted = await req('POST', '/api/notifications', { token: tokenAdmin, body: { title: 'Targeted ' + uid, message: 'Only for B', target_user_id: idB } });
    const targetedId = targeted.data?.id;
    const crossDel = await req('DELETE', `/api/notifications/${targetedId}`, { token: tokenA });
    check('cannot delete notification targeted to someone else', crossDel.status === 403, String(crossDel.status));

    await req('DELETE', `/api/notifications/${notifId}`, { token: tokenAdmin });
    await req('DELETE', `/api/notifications/${targetedId}`, { token: tokenAdmin });
  } else {
    console.log('  SKIP  admin checks (admin login failed with ' + adminLogin.status + ')');
  }

  const forgot = await req('POST', '/api/auth/forgot-password', { body: { email: emails.b } });
  check('forgot-password returns generic success', forgot.status === 200 && forgot.data?.success === true, JSON.stringify(forgot.data));
  if (forgot.data?.devResetUrl) {
    const rt = tokenFromUrl(forgot.data.devResetUrl);
    const newPw = 'New' + password;
    const reset = await req('POST', '/api/auth/reset-password', { body: { token: rt, password: newPw } });
    check('reset password with token', reset.status === 200 && reset.data?.success === true, JSON.stringify(reset.data));
    const relogin = await req('POST', '/api/auth/login', { body: { email: emails.b, password: newPw } });
    check('login with new password', relogin.status === 200 && !!relogin.data?.token, String(relogin.status));
    const oldLogin = await req('POST', '/api/auth/login', { body: { email: emails.b, password } });
    check('old password rejected after reset', oldLogin.status === 400, String(oldLogin.status));
  } else {
    console.log('  SKIP  reset-password token flow (SMTP configured, no dev link returned)');
  }

  if (tokenAdmin) {
    await req('PUT', `/api/admin/users/${idA}`, { token: tokenAdmin, body: { status: 'inactive' } });
    const blockedMe = await req('GET', '/api/auth/me', { token: tokenA });
    check('deactivated token blocked', blockedMe.status !== 200, String(blockedMe.status));
    const blockedLogin = await req('POST', '/api/auth/login', { body: { email: emails.a, password } });
    check('deactivated login blocked', blockedLogin.status === 403, String(blockedLogin.status));
    await req('PUT', `/api/admin/users/${idA}`, { token: tokenAdmin, body: { status: 'active' } });
    const reLogin = await req('POST', '/api/auth/login', { body: { email: emails.a, password } });
    check('reactivated login works', reLogin.status === 200, String(reLogin.status));
  }

  if (reportId) await req('DELETE', `/api/reports/${reportId}`, { token: tokenA });
  if (tokenAdmin) {
    for (const id of [idA, idB, idT]) {
      if (id) await req('DELETE', `/api/admin/users/${id}`, { token: tokenAdmin });
    }
  } else {
    console.log('  WARN  admin credentials unavailable; smoke users were not deleted');
  }

  summary();
  process.exit(fail ? 1 : 0);
}

function summary() {
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) console.error('Failed: ' + failures.join(', '));
}

main().catch(err => { console.error(err); summary(); process.exit(1); });
