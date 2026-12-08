import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import axios from 'axios';
import AppShell from '../components/layout/AppShell';

export default function DashboardPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const role = user?.role || 'user';
  const isRegular = role === 'user';
  const isParent = role === 'parent';
  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const [tab, setTab] = useState(requestedTab || (isRegular ? 'lessons' : isParent ? 'messages' : 'overview'));
  const [reports, setReports] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [tutors, setTutors] = useState([]);
  const [learners, setLearners] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [marketTutors, setMarketTutors] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [messages, setMessages] = useState([]);
  const [activeConv, setActiveConv] = useState(null);
  const [msgText, setMsgText] = useState('');
  const [sending, setSending] = useState(false);
  const [contacts, setContacts] = useState([]);
  const [contactToStart, setContactToStart] = useState('');
  const [resending, setResending] = useState(false);
  const [resendMsg, setResendMsg] = useState('');
  const messagesBoxRef = useRef(null);

  const bookTrial = async (tutorId) => { try { await axios.post('/api/bookings/trial', { tutor_id: tutorId, session_date: new Date(Date.now()+86400000).toISOString(), duration:25, subject:'Trial' }); setMsg(t('dash.trialBooked')); fetchData(); } catch(e){ setMsg(e.response?.data?.error||t('dash.trialBookFailed')); } };
  const subscribeTutor = async (tutorId) => { try { await axios.post('/api/subscriptions', { tutor_id: tutorId, lessons_per_cycle:4, lesson_duration:50, plan_name:'Monthly' }); setMsg(t('dash.subCreated')); fetchData(); } catch(e){ setMsg(e.response?.data?.error||t('dash.subFailed')); } };
  const toggleFavorite = async (tutorId) => { try { const isFav=favorites.some(f=>String(f.id)===String(tutorId)); if(isFav) await axios.delete('/api/favorites/'+tutorId); else await axios.post('/api/favorites/'+tutorId); fetchData(); } catch(e){ setMsg(e.response?.data?.error||t('dash.generic.failed')); } };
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
        const [m,f,s,ss] = await Promise.all([
          axios.get('/api/public/tutors').catch(()=>({data:[]})),
          axios.get('/api/favorites').catch(()=>({data:[]})),
          axios.get('/api/subscriptions').catch(()=>({data:[]})),
          axios.get('/api/sessions').catch(()=>({data:[]})),
        ]);
        setMarketTutors(m.data||[]); setFavorites(f.data||[]); setSubscriptions(s.data||[]); setSessions(ss.data||[]);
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

  const resendVerification = async () => {
    setResending(true);
    setResendMsg('');
    try {
      const { data } = await axios.post('/api/auth/resend-verification');
      if (data.alreadyVerified) setResendMsg(t('dash.verify.already'));
      else if (data.devVerifyUrl) setResendMsg('Dev mode: ' + data.devVerifyUrl);
      else if (data.sent === false) setResendMsg(t('dash.verify.failed'));
      else setResendMsg(t('dash.verify.sent'));
    } catch (e) {
      setResendMsg(e.response?.data?.error || t('dash.verify.failed'));
    } finally {
      setResending(false);
    }
  };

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

  const changePassword = async (e) => {
    e.preventDefault();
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
    lessons: { title: 'dash.section.lessons.title', subtitle: 'dash.section.lessons.subtitle' },
    messages: { title: 'dash.section.messages.title', subtitle: 'dash.section.messages.subtitle' },
    tutors: { title: 'dash.section.tutors.title', subtitle: 'dash.section.tutors.subtitle' },
    favorites: { title: 'dash.section.favorites.title', subtitle: 'dash.section.favorites.subtitle' },
    subscriptions: { title: 'dash.section.subscriptions.title', subtitle: 'dash.section.subscriptions.subtitle' },
    reports: { title: 'dash.section.reports.title', subtitle: 'dash.section.reports.subtitle' },
    notifications: { title: 'dash.section.notifications.title', subtitle: 'dash.section.notifications.subtitle' },
    password: { title: 'dash.section.password.title', subtitle: 'dash.section.password.subtitle' },
  };

  const learnerNav = [
    { key: 'lessons', label: 'dash.nav.lessons', icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z' },
    { key: 'messages', label: 'dash.nav.messages', icon: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72A7.5 7.5 0 013 12c0-4.418 4.03-8 9-8s9 3.582 9 8z' },
    { key: 'favorites', label: 'dash.nav.savedTutors', icon: 'M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z' },
    { key: 'subscriptions', label: 'dash.nav.subscription', icon: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z' },
    { key: 'tutors', label: 'dash.nav.findTutor', icon: 'M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z' },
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
    { key: 'overview', label: 'dash.tutor.overview', path: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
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
  const activeTitle = t(activeNav.find(item => item.key === tab)?.label || 'dash.tutor.overview');
  const pageTitle = isRegular ? t(learnerSections[tab]?.title || 'dash.nav.account') : activeTitle;
  const pageSubtitle = isRegular
    ? t(learnerSections[tab]?.subtitle || '')
    : isParent ? t('dash.parent.subtitle') : t('dash.tutor.subtitle');

  const activeKeys = activeNav.map(item => item.key).join('|');
  useEffect(() => {
    const keys = activeKeys.split('|');
    if (!keys.includes(tab)) setTab(keys[0]);
  }, [role, tab, activeKeys]);

  const renderMessages = () => (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-3 flex flex-col">
        <select value={contactToStart} onChange={e => startConversationWithContact(e.target.value)}
          className="w-full mb-3 px-3 py-2.5 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rw-blue">
          <option value="">{t('dash.messages.newChat')}</option>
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
          {!conversations.length && <p className="text-sm text-gray-500 p-2">{t('dash.messages.noChats')}</p>}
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
          {!activeConv && <p className="text-sm text-gray-500">{t('dash.messages.selectStart')}</p>}
        </div>
        <form onSubmit={sendMessage} className="flex gap-2">
          <input value={msgText} onChange={e => setMsgText(e.target.value)}
            className="flex-1 px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-rw-blue"
            placeholder={t('dash.messages.type')} disabled={!activeConv || sending} maxLength={2000} />
          <button className="px-4 py-3 bg-rw-blue text-white rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={!activeConv || sending || !msgText.trim()}>
            {sending ? t('dash.messages.sending') : t('dash.messages.send')}
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <AppShell title={pageTitle} subtitle={pageSubtitle} navItems={navItems} activeKey={tab} onNavigate={setTab}>
      {user && user.email_verified === false && (
          <div className="mb-6 flex flex-col sm:flex-row sm:items-center gap-3 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/40 rounded-xl">
            <p className="text-sm text-amber-800 dark:text-amber-200 flex-1">{t('dash.verify.text')}</p>
            <button onClick={resendVerification} disabled={resending} className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold rounded-lg disabled:opacity-50">{resending ? t('dash.verify.sending') : t('dash.verify.resend')}</button>
          </div>
        )}
        {resendMsg && <div className="mb-4 p-3 bg-rw-blue/5 border border-rw-blue/10 text-rw-blue-dark text-sm rounded-xl break-all">{resendMsg}</div>}
        {isRegular ? (
          <>
            {msg && <div className="alert alert-info" role="status">{msg}</div>}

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
                          <button onClick={() => setTab('tutors')} className="mt-3 px-4 py-2 bg-rw-blue text-white rounded-xl text-sm font-semibold">{t('dash.lessons.findTutor')}</button>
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
            {tab === 'tutors' && (
              <div className="space-y-4">
                <h3 className="text-lg font-bold text-gray-900 dark:text-white">{t('dash.tutors.title')}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{marketTutors.map(tutor => (
                  <div key={tutor.id} className="bg-white dark:bg-gray-800 rounded-2xl p-5 border border-gray-100 dark:border-gray-700">
                    <div className="flex justify-between gap-3"><div><div className="font-bold text-gray-900 dark:text-white">{tutor.name}</div><div className="text-sm text-rw-blue">{tutor.subject}</div></div></div>
                    <p className="text-sm text-gray-500 mt-2 line-clamp-2">{tutor.headline||tutor.bio}</p>
                    <div className="flex flex-wrap gap-2 mt-4">
                      <button onClick={()=>bookTrial(tutor.id)} className="px-3 py-2 bg-rw-blue text-white rounded-lg text-sm">{t('dash.tutors.bookTrial')}</button>
                      <button onClick={()=>subscribeTutor(tutor.id)} className="px-3 py-2 bg-rw-green text-white rounded-lg text-sm">{t('dash.tutors.subscribe')}</button>
                      <button onClick={()=>toggleFavorite(tutor.id)} className="px-3 py-2 bg-gray-100 dark:bg-gray-700 rounded-lg text-sm">{favorites.some(f=>String(f.id)===String(tutor.id))?t('dash.tutors.saved'):t('dash.tutors.save')}</button>
                      <button onClick={()=>startConversation(tutor.id)} className="px-3 py-2 bg-gray-100 dark:bg-gray-700 rounded-lg text-sm">{t('dash.tutors.message')}</button>
                    </div>
                  </div>))}{!marketTutors.length && <p className="text-gray-500">{t('dash.tutors.noTutors')}</p>}</div>
              </div>
            )}
            {tab === 'favorites' && (
              <div className="space-y-4"><h3 className="text-lg font-bold text-gray-900 dark:text-white">{t('dash.nav.savedTutors')}</h3><div className="grid grid-cols-1 md:grid-cols-2 gap-4">{favorites.map(fav=><div key={fav.id} className="bg-white dark:bg-gray-800 rounded-2xl p-5 border border-gray-100 dark:border-gray-700 flex justify-between"><div><div className="font-bold">{fav.name}</div><div className="text-sm text-gray-500">{fav.subject}</div></div><button onClick={()=>toggleFavorite(fav.id)} className="text-sm text-red-500">{t('dash.favorites.remove')}</button></div>)}{!favorites.length && <p className="text-gray-500">{t('dash.favorites.noSaved')}</p>}</div></div>
            )}
            {tab === 'subscriptions' && (
              <div className="space-y-4"><h3 className="text-lg font-bold text-gray-900 dark:text-white">{t('dash.subs.title')}</h3><div className="space-y-3">{subscriptions.map(s=><div key={s.id} className="bg-white dark:bg-gray-800 rounded-2xl p-5 border border-gray-100 dark:border-gray-700"><div className="font-bold">{s.tutor_name || 'Tutor'} - {s.plan_name}</div><div className="text-sm text-gray-500">{s.lessons_remaining} {t('dash.subs.remaining')} · {s.status}</div></div>)}{!subscriptions.length && <p className="text-gray-500">{t('dash.subs.noSubs')}</p>}</div></div>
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

              {tab === 'overview' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 sm:gap-6">
                  <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-rw-green/10 flex items-center justify-center">
                        <svg className="w-6 h-6 text-rw-green" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
                      </div>
                      <div><p className="text-2xl font-bold text-gray-900 dark:text-white">{tutors.length}</p><p className="text-sm text-gray-500 dark:text-gray-400">{t('dash.staff.tutors')}</p></div>
                    </div>
                  </div>
                  <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-rw-blue/10 flex items-center justify-center">
                        <svg className="w-6 h-6 text-rw-blue" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/></svg>
                      </div>
                      <div><p className="text-2xl font-bold text-gray-900 dark:text-white">{learners.length}</p><p className="text-sm text-gray-500 dark:text-gray-400">{t('dash.staff.learners')}</p></div>
                    </div>
                  </div>
                  <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-rw-blue/10 flex items-center justify-center">
                        <svg className="w-6 h-6 text-rw-blue" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                      </div>
                      <div><p className="text-2xl font-bold text-gray-900 dark:text-white">{reports.length}</p><p className="text-sm text-gray-500 dark:text-gray-400">{t('dash.staff.totalReports')}</p></div>
                    </div>
                  </div>
                  <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-rw-yellow/10 flex items-center justify-center">
                        <svg className="w-6 h-6 text-rw-yellow-dark" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                      </div>
                      <div><p className="text-2xl font-bold text-gray-900 dark:text-white">{reports.filter(r => r.status === 'pending').length}</p><p className="text-sm text-gray-500 dark:text-gray-400">{t('dash.staff.pendingReports')}</p></div>
                    </div>
                  </div>
                  <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-rw-green/10 flex items-center justify-center">
                        <svg className="w-6 h-6 text-rw-green" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
                      </div>
                      <div><p className="text-2xl font-bold text-gray-900 dark:text-white">{sessions.length}</p><p className="text-sm text-gray-500 dark:text-gray-400">{t('dash.staff.sessions')}</p></div>
                    </div>
                  </div>
                </div>
              )}
              {tab === 'tutors' && (
                <div>
                  <div className="flex items-center justify-between mb-6"><h3 className="text-lg font-bold text-gray-900 dark:text-white">{t('dash.staff.tutors')} ({tutors.length})</h3></div>
                  {tutors.length === 0 ? (
                    <div className="bg-white dark:bg-gray-800 rounded-2xl p-12 border border-gray-100 dark:border-gray-700 text-center"><p className="text-gray-400 dark:text-gray-500">{t('dash.tutors.noTutors')}</p></div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                      {tutors.map(t => (
                        <div key={t.id} className="bg-white dark:bg-gray-800 rounded-2xl p-5 sm:p-6 border border-gray-100 dark:border-gray-700 shadow-sm hover:shadow-md transition-shadow">
                          <div className="flex items-center gap-3 mb-4">
                            <div className="w-12 h-12 rounded-full bg-rw-green/10 flex items-center justify-center text-rw-green font-bold text-lg">{t.name?.charAt(0).toUpperCase()}</div>
                            <div><h4 className="font-bold text-gray-900 dark:text-white">{t.name}</h4><span className="text-xs text-rw-blue font-medium">{t.subject}</span></div>
                          </div>
                          <div className="space-y-2 text-sm text-gray-500 dark:text-gray-400">
                            <div className="flex items-center gap-2"><svg className="w-4 h-4 text-gray-400 dark:text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg><span>{t.email}</span></div>
                            {t.phone && <div className="flex items-center gap-2"><svg className="w-4 h-4 text-gray-400 dark:text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"/></svg><span>{t.phone}</span></div>}
                            <div className="flex items-center gap-2"><svg className="w-4 h-4 text-gray-400 dark:text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg><span>{t.experience} {t('dash.tutors.yearExp')}</span></div>
                          </div>
                          {t.bio && <p className="mt-3 text-sm text-gray-600 bg-gray-50 dark:bg-gray-700 rounded-lg p-3">{t.bio}</p>}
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
