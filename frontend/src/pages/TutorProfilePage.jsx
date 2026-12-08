import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import Icon from '../components/ui/Icon';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

function asList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [String(value)];
  } catch {
    return [String(value)];
  }
}

export default function TutorProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t } = useLanguage();
  const [tutor, setTutor] = useState(null);
  const [msg, setMsg] = useState('');
  const [date, setDate] = useState('');

  const load = async () => {
    try {
      const { data } = await axios.get(`/api/public/tutors/${id}`);
      setTutor(data);
    } catch {
      setTutor(null);
    }
  };

  useEffect(() => { load(); }, [id]);

  const authHeaders = () => ({ headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
  const action = async (fn, ok) => {
    setMsg('');
    try {
      await fn();
      setMsg(ok);
      load();
    } catch (error) {
      setMsg(error.response?.data?.error || t('profile.actionFailed'));
    }
  };

  if (!tutor) {
    return (
      <div className="app-site">
        <Navbar />
        <main className="container empty-state" id="main">{t('profile.loading')}</main>
        <Footer />
      </div>
    );
  }

  const languages = asList(tutor.languages);
  const specialties = asList(tutor.specialties);
  const certifications = asList(tutor.certifications);

  return (
    <div className="app-site">
      <Navbar />
      <main id="main">
        <section className="page-hero profile-hero">
          <div className="container profile-hero-grid">
            <div className="profile-avatar-wrap">
              {tutor.avatar_url ? (
                <img className="profile-avatar" src={tutor.avatar_url} alt={tutor.name} />
              ) : (
                <span className="profile-avatar profile-avatar-fallback" aria-hidden="true">{tutor.name?.charAt(0).toUpperCase()}</span>
              )}
            </div>
            <div className="profile-hero-copy">
              <p className="eyebrow">{t('profile.subject')} · {tutor.subject}</p>
              <h1>{tutor.name}</h1>
              <p>{tutor.headline || tutor.subject}</p>
              <div className="profile-chips">
                <span className="badge badge-accent">
                  <Icon name="star" size={12} />
                  {Number(tutor.rating_avg || 0).toFixed(1)} ({tutor.rating_count || 0})
                </span>
                {tutor.is_verified && <span className="badge badge-neutral">{t('profile.verified')}</span>}
                {tutor.country && <span className="badge badge-neutral">{tutor.country}</span>}
                {tutor.experience ? <span className="badge badge-neutral">{tutor.experience} {t('profile.years')}</span> : null}
              </div>
            </div>
          </div>
        </section>

        <section className="section">
          <div className="container detail-layout">
            <div className="form-stack">
              <section className="card">
                <div className="card-header">
                  <div>
                    <h2 className="card-title">{t('profile.about')}</h2>
                    <p className="card-subtitle">{tutor.subject}</p>
                  </div>
                  <span className="badge badge-accent">
                    <Icon name="star" size={12} />
                    {Number(tutor.rating_avg || 0).toFixed(1)}
                  </span>
                </div>
                <p className="profile-bio">{tutor.bio || t('profile.noBio')}</p>
                <div className="profile-facts">
                  <div><span>{t('profile.experience')}</span><strong>{tutor.experience ? `${tutor.experience} ${t('profile.years')}` : '—'}</strong></div>
                  <div><span>{t('profile.rating')}</span><strong>{Number(tutor.rating_avg || 0).toFixed(1)} / 5</strong></div>
                  <div><span>{t('profile.nationalId')}</span><strong>{tutor.national_id || '—'}</strong></div>
                  <div><span>{t('profile.phone')}</span><strong>{tutor.phone || '—'}</strong></div>
                  <div><span>{t('profile.email')}</span><strong className="break-all">{tutor.email || '—'}</strong></div>
                  <div><span>{t('profile.country')}</span><strong>{tutor.country || '—'}</strong></div>
                  <div><span>{t('profile.languages')}</span><strong>{languages.length ? languages.join(', ') : '—'}</strong></div>
                </div>
              </section>

              {(specialties.length > 0 || certifications.length > 0 || tutor.teaching_style || tutor.availability_notes) && (
                <section className="card">
                  <div className="card-header">
                    <h2 className="card-title">{t('profile.teachingStyle')}</h2>
                  </div>
                  <div className="profile-extra">
                    {specialties.length > 0 && (
                      <div>
                        <span className="profile-extra-label">{t('profile.specialties')}</span>
                        <div className="profile-tags">{specialties.map((item, index) => <span className="badge badge-neutral" key={index}>{item}</span>)}</div>
                      </div>
                    )}
                    {certifications.length > 0 && (
                      <div>
                        <span className="profile-extra-label">{t('profile.certifications')}</span>
                        <div className="profile-tags">{certifications.map((item, index) => <span className="badge badge-neutral" key={index}>{item}</span>)}</div>
                      </div>
                    )}
                    {tutor.teaching_style && (
                      <div>
                        <span className="profile-extra-label">{t('profile.teachingStyle')}</span>
                        <p>{tutor.teaching_style}</p>
                      </div>
                    )}
                    {tutor.availability_notes && (
                      <div>
                        <span className="profile-extra-label">{t('profile.availability')}</span>
                        <p>{tutor.availability_notes}</p>
                      </div>
                    )}
                  </div>
                </section>
              )}

              <section className="card">
                <div className="card-header">
                  <h2 className="card-title">{t('profile.reviews')}</h2>
                  <span className="badge badge-neutral">{(tutor.reviews || []).length}</span>
                </div>
                <div className="review-list">
                  {(tutor.reviews || []).map((review) => (
                    <article className="review" key={review.id}>
                      <div className="review-head">
                        <strong>{review.student_name}</strong>
                        <span><Icon name="star" size={12} /> {review.rating}/5</span>
                      </div>
                      <p>{review.comment}</p>
                    </article>
                  ))}
                  {!(tutor.reviews || []).length && <p className="empty-state">{t('profile.noReviews')}</p>}
                </div>
              </section>
            </div>

            <aside className="card booking-card">
              <h2 className="card-title">{t('profile.bookTrial')}</h2>
              {msg && <div className="alert alert-info" role="status">{msg}</div>}
              <div className="form-stack">
                <label className="auth-label">
                  {t('profile.bookLesson')}
                  <input type="datetime-local" value={date} onChange={(event) => setDate(event.target.value)} className="field" />
                </label>
                <button
                  disabled={!user || !date}
                  onClick={() => action(() => axios.post('/api/bookings/trial', { tutor_id: tutor.id, session_date: date, subject: tutor.subject }, authHeaders()), t('profile.trialBooked'))}
                  className="btn btn-dark btn-block"
                >
                  {t('profile.bookTrial')}
                </button>
                <button
                  disabled={!user || !date}
                  onClick={() => action(() => axios.post('/api/bookings', { tutor_id: tutor.id, session_date: date, subject: tutor.subject, duration: 50 }, authHeaders()), t('profile.lessonBooked'))}
                  className="btn btn-accent btn-block"
                >
                  {t('profile.bookLesson')}
                </button>
                <button
                  disabled={!user}
                  onClick={() => action(() => axios.post(`/api/favorites/${tutor.id}`, {}, authHeaders()), t('profile.addedFavorites'))}
                  className="btn btn-ghost btn-block"
                >
                  <Icon name="heart" size={16} />
                  {t('profile.saveTutor')}
                </button>
                <button
                  disabled={!user}
                  onClick={() => action(async () => {
                    const conversation = await axios.post('/api/conversations', { tutor_id: tutor.id }, authHeaders());
                    await axios.post(`/api/conversations/${conversation.data.id}/messages`, { body: t('profile.messageIntro') }, authHeaders());
                    navigate('/dashboard?tab=messages');
                  }, t('profile.messageSent'))}
                  className="btn btn-ghost btn-block"
                >
                  <Icon name="message" size={16} />
                  {t('profile.messageTutor')}
                </button>
                {!user && <p className="field-help">{t('profile.loginPrompt')}</p>}
              </div>
            </aside>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
