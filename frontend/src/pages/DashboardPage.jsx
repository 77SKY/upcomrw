import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import axios from 'axios';
import AppShell from '../components/layout/AppShell';

const DIFFICULTY_OPTIONS = [
  { value: 'Focus and concentration', key: 'intake.difficulty.focus' },
  { value: 'Confidence and motivation', key: 'intake.difficulty.confidence' },
  { value: 'Reading and comprehension', key: 'intake.difficulty.reading' },
  { value: 'Writing and expression', key: 'intake.difficulty.writing' },
  { value: 'Mathematics reasoning', key: 'intake.difficulty.math' },
  { value: 'Exam preparation and revision', key: 'intake.difficulty.exams' },
  { value: 'Homework and study routine', key: 'intake.difficulty.homework' },
  { value: 'Language fluency', key: 'intake.difficulty.language' },
  { value: 'Understanding lessons in class', key: 'intake.difficulty.class' },
  { value: 'Other / multiple areas', key: 'intake.difficulty.other' },
];
const PERFORMANCE_OPTIONS = [
  { value: 'Below expected level', key: 'intake.performance.below' },
  { value: 'At expected level', key: 'intake.performance.at' },
  { value: 'Above expected level', key: 'intake.performance.above' },
  { value: 'Not sure', key: 'intake.performance.unsure' },
];
const CONFIDENCE_OPTIONS = [
  { value: 'Very low', key: 'intake.confidence.veryLow' },
  { value: 'Low', key: 'intake.confidence.low' },
  { value: 'Neutral', key: 'intake.confidence.neutral' },
  { value: 'High', key: 'intake.confidence.high' },
];
const LEARNING_STYLE_OPTIONS = [
  { value: 'Visual (diagrams, examples)', key: 'intake.style.visual' },
  { value: 'Listening and explanation', key: 'intake.style.listening' },
  { value: 'Practice and repetition', key: 'intake.style.practice' },
  { value: 'Discussion and questions', key: 'intake.style.discussion' },
  { value: 'Short focused sessions', key: 'intake.style.short' },
  { value: 'Not sure', key: 'intake.style.unsure' },
];
const DAYS_OPTIONS = [
  { value: 'Weekday afternoons', key: 'intake.days.weekdayAfternoons' },
  { value: 'Weekday evenings', key: 'intake.days.weekdayEvenings' },
  { value: 'Weekend mornings', key: 'intake.days.weekendMornings' },
  { value: 'Weekend afternoons', key: 'intake.days.weekendAfternoons' },
  { value: 'Flexible', key: 'intake.days.flexible' },
];
const TIME_OPTIONS = [
  { value: 'Morning', key: 'intake.time.morning' },
  { value: 'Afternoon', key: 'intake.time.afternoon' },
  { value: 'Evening', key: 'intake.time.evening' },
  { value: 'Flexible', key: 'intake.time.flexible' },
];
const LANGUAGE_OPTIONS = [
  { value: 'English', key: 'intake.language.english' },
  { value: 'Kinyarwanda', key: 'intake.language.kinyarwanda' },
  { value: 'French', key: 'intake.language.french' },
  { value: 'English + Kinyarwanda', key: 'intake.language.englishKinyarwanda' },
  { value: 'English + French', key: 'intake.language.englishFrench' },
  { value: 'Any', key: 'intake.language.any' },
];
const TUTOR_PREFERENCE_OPTIONS = [
  { value: 'Patient and encouraging', key: 'intake.tutorPref.patient' },
  { value: 'Firm and structured', key: 'intake.tutorPref.firm' },
  { value: 'Experienced with Primary', key: 'intake.tutorPref.primary' },
  { value: 'Experienced with Secondary', key: 'intake.tutorPref.secondary' },
  { value: 'Bilingual', key: 'intake.tutorPref.bilingual' },
  { value: 'No preference', key: 'intake.tutorPref.none' },
];
const INTAKE_FIELD = 'w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rw-blue';
const INTAKE_LABEL = 'block text-sm font-semibold text-gray-800 dark:text-gray-200 mb-1.5';
const MENYA_CONTACT_EMAIL = 'menya@gmail.com';
const MENYA_CONTACT_PHONE = '079 064 7563';

export default function DashboardPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const role = user?.role || 'user';
  const isRegular = role === 'user';
  const isParent = role === 'parent';
  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const initialTab = requestedTab === 'placement' ? 'intake' : requestedTab;
  const [tab, setTab] = useState(initialTab || (isRegular ? 'mytutor' : isParent ? 'messages' : 'tutors'));
  const [reports, setReports] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [tutors, setTutors] = useState([]);
  const [learners, setLearners] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [intakes, setIntakes] = useState([]);
  const [intakeSubmitting, setIntakeSubmitting] = useState(false);
  const [intakeForm, setIntakeForm] = useState({
    level: user?.level || '',
    main_difficulty: '',
    goal: '',
    current_performance: '',
    confidence: '',
    learning_style: '',
    preferred_days: '',
    preferred_time: '',
    location: '',
    languages: '',
    tutor_preference: '',
    notes: '',
  });
  const [conversations, setConversations] = useState([]);
  const [messages, setMessages] = useState([]);
  const [activeConv, setActiveConv] = useState(null);
  const [msgText, setMsgText] = useState('');
  const [sending, setSending] = useState(false);
  const [contacts, setContacts] = useState([]);
  const [contactToStart, setContactToStart] = useState('');
  const messagesBoxRef = useRef(null);

  const openConversation = async (c) => {
    setActiveConv({ ...c, unread_count: 0 });
    setConversations(prev => prev.map(x => String(x.id) === String(c.id) ? { ...x, unread_count: 0 } : x));
    try { const {data}=await axios.get('/api/conversations/'+c.id+'/messages'); setMessages(data||[]);} catch{ setMessages([]);}
  };
  const startConversation = async (tutorId) => { try { const {data}=await axios.post('/api/conversations',{tutor_id:tutorId}); await fetchData(); openConversation(data); setTab('messages'); } catch(e){ setMsg(e.response?.data?.error||t('dash.generic.failed')); } };
  const startLearnerConversation = async (learnerUserId) => {
    try {
      const { data } = await axios.post('/api/conversations', { learner_user_id: learnerUserId });
      await fetchData();
      setActiveConv(data);
      await openConversation(data);
      setTab('messages');
    } catch (e) { setMsg(e.response?.data?.error || t('dash.generic.failed')); }
  };
  const sendMessage = async (e) => {
    e.preventDefault();
    if (!activeConv || !msgText.trim() || sending) return;
    setSending(true);
    setMsg('');
    try {
      await axios.post('/api/conversations/'+activeConv.id+'/messages', { body: msgText.trim() });
      setMsgText('');
      await openConversation(activeConv);
      await fetchData();
    } catch (e) {
      setMsg(e.response?.data?.error || t('dash.generic.failed'));
    } finally {
      setSending(false);
    }
  };
  const deleteMessage = async (messageId) => {
    if (!activeConv) return;
    if (!confirm(t('dash.messages.confirmDelete'))) return;
    try {
      await axios.delete(`/api/conversations/${activeConv.id}/messages/${messageId}`);
      setMessages(prev => prev.filter(m => String(m.id) !== String(messageId)));
      await fetchData();
    } catch (e) {
      setMsg(e.response?.data?.error || t('dash.messages.deleteFailed'));
    }
  };
  const startConversationWithContact = async (value) => {
    if (!value) return;
    const [role, id, childId] = String(value).split(':');
    const contact = contacts.find(c => c.role === role && String(c.id) === id && (!childId || String(c.child_user_id) === childId));
    if (!contact) return;
    try {
      const payload = contact.role === 'tutor'
        ? { tutor_id: contact.tutor_id || contact.id, ...(contact.child_user_id ? { child_user_id: contact.child_user_id } : {}) }
        : { learner_user_id: contact.user_id || contact.id };
      const { data } = await axios.post('/api/conversations', payload);
      setContactToStart('');
      setActiveConv(data);
      await fetchData();
      await openConversation(data);
      setTab('messages');
    } catch (e) { setMsg(e.response?.data?.error || t('dash.generic.failed')); }
  };
  const conversationTitle = (c) => {
    if (!c) return '';
    if (user?.role === 'user') return c.tutor_name || 'Tutor';
    if (user?.role === 'tutor') return c.student_name || 'Learner';
    if (user?.role === 'parent') return `${c.child_name || c.student_name || 'Learner'} \u2194 ${c.tutor_name || 'Tutor'}`;
    return `${c.student_name || 'Learner'} \u2194 ${c.tutor_name || 'Tutor'}`;
  };
  const conversationSubtitle = (c) => {
    if (!c) return '';
    if (user?.role === 'tutor') return c.student_email || '';
    if (user?.role === 'admin') return `${c.student_email || ''} \u00b7 ${c.tutor_email || ''}`;
    return c.tutor_email || '';
  };
  const [reportForm, setReportForm] = useState({ title: '', description: '' });

  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [sessionForm, setSessionForm] = useState({ tutor_id: '', learner_id: '', session_date: '', duration: '60', subject: '', notes: '' });
  const [editingSession, setEditingSession] = useState(null);
  const [showSessionForm, setShowSessionForm] = useState(false);

  const fetchData = async () => {
    try {
      const base = await Promise.all([
        axios.get('/api/reports').catch(()=>({data:[]})),
        axios.get('/api/notifications').catch(()=>({data:[]})),
        axios.get('/api/conversations').catch(()=>({data:[]})),
        axios.get('/api/chat/contacts').catch(()=>({data:[]})),
      ]);
      setReports(base[0].data||[]); setNotifications(base[1].data||[]); setConversations(base[2].data||[]); setContacts(base[3].data||[]);
      if (isRegular) {
        const [s, ta, it] = await Promise.all([
          axios.get('/api/sessions').catch(()=>({data:[]})),
          axios.get('/api/tutor-assignments').catch(()=>({data:[]})),
          axios.get('/api/intake/mine').catch(()=>({data:[]})),
        ]);
        setSessions(s.data||[]); setAssignments(ta.data||[]); setIntakes(it.data||[]);
      }
      if (!isRegular && !isParent) {
        const [t,l,ss] = await Promise.all([
          axios.get('/api/tutors').catch(()=>({data:[]})),
          axios.get('/api/learners').catch(()=>({data:[]})),
          axios.get('/api/sessions').catch(()=>({data:[]})),
        ]);
        setTutors(t.data||[]); setLearners(l.data||[]); setSessions(ss.data||[]);
      }
    } catch {}
  };

  useEffect(() => { fetchData(); }, []);

  useEffect(() => {
    const latest = intakes[0];
    if (!latest) return;
    setIntakeForm(prev => ({
      ...prev,
      level: latest.level || prev.level,
      main_difficulty: latest.main_difficulty || '',
      goal: latest.goal || '',
      current_performance: latest.current_performance || '',
      confidence: latest.confidence || '',
      learning_style: latest.learning_style || '',
      preferred_days: latest.preferred_days || '',
      preferred_time: latest.preferred_time || '',
      location: latest.location || '',
      languages: latest.languages || '',
      tutor_preference: latest.tutor_preference || '',
      notes: latest.notes || '',
    }));
  }, [intakes]);

  const activeConvId = activeConv?.id;
  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        const convRes = await axios.get('/api/conversations').catch(() => null);
        if (cancelled) return;
        if (convRes) setConversations(convRes.data || []);
        if (tab === 'messages' && activeConvId) {
          const msgRes = await axios.get('/api/conversations/' + activeConvId + '/messages').catch(() => null);
          if (!cancelled && msgRes) setMessages(msgRes.data || []);
        }
      } catch {}
    };
    tick();
    const id = setInterval(tick, 8000);
    return () => { cancelled = true; clearInterval(id); };
  }, [tab, activeConvId]);

  useEffect(() => {
    if (tab === 'messages' && messagesBoxRef.current) {
      messagesBoxRef.current.scrollTop = messagesBoxRef.current.scrollHeight;
    }
  }, [tab, messages, activeConvId]);

  const submitReport = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMsg('');
    try {
      await axios.post('/api/reports', reportForm);
      setReportForm({ title: '', description: '' });
      setMsg(t('dash.reports.submitted'));
      fetchData();
    } catch (err) {
      setMsg(err.response?.data?.error || t('dash.reports.submitFailed'));
    } finally {
      setLoading(false);
    }
  };

  const markRead = async (id) => {
    try {
      await axios.put(`/api/notifications/${id}/read`);
      fetchData();
    } catch {}
  };

  const deleteReport = async (id) => {
    if (!confirm(t('dash.reports.confirmDelete'))) return;
    try {
      await axios.delete(`/api/reports/${id}`);
      setMsg(t('dash.reports.deleted'));
      fetchData();
    } catch {
      setMsg(t('dash.reports.deleteFailed'));
    }
  };

  const deleteNotification = async (id) => {
    if (!confirm(t('dash.notif.confirmDelete'))) return;
    try {
      await axios.delete(`/api/notifications/${id}`);
      setMsg(t('dash.notif.deleted'));
      fetchData();
    } catch {
      setMsg(t('dash.notif.deleteFailed'));
    }
  };

  const submitIntake = async (event) => {
    event.preventDefault();
    if (!intakeForm.main_difficulty || !intakeForm.goal.trim() || !intakeForm.location.trim()) {
      setMsg(t('intake.validation'));
      return;
    }
    setIntakeSubmitting(true);
    setMsg('');
    try {
      const { data } = await axios.post('/api/intake', { ...intakeForm, level: intakeForm.level || user?.level });
      setIntakes(prev => [data, ...prev.filter(item => item.id !== data.id)]);
      fetchData();
    } catch (e) {
      setMsg(e.response?.data?.error || t('intake.error'));
    } finally {
      setIntakeSubmitting(false);
    }
  };

  const changePassword = async (e) => {    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirmPassword) { setMsg(t('dash.password.mismatch')); return; }
    if (pwForm.newPassword.length < 6) { setMsg(t('dash.password.tooShort')); return; }
    setLoading(true);
    setMsg('');
    try {
      await axios.put('/api/auth/password', { currentPassword: pwForm.currentPassword, newPassword: pwForm.newPassword });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setMsg(t('dash.password.changed'));
    } catch (err) {
      setMsg(err.response?.data?.error || t('dash.password.failed'));
    } finally {
      setLoading(false);
    }
  };

  const submitSession = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMsg('');
    try {
      if (editingSession) {
        await axios.put(`/api/sessions/${editingSession.id}`, sessionForm);
        setMsg(t('dash.sessions.updated'));
      } else {
        await axios.post('/api/sessions', sessionForm);
        setMsg(t('dash.sessions.created'));
      }
      resetSessionForm();
      fetchData();
    } catch (err) {
      setMsg(err.response?.data?.error || t('dash.sessions.saveFailed'));
    } finally {
      setLoading(false);
    }
  };

  const editSession = (s) => {
    setEditingSession(s);
    setSessionForm({
      tutor_id: s.tutor_id,
      learner_id: s.learner_id,
      session_date: s.session_date ? new Date(s.session_date).toISOString().slice(0, 16) : '',
      duration: s.duration || '60',
      subject: s.subject,
      notes: s.notes || '',
    });
    setShowSessionForm(true);
    setTab('sessions');
  };

  const deleteSession = async (id) => {
    if (!confirm(t('dash.sessions.confirmDelete'))) return;
    try {
      await axios.delete(`/api/sessions/${id}`);
      setMsg(t('dash.sessions.deleted'));
      fetchData();
    } catch {
      setMsg(t('dash.sessions.deleteFailed'));
    }
  };

  const toggleSessionStatus = async (s) => {
    const newStatus = s.status === 'scheduled' ? 'completed' : 'scheduled';
    try {
      await axios.put(`/api/sessions/${s.id}`, { ...s, status: newStatus });
      setMsg(`${t('dash.sessions.marked')} ${newStatus}!`);
      fetchData();
    } catch {
      setMsg(t('dash.sessions.updateFailed'));
    }
  };

  const resetSessionForm = () => {
    setSessionForm({ tutor_id: '', learner_id: '', session_date: '', duration: '60', subject: '', notes: '' });
    setEditingSession(null);
    setShowSessionForm(false);
  };

  const statusColor = (s) => ({
    pending: 'bg-yellow-100 text-yellow-700',
    in_progress: 'bg-blue-100 text-blue-700',
    resolved: 'bg-green-100 text-green-700',
  }[s] || 'bg-gray-100 text-gray-700 dark:text-gray-300');

  const learnerSections = {
    mytutor: { title: 'dash.section.myTutor.title', subtitle: 'dash.section.myTutor.subtitle' },
    intake: { title: 'dash.section.intake.title', subtitle: 'dash.section.intake.subtitle' },
    lessons: { title: 'dash.section.lessons.title', subtitle: 'dash.section.lessons.subtitle' },
    messages: { title: 'dash.section.messages.title', subtitle: 'dash.section.messages.subtitle' },
    reports: { title: 'dash.section.reports.title', subtitle: 'dash.section.reports.subtitle' },
    notifications: { title: 'dash.section.notifications.title', subtitle: 'dash.section.notifications.subtitle' },
    password: { title: 'dash.section.password.title', subtitle: 'dash.section.password.subtitle' },
  };

  const learnerNav = [
    { key: 'mytutor', label: 'dash.nav.myTutor', icon: 'M12 14a4 4 0 100-8 4 4 0 000 8zm0 2c-4.418 0-8 2.239-8 5v1h16v-1c0-2.761-3.582-5-8-5z' },
    { key: 'intake', label: 'dash.nav.intake', icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
    { key: 'lessons', label: 'dash.nav.lessons', icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z' },
    { key: 'messages', label: 'dash.nav.messages', icon: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72A7.5 7.5 0 013 12c0-4.418 4.03-8 9-8s9 3.582 9 8z' },
    { key: 'reports', label: 'dash.nav.support', icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
    { key: 'notifications', label: 'dash.nav.notifications', icon: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9' },
    { key: 'password', label: 'dash.nav.account', icon: 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z' },
  ];

  const now = Date.now();
  const upcomingLessons = sessions
    .filter(s => s.status === 'scheduled' && new Date(s.session_date).getTime() >= now)
    .sort((a, b) => new Date(a.session_date) - new Date(b.session_date));
  const pastLessons = sessions
    .filter(s => s.status !== 'scheduled' || new Date(s.session_date).getTime() < now)
    .sort((a, b) => new Date(b.session_date) - new Date(a.session_date));
  const unreadCount = notifications.filter(n => !n.is_read).length;
  const unreadMessages = conversations.reduce((sum, c) => sum + Number(c.unread_count || 0), 0);

  const staffNav = [
    { key: 'tutors', label: 'dash.tutor.tutors', path: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
    { key: 'learners', label: 'dash.tutor.learners', path: 'M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253' },
    { key: 'sessions', label: 'dash.tutor.sessions', path: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z' },
    { key: 'messages', label: 'dash.nav.messages', path: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72A7.5 7.5 0 013 12c0-4.418 4.03-8 9-8s9 3.582 9 8z' },
    { key: 'reports', label: 'dash.tutor.reports', path: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
    { key: 'notifications', label: 'dash.tutor.notifications', path: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9', badge: unreadCount || undefined },
    { key: 'password', label: 'dash.tutor.password', path: 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z' },
  ];

  const parentKeys = ['messages', 'reports', 'notifications', 'password'];
  const parentNav = staffNav.filter(item => parentKeys.includes(item.key));
  const activeNav = isRegular ? learnerNav : isParent ? parentNav : staffNav;
  const navItems = activeNav.map(item => ({
    key: item.key,
    label: t(item.label),
    path: item.path || item.icon,
    badge: item.key === 'notifications'
      ? (unreadCount || undefined)
      : item.key === 'messages'
        ? (unreadMessages || undefined)
        : undefined,
  }));
  const activeTitle = t(activeNav.find(item => item.key === tab)?.label || 'dash.tutor.tutors');
  const pageTitle = isRegular ? t(learnerSections[tab]?.title || 'dash.nav.account') : activeTitle;
  const pageSubtitle = isRegular
    ? t(learnerSections[tab]?.subtitle || '')
    : isParent ? t('dash.parent.subtitle') : t('dash.tutor.subtitle');

  const activeKeys = activeNav.map(item => item.key).join('|');
  useEffect(() => {
    const keys = activeKeys.split('|');
    if (!keys.includes(tab)) setTab(keys[0]);
  }, [role, tab, activeKeys]);

  const hasAssignedTutor = assignments.some(a => ['confirmed', 'negotiating', 'pending'].includes(a.status));
  const renderMessages = () => (
    <div className="space-y-4">
      {isRegular && !hasAssignedTutor && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-2xl border border-rw-blue/20 bg-rw-blue/5">
          <svg className="w-5 h-5 text-rw-blue shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
          <div className="flex-1">
            <p className="text-sm font-semibold text-gray-900 dark:text-white">{t('msg.locked.title')}</p>
            <p className="text-sm text-gray-600 dark:text-gray-300">{intakes.length > 0 ? t('msg.locked.leadDone') : t('msg.locked.lead')}</p>
          </div>
          {intakes.length === 0 && <button onClick={() => setTab('intake')} className="px-4 py-2.5 bg-rw-blue text-white rounded-xl text-sm font-semibold whitespace-nowrap">{t('msg.locked.cta')}</button>}
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-3 flex flex-col">
          <select value={contactToStart} onChange={e => startConversationWithContact(e.target.value)}
            disabled={!contacts.length}
            className="w-full mb-3 px-3 py-2.5 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rw-blue disabled:opacity-60 disabled:cursor-not-allowed">
            <option value="">{contacts.length ? t('dash.messages.newChat') : t('msg.locked.newChat')}</option>
            {contacts.map(c => (
              <option key={[c.role, c.id, c.child_user_id].filter(Boolean).join(':')} value={[c.role, c.id, c.child_user_id].filter(Boolean).join(':')}>
                {c.name}{c.child_name ? ` \u00b7 ${c.child_name}` : ''}{c.role === 'tutor' && c.subject ? ` \u00b7 ${c.subject}` : ''}
              </option>
            ))}
          </select>
          <div className="space-y-2 overflow-y-auto max-h-[520px]">
            {conversations.map(c => (
              <button key={c.id} onClick={() => openConversation(c)} className={`w-full text-left p-3 rounded-xl transition-colors ${activeConv?.id === c.id ? 'bg-rw-blue/10 ring-1 ring-rw-blue/30' : 'bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600'}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className={`text-sm truncate ${Number(c.unread_count) > 0 ? 'font-bold text-gray-900 dark:text-white' : 'font-semibold'}`}>{conversationTitle(c)}</div>
                  {Number(c.unread_count) > 0 && (<span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rw-blue text-white shrink-0">{c.unread_count}</span>)}
                </div>
                <div className="text-xs text-gray-500 truncate">{c.last_message || conversationSubtitle(c)}</div>
                <div className="text-xs text-gray-400 mt-0.5">{c.last_message_at ? new Date(c.last_message_at).toLocaleString() : ''}</div>
              </button>
            ))}
            {!conversations.length && <p className="text-sm text-gray-500 p-2">{isRegular && !hasAssignedTutor ? t('msg.locked.none') : t('dash.messages.noChats')}</p>}
          </div>
        </div>
        <div className="lg:col-span-2 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-4 flex flex-col min-h-[360px]">
          {activeConv && <div className="mb-3 pb-3 border-b border-gray-100 dark:border-gray-700"><div className="font-semibold text-sm text-gray-900 dark:text-white">{conversationTitle(activeConv)}</div>{conversationSubtitle(activeConv) && <div className="text-xs text-gray-400">{conversationSubtitle(activeConv)}</div>}</div>}
          <div ref={messagesBoxRef} className="flex-1 space-y-2 overflow-y-auto mb-3 max-h-[420px]">
            {messages.map(m => (
              <div key={m.id} className={`p-3 rounded-xl text-sm ${m.sender_user_id === user?.id ? 'bg-rw-blue/10 ml-8' : 'bg-gray-50 dark:bg-gray-700 mr-8'}`}>
                <div className="text-xs text-gray-400 mb-1 flex items-center justify-between gap-2">
                  <span>{m.sender_user_id === user?.id ? t('dash.messages.you') : m.sender_name}</span>
                  <span className="flex items-center gap-2">
                    {m.created_at && <span>{new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
                    {(m.sender_user_id === user?.id || user?.role === 'admin') && (
                      <button type="button" onClick={() => deleteMessage(m.id)} title={t('dash.messages.delete')}
                        aria-label={t('dash.messages.delete')}
                        className="px-1.5 py-0.5 rounded text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors">
                        {t('dash.messages.delete')}
                      </button>
                    )}
                  </span>
                </div>
                <div className="text-gray-900 dark:text-white whitespace-pre-wrap break-words">{m.body}</div>
              </div>
            ))}
            {!activeConv && <p className="text-sm text-gray-500">{contacts.length ? t('dash.messages.selectStart') : t('msg.locked.select')}</p>}
          </div>
          <form onSubmit={sendMessage} className="flex gap-2">
            <input value={msgText} onChange={e => setMsgText(e.target.value)}
              className="flex-1 px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-rw-blue"
              placeholder={activeConv ? t('dash.messages.type') : t('msg.locked.placeholder')} required={!!activeConv} disabled={!activeConv || sending} maxLength={2000} />
            <button className="px-4 py-3 bg-rw-blue text-white rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={!activeConv || sending || !msgText.trim()}>
              {sending ? t('dash.messages.sending') : t('dash.messages.send')}
            </button>
          </form>
        </div>
      </div>
    </div>
  );

  return (
    <AppShell title={pageTitle} subtitle={pageSubtitle} navItems={navItems} activeKey={tab} onNavigate={setTab}>
        {isRegular ? (
          <>
            {msg && <div className="alert alert-info" role="status">{msg}</div>}

              {isRegular && intakes.length === 0 && assignments.filter(a => ['confirmed','negotiating','pending'].includes(a.status)).length === 0 && (
                <div className="mb-6 rounded-2xl border border-rw-blue/20 bg-rw-blue/5 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-rw-blue/10 text-rw-blue flex items-center justify-center text-xl font-bold shrink-0">M</div>
                  <div className="flex-1">
                    <h3 className="font-bold text-gray-900 dark:text-white">Tell us how to match your tutor</h3>
                    <p className="text-sm text-gray-600 dark:text-gray-300">Answer a short set of professional questions about difficulties, goals, confidence, learning style and schedule. MENYA admin uses it to pick the right tutor.</p>
                  </div>
                  <button onClick={() => setTab('intake')} className="px-4 py-2.5 bg-rw-blue text-white rounded-xl text-sm font-semibold whitespace-nowrap">Start matching questions</button>
                </div>
              )}

              {tab === 'mytutor' && (() => {
                const active = assignments.find(a => ['confirmed','negotiating','pending'].includes(a.status)) || assignments[0];
                const statusStyles = {
                  confirmed: 'bg-green-50 text-green-700 border-green-200',
                  negotiating: 'bg-amber-50 text-amber-700 border-amber-200',
                  pending: 'bg-blue-50 text-blue-700 border-blue-200',
                  cancelled: 'bg-red-50 text-red-600 border-red-200',
                };
                if (!active) {
                  return (
                    <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-8 text-center">
                      <p className="text-gray-600 dark:text-gray-300 font-semibold">No tutor assigned yet.</p>
                      {intakes.length > 0 ? (
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-lg mx-auto">Your matching answers are with MENYA admin. They will assign the right tutor and contact you with the next steps. No further action is needed.</p>
                      ) : (
                        <>
                          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-lg mx-auto">A MENYA admin assigns every tutor so you always get the right match. Complete the matching questionnaire and your answers go straight to the admin.</p>
                          <button onClick={() => setTab('intake')} className="mt-4 px-4 py-2.5 bg-rw-blue text-white rounded-xl text-sm font-semibold">Go to matching questions</button>
                        </>
                      )}
                    </div>
                  );
                }
                return (
                  <div className="space-y-6 max-w-3xl">
                    <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-6 shadow-sm">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-center gap-4">
                          <div className="w-14 h-14 rounded-full bg-rw-blue/10 text-rw-blue flex items-center justify-center text-xl font-bold">{active.tutor_name?.charAt(0).toUpperCase()}</div>
                          <div>
                            <p className="text-xs uppercase tracking-wide text-rw-blue font-semibold">Your assigned tutor</p>
                            <h3 className="text-xl font-bold text-gray-900 dark:text-white">{active.tutor_name}</h3>
                            <p className="text-sm text-gray-500 dark:text-gray-400">{active.subject}{active.level ? ` · ${active.level}` : ''}</p>
                          </div>
                        </div>
                        <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full capitalize border ${statusStyles[active.status] || 'bg-gray-100 text-gray-600 border-gray-200'}`}>{active.status}</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
                        <div className="rounded-xl bg-gray-50 dark:bg-gray-700 p-4">
                          <p className="text-xs text-gray-500 dark:text-gray-400">Meeting time</p>
                          <p className="font-semibold text-gray-900 dark:text-white">{active.meeting_at ? new Date(active.meeting_at).toLocaleString() : 'To be confirmed'}</p>
                        </div>
                        <div className="rounded-xl bg-gray-50 dark:bg-gray-700 p-4">
                          <p className="text-xs text-gray-500 dark:text-gray-400">Lesson length</p>
                          <p className="font-semibold text-gray-900 dark:text-white">{active.duration || 60} minutes</p>
                        </div>
                        <div className="rounded-xl bg-gray-50 dark:bg-gray-700 p-4">
                          <p className="text-xs text-gray-500 dark:text-gray-400">Format</p>
                          <p className="font-semibold text-gray-900 dark:text-white">At your home · 1-on-1</p>
                        </div>
                      </div>

                      {active.admin_note && <p className="mt-4 text-sm text-gray-600 dark:text-gray-300 bg-rw-blue/5 border border-rw-blue/10 rounded-xl p-3">Note from MENYA: {active.admin_note}</p>}

                      <div className="mt-5 flex flex-wrap gap-3">
                        <button onClick={() => startConversation(active.tutor_id)} className="px-4 py-2.5 bg-rw-blue text-white rounded-xl text-sm font-semibold">Message your tutor</button>
                        <button onClick={() => setTab('lessons')} className="px-4 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl text-sm font-semibold">View lessons</button>
                      </div>
                    </div>

                    <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-6 shadow-sm">
                      <h4 className="font-bold text-gray-900 dark:text-white">{t('intake.submitted.contactTitle')}</h4>
                      <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{t('intake.submitted.contactText')}</p>
                      <div className="flex flex-col sm:flex-row gap-3 mt-4">
                        <a href={`mailto:${MENYA_CONTACT_EMAIL}`} className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-rw-blue text-white rounded-xl text-sm font-semibold">{MENYA_CONTACT_EMAIL}</a>
                        <a href={`tel:${MENYA_CONTACT_PHONE.replace(/\s/g, '')}`} className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl text-sm font-semibold">{MENYA_CONTACT_PHONE}</a>
                      </div>
                    </div>

                    {assignments.filter(a => a.id !== active.id).length > 0 && (
                      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-6">
                        <h4 className="font-bold text-gray-900 dark:text-white mb-3">Assignment history</h4>
                        <div className="space-y-2">
                          {assignments.filter(a => a.id !== active.id).map(a => (
                            <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 text-sm p-3 rounded-xl bg-gray-50 dark:bg-gray-700">
                              <span className="font-medium text-gray-800 dark:text-gray-200">{a.tutor_name} · {a.subject}</span>
                              <span className="text-gray-500 dark:text-gray-400 capitalize">{a.status}{a.meeting_at ? ` · ${new Date(a.meeting_at).toLocaleDateString()}` : ''}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {tab === 'intake' && (
                intakes.length > 0 ? (
                  <div className="w-full overflow-hidden rounded-3xl border border-green-200 dark:border-green-800 bg-white dark:bg-gray-800 shadow-lg">
                    <div className="bg-gradient-to-r from-green-600 via-emerald-600 to-teal-500 px-6 py-7 sm:px-10 sm:py-9 text-white">
                      <div className="flex items-start gap-4">
                        <div className="w-14 h-14 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center shrink-0">
                          <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M5 13l4 4L19 7" /></svg>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] uppercase tracking-[0.22em] text-white/75 font-semibold">{t('intake.submitted.eyebrow')}</p>
                          <h3 className="text-2xl sm:text-3xl font-extrabold mt-1">{t('intake.submitted.title')}</h3>
                          <p className="text-sm sm:text-base text-white/85 mt-2 max-w-3xl leading-relaxed">{t('intake.submitted.meta').replace('{date}', new Date(intakes[0].created_at).toLocaleString())}</p>
                        </div>
                      </div>
                    </div>
                    <div className="p-6 sm:p-8">
                      <div className="rounded-2xl border border-rw-blue/15 bg-rw-blue/5 p-5 sm:p-6">
                        <h4 className="font-bold text-gray-900 dark:text-white">{t('intake.submitted.contactTitle')}</h4>
                        <p className="text-sm text-gray-600 dark:text-gray-300 mt-1 max-w-3xl leading-relaxed">{t('intake.submitted.contactText')}</p>
                      </div>
                      <div className="mt-6 border-t border-gray-100 dark:border-gray-700 pt-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                        <p className="text-xs uppercase tracking-widest text-gray-400 font-semibold">MENYA</p>
                        <div className="flex flex-col sm:flex-row gap-3">
                          <a href={`mailto:${MENYA_CONTACT_EMAIL}`} className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-rw-blue text-white rounded-xl text-sm font-semibold break-all">
                            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 6h16v12H4z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 7l8 6 8-6" /></svg>
                            {MENYA_CONTACT_EMAIL}
                          </a>
                          <a href={`tel:${MENYA_CONTACT_PHONE.replace(/\s/g, '')}`} className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl text-sm font-semibold">
                            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 5a2 2 0 012-2h2.6a1 1 0 01.95.68l1.2 3.6a1 1 0 01-.26 1.03L8.1 9.7a14 14 0 006.2 6.2l1.39-1.39a1 1 0 011.03-.26l3.6 1.2a1 1 0 01.68.95V19a2 2 0 01-2 2A16 16 0 013 5z" /></svg>
                            {MENYA_CONTACT_PHONE}
                          </a>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="max-w-3xl space-y-6">
                    <div className="overflow-hidden rounded-2xl border border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-sm">
                      <div className="bg-gradient-to-r from-rw-blue to-rw-blue-dark px-6 py-6 text-white">
                        <div className="flex items-start gap-4">
                          <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center shrink-0">
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 14a4 4 0 100-8 4 4 0 000 8zm0 2c-4.418 0-8 2.239-8 5v1h16v-1c0-2.761-3.582-5-8-5z" /></svg>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] uppercase tracking-widest text-white/70 font-semibold">{t('intake.eyebrow')}</p>
                            <h3 className="text-xl font-bold mt-0.5">{t('intake.title')}</h3>
                            <p className="text-sm text-white/80 mt-1.5 leading-relaxed">{t('intake.lead')}</p>
                          </div>
                        </div>
                      </div>

                      <div className="p-5 sm:p-6">
                        <div className="mb-6 flex items-start gap-3 p-4 rounded-xl bg-rw-blue/5 border border-rw-blue/15">
                          <svg className="w-5 h-5 text-rw-blue shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                          <p className="text-sm text-gray-700 dark:text-gray-300">{t('intake.ready.lead')}</p>
                        </div>

                        <form onSubmit={submitIntake} className="space-y-7">
                          <section>
                            <div className="flex items-center gap-2 mb-4">
                              <span className="h-4 w-1 rounded-full bg-rw-blue" />
                              <h4 className="text-sm font-bold uppercase tracking-wide text-gray-700 dark:text-gray-200">{t('intake.section.profile')}</h4>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <label className={INTAKE_LABEL}>
                                {t('intake.level.label')} <span className="text-red-500">*</span>
                                <select required value={intakeForm.level} onChange={e => setIntakeForm({ ...intakeForm, level: e.target.value })} className={INTAKE_FIELD}>
                                  <option value="">{t('intake.level.placeholder')}</option>
                                  <option value="Primary">{t('intake.level.primary')}</option>
                                  <option value="Secondary">{t('intake.level.secondary')}</option>
                                </select>
                              </label>
                              <label className={INTAKE_LABEL}>
                                {t('intake.performance.label')}
                                <select value={intakeForm.current_performance} onChange={e => setIntakeForm({ ...intakeForm, current_performance: e.target.value })} className={INTAKE_FIELD}>
                                  <option value="">{t('intake.performance.placeholder')}</option>
                                  {PERFORMANCE_OPTIONS.map(o => <option key={o.value} value={o.value}>{t(o.key)}</option>)}
                                </select>
                              </label>
                              <label className={INTAKE_LABEL}>
                                {t('intake.confidence.label')}
                                <select value={intakeForm.confidence} onChange={e => setIntakeForm({ ...intakeForm, confidence: e.target.value })} className={INTAKE_FIELD}>
                                  <option value="">{t('intake.confidence.placeholder')}</option>
                                  {CONFIDENCE_OPTIONS.map(o => <option key={o.value} value={o.value}>{t(o.key)}</option>)}
                                </select>
                              </label>
                            </div>
                          </section>

                          <section className="pt-6 border-t border-gray-100 dark:border-gray-700">
                            <div className="flex items-center gap-2 mb-4">
                              <span className="h-4 w-1 rounded-full bg-rw-blue" />
                              <h4 className="text-sm font-bold uppercase tracking-wide text-gray-700 dark:text-gray-200">{t('intake.section.needs')}</h4>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <label className={INTAKE_LABEL}>
                                {t('intake.difficulty.label')} <span className="text-red-500">*</span>
                                <select required value={intakeForm.main_difficulty} onChange={e => setIntakeForm({ ...intakeForm, main_difficulty: e.target.value })} className={INTAKE_FIELD}>
                                  <option value="">{t('intake.difficulty.placeholder')}</option>
                                  {DIFFICULTY_OPTIONS.map(o => <option key={o.value} value={o.value}>{t(o.key)}</option>)}
                                </select>
                              </label>
                              <label className={INTAKE_LABEL}>
                                {t('intake.style.label')}
                                <select value={intakeForm.learning_style} onChange={e => setIntakeForm({ ...intakeForm, learning_style: e.target.value })} className={INTAKE_FIELD}>
                                  <option value="">{t('intake.style.placeholder')}</option>
                                  {LEARNING_STYLE_OPTIONS.map(o => <option key={o.value} value={o.value}>{t(o.key)}</option>)}
                                </select>
                              </label>
                              <label className={INTAKE_LABEL}>
                                {t('intake.tutorPref.label')}
                                <select value={intakeForm.tutor_preference} onChange={e => setIntakeForm({ ...intakeForm, tutor_preference: e.target.value })} className={INTAKE_FIELD}>
                                  <option value="">{t('intake.tutorPref.placeholder')}</option>
                                  {TUTOR_PREFERENCE_OPTIONS.map(o => <option key={o.value} value={o.value}>{t(o.key)}</option>)}
                                </select>
                              </label>
                              <label className={INTAKE_LABEL}>
                                {t('intake.language.label')}
                                <select value={intakeForm.languages} onChange={e => setIntakeForm({ ...intakeForm, languages: e.target.value })} className={INTAKE_FIELD}>
                                  <option value="">{t('intake.language.placeholder')}</option>
                                  {LANGUAGE_OPTIONS.map(o => <option key={o.value} value={o.value}>{t(o.key)}</option>)}
                                </select>
                              </label>
                            </div>
                          </section>

                          <section className="pt-6 border-t border-gray-100 dark:border-gray-700">
                            <div className="flex items-center gap-2 mb-4">
                              <span className="h-4 w-1 rounded-full bg-rw-blue" />
                              <h4 className="text-sm font-bold uppercase tracking-wide text-gray-700 dark:text-gray-200">{t('intake.section.schedule')}</h4>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <label className={INTAKE_LABEL}>
                                {t('intake.days.label')}
                                <select value={intakeForm.preferred_days} onChange={e => setIntakeForm({ ...intakeForm, preferred_days: e.target.value })} className={INTAKE_FIELD}>
                                  <option value="">{t('intake.days.placeholder')}</option>
                                  {DAYS_OPTIONS.map(o => <option key={o.value} value={o.value}>{t(o.key)}</option>)}
                                </select>
                              </label>
                              <label className={INTAKE_LABEL}>
                                {t('intake.time.label')}
                                <select value={intakeForm.preferred_time} onChange={e => setIntakeForm({ ...intakeForm, preferred_time: e.target.value })} className={INTAKE_FIELD}>
                                  <option value="">{t('intake.time.placeholder')}</option>
                                  {TIME_OPTIONS.map(o => <option key={o.value} value={o.value}>{t(o.key)}</option>)}
                                </select>
                              </label>
                              <label className={INTAKE_LABEL + ' sm:col-span-2'}>
                                {t('intake.location.label')} <span className="text-red-500">*</span>
                                <input required value={intakeForm.location} onChange={e => setIntakeForm({ ...intakeForm, location: e.target.value })} className={INTAKE_FIELD} placeholder={t('intake.location.placeholder')} />
                              </label>
                            </div>
                          </section>

                          <section className="pt-6 border-t border-gray-100 dark:border-gray-700">
                            <div className="flex items-center gap-2 mb-4">
                              <span className="h-4 w-1 rounded-full bg-rw-blue" />
                              <h4 className="text-sm font-bold uppercase tracking-wide text-gray-700 dark:text-gray-200">{t('intake.section.goals')}</h4>
                            </div>
                            <div className="space-y-4">
                              <label className={INTAKE_LABEL}>
                                {t('intake.goal.label')} <span className="text-red-500">*</span>
                                <textarea required rows={3} value={intakeForm.goal} onChange={e => setIntakeForm({ ...intakeForm, goal: e.target.value })} className={INTAKE_FIELD} placeholder={t('intake.goal.placeholder')} />
                              </label>
                              <label className={INTAKE_LABEL}>
                                {t('intake.notes.label')}
                                <textarea rows={3} value={intakeForm.notes} onChange={e => setIntakeForm({ ...intakeForm, notes: e.target.value })} className={INTAKE_FIELD} placeholder={t('intake.notes.placeholder')} />
                              </label>
                            </div>
                          </section>

                          <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-6 border-t border-gray-100 dark:border-gray-700">
                            <button type="submit" disabled={intakeSubmitting} className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-rw-blue to-rw-blue-dark text-white rounded-xl text-sm font-semibold shadow-sm hover:opacity-95 disabled:opacity-50">
                              {intakeSubmitting ? t('intake.submitting') : t('intake.submit')}
                              {!intakeSubmitting && <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" /></svg>}
                            </button>
                            <p className="text-xs text-gray-500 dark:text-gray-400">{t('intake.footnote')}</p>
                          </div>
                        </form>
                      </div>
                    </div>
                  </div>
                )
              )}

              {tab === 'lessons' && (() => {
                const lessonCard = (s) => (
                  <div key={s.id} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="w-12 h-12 rounded-full bg-rw-blue/10 flex items-center justify-center text-rw-blue font-bold text-lg shrink-0">{s.tutor_name?.charAt(0).toUpperCase()}</div>
                      <div className="min-w-0">
                        <p className="font-bold text-gray-900 dark:text-white truncate">{s.tutor_name}</p>
                        <p className="text-sm text-gray-500 dark:text-gray-400 truncate">{s.subject} · {s.session_type === 'trial' ? t('dash.lessons.trial') : t('dash.lessons.lesson')}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 sm:gap-6">
                      <div className="text-sm text-gray-500 dark:text-gray-400">
                        <div className="font-semibold text-gray-900 dark:text-white">{new Date(s.session_date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</div>
                        <div>{new Date(s.session_date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {s.duration} min</div>
                      </div>
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full capitalize border ${s.status === 'completed' ? 'bg-green-50 text-green-700 border-green-200' : s.status === 'cancelled' ? 'bg-red-50 text-red-600 border-red-200' : 'bg-rw-blue/10 text-rw-blue border-rw-blue/20'}`}>{s.status}</span>
                      <button onClick={() => startConversation(s.tutor_id)} className="px-3 py-2 bg-rw-blue/10 text-rw-blue rounded-lg text-sm font-medium hover:bg-rw-blue/20 whitespace-nowrap">{t('dash.lessons.message')}</button>
                    </div>
                  </div>
                );
                return (
                  <div className="space-y-8">
                    <section>
                      <h2 className="text-base font-bold text-gray-900 dark:text-white mb-3">{t('dash.lessons.upcoming')}</h2>
                      {upcomingLessons.length ? <div className="space-y-3">{upcomingLessons.map(lessonCard)}</div> : (
                        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-8 text-center">
                          <p className="text-gray-500 dark:text-gray-400">{t('dash.lessons.noUpcoming')}</p>
                          <button onClick={() => setTab('mytutor')} className="mt-3 px-4 py-2 bg-rw-blue text-white rounded-xl text-sm font-semibold">My tutor</button>
                        </div>
                      )}
                    </section>
                    {pastLessons.length > 0 && (
                      <section>
                        <h2 className="text-base font-bold text-gray-900 dark:text-white mb-3">{t('dash.lessons.past')}</h2>
                        <div className="space-y-3">{pastLessons.map(lessonCard)}</div>
                      </section>
                    )}
                  </div>
                );
              })()}
              {tab === 'reports' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm">
                  <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">{t('dash.reports.submitTitle')}</h3>
                  <form onSubmit={submitReport} className="space-y-4">
                    <input type="text" required value={reportForm.title} onChange={e => setReportForm({ ...reportForm, title: e.target.value })}
                      placeholder={t('dash.reports.titlePlaceholder')} className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-rw-blue focus:border-transparent" />
                    <textarea required rows={4} value={reportForm.description} onChange={e => setReportForm({ ...reportForm, description: e.target.value })}
                      placeholder={t('dash.reports.descPlaceholder')} className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-rw-blue focus:border-transparent resize-none" />
                    <button type="submit" disabled={loading}
                      className="w-full py-3 bg-gradient-to-r from-rw-blue to-rw-blue-dark text-white font-semibold rounded-xl shadow-lg shadow-rw-blue/25 hover:from-rw-blue-dark hover:to-rw-blue transition-all disabled:opacity-50">
                      {loading ? t('dash.reports.submitting') : t('dash.reports.submit')}
                    </button>
                  </form>
                </div>
                <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm">
                  <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">{t('dash.reports.yourReports')}</h3>
                  <div className="space-y-3 max-h-[400px] overflow-y-auto">
                    {reports.length === 0 ? (
                      <p className="text-gray-400 dark:text-gray-500 text-center py-8">{t('dash.reports.none')}</p>
                    ) : reports.map(r => (
                      <div key={r.id} className="p-4 bg-gray-50 dark:bg-gray-700 rounded-xl border border-gray-100 dark:border-gray-700">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-semibold text-gray-900 dark:text-white text-sm">{r.title}</h4>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <span className={`text-xs font-medium px-2 py-0.5 rounded-full capitalize ${statusColor(r.status)}`}>
                              {r.status.replace('_', ' ')}
                            </span>
                            <button onClick={() => deleteReport(r.id)}
                              className="text-xs px-2 py-0.5 rounded-full bg-red-50 text-red-500 hover:bg-red-100 font-medium">
                              {t('dash.notif.delete')}
                            </button>
                          </div>
                        </div>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{r.description}</p>
                        {r.replies && r.replies.length > 0 && (
                          <div className="mt-3 pl-3 border-l-2 border-rw-blue/30 space-y-2">
                            {r.replies.map(rep => (
                              <div key={rep.id}>
                                <p className="text-xs font-semibold text-rw-blue">{t('dash.reports.admin')} {rep.admin_name}</p>
                                <p className="text-sm text-gray-600">{rep.reply}</p>
                              </div>
                            ))}
                          </div>
                        )}
                        <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">{new Date(r.created_at).toLocaleDateString()}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
            {tab === 'notifications' && (
              <div className="max-w-2xl">
                <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm">
                  <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">{t('dash.notif.title')}</h3>
                  <div className="space-y-3 max-h-[600px] overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="text-gray-400 dark:text-gray-500 text-center py-8">{t('dash.notif.none')}</p>
                    ) : notifications.map(n => (
                      <div key={n.id} className={`p-4 rounded-xl border ${n.is_read ? 'bg-gray-50 dark:bg-gray-700 border-gray-100 dark:border-gray-700' : 'bg-rw-blue/5 border-rw-blue/10'}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="font-semibold text-gray-900 dark:text-white text-sm">{n.title}</h4>
                            <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{t('dash.notif.from')} <span className="font-medium text-gray-600">{n.user_name}</span></p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {!n.is_read && (
                              <button onClick={() => markRead(n.id)} className="text-xs text-rw-blue hover:text-rw-blue-dark font-medium whitespace-nowrap">
                                {t('dash.notif.markRead')}
                              </button>
                            )}
                            <button onClick={() => deleteNotification(n.id)}
                              className="text-xs px-2 py-0.5 rounded bg-red-50 text-red-500 hover:bg-red-100 font-medium whitespace-nowrap">
                              {t('dash.notif.delete')}
                            </button>
                          </div>
                        </div>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{n.message}</p>
                        {n.replies && n.replies.length > 0 && (
                          <div className="mt-3 pl-3 border-l-2 border-rw-green/30 space-y-2">
                            {n.replies.map(rep => (
                              <div key={rep.id}>
                                <p className="text-xs font-semibold text-rw-green">{t('dash.reports.admin')} {rep.admin_name}</p>
                                <p className="text-sm text-gray-600">{rep.reply}</p>
                              </div>
                            ))}
                          </div>
                        )}
                        <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">{new Date(n.created_at).toLocaleDateString()}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
            {tab === 'messages' && renderMessages()}
            {tab === 'password' && (
              <div className="max-w-md">
                <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 sm:p-8 border border-gray-100 dark:border-gray-700 shadow-sm">
                  <div className="flex items-center gap-3 mb-6">
                    <div className="w-10 h-10 rounded-xl bg-rw-yellow/10 flex items-center justify-center">
                      <svg className="w-5 h-5 text-rw-yellow-dark" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-gray-900 dark:text-white">{t('dash.password.change')}</h3>
                      <p className="text-sm text-gray-500 dark:text-gray-400">{t('dash.password.info')}</p>
                    </div>
                  </div>
                  <form onSubmit={changePassword} className="space-y-4">
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1.5">{t('dash.password.current')}</label>
                      <input type="password" required value={pwForm.currentPassword} onChange={e => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                        className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-rw-blue focus:border-transparent"
                        placeholder={t('dash.password.currentPlaceholder')} />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1.5">{t('dash.password.new')}</label>
                      <input type="password" required minLength={6} value={pwForm.newPassword} onChange={e => setPwForm({ ...pwForm, newPassword: e.target.value })}
                        className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-rw-blue focus:border-transparent"
                        placeholder={t('dash.password.newPlaceholder')} />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1.5">{t('dash.password.confirm')}</label>
                      <input type="password" required minLength={6} value={pwForm.confirmPassword} onChange={e => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                        className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-rw-blue focus:border-transparent"
                        placeholder={t('dash.password.confirmPlaceholder')} />
                    </div>
                    <button type="submit" disabled={loading}
                      className="w-full py-3 bg-gradient-to-r from-rw-yellow to-rw-yellow-dark text-gray-900 dark:text-white font-semibold rounded-xl shadow-lg shadow-rw-yellow/25 hover:from-rw-yellow-dark hover:to-rw-yellow transition-all disabled:opacity-50 disabled:cursor-not-allowed">
                      {loading ? t('dash.password.updating') : t('dash.password.update')}
                    </button>
                  </form>
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            {msg && <div className="alert alert-info" role="status">{msg}</div>}

              {tab === 'tutors' && (
                <div>
                  <div className="flex items-center justify-between mb-6"><h3 className="text-lg font-bold text-gray-900 dark:text-white">{t('dash.staff.tutors')} ({tutors.length})</h3></div>
                  {tutors.length === 0 ? (
                    <div className="bg-white dark:bg-gray-800 rounded-2xl p-12 border border-gray-100 dark:border-gray-700 text-center"><p className="text-gray-400 dark:text-gray-500">{t('dash.tutors.noTutors')}</p></div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                      {tutors.map(tutor => (
                        <div key={tutor.id} className="bg-white dark:bg-gray-800 rounded-2xl p-5 sm:p-6 border border-gray-100 dark:border-gray-700 shadow-sm hover:shadow-md transition-shadow">
                          <div className="flex items-center gap-3 mb-4">
                            <div className="w-12 h-12 rounded-full bg-rw-green/10 flex items-center justify-center text-rw-green font-bold text-lg">{tutor.name?.charAt(0).toUpperCase()}</div>
                            <div><h4 className="font-bold text-gray-900 dark:text-white">{tutor.name}</h4><span className="text-xs text-rw-blue font-medium">{tutor.subject}</span></div>
                          </div>
                          <div className="space-y-2 text-sm text-gray-500 dark:text-gray-400">
                            <div className="flex items-center gap-2"><svg className="w-4 h-4 text-gray-400 dark:text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg><span>{tutor.email}</span></div>
                            {tutor.phone && <div className="flex items-center gap-2"><svg className="w-4 h-4 text-gray-400 dark:text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"/></svg><span>{tutor.phone}</span></div>}
                            <div className="flex items-center gap-2"><svg className="w-4 h-4 text-gray-400 dark:text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg><span>{tutor.experience} {t('dash.tutors.yearExp')}</span></div>
                          </div>
                          {tutor.bio && <p className="mt-3 text-sm text-gray-600 bg-gray-50 dark:bg-gray-700 rounded-lg p-3">{tutor.bio}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {tab === 'learners' && (
                <div>
                  <div className="flex items-center justify-between mb-6"><h3 className="text-lg font-bold text-gray-900 dark:text-white">{t('dash.learners.title')} ({learners.length})</h3></div>
                  {learners.length === 0 ? (
                    <div className="bg-white dark:bg-gray-800 rounded-2xl p-12 border border-gray-100 dark:border-gray-700 text-center"><p className="text-gray-400 dark:text-gray-500">{t('dash.learners.none')}</p></div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                      {learners.map(l => (
                        <div key={l.id} className="bg-white dark:bg-gray-800 rounded-2xl p-5 sm:p-6 border border-gray-100 dark:border-gray-700 shadow-sm hover:shadow-md transition-shadow">
                          <div className="flex items-center gap-3 mb-4">
                            <div className="w-12 h-12 rounded-full bg-rw-blue/10 flex items-center justify-center text-rw-blue font-bold text-lg">{l.name?.charAt(0).toUpperCase()}</div>
                            <div><h4 className="font-bold text-gray-900 dark:text-white">{l.name}</h4>{l.grade && <span className="text-xs text-gray-500 dark:text-gray-400 font-medium">{l.grade}</span>}</div>
                          </div>
                          <div className="space-y-2 text-sm text-gray-500 dark:text-gray-400">
                            <div className="flex items-center gap-2"><svg className="w-4 h-4 text-gray-400 dark:text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg><span>{l.email}</span></div>
                            {l.phone && <div className="flex items-center gap-2"><svg className="w-4 h-4 text-gray-400 dark:text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"/></svg><span>{l.phone}</span></div>}
                            {l.subject_interest && <div className="flex items-center gap-2"><svg className="w-4 h-4 text-gray-400 dark:text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/></svg><span>{t('dash.learners.interested')} {l.subject_interest}</span></div>}
                          </div>
                          {user?.role === 'tutor' && l.user_id && (
                            <button onClick={() => startLearnerConversation(l.user_id)} className="mt-4 w-full px-3 py-2 bg-rw-blue/10 text-rw-blue rounded-lg text-sm font-medium hover:bg-rw-blue/20 transition-colors">{t('dash.tutors.message')}</button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {tab === 'sessions' && (
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white">{t('dash.sessions.title')} ({sessions.length})</h3>
                    <button onClick={() => { resetSessionForm(); setShowSessionForm(true); }}
                      className="px-4 py-2 bg-gradient-to-r from-rw-green to-rw-green-dark text-white text-sm font-semibold rounded-xl hover:from-rw-green-dark hover:to-rw-green transition-all flex items-center gap-2">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/></svg>
                      Add Session
                    </button>
                  </div>
                  {showSessionForm && (
                    <div className="bg-white dark:bg-gray-800 rounded-2xl p-5 sm:p-6 border border-gray-100 dark:border-gray-700 shadow-sm mb-6">
                      <div className="flex items-center justify-between mb-4">
                        <h4 className="font-bold text-gray-900 dark:text-white">{editingSession ? t('dash.sessions.edit') : t('dash.sessions.addNew')}</h4>
                        <button onClick={resetSessionForm} className="text-gray-400 dark:text-gray-500 hover:text-gray-600 text-xl">&times;</button>
                      </div>
                      <form onSubmit={submitSession} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <select required value={sessionForm.tutor_id} onChange={e => setSessionForm({ ...sessionForm, tutor_id: e.target.value })}
                          className="px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-rw-blue">
                          <option value="">{t('dash.sessions.selectTutor')}</option>
                          {tutors.filter(t => t.status === 'active').map(t => (<option key={t.id} value={t.id}>{t.name} ({t.subject})</option>))}
                        </select>
                        <select required value={sessionForm.learner_id} onChange={e => setSessionForm({ ...sessionForm, learner_id: e.target.value })}
                          className="px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-rw-blue">
                          <option value="">{t('dash.sessions.selectLearner')}</option>
                          {learners.filter(l => l.status === 'active').map(l => (<option key={l.id} value={l.id}>{l.name}{l.grade ? ` (${l.grade})` : ''}</option>))}
                        </select>
                        <input type="datetime-local" required value={sessionForm.session_date} onChange={e => setSessionForm({ ...sessionForm, session_date: e.target.value })}
                          className="px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-rw-blue" />
                        <input type="number" min={15} max={480} value={sessionForm.duration} onChange={e => setSessionForm({ ...sessionForm, duration: e.target.value })}
                          className="px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-rw-blue" placeholder={t('dash.sessions.duration')} />
                        <input type="text" required value={sessionForm.subject} onChange={e => setSessionForm({ ...sessionForm, subject: e.target.value })}
                          className="px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-rw-blue" placeholder={t('dash.sessions.subject')} />
                        <input type="text" value={sessionForm.notes} onChange={e => setSessionForm({ ...sessionForm, notes: e.target.value })}
                          className="px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-rw-blue" placeholder={t('dash.sessions.notes')} />
                        <div className="sm:col-span-2 flex gap-3">
                          <button type="submit" disabled={loading}
                            className="px-6 py-3 bg-gradient-to-r from-rw-blue to-rw-blue-dark text-white text-sm font-semibold rounded-xl hover:from-rw-blue-dark hover:to-rw-blue transition-all disabled:opacity-50">
                            {loading ? t('dash.sessions.saving') : editingSession ? t('dash.sessions.update') : t('dash.sessions.add')}
                          </button>
                          <button type="button" onClick={resetSessionForm} className="px-6 py-3 bg-gray-100 text-gray-600 text-sm font-semibold rounded-xl hover:bg-gray-200 transition-all">{t('dash.sessions.cancel')}</button>
                        </div>
                      </form>
                    </div>
                  )}
                  {sessions.length === 0 ? (
                    <div className="bg-white dark:bg-gray-800 rounded-2xl p-12 border border-gray-100 dark:border-gray-700 text-center"><p className="text-gray-400 dark:text-gray-500">{t('dash.sessions.none')}</p></div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                      {sessions.map(s => {
                        const statusColors = { scheduled: 'bg-rw-blue/10 text-rw-blue border-rw-blue/20', completed: 'bg-rw-green/10 text-rw-green-dark border-rw-green/20', cancelled: 'bg-red-50 text-red-600 border-red-200' };
                        return (
                          <div key={s.id} className="bg-white dark:bg-gray-800 rounded-2xl p-5 sm:p-6 border border-gray-100 dark:border-gray-700 shadow-sm hover:shadow-md transition-shadow">
                            <div className="flex items-center gap-3 mb-3">
                              <div className="w-10 h-10 rounded-full bg-rw-green/10 flex items-center justify-center text-rw-green font-bold text-sm">{s.tutor_name?.charAt(0).toUpperCase()}</div>
                              <div className="flex-1 min-w-0">
                                <h4 className="font-bold text-gray-900 dark:text-white text-sm truncate">{s.subject}</h4>
                                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full capitalize border inline-block mt-0.5 ${statusColors[s.status] || ''}`}>{s.status}</span>
                              </div>
                            </div>
                            <div className="space-y-2 text-sm text-gray-500 dark:text-gray-400">
                              <div className="flex items-center gap-2"><svg className="w-4 h-4 text-gray-400 dark:text-gray-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg><span className="truncate">{t('dash.sessions.tutorLabel')} {s.tutor_name}</span></div>
                              <div className="flex items-center gap-2"><svg className="w-4 h-4 text-gray-400 dark:text-gray-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/></svg><span className="truncate">{t('dash.sessions.learnerLabel')} {s.learner_name}</span></div>
                              <div className="flex items-center gap-2"><svg className="w-4 h-4 text-gray-400 dark:text-gray-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg><span>{new Date(s.session_date).toLocaleDateString()} {new Date(s.session_date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></div>
                              {s.duration && <div className="flex items-center gap-2"><svg className="w-4 h-4 text-gray-400 dark:text-gray-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg><span>{s.duration} min</span></div>}
                            </div>
                            {s.notes && <p className="mt-3 text-sm text-gray-600 bg-gray-50 dark:bg-gray-700 rounded-lg p-3">{s.notes}</p>}
                            <div className="mt-3 flex items-center gap-2 pt-3 border-t border-gray-100 dark:border-gray-700">
                              {s.status === 'scheduled' && <button onClick={() => toggleSessionStatus(s)} className="px-2.5 py-1 bg-green-50 text-green-600 rounded-lg text-xs font-medium hover:bg-green-100 transition-all">{t('dash.sessions.complete')}</button>}
                              {s.status !== 'scheduled' && <button onClick={() => toggleSessionStatus(s)} className="px-2.5 py-1 bg-rw-blue/10 text-rw-blue rounded-lg text-xs font-medium hover:bg-rw-blue/20 transition-all">{t('dash.sessions.reopen')}</button>}
                              <button onClick={() => editSession(s)} className="px-2.5 py-1 bg-rw-blue/10 text-rw-blue rounded-lg text-xs font-medium hover:bg-rw-blue/20 transition-all">{t('dash.sessions.editBtn')}</button>
                              <button onClick={() => deleteSession(s.id)} className="px-2.5 py-1 bg-red-50 text-red-500 rounded-lg text-xs font-medium hover:bg-red-100 transition-all">{t('dash.notif.delete')}</button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
              {tab === 'messages' && renderMessages()}
              {tab === 'reports' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm">
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">{t('dash.reports.submitTitle')}</h3>
                    <form onSubmit={submitReport} className="space-y-4">
                      <input type="text" required value={reportForm.title} onChange={e => setReportForm({ ...reportForm, title: e.target.value })}
                        placeholder={t('dash.reports.titlePlaceholder')} className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-rw-blue focus:border-transparent" />
                      <textarea required rows={4} value={reportForm.description} onChange={e => setReportForm({ ...reportForm, description: e.target.value })}
                        placeholder={t('dash.reports.descPlaceholder')} className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-rw-blue focus:border-transparent resize-none" />
                      <button type="submit" disabled={loading}
                        className="w-full py-3 bg-gradient-to-r from-rw-blue to-rw-blue-dark text-white font-semibold rounded-xl shadow-lg shadow-rw-blue/25 hover:from-rw-blue-dark hover:to-rw-blue transition-all disabled:opacity-50">
                        {loading ? t('dash.reports.submitting') : t('dash.reports.submit')}
                      </button>
                    </form>
                  </div>
                  <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm">
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">{t('dash.reports.yourReports')}</h3>
                    <div className="space-y-3 max-h-[400px] overflow-y-auto">
                      {reports.length === 0 ? (<p className="text-gray-400 dark:text-gray-500 text-center py-8">{t('dash.reports.none')}</p>
                      ) : reports.map(r => (
                        <div key={r.id} className="p-4 bg-gray-50 dark:bg-gray-700 rounded-xl border border-gray-100 dark:border-gray-700">
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="font-semibold text-gray-900 dark:text-white text-sm">{r.title}</h4>
                            <div className="flex items-center gap-1.5 flex-shrink-0">
                              <span className={`text-xs font-medium px-2 py-0.5 rounded-full capitalize ${statusColor(r.status)}`}>{r.status.replace('_', ' ')}</span>
                              <button onClick={() => deleteReport(r.id)} className="text-xs px-2 py-0.5 rounded-full bg-red-50 text-red-500 hover:bg-red-100 font-medium">{t('dash.notif.delete')}</button>
                            </div>
                          </div>
                          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{r.description}</p>
                          {r.replies && r.replies.length > 0 && (
                            <div className="mt-3 pl-3 border-l-2 border-rw-blue/30 space-y-2">
                              {r.replies.map(rep => (<div key={rep.id}><p className="text-xs font-semibold text-rw-blue">{t('dash.reports.admin')} {rep.admin_name}</p><p className="text-sm text-gray-600">{rep.reply}</p></div>))}
                            </div>
                          )}
                          <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">{new Date(r.created_at).toLocaleDateString()}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              {tab === 'notifications' && (
                <div className="max-w-2xl">
                  <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm">
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">{t('dash.notif.title')}</h3>
                    <div className="space-y-3 max-h-[600px] overflow-y-auto">
                      {notifications.length === 0 ? (<p className="text-gray-400 dark:text-gray-500 text-center py-8">{t('dash.notif.none')}</p>
                      ) : notifications.map(n => (
                        <div key={n.id} className={`p-4 rounded-xl border ${n.is_read ? 'bg-gray-50 dark:bg-gray-700 border-gray-100 dark:border-gray-700' : 'bg-rw-blue/5 border-rw-blue/10'}`}>
                          <div className="flex items-start justify-between gap-2">
                            <div><h4 className="font-semibold text-gray-900 dark:text-white text-sm">{n.title}</h4><p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{t('dash.notif.from')} <span className="font-medium text-gray-600">{n.user_name}</span></p></div>
                            <div className="flex items-center gap-1.5">
                              {!n.is_read && <button onClick={() => markRead(n.id)} className="text-xs text-rw-blue hover:text-rw-blue-dark font-medium whitespace-nowrap">{t('dash.notif.markRead')}</button>}
                              <button onClick={() => deleteNotification(n.id)} className="text-xs px-2 py-0.5 rounded bg-red-50 text-red-500 hover:bg-red-100 font-medium whitespace-nowrap">{t('dash.notif.delete')}</button>
                            </div>
                          </div>
                          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{n.message}</p>
                          {n.replies && n.replies.length > 0 && (
                            <div className="mt-3 pl-3 border-l-2 border-rw-green/30 space-y-2">
                              {n.replies.map(rep => (<div key={rep.id}><p className="text-xs font-semibold text-rw-green">{t('dash.reports.admin')} {rep.admin_name}</p><p className="text-sm text-gray-600">{rep.reply}</p></div>))}
                            </div>
                          )}
                          <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">{new Date(n.created_at).toLocaleDateString()}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              {tab === 'password' && (
                <div className="max-w-md">
                  <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 sm:p-8 border border-gray-100 dark:border-gray-700 shadow-sm">
                    <div className="flex items-center gap-3 mb-6">
                      <div className="w-10 h-10 rounded-xl bg-rw-yellow/10 flex items-center justify-center">
                        <svg className="w-5 h-5 text-rw-yellow-dark" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
                      </div>
                      <div><h3 className="text-lg font-bold text-gray-900 dark:text-white">{t('dash.password.change')}</h3><p className="text-sm text-gray-500 dark:text-gray-400">{t('dash.password.info')}</p></div>
                    </div>
                    <form onSubmit={changePassword} className="space-y-4">
                      <div><label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1.5">{t('dash.password.current')}</label><input type="password" required value={pwForm.currentPassword} onChange={e => setPwForm({ ...pwForm, currentPassword: e.target.value })} className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-rw-blue focus:border-transparent" placeholder={t('dash.password.currentPlaceholder')} /></div>
                      <div><label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1.5">{t('dash.password.new')}</label><input type="password" required minLength={6} value={pwForm.newPassword} onChange={e => setPwForm({ ...pwForm, newPassword: e.target.value })} className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-rw-blue focus:border-transparent" placeholder={t('dash.password.newPlaceholder')} /></div>
                      <div><label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1.5">{t('dash.password.confirm')}</label><input type="password" required minLength={6} value={pwForm.confirmPassword} onChange={e => setPwForm({ ...pwForm, confirmPassword: e.target.value })} className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-rw-blue focus:border-transparent" placeholder={t('dash.password.confirmPlaceholder')} /></div>
                      <button type="submit" disabled={loading} className="w-full py-3 bg-gradient-to-r from-rw-yellow to-rw-yellow-dark text-gray-900 dark:text-white font-semibold rounded-xl shadow-lg shadow-rw-yellow/25 hover:from-rw-yellow-dark hover:to-rw-yellow transition-all disabled:opacity-50 disabled:cursor-not-allowed">{loading ? t('dash.password.updating') : t('dash.password.update')}</button>
                    </form>
                  </div>
                </div>
              )}
          </>
        )}
    </AppShell>
  );
}
