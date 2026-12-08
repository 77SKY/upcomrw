#!/usr/bin/env node
const BASE = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5000';
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL || 'admin@menya.local';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD || 'Admin123!';

let pass = 0;
let fail = 0;
const failures = [];

function check(name, cond, detail) {
  if (cond) { pass++; console.log('  PASS  ' + name); }
  else { fail++; failures.push(name); console.error('  FAIL  ' + name + (detail ? ' :: ' + detail : '')); }
}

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
const email = (name) => `tier.${name}.${uid}@menya.test`;

async function main() {
  console.log(`MENYA Tier 1/2 smoke test -> ${BASE}\n`);

  const adminLogin = await req('POST', '/api/auth/login', { body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  const admin = adminLogin.data?.token;
  check('admin login', adminLogin.status === 200 && admin);

  const lr = await req('POST', '/api/auth/register', { body: { name: 'Tier Learner', email: email('learner'), password } });
  const learner = lr.data?.token;
  const learnerId = lr.data?.user?.id;
  check('register learner', lr.status === 200 && learner);

  const pr = await req('POST', '/api/auth/register', { body: { name: 'Tier Parent', email: email('parent'), password, role: 'parent' } });
  const parent = pr.data?.token;
  check('register parent role', pr.status === 200 && pr.data?.user?.role === 'parent');

  const tr = await req('POST', '/api/auth/register', { body: { name: 'Tier Tutor', email: email('tutor'), password, role: 'tutor', subject: 'Mathematics' } });
  const tutor = tr.data?.token;
  check('register tutor', tr.status === 200 && tutor);

  let r = await req('GET', '/api/assessments/subjects');
  check('assessment subjects', r.status === 200 && Array.isArray(r.data));
  const subject = r.data?.[0] || 'Mathematics';
  r = await req('GET', '/api/assessments/questions?subject=' + encodeURIComponent(subject));
  check('assessment questions', r.status === 200 && Array.isArray(r.data?.questions));
  r = await req('POST', '/api/assessments', { token: learner, body: { subject, answers: [1, 1, 2, 2, 3] } });
  check('submit assessment', r.status === 200 && typeof r.data?.score === 'number');
  r = await req('GET', '/api/assessments/mine', { token: learner });
  check('assessment history', r.status === 200 && Array.isArray(r.data) && r.data.length > 0);

  r = await req('GET', '/api/gamification/me', { token: learner });
  check('gamification rewards', r.status === 200 && typeof r.data?.points === 'number');
  r = await req('GET', '/api/gamification/leaderboard', { token: learner });
  check('leaderboard', r.status === 200 && Array.isArray(r.data));

  r = await req('POST', '/api/community/posts', { token: learner, body: { type: 'question', title: 'Quadratic help', body: 'How do I factor?', subject: 'Mathematics' } });
  const postId = r.data?.id;
  check('create community post', r.status === 200 && postId);
  r = await req('POST', `/api/community/posts/${postId}/comments`, { token: tutor, body: { body: 'Factor by grouping.', is_correction: true } });
  check('community comment', r.status === 200 && r.data?.id);
  r = await req('GET', `/api/community/posts/${postId}`, { token: learner });
  check('community post detail', r.status === 200 && Array.isArray(r.data?.comments));

  r = await req('POST', '/api/matching/profile', { token: learner, body: { subject: 'Mathematics', level: 'Beginner', goals: 'Algebra', budget: 20 } });
  check('save matching profile', r.status === 200 && r.data?.subject === 'Mathematics');
  r = await req('GET', '/api/matching/recommendations', { token: learner });
  check('matching recommendations', r.status === 200 && Array.isArray(r.data));

  r = await req('POST', '/api/instant/requests', { token: learner, body: { subject: 'Mathematics' } });
  const instantId = r.data?.id;
  check('instant request', r.status === 200 && instantId);
  if (instantId) {
    r = await req('POST', `/api/instant/requests/${instantId}/cancel`, { token: learner });
    check('cancel instant request', r.status === 200);
  }

  r = await req('POST', '/api/group-classes', { token: tutor, body: { title: 'Algebra Bootcamp', subject: 'Mathematics', start_at: new Date(Date.now() + 86400000).toISOString(), capacity: 6, price_per_seat: 0, duration: 60 } });
  const classId = r.data?.id;
  check('create group class', r.status === 200 && classId);
  if (classId) {
    r = await req('POST', `/api/group-classes/${classId}/enroll`, { token: learner });
    check('enroll group class', r.status === 200 && r.data?.success);
    r = await req('GET', '/api/group-classes/mine', { token: learner });
    check('my group classes', r.status === 200 && Array.isArray(r.data));
  }

  r = await req('POST', '/api/assignments', { token: tutor, body: { student_user_id: learnerId, title: 'Practice set', description: 'Questions 1-5' } });
  const assignmentId = r.data?.id;
  check('create assignment', r.status === 200 && assignmentId);
  if (assignmentId) {
    r = await req('POST', `/api/assignments/${assignmentId}/submit`, { token: learner, body: { body: 'Completed.' } });
    check('submit assignment', r.status === 200 && r.data?.status === 'submitted');
    r = await req('PUT', `/api/assignments/${assignmentId}/grade`, { token: tutor, body: { grade: 90, feedback: 'Great' } });
    check('grade assignment', r.status === 200 && Number(r.data?.grade) === 90);
  }

  r = await req('POST', '/api/exams', { token: tutor, body: { title: 'Algebra Quiz', subject: 'Mathematics', questions: [{ prompt: '2+2?', options: ['3', '4'], answer: 1, points: 1 }] } });
  const examId = r.data?.id;
  check('create exam', r.status === 200 && examId);
  if (examId) {
    r = await req('GET', `/api/exams/${examId}`, { token: learner });
    check('exam hides answers', r.status === 200 && r.data?.questions?.[0]?.answer === undefined);
    r = await req('POST', `/api/exams/${examId}/attempts`, { token: learner, body: { answers: [1] } });
    check('submit exam attempt', r.status === 200 && Number(r.data?.score) === 1);
  }

  r = await req('GET', `/api/progress/${learnerId}`, { token: learner });
  check('progress dashboard', r.status === 200 && r.data && typeof r.data === 'object');
  r = await req('GET', '/api/payments/history', { token: learner });
  check('payment history', r.status === 200 && Array.isArray(r.data));
  r = await req('GET', '/api/certificates', { token: learner });
  check('certificates', r.status === 200 && Array.isArray(r.data));
  r = await req('GET', '/api/push/public-key');
  check('push public key', r.status === 200 && 'key' in (r.data || {}));
  r = await req('PUT', '/api/auth/notification-preferences', { token: learner, body: { channels: ['email', 'sms'] } });
  check('notification preferences', r.status === 200 && r.data?.success);

  r = await req('POST', '/api/parent/children', { token: parent, body: { email: email('learner'), relation: 'parent' } });
  check('link parent child', r.status === 200 && r.data?.success);
  r = await req('GET', '/api/parent/children', { token: parent });
  check('parent children', r.status === 200 && Array.isArray(r.data) && r.data.length > 0);
  r = await req('GET', `/api/parent/children/${learnerId}/progress`, { token: parent });
  check('parent child progress', r.status === 200 && r.data && typeof r.data === 'object');

  r = await req('POST', '/api/tutor/verification', { token: tutor, body: { id_type: 'national_id', id_number: '123', document_url: 'https://example.com/id.pdf' } });
  check('submit tutor verification', r.status === 200 && r.data?.status === 'pending');
  r = await req('PUT', '/api/tutor/availability-now', { token: tutor, body: { available: true, minutes: 60 } });
  check('tutor instant availability', r.status === 200 && r.data?.success);
  r = await req('GET', '/api/instant/available-tutors', { token: learner });
  check('available tutors', r.status === 200 && Array.isArray(r.data));
  r = await req('GET', '/api/tutor/payouts', { token: tutor });
  check('tutor payouts', r.status === 200 && Array.isArray(r.data));

  r = await req('GET', '/api/admin/tutor-verifications', { token: admin });
  check('admin verification queue', r.status === 200 && Array.isArray(r.data));
  if (r.data?.[0]) {
    r = await req('PUT', `/api/admin/tutor-verifications/${r.data[0].id}`, { token: admin, body: { status: 'approved' } });
    check('approve tutor verification', r.status === 200 && r.data?.success);
  }
  r = await req('GET', '/api/admin/reviews', { token: admin });
  check('admin review moderation', r.status === 200 && Array.isArray(r.data));
  r = await req('GET', '/api/admin/payouts', { token: admin });
  check('admin payouts', r.status === 200 && Array.isArray(r.data));

  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) { console.error('Failed:', failures.join(', ')); process.exit(1); }
}

main().catch((err) => { console.error(err); process.exit(1); });
