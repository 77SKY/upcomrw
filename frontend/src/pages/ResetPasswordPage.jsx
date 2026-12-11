import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { useLanguage } from '../context/LanguageContext';

export default function ResetPasswordPage() {
  const { t } = useLanguage();
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password.length < 6) { setError(t('reset.tooShort')); return; }
    if (password !== confirm) { setError(t('reset.mismatch')); return; }
    setLoading(true);
    try {
      await axios.post('/api/auth/reset-password', { token, password });
      setDone(true);
    } catch (err) {
      setError(err.response?.data?.error || t('reset.failed'));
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
          <h2>{t('reset.asideTitle')}</h2>
          <p>{t('reset.asideText')}</p>
        </aside>

        <div className="auth-main">
          <div className="auth-card">
            <h1>{t('reset.title')}</h1>
            {!token ? (
              <>
                <div className="auth-error" role="alert">{t('reset.missingToken')}</div>
                <div className="auth-footer"><Link to="/forgot-password">{t('reset.requestNew')}</Link></div>
              </>
            ) : done ? (
              <>
                <p>{t('reset.success')}</p>
                <div className="auth-footer"><Link to="/login">{t('reset.signInNew')}</Link></div>
              </>
            ) : (
              <>
                <p>{t('reset.lead')}</p>
                {error && <div className="auth-error" role="alert">{error}</div>}
                <form className="auth-form" onSubmit={handleSubmit}>
                  <label className="auth-label">
                    {t('reset.newPassword')}
                    <input className="field" type="password" required value={password} onChange={e => setPassword(e.target.value)} placeholder={t('reset.newPasswordPlaceholder')} autoComplete="new-password" />
                  </label>
                  <label className="auth-label">
                    {t('reset.confirm')}
                    <input className="field" type="password" required value={confirm} onChange={e => setConfirm(e.target.value)} placeholder={t('reset.confirmPlaceholder')} autoComplete="new-password" />
                  </label>
                  <button className="btn btn-dark" type="submit" disabled={loading}>{loading ? t('reset.resetting') : t('reset.submit')}</button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
