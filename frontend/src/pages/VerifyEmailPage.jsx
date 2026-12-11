import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

export default function VerifyEmailPage() {
  const { t } = useLanguage();
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const { token: authToken, setUser, authenticate } = useAuth();
  const navigate = useNavigate();
  const requestRef = useRef(null);
  const settledRef = useRef(false);
  const [status, setStatus] = useState(token ? 'verifying' : 'error');
  const [message, setMessage] = useState(token ? '' : t('verify.missingToken'));

  useEffect(() => {
    if (!token) return;
    if (!requestRef.current || requestRef.current.token !== token) {
      settledRef.current = false;
      requestRef.current = { token, promise: axios.post('/api/auth/verify-email', { token }) };
    }
    const { promise } = requestRef.current;
    promise
      .then(({ data }) => {
        if (settledRef.current) return;
        settledRef.current = true;
        setStatus('success');
        if (data?.token && data?.user) {
          authenticate(data.token, data.user);
          navigate('/dashboard', { replace: true });
          return;
        }
        if (authToken) {
          axios.get('/api/auth/me').then(res => setUser(res.data)).catch(() => {});
        }
      })
      .catch(err => {
        if (settledRef.current) return;
        settledRef.current = true;
        setStatus('error');
        setMessage(err.response?.data?.error || t('verify.invalid'));
      });
  }, [token, authToken, authenticate, navigate, setUser, t]);

  return (
    <div className="app-site">
      <div className="auth-page">
        <aside className="auth-aside">
          <Link className="brand" to="/" aria-label="MENYA home">
            <span className="brand-mark" aria-hidden="true"><img src="/logo.png" alt="" /></span>
            <span className="brand-text"><span className="brand-mena">MENYA</span> <span className="brand-plus">Plus</span></span>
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
