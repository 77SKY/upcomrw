import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import LanguageSwitcher from '../components/LanguageSwitcher';

export default function RegisterPage() {
  const { t } = useLanguage();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState('user');
  const [level, setLevel] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [degree, setDegree] = useState('');
  const [photo, setPhoto] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();

  const handlePhoto = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      setError(t('register.photoTooLarge'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setPhoto(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError(t('register.passwordsNoMatch'));
      return;
    }
    if (password.length < 6) {
      setError(t('register.passwordTooShort'));
      return;
    }
    setLoading(true);
    try {
      await register({
        name,
        email,
        password,
        role,
        phone,
        ...(role === 'user' ? { level } : {}),
        ...(role === 'tutor' ? {
          subject,
          headline,
          bio,
          national_id: nationalId,
          degree,
          avatar_url: photo,
        } : {}),
      });
      navigate(role === 'user' ? '/dashboard?tab=intake' : '/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || t('register.failed'));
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
          <h2>{t('register.asideTitle')}</h2>
          <p>{t('register.asideText')}</p>
        </aside>

        <div className="auth-main">
          <div className="auth-topbar"><LanguageSwitcher /></div>
          <div className="auth-card">
            <h1>{t('register.title')}</h1>
            <p>{t('register.subtitle')}</p>
            {error && <div className="auth-error" role="alert">{error}</div>}
            <form className="auth-form" onSubmit={handleSubmit}>
              <label className="auth-label">
                {t('register.fullName')}
                <input className="field" type="text" required value={name} onChange={e => setName(e.target.value)} placeholder={t('register.namePlaceholder')} autoComplete="name" />
              </label>
              <label className="auth-label">
                {t('register.role')}
                <select className="field" value={role} onChange={e => setRole(e.target.value)}>
                  <option value="user">{t('register.learner')}</option>
                  <option value="tutor">{t('register.tutor')}</option>
                  <option value="parent">{t('register.parent')}</option>
                </select>
              </label>
              <label className="auth-label">
                {t('register.email')}
                <input className="field" type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder={t('login.emailPlaceholder')} autoComplete="email" />
              </label>
              {role === 'user' && (
                <label className="auth-label">
                  {t('register.level')}
                  <select className="field" required value={level} onChange={e => setLevel(e.target.value)}>
                    <option value="">{t('register.levelPlaceholder')}</option>
                    <option value="Primary">{t('register.levelPrimary')}</option>
                    <option value="Secondary">{t('register.levelSecondary')}</option>
                  </select>
                  <span className="field-help">{t('register.levelHint')}</span>
                </label>
              )}
              <label className="auth-label">
                {t('register.phone')}
                <input className="field" type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder={t('register.phonePlaceholder')} autoComplete="tel" />
              </label>
              <label className="auth-label">
                {t('register.password')}
                <input className="field" type="password" required value={password} onChange={e => setPassword(e.target.value)} placeholder={t('register.passwordPlaceholder')} autoComplete="new-password" />
              </label>
              <label className="auth-label">
                {t('register.confirm')}
                <input className="field" type="password" required value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder={t('register.confirmPlaceholder')} autoComplete="new-password" />
              </label>

              {role === 'tutor' && (
                <fieldset className="auth-fieldset">
                  <legend>{t('register.tutorInfo')}</legend>
                  <label className="auth-label">
                    {t('register.subject')}
                    <input className="field" type="text" required value={subject} onChange={e => setSubject(e.target.value)} placeholder={t('register.subjectPlaceholder')} />
                  </label>
                  <label className="auth-label">
                    {t('register.headline')}
                    <input className="field" type="text" value={headline} onChange={e => setHeadline(e.target.value)} placeholder={t('register.headlinePlaceholder')} />
                  </label>
                  <label className="auth-label">
                    {t('register.nationalId')}
                    <input className="field" type="text" required value={nationalId} onChange={e => setNationalId(e.target.value)} placeholder={t('register.nationalIdPlaceholder')} />
                  </label>
                  <label className="auth-label">
                    {t('register.degree')}
                    <input className="field" type="text" required value={degree} onChange={e => setDegree(e.target.value)} placeholder={t('register.degreePlaceholder')} />
                    <span className="field-help">{t('register.degreeHint')}</span>
                  </label>
                  <label className="auth-label">
                    {t('register.photo')}
                    <span className="auth-photo-row">
                      {photo && <img className="auth-photo" src={photo} alt="" />}
                      <span className="auth-photo-actions">
                        <span className="btn btn-light btn-sm">{t('register.photoChoose')}</span>
                        <input className="auth-file" type="file" accept="image/png,image/jpeg" onChange={handlePhoto} />
                        {photo && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPhoto('')}>{t('register.photoRemove')}</button>}
                      </span>
                    </span>
                    <span className="field-help">{t('register.photoHint')}</span>
                  </label>
                  <label className="auth-label">
                    {t('register.about')}
                    <textarea className="field" rows={3} value={bio} onChange={e => setBio(e.target.value)} placeholder={t('register.aboutPlaceholder')} />
                  </label>
                </fieldset>
              )}

              <button className="btn btn-dark" type="submit" disabled={loading}>{loading ? t('register.creating') : t('register.create')}</button>
            </form>
            <div className="auth-footer">
              {t('register.alreadyHave')} <Link to="/login">{t('register.signIn')}</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
