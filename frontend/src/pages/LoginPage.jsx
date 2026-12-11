import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import LanguageSwitcher from '../components/LanguageSwitcher';

export default function LoginPage() {
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, deactivatedInfo, clearDeactivated } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    clearDeactivated();
    setLoading(true);
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err) {
      if (!err.response?.data?.deactivated) {
        setError(err.response?.data?.error || t('login.failed'));
      }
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
          <h2>{t('login.asideTitle')}</h2>
          <p>{t('login.asideText')}</p>
        </aside>

        <div className="auth-main">
          <div className="auth-topbar"><LanguageSwitcher /></div>
          <div className="auth-card">
            {deactivatedInfo ? (
              <div className="auth-notice">
                <div className="auth-notice-icon" aria-hidden="true">!</div>
                <h2>{t('login.deactivatedTitle')}</h2>
                <p>{deactivatedInfo.error}</p>
                <div className="auth-contact">
                  <p><strong>{t('login.contactSupport')}</strong></p>
                  <div className="auth-contact-row">☎ {deactivatedInfo.contact?.phone}</div>
                  <div className="auth-contact-row">✉ {deactivatedInfo.contact?.email}</div>
                </div>
                <button className="link-button" style={{ marginTop: '20px' }} onClick={clearDeactivated}>{t('login.tryAnother')}</button>
              </div>
            ) : (
              <>
                <h1>{t('login.title')}</h1>
                <p>{t('login.subtitle')}</p>
                {error && <div className="auth-error" role="alert">{error}</div>}
                <form className="auth-form" onSubmit={handleSubmit}>
                  <label className="auth-label">
                    {t('login.email')}
                    <input className="field" type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder={t('login.emailPlaceholder')} autoComplete="email" />
                  </label>
                  <label className="auth-label">
                    {t('login.password')}
                    <input className="field" type="password" required value={password} onChange={e => setPassword(e.target.value)} placeholder={t('login.passwordPlaceholder')} autoComplete="current-password" />
                  </label>
                  <div style={{ textAlign: 'right', marginTop: '-8px' }}>
                    <Link to="/forgot-password" style={{ fontSize: '0.875rem' }}>{t('login.forgot')}</Link>
                  </div>
                  <button className="btn btn-dark" type="submit" disabled={loading}>{loading ? t('login.signingIn') : t('login.signIn')}</button>
                </form>
                <div className="auth-footer">
                  {t('login.noAccount')} <Link to="/register">{t('login.createOne')}</Link>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
