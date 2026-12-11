import { useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { useLanguage } from '../context/LanguageContext';

export default function ForgotPasswordPage() {
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await axios.post('/api/auth/forgot-password', { email });
      setSent(data);
    } catch (err) {
      setError(err.response?.data?.error || t('forgot.failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-site">
      <div className="auth-page">
        <aside className="auth-aside">
          <Link className="brand" to="/" aria-label="MENYA home">
            <span className="brand-mark" aria-hidden="true"><img src="/logo.png" alt="" /></span>
            <span className="brand-text"><span className="brand-mena">MENYA</span> <span className="brand-plus">Plus</span></span>
          </Link>
          <h2>{t('forgot.asideTitle')}</h2>
          <p>{t('forgot.asideText')}</p>
        </aside>

        <div className="auth-main">
          <div className="auth-card">
            <h1>{t('forgot.title')}</h1>
            {sent ? (
              <>
                <p>{sent.message || t('forgot.sentFallback')}</p>
                {sent.devResetUrl && (
                  <p style={{ wordBreak: 'break-all', marginTop: '12px' }}>
                    {t('forgot.devMode')} <a href={sent.devResetUrl}>{t('forgot.openLink')}</a>
                  </p>
                )}
                <div className="auth-footer">
                  <Link to="/login">{t('forgot.backToSignIn')}</Link>
                </div>
              </>
            ) : (
              <>
                <p>{t('forgot.lead')}</p>
                {error && <div className="auth-error" role="alert">{error}</div>}
                <form className="auth-form" onSubmit={handleSubmit}>
                  <label className="auth-label">
                    {t('forgot.email')}
                    <input className="field" type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" />
                  </label>
                  <button className="btn btn-dark" type="submit" disabled={loading}>{loading ? t('forgot.sending') : t('forgot.send')}</button>
                </form>
                <div className="auth-footer">
                  {t('forgot.remembered')} <Link to="/login">{t('verify.signIn')}</Link>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
