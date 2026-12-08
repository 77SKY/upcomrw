import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

export default function VerifyEmailPage() {
  const { t } = useLanguage();
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const { token: authToken, setUser } = useAuth();
  const startedFor = useRef('');
  const [status, setStatus] = useState(token ? 'verifying' : 'error');
  const [message, setMessage] = useState(token ? '' : t('verify.missingToken'));

  useEffect(() => {
    if (!token || startedFor.current === token) return;
    startedFor.current = token;
    let cancelled = false;
    axios.post('/api/auth/verify-email', { token })
      .then(async () => {
        if (cancelled) return;
        setStatus('success');
        if (authToken) {
          try {
            const { data } = await axios.get('/api/auth/me');
            if (!cancelled) setUser(data);
          } catch {}
        }
      })
      .catch(err => {
        if (cancelled) return;
        setStatus('error');
        setMessage(err.response?.data?.error || t('verify.invalid'));
      });
    return () => { cancelled = true; };
  }, [token, authToken, setUser, t]);

  return (
    <div className="app-site">
      <div className="auth-page">
        <aside className="auth-aside">
          <Link className="brand" to="/" aria-label="MENYA home">
            <span className="brand-mark" aria-hidden="true"><img src="/logo.png" alt="" /></span>
            <span>MENYA Plus</span>
          </Link>
          <h2>{t('verify.asideTitle')}</h2>
          <p>{t('verify.asideText')}</p>
        </aside>

        <div className="auth-main">
          <div className="auth-card">
            <h1>{t('verify.title')}</h1>
            {status === 'verifying' && <p>{t('verify.verifying')}</p>}
            {status === 'success' && (
              <>
                <p>{t('verify.success')}</p>
                <div className="auth-footer">
                  {authToken ? <Link to="/dashboard">{t('verify.goDashboard')}</Link> : <Link to="/login">{t('verify.signIn')}</Link>}
                </div>
              </>
            )}
            {status === 'error' && (
              <>
                <div className="auth-error" role="alert">{message}</div>
                <div className="auth-footer">
                  {authToken ? <Link to="/dashboard">{t('verify.backDashboard')}</Link> : <Link to="/login">{t('verify.signIn')}</Link>}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
