import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import Icon from './ui/Icon';

const STORAGE_KEY = 'menya:chat:v2';
const SESSION_KEY = 'menya:session';
const CONVO_KEY = 'menya:conversation';
const VOICE_KEY = 'menya:voice';
const MAX_MESSAGES = 50;

const WELCOME = {
  id: 'welcome',
  role: 'assistant',
  content: "Hi, I'm Menya, your guide to everything on this site. I can explain any page, find tutors, book a trial, check your sessions and progress, manage flashcards and more. What would you like to do?",
  suggestions: ['What is MENYA?', 'Find a math tutor', 'Book a trial lesson', 'What can you do?'],
};

function makeId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function getSessionKey() {
  try {
    const saved = localStorage.getItem(SESSION_KEY);
    if (saved && /^[A-Za-z0-9_-]{8,120}$/.test(saved)) return saved;
  } catch {}
  let key = '';
  try {
    key = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : '';
  } catch {}
  if (!/^[A-Za-z0-9_-]{8,120}$/.test(key)) {
    key = `menya-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
  try { localStorage.setItem(SESSION_KEY, key); } catch {}
  return key;
}

function authHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  try {
    const token = localStorage.getItem('token');
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {}
  return headers;
}

function loadMessages() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed) && parsed.length) {
      return parsed.map((message) => ({ ...message, streaming: false }));
    }
  } catch {}
  return [WELCOME];
}

function normalizeServerMessage(message) {
  return {
    id: `m-${message.id}`,
    role: message.role,
    content: message.content,
    actions: Array.isArray(message.actions) ? message.actions : [],
    suggestions: Array.isArray(message.suggestions) ? message.suggestions : [],
    messageId: message.id,
    source: message.source,
  };
}

function contextualSuggestions(pathname, role) {
  if (role === 'admin') {
    return ['Show platform statistics', 'Review tutor applications', 'Explain the admin panel', 'Find a tutor'];
  }
  if (pathname.startsWith('/tutors/')) {
    return ['Book a trial with this tutor', 'Show similar tutors', 'What is MENYA?'];
  }
  if (pathname.startsWith('/tutors')) {
    return ['Find a math tutor', 'Find a science tutor', 'Book a trial lesson', 'What subjects do you cover?'];
  }
  if (pathname.startsWith('/dashboard')) {
    return ['Show my sessions', "What's my progress?", 'Create a flashcard', 'Talk to a human'];
  }
  if (pathname.startsWith('/hub')) {
    return ['Explain the Learning Hub', 'What is my progress?', 'How do I submit homework?', 'Create a flashcard'];
  }
  if (pathname.startsWith('/login') || pathname.startsWith('/register')) {
    return ['What is MENYA?', 'How do I book a lesson?', 'Find a tutor'];
  }
  return ['What is MENYA?', 'Find a math tutor', 'Book a trial lesson', 'What can you do?'];
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.readAsDataURL(file);
  });
}

function speak(text, language) {
  try {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const clean = String(text || '').replace(/[*_#`>]/g, '').slice(0, 600);
    if (!clean) return;
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = language === 'rw' ? 'rw-RW' : language === 'fr' ? 'fr-FR' : 'en-US';
    window.speechSynthesis.speak(utterance);
  } catch {}
}

export default function MenyaAssistant() {
  const { user } = useAuth();
  const { setTheme } = useTheme();
  const { lang } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();

  const sessionKeyRef = useRef('');
  if (!sessionKeyRef.current) sessionKeyRef.current = getSessionKey();
  const sessionKey = sessionKeyRef.current;

  const [open, setOpen] = useState(false);
  const [view, setView] = useState('chat');
  const [messages, setMessages] = useState(loadMessages);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [listening, setListening] = useState(false);
  const [voiceOut, setVoiceOut] = useState(() => {
    try { return localStorage.getItem(VOICE_KEY) === '1'; } catch { return false; }
  });
  const [conversationId, setConversationId] = useState(() => {
    try { return Number(localStorage.getItem(CONVO_KEY)) || null; } catch { return null; }
  });
  const [usedTokens, setUsedTokens] = useState({});
  const [feedback, setFeedback] = useState({});
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [error, setError] = useState('');

  const endRef = useRef(null);
  const inputRef = useRef(null);
  const panelRef = useRef(null);
  const fileInputRef = useRef(null);
  const recognitionRef = useRef(null);
  const abortRef = useRef(null);
  const sendRef = useRef(null);

  const langRef = useRef(lang);
  langRef.current = lang;
  const voiceRef = useRef(voiceOut);
  voiceRef.current = voiceOut;

  useEffect(() => {
    try {
      const stored = messages
        .slice(-MAX_MESSAGES)
        .map((message) => ({ ...message, streaming: false }));
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    } catch {}
  }, [messages]);

  useEffect(() => {
    try {
      if (conversationId) localStorage.setItem(CONVO_KEY, String(conversationId));
      else localStorage.removeItem(CONVO_KEY);
    } catch {}
  }, [conversationId]);

  useEffect(() => {
    try { localStorage.setItem(VOICE_KEY, voiceOut ? '1' : '0'); } catch {}
    if (!voiceOut) { try { window.speechSynthesis?.cancel(); } catch {} }
  }, [voiceOut]);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, busy, open, view]);

  useEffect(() => {
    if (open && view === 'chat') setTimeout(() => inputRef.current?.focus(), 50);
  }, [open, view]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
      if (event.key === 'Tab' && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll(
          'button, [href], textarea, input, select, [tabindex]:not([tabindex="-1"])'
        );
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    const onShortcut = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'm') {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, []);

  useEffect(() => {
    let timer = null;
    const onOpen = (event) => {
      setView('chat');
      setOpen(true);
      const prompt = event?.detail?.prompt;
      if (typeof prompt === 'string' && prompt.trim()) {
        const nextPrompt = prompt.trim();
        setInput(nextPrompt);
        if (event?.detail?.send) {
          timer = setTimeout(() => sendRef.current?.(nextPrompt), 250);
        }
      }
    };
    window.addEventListener('menya:open', onOpen);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('menya:open', onOpen);
    };
  }, []);

  const loadLatest = useCallback(async () => {
    try {
      const hasToken = Boolean(localStorage.getItem('token'));
      if (!hasToken && !sessionKey) return;
      const res = await fetch(`/api/menya/conversations/latest?session_key=${encodeURIComponent(sessionKey)}`, {
        headers: authHeaders(),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.conversation && Array.isArray(data.messages) && data.messages.length) {
        setConversationId(data.conversation.id);
        setMessages(data.messages.map(normalizeServerMessage));
      }
    } catch {}
  }, [sessionKey]);

  useEffect(() => {
    loadLatest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const runServerActions = useCallback((actions = []) => {
    for (const action of actions) {
      if (!action) continue;
      if (action.type === 'navigate' && typeof action.path === 'string') {
        setTimeout(() => navigate(action.path), 200);
      } else if (action.type === 'theme' && (action.value === 'dark' || action.value === 'light')) {
        setTheme(action.value);
      } else if (action.type === 'external' && typeof action.url === 'string') {
        window.open(action.url, '_blank', 'noopener,noreferrer');
      }
    }
  }, [navigate, setTheme]);

  const send = useCallback(async (raw) => {
    const text = String(raw ?? input).trim();
    const files = attachments;
    if ((!text && !files.length) || busy) return;

    const textBlocks = files
      .filter((file) => file.text)
      .map((file) => `\n\n[File: ${file.name}]\n${file.text}`);
    const outgoing = (text + textBlocks.join('')).trim() || '[image]';
    const imageFiles = files
      .filter((file) => file.dataUrl)
      .map(({ name, type, dataUrl }) => ({ name, type, dataUrl }));

    const userMessage = {
      id: makeId('u'),
      role: 'user',
      content: text || (files.length ? `Sent ${files.length} attachment${files.length === 1 ? '' : 's'}.` : ''),
      attachments: files.map((file) => file.name),
    };
    const assistantId = makeId('a');
    const placeholder = { id: assistantId, role: 'assistant', content: '', streaming: true, actions: [], suggestions: [] };

    setMessages((prev) => [...prev, userMessage, placeholder]);
    setInput('');
    setAttachments([]);
    setBusy(true);
    setError('');

    const controller = new AbortController();
    abortRef.current = controller;

    const finish = (payload) => {
      setMessages((prev) => prev.map((message) => (
        message.id === assistantId
          ? {
            ...message,
            streaming: false,
            content: payload.reply ?? message.content,
            actions: Array.isArray(payload.actions) ? payload.actions : [],
            suggestions: Array.isArray(payload.suggestions) ? payload.suggestions : [],
            messageId: payload.message_id || null,
            source: payload.source || null,
          }
          : message
      )));
      if (payload.conversation_id) setConversationId(payload.conversation_id);
      runServerActions(payload.actions);
      if (voiceRef.current) speak(payload.reply, langRef.current);
    };

    try {
      const res = await fetch('/api/menya/chat/stream', {
        method: 'POST',
        headers: authHeaders(),
        signal: controller.signal,
        body: JSON.stringify({
          message: outgoing,
          conversation_id: conversationId || undefined,
          session_key: sessionKey,
          attachments: imageFiles,
          language: lang,
          context: { pathname: location.pathname, role: user?.role || 'guest' },
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Menya replied with an error (${res.status}).`);
      }

      const contentType = res.headers.get('content-type') || '';
      if (!res.body || !contentType.includes('text/event-stream')) {
        const data = await res.json();
        finish(data);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const handleFrame = (frame) => {
        let event = 'message';
        const dataLines = [];
        for (const line of frame.split(/\r?\n/)) {
          if (line.startsWith('event:')) event = line.slice(6).trim();
          else if (line.startsWith('data:')) dataLines.push(line.slice(5).replace(/^ /, ''));
        }
        if (!dataLines.length) return;
        let payload;
        try { payload = JSON.parse(dataLines.join('\n')); } catch { return; }
        if (event === 'meta') {
          if (payload.conversation_id) setConversationId(payload.conversation_id);
        } else if (event === 'delta') {
          const piece = String(payload.text || '');
          setMessages((prev) => prev.map((message) => (
            message.id === assistantId ? { ...message, content: message.content + piece } : message
          )));
        } else if (event === 'done') {
          finish(payload);
        } else if (event === 'error') {
          setMessages((prev) => prev.map((message) => (
            message.id === assistantId
              ? { ...message, streaming: false, error: true, content: payload.error || 'Menya could not reply.' }
              : message
          )));
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let index = buffer.indexOf('\n\n');
        while (index !== -1) {
          handleFrame(buffer.slice(0, index));
          buffer = buffer.slice(index + 2);
          index = buffer.indexOf('\n\n');
        }
      }
      if (buffer.trim()) handleFrame(buffer);
    } catch (err) {
      if (err.name === 'AbortError') return;
      setMessages((prev) => prev.map((message) => (
        message.id === assistantId
          ? { ...message, streaming: false, error: true, content: message.content || err.message || 'Something went wrong.' }
          : message
      )));
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }, [attachments, busy, conversationId, input, lang, location.pathname, runServerActions, sessionKey, user?.role]);

  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  const runPending = useCallback(async (token, mode) => {
    if (!token) return;
    setUsedTokens((prev) => ({ ...prev, [token]: 'working' }));
    setError('');
    try {
      const res = await fetch(`/api/menya/actions/${token}/${mode}`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'That action could not be completed.');
      setUsedTokens((prev) => ({
        ...prev,
        [token]: mode === 'confirm' ? 'confirmed' : mode === 'undo' ? 'undone' : 'cancelled',
      }));
      const actions = data.undo ? [data.undo] : [];
      setMessages((prev) => [...prev, {
        id: makeId('a'),
        role: 'assistant',
        content: data.message || 'Done.',
        actions,
        suggestions: [],
        messageId: data.message_id || null,
        source: 'action',
      }]);
      if (data.conversation_id) setConversationId(data.conversation_id);
      if (voiceRef.current) speak(data.message, langRef.current);
    } catch (err) {
      setError(err.message || 'That action could not be completed.');
      setUsedTokens((prev) => {
        const next = { ...prev };
        delete next[token];
        return next;
      });
    }
  }, []);

  const sendFeedback = useCallback(async (messageId, rating) => {
    if (!messageId) return;
    try {
      const res = await fetch('/api/menya/feedback', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ message_id: messageId, rating }),
      });
      if (res.ok) setFeedback((prev) => ({ ...prev, [messageId]: rating }));
    } catch {}
  }, []);

  const onFiles = useCallback(async (fileList) => {
    const files = Array.from(fileList || []).slice(0, 3);
    const accepted = [];
    for (const file of files) {
      if (file.size > 2 * 1024 * 1024) {
        setError('Each file must be smaller than 2 MB.');
        continue;
      }
      const isText = /^text\//.test(file.type) || /\.(txt|md|csv|json)$/i.test(file.name);
      try {
        if (isText) {
          const text = await file.text();
          accepted.push({ name: file.name, type: file.type || 'text/plain', text: text.slice(0, 8000) });
        } else if (/^image\//.test(file.type)) {
          const dataUrl = await readAsDataUrl(file);
          accepted.push({ name: file.name, type: file.type, dataUrl });
        } else {
          setError('Attach an image or a text file.');
        }
      } catch {
        setError('Could not read that file.');
      }
    }
    if (accepted.length) setAttachments((prev) => [...prev, ...accepted].slice(0, 3));
  }, []);

  const toggleMic = useCallback(() => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      setError('Voice input is not supported in this browser.');
      return;
    }
    if (listening) {
      try { recognitionRef.current?.stop(); } catch {}
      setListening(false);
      return;
    }
    const recognition = new Recognition();
    recognition.lang = lang === 'rw' ? 'rw-RW' : lang === 'fr' ? 'fr-FR' : 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results).map((result) => result[0].transcript).join(' ');
      setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    recognition.onerror = (event) => {
      if (event.error !== 'aborted' && event.error !== 'no-speech') setError(`Voice input error: ${event.error}`);
      setListening(false);
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
      setError('');
    } catch {
      setListening(false);
    }
  }, [lang, listening]);

  const openHistory = useCallback(async () => {
    if (view === 'history') { setView('chat'); return; }
    setView('history');
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/menya/conversations?session_key=${encodeURIComponent(sessionKey)}`, {
        headers: authHeaders(),
      });
      if (res.ok) {
        const rows = await res.json();
        setHistory(Array.isArray(rows) ? rows : []);
      }
    } catch {}
    setHistoryLoading(false);
  }, [sessionKey, view]);

  const loadConversation = useCallback(async (id) => {
    try {
      const res = await fetch(`/api/menya/conversations/${id}/messages?session_key=${encodeURIComponent(sessionKey)}`, {
        headers: authHeaders(),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.messages) && data.messages.length) {
        setMessages(data.messages.map(normalizeServerMessage));
        setConversationId(data.conversation?.id || id);
        setView('chat');
      }
    } catch {}
  }, [sessionKey]);

  const openAnalytics = useCallback(async () => {
    setView('analytics');
    setAnalyticsLoading(true);
    try {
      const res = await fetch('/api/menya/admin/analytics', { headers: authHeaders() });
      if (res.ok) setAnalytics(await res.json());
      else setAnalytics({ error: 'Could not load analytics.' });
    } catch {
      setAnalytics({ error: 'Could not load analytics.' });
    }
    setAnalyticsLoading(false);
  }, []);

  const newChat = () => {
    setMessages([WELCOME]);
    setConversationId(null);
    setInput('');
    setAttachments([]);
    setUsedTokens({});
    setFeedback({});
    setError('');
    setView('chat');
  };

  const onKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      send();
    }
  };

  const lastAssistant = [...messages].reverse().find((message) => message.role === 'assistant');
  const contextual = useMemo(() => contextualSuggestions(location.pathname, user?.role), [location.pathname, user?.role]);
  const suggestions = !busy && view === 'chat'
    ? (lastAssistant?.suggestions?.length ? lastAssistant.suggestions : contextual)
    : [];

  const renderAction = (action, index) => {
    if (!action) return null;
    if (action.type === 'navigate' && action.path) {
      return (
        <button key={`nav-${action.path}-${index}`} type="button" className="menya-action" onClick={() => navigate(action.path)}>
          <Icon name="arrow-right" size={13} />
          {action.label || 'Open'}
        </button>
      );
    }
    if (action.type === 'theme') {
      return (
        <button
          key={`theme-${index}`}
          type="button"
          className="menya-action"
          onClick={() => setTheme(action.value === 'dark' ? 'dark' : 'light')}
        >
          <Icon name={action.value === 'dark' ? 'moon' : 'sun'} size={13} />
          {action.value === 'dark' ? 'Dark mode' : 'Light mode'}
        </button>
      );
    }
    if (action.type === 'external' && action.url) {
      return (
        <button
          key={`ext-${index}`}
          type="button"
          className="menya-action"
          onClick={() => window.open(action.url, '_blank', 'noopener,noreferrer')}
        >
          <Icon name="arrow-right" size={13} />
          {action.label || 'Open link'}
        </button>
      );
    }
    if (action.type === 'confirm') {
      const status = usedTokens[action.token];
      if (status === 'confirmed' || status === 'cancelled') {
        return <span key={`cf-${index}`} className="menya-action is-done">{status === 'confirmed' ? 'Confirmed' : 'Cancelled'}</span>;
      }
      return (
        <span key={`cf-${index}`} className="menya-action-group">
          <button
            type="button"
            className="menya-action is-primary"
            disabled={status === 'working'}
            onClick={() => runPending(action.token, 'confirm')}
          >
            <Icon name="check" size={13} />
            {action.label || 'Confirm'}
          </button>
          <button
            type="button"
            className="menya-action"
            disabled={status === 'working'}
            onClick={() => runPending(action.token, 'cancel')}
          >
            <Icon name="close" size={13} />
            Cancel
          </button>
        </span>
      );
    }
    if (action.type === 'undo') {
      const status = usedTokens[action.token];
      if (status === 'undone') {
        return <span key={`un-${index}`} className="menya-action is-done">Undone</span>;
      }
      return (
        <button
          key={`un-${index}`}
          type="button"
          className="menya-action"
          disabled={status === 'working'}
          onClick={() => runPending(action.token, 'undo')}
        >
          <Icon name="refresh" size={13} />
          {action.label || 'Undo'}
        </button>
      );
    }
    return null;
  };

  return (
    <div className="menya-root">
      {open && (
        <section
          ref={panelRef}
          className="menya-panel"
          role="dialog"
          aria-modal="true"
          aria-label="Menya assistant"
        >
          <header className="menya-header">
            <span className="menya-avatar" aria-hidden="true">M</span>
            <div className="menya-heading">
              <strong>Menya</strong>
              <span>{user ? `Helping ${user.name?.split(' ')[0] || 'you'}` : 'Your site assistant'}</span>
            </div>
            <button
              type="button"
              className={`menya-icon-btn ${view === 'history' ? 'is-active' : ''}`}
              onClick={openHistory}
              title="Chat history"
              aria-label="Chat history"
              aria-pressed={view === 'history'}
            >
              <Icon name="history" size={17} />
            </button>
            <button
              type="button"
              className="menya-icon-btn"
              onClick={newChat}
              title="Start a new chat"
              aria-label="Start a new chat"
            >
              <Icon name="sparkles" size={17} />
            </button>
            <button
              type="button"
              className="menya-icon-btn"
              onClick={() => setOpen(false)}
              title="Close Menya"
              aria-label="Close Menya"
            >
              <Icon name="close" size={17} />
            </button>
          </header>

          {view === 'chat' && (
            <>
              <div className="menya-messages" role="log" aria-live="polite" aria-relevant="additions text">
                {messages.map((message) => {
                  if (message.role === 'assistant' && message.streaming && !message.content) return null;
                  return (
                  <div key={message.id} className={`menya-row ${message.role === 'user' ? 'is-user' : 'is-bot'}`}>
                    {message.role === 'assistant' && <span className="menya-mini-avatar" aria-hidden="true">M</span>}
                    <div className={`menya-bubble ${message.error ? 'is-error' : ''} ${message.streaming ? 'is-streaming' : ''}`}>
                      <p>{message.content}{message.streaming && <span className="menya-caret" aria-hidden="true" />}</p>
                      {message.attachments?.length > 0 && (
                        <div className="menya-attach-list">
                          {message.attachments.map((name, index) => (
                            <span key={`${name}-${index}`} className="menya-attach-chip">
                              <Icon name="paperclip" size={11} />
                              {name}
                            </span>
                          ))}
                        </div>
                      )}
                      {message.actions?.length > 0 && (
                        <div className="menya-actions">
                          {message.actions.map(renderAction)}
                        </div>
                      )}
                      {message.role === 'assistant' && message.messageId && !message.streaming && !message.error && (
                        <div className="menya-feedback">
                          <button
                            type="button"
                            className={`menya-fb-btn ${feedback[message.messageId] === 1 ? 'is-on' : ''}`}
                            aria-label="Helpful"
                            title="Helpful"
                            onClick={() => sendFeedback(message.messageId, 1)}
                          >
                            <Icon name="thumbs-up" size={13} />
                          </button>
                          <button
                            type="button"
                            className={`menya-fb-btn ${feedback[message.messageId] === -1 ? 'is-on' : ''}`}
                            aria-label="Not helpful"
                            title="Not helpful"
                            onClick={() => sendFeedback(message.messageId, -1)}
                          >
                            <Icon name="thumbs-down" size={13} />
                          </button>
                        </div>
                      )}
                     </div>
                   </div>
                   );
                 })}
                 {busy && messages[messages.length - 1]?.content === '' && (
                  <div className="menya-row is-bot">
                    <span className="menya-mini-avatar" aria-hidden="true">M</span>
                    <div className="menya-bubble menya-typing" aria-label="Menya is typing">
                      <span /><span /><span />
                    </div>
                  </div>
                )}
                <div ref={endRef} />
              </div>

              {error && <p className="menya-error" role="alert">{error}</p>}

              {suggestions.length > 0 && (
                <div className="menya-suggestions">
                  {suggestions.map((suggestion) => (
                    <button key={suggestion} type="button" onClick={() => send(suggestion)}>{suggestion}</button>
                  ))}
                </div>
              )}

              {attachments.length > 0 && (
                <div className="menya-attach-preview">
                  {attachments.map((file, index) => (
                    <span key={`${file.name}-${index}`} className="menya-attach-chip">
                      <Icon name={file.text ? 'paperclip' : 'upload'} size={11} />
                      {file.name}
                      <button
                        type="button"
                        aria-label={`Remove ${file.name}`}
                        onClick={() => setAttachments((prev) => prev.filter((_, position) => position !== index))}
                      >
                        <Icon name="close" size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <form className="menya-composer" onSubmit={(event) => { event.preventDefault(); send(); }}>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.txt,.md,.csv,.json"
                  multiple
                  hidden
                  onChange={(event) => { onFiles(event.target.files); event.target.value = ''; }}
                />
                <button
                  type="button"
                  className="menya-composer-btn"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Attach a file"
                  title="Attach a file"
                >
                  <Icon name="paperclip" size={18} />
                </button>
                <button
                  type="button"
                  className={`menya-composer-btn ${listening ? 'is-recording' : ''}`}
                  onClick={toggleMic}
                  aria-label={listening ? 'Stop voice input' : 'Start voice input'}
                  aria-pressed={listening}
                  title="Voice input"
                >
                  <Icon name={listening ? 'stop' : 'mic'} size={18} />
                </button>
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={onKeyDown}
                  placeholder="Ask Menya anything about MENYA..."
                  rows={1}
                  aria-label="Message Menya"
                />
                <button
                  type="button"
                  className={`menya-composer-btn ${voiceOut ? 'is-on' : ''}`}
                  onClick={() => setVoiceOut((value) => !value)}
                  aria-label={voiceOut ? 'Turn off spoken replies' : 'Turn on spoken replies'}
                  aria-pressed={voiceOut}
                  title="Spoken replies"
                >
                  <Icon name={voiceOut ? 'volume' : 'mute'} size={18} />
                </button>
                <button type="submit" className="menya-send" disabled={(!input.trim() && !attachments.length) || busy} aria-label="Send message">
                  <Icon name="send" size={18} />
                </button>
              </form>
              <p className="menya-note">Menya knows this site. Double-check important details.</p>
            </>
          )}

          {view === 'history' && (
            <div className="menya-view">
              <div className="menya-view-head">
                <strong>Chat history</strong>
                <button type="button" className="menya-link" onClick={() => setView('chat')}>Back to chat</button>
              </div>
              {historyLoading && <p className="menya-view-note">Loading...</p>}
              {!historyLoading && history.length === 0 && (
                <p className="menya-view-note">No past conversations yet.</p>
              )}
              <ul className="menya-history">
                {history.map((item) => (
                  <li key={item.id}>
                    <button type="button" onClick={() => loadConversation(item.id)}>
                      <span className="menya-history-title">{item.title || 'Conversation'}</span>
                      <span className="menya-history-date">{new Date(item.updated_at).toLocaleString()}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {user?.role === 'admin' && (
                <button type="button" className="menya-action is-primary menya-analytics-open" onClick={openAnalytics}>
                  <Icon name="chart" size={13} />
                  Platform analytics
                </button>
              )}
            </div>
          )}

          {view === 'analytics' && (
            <div className="menya-view">
              <div className="menya-view-head">
                <strong>Menya analytics</strong>
                <button type="button" className="menya-link" onClick={() => setView('history')}>Back</button>
              </div>
              {analyticsLoading && <p className="menya-view-note">Loading...</p>}
              {analytics?.error && <p className="menya-error" role="alert">{analytics.error}</p>}
              {analytics && !analytics.error && (
                <div className="menya-stats">
                  <div className="menya-stat"><span>{analytics.messages?.total ?? 0}</span><label>User messages</label></div>
                  <div className="menya-stat"><span>{analytics.messages?.last_7_days ?? 0}</span><label>Last 7 days</label></div>
                  <div className="menya-stat"><span>{analytics.conversations?.total ?? 0}</span><label>Conversations</label></div>
                  <div className="menya-stat"><span>{analytics.feedback?.up ?? 0}</span><label>Helpful votes</label></div>
                  <div className="menya-stat"><span>{analytics.feedback?.down ?? 0}</span><label>Unhelpful votes</label></div>
                  <div className="menya-stat"><span>{analytics.handoffs?.count ?? 0}</span><label>Human handoffs</label></div>
                  <div className="menya-stat"><span>{analytics.pending_actions?.count ?? 0}</span><label>Pending actions</label></div>
                  <div className="menya-stat"><span>{analytics.unresolved?.count ?? 0}</span><label>Unresolved fallbacks</label></div>
                  {Array.isArray(analytics.top_actions) && analytics.top_actions.length > 0 && (
                    <div className="menya-stat-wide">
                      <label>Top actions</label>
                      <ul>
                        {analytics.top_actions.map((row) => (
                          <li key={row.action_type}>{row.action_type} <b>{row.count}</b></li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {Array.isArray(analytics.top_questions) && analytics.top_questions.length > 0 && (
                    <div className="menya-stat-wide">
                      <label>Top questions</label>
                      <ul>
                        {analytics.top_questions.map((row, index) => (
                          <li key={`${row.content}-${index}`}><span>{row.content}</span> <b>{row.count}</b></li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <button
        type="button"
        className={`menya-launcher ${open ? 'is-open' : ''}`}
        onClick={() => setOpen((value) => !value)}
        aria-label={open ? 'Close Menya assistant' : 'Open Menya assistant'}
        aria-expanded={open}
      >
        <span className="menya-launcher-glow" aria-hidden="true" />
        <Icon name={open ? 'close' : 'sparkles'} size={22} />
        {!open && <span>Menya</span>}
      </button>
    </div>
  );
}
