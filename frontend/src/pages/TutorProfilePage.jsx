import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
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
  const { user } = useAuth();
  const { t } = useLanguage();
  const [tutor, setTutor] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await axios.get(`/api/public/tutors/${id}`);
        setTutor(data);
      } catch {
        setTutor(null);
      }
    })();
  }, [id]);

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
              <h2 className="card-title">How tutor matching works</h2>
              <p className="profile-bio">MENYA reviews every learner's matching questionnaire, then an admin assigns the right tutor. Learners do not pick their own tutor, so every match is vetted.</p>
              <ol className="form-stack" style={{ paddingLeft: '1.1rem', listStyle: 'decimal' }}>
                <li>Create your learner account and choose Primary or Secondary.</li>
                <li>Answer short professional questions about difficulties, goals, confidence and schedule.</li>
                <li>The admin confirms your tutor and meeting time. Contact MENYA for payment details.</li>
                <li>Lessons happen at your home, one-on-one, and you can message your tutor here.</li>
              </ol>
              <Link to={user ? '/dashboard?tab=mytutor' : '/register'} className="btn btn-dark btn-block">
                {user ? 'Go to My Tutor' : 'Create learner account'}
              </Link>
              {!user && (
                <p className="field-help">
                  Already have an account? <Link to="/login">{t('register.signIn')}</Link>
                </p>
              )}
              <p className="field-help">Tutors are assigned by MENYA only. Viewing a profile does not book a lesson.</p>
            </aside>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
