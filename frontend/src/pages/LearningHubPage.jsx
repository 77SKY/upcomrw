import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import AppShell from '../components/layout/AppShell';

const card = 'bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-5';
const input = 'w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-rw-blue';
const btn = 'px-4 py-2.5 bg-rw-blue text-white rounded-xl text-sm font-semibold hover:bg-rw-blue-dark disabled:opacity-50';
const btnAlt = 'px-4 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl text-sm font-semibold hover:bg-gray-200 dark:hover:bg-gray-600';
const label = 'block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1.5';

function Empty({ children }) {
  return <p className="text-sm text-gray-500 dark:text-gray-400 py-6 text-center">{children}</p>;
}

function Badge({ children, tone = 'blue' }) {
  const tones = {
    blue: 'bg-rw-blue/10 text-rw-blue',
    green: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300',
    yellow: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
    red: 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-300',
    gray: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300',
  };
  return <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${tones[tone] || tones.blue}`}>{children}</span>;
}

const EMPTY_NAV = [];
const NAV = {
  tutor: [
    ['verification', 'Verification'],
    ['availability', 'Instant availability'],
    ['homework', 'Homework'],
    ['exams', 'Exams'],
    ['groups', 'Group classes'],
    ['community', 'Community'],
    ['ai', 'AI lesson tools'],
  ],
  parent: [
    ['children', 'My children'],
    ['progress', 'Child progress'],
    ['homework', 'Homework'],
  ],
  admin: [
    ['verifications', 'Tutor verification'],
    ['reviews', 'Review moderation'],
    ['groups', 'Group classes'],
    ['community', 'Community'],
  ],
};

const HUB_ICONS = {
  progress: 'chart',
  assessments: 'clipboard',
  homework: 'book',
  exams: 'support',
  instant: 'lightning',
  groups: 'group',
  matching: 'route',
  community: 'message',
  rewards: 'trophy',
  ai: 'sparkles',
  verification: 'shield',
  availability: 'calendar',
  verifications: 'shield',
  reviews: 'star',
  children: 'users',
};

export default function LearningHubPage() {
  const { user } = useAuth();
  const role = user?.role || 'user';
  const nav = NAV[role] || EMPTY_NAV;
  const [tab, setTab] = useState(nav[0]?.[0] || '');
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const [progress, setProgress] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState([]);
  const [assessmentSubject, setAssessmentSubject] = useState('');
  const [assessments, setAssessments] = useState([]);

  const [assignments, setAssignments] = useState([]);
  const [assignmentForm, setAssignmentForm] = useState({ student_user_id: '', title: '', description: '', due_at: '' });
  const [submissionDrafts, setSubmissionDrafts] = useState({});

  const [exams, setExams] = useState([]);
  const [examForm, setExamForm] = useState({ title: '', subject: '', question: '', options: '', answer: '0' });
  const [activeExam, setActiveExam] = useState(null);
  const [examAnswers, setExamAnswers] = useState([]);
  const [examResult, setExamResult] = useState(null);

  const [instantRequests, setInstantRequests] = useState([]);
  const [availableNow, setAvailableNow] = useState(false);
  const [availabilityMinutes, setAvailabilityMinutes] = useState(60);

  const [groups, setGroups] = useState([]);
  const [groupForm, setGroupForm] = useState({ title: '', subject: '', description: '', capacity: '6', start_at: '', duration: '60', meeting_url: '' });

  const [profile, setProfile] = useState({ subject: '', level: '', goals: '', learning_style: '', availability: '' });
  const [recommendations, setRecommendations] = useState([]);

  const [posts, setPosts] = useState([]);
  const [postForm, setPostForm] = useState({ type: 'question', title: '', body: '', subject: '' });
  const [openPost, setOpenPost] = useState(null);
  const [commentText, setCommentText] = useState('');

  const [game, setGame] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [certificates, setCertificates] = useState([]);

  const [verification, setVerification] = useState(null);
  const [verificationForm, setVerificationForm] = useState({ id_type: 'national_id', id_number: '', document_url: '', diploma_url: '', subject_evidence: '' });
  const [adminVerifications, setAdminVerifications] = useState([]);
  const [adminReviews, setAdminReviews] = useState([]);

  const [children, setChildren] = useState([]);
  const [childForm, setChildForm] = useState({ email: '', relation: 'guardian' });
  const [progressChildId, setProgressChildId] = useState('');
  const [contactChildId, setContactChildId] = useState('');
  const [contactTutorId, setContactTutorId] = useState('');
  const [childTutors, setChildTutors] = useState([]);

  const [sessions, setSessions] = useState([]);
  const [aiSessionId, setAiSessionId] = useState('');
  const [aiResult, setAiResult] = useState('');

  const [pushState, setPushState] = useState('');

  useEffect(() => {
    if (!nav.some(([key]) => key === tab)) setTab(nav[0]?.[0] || '');
  }, [role, tab, nav]);

  const flash = (text) => { setMsg(text); setError(''); };
  const fail = (err) => { setError(err?.response?.data?.error || err?.message || 'Something went wrong'); setMsg(''); };

  const run = async (fn) => {
    setLoading(true); setError(''); setMsg('');
    try { await fn(); } catch (err) { fail(err); } finally { setLoading(false); }
  };

  const load = async (key) => {
    if (!key || !user) return;
    setError('');
    try {
      if (key === 'progress') {
        if (role === 'parent') {
          const kids = (await axios.get('/api/parent/children')).data || [];
          setChildren(kids);
          const childId = progressChildId || kids[0]?.id;
          if (childId) {
            setProgressChildId(String(childId));
            setProgress((await axios.get(`/api/parent/children/${childId}/progress`)).data);
          } else {
            setProgress(null);
          }
        } else {
          setProgress((await axios.get(`/api/progress/${user.id}`)).data);
        }
      }
      if (key === 'assessments') {
        const [s, a] = await Promise.all([
          axios.get('/api/assessments/subjects'),
          axios.get('/api/assessments/mine').catch(() => ({ data: [] })),
        ]);
        setSubjects(s.data || []);
        setAssessments(a.data || []);
        if (!assessmentSubject && s.data?.[0]) { setAssessmentSubject(s.data[0]); loadAssessmentQuestions(s.data[0]); }
      }
      if (key === 'homework') setAssignments((await axios.get('/api/assignments')).data || []);
      if (key === 'exams') setExams((await axios.get('/api/exams')).data || []);
      if (key === 'instant') setInstantRequests((await axios.get('/api/instant/requests')).data || []);
      if (key === 'groups') setGroups((await axios.get('/api/group-classes')).data || []);
      if (key === 'matching') {
        const [p, r] = await Promise.all([
          axios.get('/api/matching/profile').catch(() => ({ data: null })),
          axios.get('/api/matching/recommendations').catch(() => ({ data: [] })),
        ]);
        if (p.data) setProfile(p.data);
        setRecommendations(r.data || []);
      }
      if (key === 'community') setPosts((await axios.get('/api/community/posts')).data || []);
      if (key === 'rewards') {
        const [g, l, c] = await Promise.all([
          axios.get('/api/gamification/me').catch(() => ({ data: null })),
          axios.get('/api/gamification/leaderboard').catch(() => ({ data: [] })),
          axios.get('/api/certificates').catch(() => ({ data: [] })),
        ]);
        setGame(g.data); setLeaderboard(l.data || []); setCertificates(c.data || []);
      }
      if (key === 'verification') setVerification((await axios.get('/api/tutor/verification')).data || null);
      if (key === 'verifications') setAdminVerifications((await axios.get('/api/admin/tutor-verifications')).data || []);
      if (key === 'reviews') setAdminReviews((await axios.get('/api/admin/reviews')).data || []);
      if (key === 'children') setChildren((await axios.get('/api/parent/children')).data || []);
      if (key === 'ai') {
        const s = (await axios.get('/api/sessions').catch(() => ({ data: [] }))).data || [];
        setSessions(s);
        if (!aiSessionId && s[0]) setAiSessionId(String(s[0].id));
      }
    } catch (err) { fail(err); }
  };

  useEffect(() => { load(tab); }, [tab, role]);

  const loadAssessmentQuestions = async (subject) => {
    try {
      const { data } = await axios.get('/api/assessments/questions', { params: { subject } });
      setQuestions(data.questions || []);
      setAnswers(new Array((data.questions || []).length).fill(-1));
      setAssessmentSubject(data.subject || subject);
    } catch (err) { fail(err); }
  };

  const submitAssessment = () => run(async () => {
    const { data } = await axios.post('/api/assessments', { subject: assessmentSubject, answers });
    flash(`Scored ${data.score}% — level: ${data.level}`);
    await load('assessments');
  });

  const submitAssignment = (id) => run(async () => {
    const body = submissionDrafts[id] || '';
    if (!body.trim()) throw new Error('Write your answer first');
    await axios.post(`/api/assignments/${id}/submit`, { body });
    setSubmissionDrafts((d) => ({ ...d, [id]: '' }));
    flash('Homework submitted');
    await load('homework');
  });

  const createAssignment = () => run(async () => {
    if (!assignmentForm.student_user_id || !assignmentForm.title) throw new Error('Learner ID and title are required');
    await axios.post('/api/assignments', {
      student_user_id: Number(assignmentForm.student_user_id),
      title: assignmentForm.title,
      description: assignmentForm.description,
      due_at: assignmentForm.due_at || null,
    });
    setAssignmentForm({ student_user_id: '', title: '', description: '', due_at: '' });
    flash('Homework assigned');
    await load('homework');
  });

  const gradeAssignment = (a, grade) => run(async () => {
    await axios.put(`/api/assignments/${a.id}/grade`, { grade, feedback: 'Graded by tutor' });
    flash('Submission graded');
    await load('homework');
  });

  const createExam = () => run(async () => {
    const options = examForm.options.split('|').map((s) => s.trim()).filter(Boolean);
    if (!examForm.title || !examForm.question || options.length < 2) throw new Error('Title, question and at least 2 options are required');
    await axios.post('/api/exams', {
      title: examForm.title,
      subject: examForm.subject,
      questions: [{ prompt: examForm.question, options, answer: Number(examForm.answer), points: 1 }],
    });
    setExamForm({ title: '', subject: '', question: '', options: '', answer: '0' });
    flash('Exam created');
    await load('exams');
  });

  const openExam = async (id) => {
    try {
      const { data } = await axios.get(`/api/exams/${id}`);
      setActiveExam(data);
      setExamAnswers(new Array(data.questions?.length || 0).fill(-1));
      setExamResult(null);
    } catch (err) { fail(err); }
  };

  const submitExam = () => run(async () => {
    const { data } = await axios.post(`/api/exams/${activeExam.id}/attempts`, { answers: examAnswers });
    setExamResult(data);
    flash('Exam submitted');
  });

  const acceptInstant = (id) => run(async () => {
    await axios.post(`/api/instant/requests/${id}/accept`);
    flash('Request accepted — session scheduled in 15 minutes');
    await load('instant');
  });

  const setAvailability = () => run(async () => {
    await axios.put('/api/tutor/availability-now', { available: availableNow, minutes: Number(availabilityMinutes) });
    flash(availableNow ? 'You are now available for instant requests' : 'Instant availability turned off');
    await load('instant');
  });

  const createGroup = () => run(async () => {
    if (!groupForm.title || !groupForm.subject || !groupForm.start_at) throw new Error('Title, subject and start time are required');
    await axios.post('/api/group-classes', {
      ...groupForm,
      capacity: Number(groupForm.capacity),
      duration: Number(groupForm.duration),
      start_at: new Date(groupForm.start_at).toISOString(),
    });
    setGroupForm({ title: '', subject: '', description: '', capacity: '6', start_at: '', duration: '60', meeting_url: '' });
    flash('Group class created');
    await load('groups');
  });

  const saveProfile = () => run(async () => {
    await axios.post('/api/matching/profile', {
      subject: profile.subject,
      level: profile.level,
      goals: profile.goals,
      learning_style: profile.learning_style,
      availability: profile.availability,
    });
    flash('Matching profile saved');
    await load('matching');
  });

  const createPost = () => run(async () => {
    if (!postForm.title || !postForm.body) throw new Error('Title and body are required');
    await axios.post('/api/community/posts', postForm);
    setPostForm({ type: 'question', title: '', body: '', subject: '' });
    flash('Posted to community');
    await load('community');
  });

  const openCommunityPost = async (id) => {
    try { setOpenPost((await axios.get(`/api/community/posts/${id}`)).data); }
    catch (err) { fail(err); }
  };

  const addComment = (id) => run(async () => {
    if (!commentText.trim()) return;
    await axios.post(`/api/community/posts/${id}/comments`, { body: commentText });
    setCommentText('');
    await openCommunityPost(id);
    await load('community');
    flash('Comment added');
  });

  const submitVerification = () => run(async () => {
    await axios.post('/api/tutor/verification', verificationForm);
    flash('Verification documents submitted for review');
    await load('verification');
  });

  const reviewVerification = (id, status) => run(async () => {
    await axios.put(`/api/admin/tutor-verifications/${id}`, { status });
    flash(`Verification ${status}`);
    await load('verifications');
  });

  const moderateReview = (id, status) => run(async () => {
    await axios.put(`/api/admin/reviews/${id}`, { status });
    flash(`Review ${status}`);
    await load('reviews');
  });

  const linkChild = () => run(async () => {
    await axios.post('/api/parent/children', childForm);
    setChildForm({ email: '', relation: 'guardian' });
    flash('Child account linked');
    await load('children');
  });

  const loadChildProgress = (childId) => run(async () => {
    if (!childId) return;
    setProgressChildId(String(childId));
    setTab('progress');
    setProgress((await axios.get(`/api/parent/children/${childId}/progress`)).data);
  });

  const loadChildTutors = async (childId) => {
    setContactChildId(String(childId));
    setContactTutorId('');
    setChildTutors([]);
    try {
      const rows = (await axios.get(`/api/parent/children/${childId}/tutors`)).data || [];
      setChildTutors(rows);
      if (rows[0]) setContactTutorId(String(rows[0].id));
    } catch (err) { fail(err); }
  };

  const startTutorChat = () => run(async () => {
    if (!contactChildId || !contactTutorId) throw new Error('Choose a child and tutor first');
    await axios.post('/api/conversations', { tutor_id: Number(contactTutorId), child_user_id: Number(contactChildId) });
    flash('Conversation started. Open Dashboard → Messages to continue.');
    setContactChildId('');
    setContactTutorId('');
    setChildTutors([]);
  });

  const generateAi = (type) => run(async () => {
    if (!aiSessionId) throw new Error('Select a session first');
    const { data } = await axios.post(`/api/sessions/${aiSessionId}/ai/${type}`);
    setAiResult(data.content || '');
    flash('AI content generated');
  });

  const openClassroom = async (id) => {
    try {
      const { data } = await axios.get(`/api/sessions/${id}/classroom`);
      if (data?.room_url) window.open(data.room_url, '_blank', 'noopener');
    } catch (err) { fail(err); }
  };

  const enablePush = async () => {
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error('Push notifications are not supported in this browser');
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') throw new Error('Notification permission denied');
      const { data } = await axios.get('/api/push/public-key');
      if (!data.key) throw new Error('Push is not configured on the server yet');
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(data.key) });
      await axios.post('/api/push/subscribe', sub.toJSON());
      setPushState('Push notifications enabled');
    } catch (err) { setPushState(err.message); }
  };

  const progressView = () => {
    if (role === 'parent' && children.length === 0) return <Empty>Link a child to view their progress.</Empty>;
    if (!progress) return <Empty>Loading progress...</Empty>;
    const pts = progress.points || {};
    const sessions = progress.sessions || {};
    const assignmentStats = progress.assignments || {};
    const examStats = progress.exams || {};
    const flashStats = progress.flashcards || {};
    const mastery = [
      ['Assignments graded', assignmentStats.graded ?? 0],
      ['Avg assignment grade', assignmentStats.avg_grade ?? 0],
      ['Exam attempts', examStats.attempts ?? 0],
      ['Avg exam %', examStats.avg_percent ?? 0],
      ['Flashcards mastered', flashStats.mastered ?? 0],
      ['Study minutes', sessions.minutes ?? 0],
    ];
    return (
      <div className="space-y-4">
        {role === 'parent' && (
          <div className={card}>
            <label className={label}>Viewing progress for</label>
            <select className={input} value={progressChildId} onChange={(e) => loadChildProgress(e.target.value)}>
              {children.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.email})</option>)}
            </select>
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            ['Points', pts.points ?? 0],
            ['Level', pts.level ?? 1],
            ['Streak', pts.streak ?? 0],
            ['Lessons', sessions.completed ?? 0],
          ].map(([k, v]) => (
            <div key={k} className={card}><p className="text-2xl font-extrabold text-gray-900 dark:text-white">{v}</p><p className="text-xs text-gray-500">{k}</p></div>
          ))}
        </div>
        <div className={card}>
          <h3 className="font-bold text-gray-900 dark:text-white mb-2">Subject mastery</h3>
          {(progress.weakSubjects || []).length === 0 ? <Empty>Take exams to see your strongest and weakest subjects.</Empty> : (
            <div className="space-y-2">{(progress.weakSubjects || []).map((s) => (
              <div key={s.subject} className="flex items-center gap-3">
                <span className="text-sm w-32 truncate">{s.subject}</span>
                <div className="flex-1 h-2 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden"><div className="h-full bg-rw-blue" style={{ width: `${Math.min(100, s.avg || 0)}%` }} /></div>
                <span className="text-xs text-gray-500 w-10 text-right">{s.avg || 0}%</span>
              </div>
            ))}</div>
          )}
        </div>
        <div className={card}>
          <h3 className="font-bold text-gray-900 dark:text-white mb-2">Learning snapshot</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{mastery.map(([k, v]) => (
            <div key={k} className="p-3 bg-gray-50 dark:bg-gray-700 rounded-xl"><p className="text-lg font-bold text-gray-900 dark:text-white">{v}</p><p className="text-xs text-gray-500">{k}</p></div>
          ))}</div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={card}>
            <h3 className="font-bold text-gray-900 dark:text-white mb-2">Badges</h3>
            {(progress.badges || []).length === 0 ? <Empty>No badges earned yet.</Empty> : <div className="flex flex-wrap gap-2">{progress.badges.map((b) => <Badge key={b.code} tone="yellow">{b.name}</Badge>)}</div>}
          </div>
          <div className={card}>
            <h3 className="font-bold text-gray-900 dark:text-white mb-2">Certificates</h3>
            {(progress.certificates || []).length === 0 ? <Empty>No certificates yet.</Empty> : <div className="space-y-1">{progress.certificates.map((c) => <p key={c.id} className="text-sm">{c.title} <span className="text-xs text-gray-500">· {c.level}</span></p>)}</div>}
          </div>
        </div>
        <div className={card}>
          <h3 className="font-bold text-gray-900 dark:text-white mb-2">Recent lesson notes</h3>
          {(progress.notes || []).length === 0 ? <Empty>No lesson notes yet.</Empty> : (
            <ul className="space-y-2">{(progress.notes || []).map((n) => (
              <li key={n.id} className="p-3 bg-gray-50 dark:bg-gray-700 rounded-xl"><div className="flex items-center justify-between"><span className="text-sm font-semibold">{n.subject}</span><span className="text-xs text-gray-400">{n.session_date ? new Date(n.session_date).toLocaleDateString() : ''}</span></div>{n.summary && <p className="text-xs text-gray-500 mt-1 line-clamp-2">{n.summary}</p>}</li>
            ))}</ul>
          )}
        </div>
      </div>
    );
  };

  const assessmentsView = () => (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className={card}>
        <h3 className="font-bold text-gray-900 dark:text-white mb-3">Take a placement test</h3>
        <label className={label}>Subject</label>
        <select className={`${input} mb-4`} value={assessmentSubject} onChange={(e) => { setAssessmentSubject(e.target.value); loadAssessmentQuestions(e.target.value); }}>
          {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <div className="space-y-4">
          {questions.map((q, qi) => (
            <div key={qi}>
              <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 mb-2">{qi + 1}. {q.q}</p>
              <div className="space-y-1.5">
                {q.options.map((opt, oi) => (
                  <label key={oi} className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
                    <input type="radio" name={`q-${qi}`} checked={answers[qi] === oi} onChange={() => setAnswers((a) => a.map((v, i) => (i === qi ? oi : v)))} />
                    {opt}
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
        <button className={`${btn} mt-4 w-full`} onClick={submitAssessment} disabled={loading || !questions.length}>Submit answers</button>
      </div>
      <div className={card}>
        <h3 className="font-bold text-gray-900 dark:text-white mb-3">Your results</h3>
        {assessments.length === 0 ? <Empty>No assessments taken yet.</Empty> : (
          <div className="space-y-2">{assessments.map((a) => (
            <div key={a.id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-xl">
              <div><p className="text-sm font-semibold">{a.subject}</p><p className="text-xs text-gray-500">{new Date(a.created_at).toLocaleDateString()}</p></div>
              <div className="text-right"><p className="font-bold text-rw-blue">{a.score}%</p><Badge tone={a.level === 'Advanced' ? 'green' : a.level === 'Intermediate' ? 'yellow' : 'gray'}>{a.level}</Badge></div>
            </div>
          ))}</div>
        )}
      </div>
    </div>
  );

  const homeworkView = () => (
    <div className="space-y-4">
      {(role === 'tutor' || role === 'admin') && (
        <div className={card}>
          <h3 className="font-bold text-gray-900 dark:text-white mb-3">Assign homework</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input className={input} placeholder="Learner user ID" value={assignmentForm.student_user_id} onChange={(e) => setAssignmentForm({ ...assignmentForm, student_user_id: e.target.value })} />
            <input className={input} placeholder="Title" value={assignmentForm.title} onChange={(e) => setAssignmentForm({ ...assignmentForm, title: e.target.value })} />
            <input className={input} type="datetime-local" value={assignmentForm.due_at} onChange={(e) => setAssignmentForm({ ...assignmentForm, due_at: e.target.value })} />
            <input className={input} placeholder="Description" value={assignmentForm.description} onChange={(e) => setAssignmentForm({ ...assignmentForm, description: e.target.value })} />
          </div>
          <button className={`${btn} mt-3`} onClick={createAssignment} disabled={loading}>Create assignment</button>
        </div>
      )}
      {assignments.length === 0 ? <div className={card}><Empty>No homework yet.</Empty></div> : assignments.map((a) => (
        <div key={a.id} className={card}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-bold text-gray-900 dark:text-white">{a.title}</p>
              <p className="text-sm text-gray-500">{a.description}</p>
              <p className="text-xs text-gray-400 mt-1">{a.tutor_name ? `From ${a.tutor_name}` : ''}{a.student_name ? ` · ${a.student_name}` : ''}{a.due_at ? ` · Due ${new Date(a.due_at).toLocaleDateString()}` : ''}</p>
            </div>
            <Badge tone={a.submission?.status === 'graded' ? 'green' : a.submission ? 'yellow' : 'gray'}>{a.submission?.status || 'not submitted'}</Badge>
          </div>
          {a.submission && (
            <div className="mt-3 p-3 bg-gray-50 dark:bg-gray-700 rounded-xl text-sm">
              <p className="text-gray-700 dark:text-gray-200">{a.submission.body}</p>
              {a.submission.grade != null && <p className="mt-1 text-rw-blue font-semibold">Grade: {a.submission.grade} — {a.submission.feedback}</p>}
            </div>
          )}
          {role === 'user' && !a.submission?.grade && (
            <div className="mt-3 flex gap-2">
              <input className={input} placeholder="Write your answer" value={submissionDrafts[a.id] || ''} onChange={(e) => setSubmissionDrafts((d) => ({ ...d, [a.id]: e.target.value }))} />
              <button className={btn} onClick={() => submitAssignment(a.id)} disabled={loading}>Submit</button>
            </div>
          )}
          {(role === 'tutor' || role === 'admin') && a.submission && a.submission.status !== 'graded' && (
            <button className={`${btn} mt-3`} onClick={() => gradeAssignment(a, 100)} disabled={loading}>Mark as complete (100)</button>
          )}
        </div>
      ))}
    </div>
  );

  const examsView = () => (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className={card}>
        <h3 className="font-bold text-gray-900 dark:text-white mb-3">Available exams</h3>
        {exams.length === 0 ? <Empty>No exams yet.</Empty> : <div className="space-y-2">{exams.map((e) => (
          <div key={e.id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-xl">
            <div><p className="text-sm font-semibold">{e.title}</p><p className="text-xs text-gray-500">{e.subject} · {e.question_count} questions</p></div>
            <button className={btnAlt} onClick={() => openExam(e.id)}>Open</button>
          </div>
        ))}</div>}
      </div>
      <div className={card}>
        {activeExam ? (
          <div>
            <div className="flex items-center justify-between mb-3"><h3 className="font-bold text-gray-900 dark:text-white">{activeExam.title}</h3><button className="text-sm text-gray-500" onClick={() => { setActiveExam(null); setExamResult(null); }}>Close</button></div>
            <div className="space-y-4">
              {(activeExam.questions || []).map((q, qi) => (
                <div key={q.id}>
                  <p className="text-sm font-semibold mb-2">{qi + 1}. {q.prompt}</p>
                  <div className="space-y-1.5">{(q.options || []).map((opt, oi) => (
                    <label key={oi} className="flex items-center gap-2 text-sm"><input type="radio" name={`e-${qi}`} checked={examAnswers[qi] === oi} onChange={() => setExamAnswers((a) => a.map((v, i) => (i === qi ? oi : v)))} />{opt}</label>
                  ))}</div>
                </div>
              ))}
            </div>
            <button className={`${btn} mt-4 w-full`} onClick={submitExam} disabled={loading}>Submit exam</button>
            {examResult && <div className="mt-3 p-3 bg-green-50 dark:bg-green-900/20 rounded-xl text-sm">Score: {examResult.score}/{examResult.total}</div>}
          </div>
        ) : (role === 'tutor' || role === 'admin') ? (
          <div>
            <h3 className="font-bold text-gray-900 dark:text-white mb-3">Create a quick exam</h3>
            <div className="space-y-2">
              <input className={input} placeholder="Exam title" value={examForm.title} onChange={(e) => setExamForm({ ...examForm, title: e.target.value })} />
              <input className={input} placeholder="Subject" value={examForm.subject} onChange={(e) => setExamForm({ ...examForm, subject: e.target.value })} />
              <input className={input} placeholder="Question" value={examForm.question} onChange={(e) => setExamForm({ ...examForm, question: e.target.value })} />
              <input className={input} placeholder="Options separated by |" value={examForm.options} onChange={(e) => setExamForm({ ...examForm, options: e.target.value })} />
              <input className={input} placeholder="Correct option index (0-based)" value={examForm.answer} onChange={(e) => setExamForm({ ...examForm, answer: e.target.value })} />
            </div>
            <button className={`${btn} mt-3`} onClick={createExam} disabled={loading}>Create exam</button>
          </div>
        ) : <Empty>Select an exam to practise.</Empty>}
      </div>
    </div>
  );

  const instantView = () => (
    <div className={card}>
      <h3 className="font-bold text-gray-900 dark:text-white mb-3">Open requests</h3>
      {instantRequests.length === 0 ? <Empty>No open requests right now.</Empty> : <div className="space-y-2">{instantRequests.map((r) => (
        <div key={r.id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-xl">
          <div><p className="text-sm font-semibold">{r.subject}</p><p className="text-xs text-gray-500">{r.student_name || 'Learner'} · {r.status}</p></div>
          {r.status === 'pending' && <button className={btn} onClick={() => acceptInstant(r.id)} disabled={loading}>Accept</button>}
        </div>
      ))}</div>}
    </div>
  );

  const groupsView = () => (
    <div className="space-y-5">
      {(role === 'tutor' || role === 'admin') && (
        <div className={card}>
          <h3 className="font-bold text-gray-900 dark:text-white mb-3">Create a group class</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input className={input} placeholder="Title" value={groupForm.title} onChange={(e) => setGroupForm({ ...groupForm, title: e.target.value })} />
            <input className={input} placeholder="Subject" value={groupForm.subject} onChange={(e) => setGroupForm({ ...groupForm, subject: e.target.value })} />
            <input className={input} placeholder="Description" value={groupForm.description} onChange={(e) => setGroupForm({ ...groupForm, description: e.target.value })} />
            <input className={input} type="datetime-local" value={groupForm.start_at} onChange={(e) => setGroupForm({ ...groupForm, start_at: e.target.value })} />
            <input className={input} placeholder="Capacity" value={groupForm.capacity} onChange={(e) => setGroupForm({ ...groupForm, capacity: e.target.value })} />
          </div>
          <button className={`${btn} mt-3`} onClick={createGroup} disabled={loading}>Create class</button>
        </div>
      )}
      <div className={card}>
        <h3 className="font-bold text-gray-900 dark:text-white mb-3">Upcoming group classes</h3>
        {groups.length === 0 ? <Empty>No group classes scheduled.</Empty> : <div className="space-y-2">{groups.map((g) => (
          <div key={g.id} className="flex flex-wrap items-center justify-between gap-2 p-3 bg-gray-50 dark:bg-gray-700 rounded-xl">
            <div><p className="text-sm font-semibold">{g.title}</p><p className="text-xs text-gray-500">{g.subject} · {new Date(g.start_at).toLocaleString()} · {g.enrolled_count}/{g.capacity} enrolled</p></div>
            <div className="flex items-center gap-2"><Badge tone={g.seats_left > 0 ? 'green' : 'yellow'}>{g.seats_left > 0 ? `${g.seats_left} seats left` : 'waitlist'}</Badge></div>
          </div>
        ))}</div>}
      </div>
    </div>
  );

  const matchingView = () => (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className={card}>
        <h3 className="font-bold text-gray-900 dark:text-white mb-3">Your learning profile</h3>
        <div className="space-y-2">
          <input className={input} placeholder="Subject" value={profile.subject || ''} onChange={(e) => setProfile({ ...profile, subject: e.target.value })} />
          <input className={input} placeholder="Level (Beginner/Intermediate/Advanced)" value={profile.level || ''} onChange={(e) => setProfile({ ...profile, level: e.target.value })} />
          <input className={input} placeholder="Goals" value={profile.goals || ''} onChange={(e) => setProfile({ ...profile, goals: e.target.value })} />
          <input className={input} placeholder="Learning style" value={profile.learning_style || ''} onChange={(e) => setProfile({ ...profile, learning_style: e.target.value })} />
          <input className={input} placeholder="Availability" value={profile.availability || ''} onChange={(e) => setProfile({ ...profile, availability: e.target.value })} />
        </div>
        <button className={`${btn} mt-3`} onClick={saveProfile} disabled={loading}>Save profile</button>
      </div>
      <div className={card}>
        <h3 className="font-bold text-gray-900 dark:text-white mb-3">Recommended tutors</h3>
        {recommendations.length === 0 ? <Empty>Save your profile to get matches.</Empty> : <div className="space-y-2">{recommendations.map((t) => (
          <div key={t.id} className="p-3 bg-gray-50 dark:bg-gray-700 rounded-xl">
            <div className="flex items-center justify-between"><p className="text-sm font-semibold">{t.name}</p><Badge tone="blue">{t.match_score}% match</Badge></div>
            <p className="text-xs text-gray-500">{t.subject}</p>
            {t.reasons?.length > 0 && <p className="text-xs text-gray-400 mt-1">{t.reasons.join(' · ')}</p>}
          </div>
        ))}</div>}
      </div>
    </div>
  );

  const communityView = () => (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className={card}>
        <h3 className="font-bold text-gray-900 dark:text-white mb-3">Start a discussion</h3>
        <div className="space-y-2">
          <select className={input} value={postForm.type} onChange={(e) => setPostForm({ ...postForm, type: e.target.value })}>
            <option value="question">Question</option><option value="writing">Writing correction</option><option value="study_group">Study group</option><option value="discussion">Discussion</option>
          </select>
          <input className={input} placeholder="Title" value={postForm.title} onChange={(e) => setPostForm({ ...postForm, title: e.target.value })} />
          <input className={input} placeholder="Subject" value={postForm.subject} onChange={(e) => setPostForm({ ...postForm, subject: e.target.value })} />
          <textarea className={input} rows={4} placeholder="Write your post" value={postForm.body} onChange={(e) => setPostForm({ ...postForm, body: e.target.value })} />
        </div>
        <button className={`${btn} mt-3`} onClick={createPost} disabled={loading}>Post</button>
      </div>
      <div className={card}>
        <h3 className="font-bold text-gray-900 dark:text-white mb-3">Community feed</h3>
        {posts.length === 0 ? <Empty>No posts yet. Start the first discussion.</Empty> : <div className="space-y-2">{posts.map((p) => (
          <button key={p.id} className="w-full text-left p-3 bg-gray-50 dark:bg-gray-700 rounded-xl" onClick={() => openCommunityPost(p.id)}>
            <div className="flex items-center justify-between"><p className="text-sm font-semibold truncate">{p.title}</p><Badge tone="gray">{p.type}</Badge></div>
            <p className="text-xs text-gray-500">{p.author_name} · {p.comment_count} replies · {new Date(p.created_at).toLocaleDateString()}</p>
          </button>
        ))}</div>}
      </div>
      {openPost && (
        <div className={`${card} lg:col-span-2`}>
          <div className="flex items-center justify-between mb-2"><h3 className="font-bold text-gray-900 dark:text-white">{openPost.title}</h3><button className="text-sm text-gray-500" onClick={() => setOpenPost(null)}>Close</button></div>
          <p className="text-sm text-gray-600 dark:text-gray-300 whitespace-pre-wrap">{openPost.body}</p>
          <div className="mt-4 space-y-2">{(openPost.comments || []).map((c) => (
            <div key={c.id} className="p-3 bg-gray-50 dark:bg-gray-700 rounded-xl"><p className="text-xs text-gray-400">{c.author_name}{c.is_correction ? ' · correction' : ''}</p><p className="text-sm">{c.body}</p></div>
          ))}</div>
          <div className="flex gap-2 mt-3"><input className={input} placeholder="Add a reply" value={commentText} onChange={(e) => setCommentText(e.target.value)} /><button className={btn} onClick={() => addComment(openPost.id)} disabled={loading}>Reply</button></div>
        </div>
      )}
    </div>
  );

  const rewardsView = () => (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className={card}>
        <h3 className="font-bold text-gray-900 dark:text-white mb-3">Your rewards</h3>
        {game ? (
          <div>
            <div className="grid grid-cols-3 gap-3 mb-4">
              <div><p className="text-2xl font-extrabold">{game.points || 0}</p><p className="text-xs text-gray-500">Points</p></div>
              <div><p className="text-2xl font-extrabold">{game.streak || 0}</p><p className="text-xs text-gray-500">Streak</p></div>
              <div><p className="text-2xl font-extrabold">#{game.rank || 1}</p><p className="text-xs text-gray-500">Rank</p></div>
            </div>
            <div className="flex flex-wrap gap-2">{(game.badges || []).map((b) => <Badge key={b.code} tone="yellow">{b.name}</Badge>)}</div>
            {game.nextBadge && <p className="text-xs text-gray-500 mt-3">Next badge: {game.nextBadge.name} at {game.nextBadge.threshold} points</p>}
          </div>
        ) : <Empty>Loading rewards...</Empty>}
        <h3 className="font-bold text-gray-900 dark:text-white mt-5 mb-2">Certificates</h3>
        {certificates.length === 0 ? <Empty>No certificates yet.</Empty> : <div className="space-y-2">{certificates.map((c) => <div key={c.id} className="p-3 bg-gray-50 dark:bg-gray-700 rounded-xl text-sm"><p className="font-semibold">{c.title}</p><p className="text-xs text-gray-500">{c.level} · {new Date(c.issued_at).toLocaleDateString()}</p></div>)}</div>}
      </div>
      <div className={card}>
        <h3 className="font-bold text-gray-900 dark:text-white mb-3">Leaderboard</h3>
        <div className="space-y-1">{leaderboard.map((u, i) => (
          <div key={u.user_id} className={`flex items-center justify-between p-2 rounded-lg text-sm ${u.user_id === user.id ? 'bg-rw-blue/10' : ''}`}><span>{i + 1}. {u.name}</span><span className="font-semibold">{u.points}</span></div>
        ))}{leaderboard.length === 0 && <Empty>No rankings yet.</Empty>}</div>
      </div>
    </div>
  );

  const verificationView = () => (
    <div className={card}>
      <h3 className="font-bold text-gray-900 dark:text-white mb-2">Tutor verification</h3>
      {verification && <p className="text-sm mb-3">Status: <Badge tone={verification.status === 'approved' ? 'green' : verification.status === 'rejected' ? 'red' : 'yellow'}>{verification.status}</Badge></p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input className={input} placeholder="ID type" value={verificationForm.id_type} onChange={(e) => setVerificationForm({ ...verificationForm, id_type: e.target.value })} />
        <input className={input} placeholder="ID number" value={verificationForm.id_number} onChange={(e) => setVerificationForm({ ...verificationForm, id_number: e.target.value })} />
        <input className={input} placeholder="ID document URL" value={verificationForm.document_url} onChange={(e) => setVerificationForm({ ...verificationForm, document_url: e.target.value })} />
        <input className={input} placeholder="Diploma URL" value={verificationForm.diploma_url} onChange={(e) => setVerificationForm({ ...verificationForm, diploma_url: e.target.value })} />
        <input className={`${input} sm:col-span-2`} placeholder="Subject evidence URL" value={verificationForm.subject_evidence} onChange={(e) => setVerificationForm({ ...verificationForm, subject_evidence: e.target.value })} />
      </div>
      <button className={`${btn} mt-3`} onClick={submitVerification} disabled={loading}>Submit for review</button>
    </div>
  );

  const availabilityView = () => (
    <div className={card}>
      <h3 className="font-bold text-gray-900 dark:text-white mb-3">Instant availability</h3>
      <label className="flex items-center gap-2 text-sm mb-3"><input type="checkbox" checked={availableNow} onChange={(e) => setAvailableNow(e.target.checked)} /> Available for instant lessons</label>
      <div className="flex gap-2"><input className={input} type="number" min="15" max="480" value={availabilityMinutes} onChange={(e) => setAvailabilityMinutes(e.target.value)} /><button className={btn} onClick={setAvailability} disabled={loading}>Update</button></div>
    </div>
  );

  const adminVerificationsView = () => (
    <div className={card}>
      <h3 className="font-bold text-gray-900 dark:text-white mb-3">Tutor verification queue</h3>
      {adminVerifications.length === 0 ? <Empty>No verification requests.</Empty> : <div className="space-y-2">{adminVerifications.map((v) => (
        <div key={v.id} className="p-3 bg-gray-50 dark:bg-gray-700 rounded-xl">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-semibold">{v.tutor_name}</p><p className="text-xs text-gray-500">{v.subject} · {v.tutor_email}</p></div><Badge tone={v.status === 'approved' ? 'green' : v.status === 'rejected' ? 'red' : 'yellow'}>{v.status}</Badge></div>
          <p className="text-xs text-gray-500 mt-1">ID: {v.id_number || '—'} · Docs: {v.document_url ? 'provided' : 'missing'}</p>
          <div className="flex gap-2 mt-2"><button className={btn} onClick={() => reviewVerification(v.id, 'approved')} disabled={loading}>Approve</button><button className={btnAlt} onClick={() => reviewVerification(v.id, 'rejected')} disabled={loading}>Reject</button></div>
        </div>
      ))}</div>}
    </div>
  );

  const reviewsView = () => (
    <div className={card}>
      <h3 className="font-bold text-gray-900 dark:text-white mb-3">Review moderation</h3>
      {adminReviews.length === 0 ? <Empty>No reviews yet.</Empty> : <div className="space-y-2">{adminReviews.map((r) => (
        <div key={r.id} className="p-3 bg-gray-50 dark:bg-gray-700 rounded-xl">
          <div className="flex items-center justify-between"><p className="text-sm font-semibold">{r.student_name} → {r.tutor_name}</p><Badge tone={r.status === 'hidden' ? 'red' : r.status === 'flagged' ? 'yellow' : 'green'}>{r.status}</Badge></div>
          <p className="text-sm mt-1">{r.rating}/5 — {r.comment}</p>
          <div className="flex gap-2 mt-2"><button className={btnAlt} onClick={() => moderateReview(r.id, 'published')}>Publish</button><button className={btnAlt} onClick={() => moderateReview(r.id, 'hidden')}>Hide</button><button className={btnAlt} onClick={() => moderateReview(r.id, 'flagged')}>Flag</button></div>
        </div>
      ))}</div>}
    </div>
  );

  const childrenView = () => (
    <div className="space-y-5">
      <div className={card}>
        <h3 className="font-bold text-gray-900 dark:text-white mb-3">Link a child account</h3>
        <div className="flex flex-col sm:flex-row gap-2">
          <input className={input} placeholder="Child's learner email" value={childForm.email} onChange={(e) => setChildForm({ ...childForm, email: e.target.value })} />
          <button className={btn} onClick={linkChild} disabled={loading}>Link child</button>
        </div>
      </div>
      <div className={card}>
        <h3 className="font-bold text-gray-900 dark:text-white mb-3">My children</h3>
        {children.length === 0 ? <Empty>No linked children yet.</Empty> : <div className="space-y-2">{children.map((c) => (
          <div key={c.id} className="p-3 bg-gray-50 dark:bg-gray-700 rounded-xl">
            <p className="text-sm font-semibold">{c.name}</p>
            <p className="text-xs text-gray-500">{c.email} · {c.level || 'level not set'} · {c.points || 0} points</p>
            <div className="flex flex-wrap gap-2 mt-2">
              <button className={btnAlt} onClick={() => loadChildProgress(c.id)}>View progress</button>
              <button className={btnAlt} onClick={() => loadChildTutors(c.id)}>Contact tutor</button>
            </div>
            {String(contactChildId) === String(c.id) && (
              <div className="mt-3 p-3 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-600">
                <p className="text-xs font-semibold text-gray-600 dark:text-gray-300 mb-2">Contact a tutor for {c.name}</p>
                {childTutors.length === 0 ? <Empty>No tutors linked to this child yet.</Empty> : (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select className={input} value={contactTutorId} onChange={(e) => setContactTutorId(e.target.value)}>
                      {childTutors.map((t) => <option key={t.id} value={t.id}>{t.name} · {t.subject}</option>)}
                    </select>
                    <button className={btn} onClick={startTutorChat} disabled={loading || !contactTutorId}>Start conversation</button>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}</div>}
      </div>
    </div>
  );

  const aiView = () => (
    <div className="space-y-5">
      <div className={card}>
        <h3 className="font-bold text-gray-900 dark:text-white mb-3">AI lesson tools</h3>
        <label className={label}>Session</label>
        <select className={`${input} mb-3`} value={aiSessionId} onChange={(e) => setAiSessionId(e.target.value)}>
          <option value="">Select a session</option>
          {sessions.map((s) => <option key={s.id} value={s.id}>#{s.id} · {s.subject} · {new Date(s.session_date).toLocaleDateString()}</option>)}
        </select>
        <div className="flex flex-wrap gap-2">{['summary', 'exercises', 'vocabulary', 'feedback'].map((type) => (
          <button key={type} className={btnAlt} onClick={() => generateAi(type)} disabled={loading || !aiSessionId}>{type}</button>
        ))}</div>
        {aiResult && <pre className="mt-4 p-4 bg-gray-50 dark:bg-gray-700 rounded-xl text-sm whitespace-pre-wrap text-gray-700 dark:text-gray-200">{aiResult}</pre>}
        <div className="flex flex-wrap gap-2 mt-4">
          {sessions.filter((s) => String(s.id) === String(aiSessionId)).map((s) => (
            <button key={s.id} className={btnAlt} onClick={() => openClassroom(s.id)}>Open classroom</button>
          ))}
          <button className={btnAlt} onClick={enablePush}>Enable push notifications</button>
        </div>
        {pushState && <p className="text-xs text-rw-blue mt-2">{pushState}</p>}
      </div>
    </div>
  );

  const views = {
    progress: progressView,
    assessments: assessmentsView,
    homework: homeworkView,
    exams: examsView,
    instant: instantView,
    groups: groupsView,
    matching: matchingView,
    community: communityView,
    rewards: rewardsView,
    verification: verificationView,
    availability: availabilityView,
    verifications: adminVerificationsView,
    reviews: reviewsView,
    children: childrenView,
    ai: aiView,
  };

  const currentLabel = nav.find(([key]) => key === tab)?.[1] || 'Learning Hub';
  const navItems = nav.map(([key, label]) => ({ key, label, icon: HUB_ICONS[key] || 'dashboard' }));

  if (!nav.length) {
    return (
      <AppShell title="Learning Hub" subtitle="Learning Hub is available for tutors, parents and admins.">
        <div className={card}>
          <h3 className="font-bold text-gray-900 dark:text-white mb-2">Learning Hub isn't available for learners</h3>
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">Your lessons, tutors and messages are in your dashboard.</p>
          <Link className={btn} to="/dashboard">Go to dashboard</Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title={currentLabel}
      subtitle="Everything you need to learn, teach and grow with MENYA."
      navItems={navItems}
      activeKey={tab}
      onNavigate={setTab}
    >
      {msg && <div className="alert alert-success" role="status">{msg}</div>}
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {loading && <p className="field-help">Working...</p>}
      {(views[tab] || (() => <Empty>Coming soon.</Empty>))()}
    </AppShell>
  );
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}
