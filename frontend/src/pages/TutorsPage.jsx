import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import Icon from '../components/ui/Icon';
import { useLanguage } from '../context/LanguageContext';

export default function TutorsPage() {
  const { t } = useLanguage();
  const [searchParams] = useSearchParams();
  const [tutors, setTutors] = useState([]);
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [subject, setSubject] = useState(searchParams.get('subject') || '');
  const [level, setLevel] = useState(searchParams.get('level') || '');
  const [loading, setLoading] = useState(true);

  const load = async (event, overrides) => {
    if (event) event.preventDefault();
    const query = {
      q: overrides?.q ?? q,
      subject: overrides?.subject ?? subject,
      level: overrides?.level ?? level,
    };
    setLoading(true);
    try {
      const { data } = await axios.get('/api/public/tutors', { params: query });
      setTutors(Array.isArray(data) ? data : []);
    } catch {
      setTutors([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const nextQ = searchParams.get('q') || '';
    const nextSubject = searchParams.get('subject') || '';
    const nextLevel = searchParams.get('level') || '';
    setQ(nextQ);
    setSubject(nextSubject);
    setLevel(nextLevel);
    load(null, { q: nextQ, subject: nextSubject, level: nextLevel });
  }, [searchParams]);

  return (
    <div className="app-site">
      <Navbar />
      <main id="main">
        <section className="page-hero">
          <div className="container">
            <p className="eyebrow">{t('tutors.eyebrow')}</p>
            <h1>{t('tutors.title')}</h1>
            <p>{t('tutors.lead')}</p>
          </div>
        </section>

        <section className="section">
          <div className="container">
            <form className="card filter-bar" onSubmit={load} role="search">
              <label className="auth-label">
                {t('tutors.searchPlaceholder')}
                <span className="search-field">
                  <Icon name="search" size={17} />
                  <input
                    className="field"
                    value={q}
                    onChange={(event) => setQ(event.target.value)}
                    placeholder={t('tutors.searchPlaceholder')}
                    aria-label={t('tutors.searchPlaceholder')}
                  />
                </span>
              </label>
              <label className="auth-label">
                {t('tutors.subjectPlaceholder')}
                <input
                  className="field"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  placeholder={t('tutors.subjectPlaceholder')}
                  aria-label={t('tutors.subjectPlaceholder')}
                />
              </label>
              <label className="auth-label">
                {t('home.search.levelLabel')}
                <select
                  className="field"
                  value={level}
                  onChange={(event) => setLevel(event.target.value)}
                  aria-label={t('home.search.levelLabel')}
                >
                  <option value="">{t('home.search.level.any')}</option>
                  <option value="Primary">{t('home.search.level.primary')}</option>
                  <option value="Secondary">{t('home.search.level.secondary')}</option>
                  <option value="Exam preparation">{t('home.search.level.exam')}</option>
                </select>
              </label>
              <button className="btn btn-dark" type="submit">
                <Icon name="search" size={16} />
                {t('tutors.search')}
              </button>
            </form>

            {loading ? (
              <div className="empty-state">{t('tutors.loading')}</div>
            ) : tutors.length ? (
              <div className="tutor-grid">
                {tutors.map((tutor) => (
                  <article className="card card-hover tutor-card" key={tutor.id}>
                    <div className="tutor-card-head">
                      {tutor.avatar_url ? (
                        <img className="avatar-photo avatar-lg" src={tutor.avatar_url} alt="" />
                      ) : (
                        <span className="avatar-initial avatar-lg" aria-hidden="true">
                          {tutor.name?.[0]?.toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <h2 className="card-title">{tutor.name}</h2>
                        <p className="tutor-subject">{tutor.subject}</p>
                      </div>
                    </div>

                    <p className="tutor-bio">{tutor.headline || tutor.bio || t('tutors.fallbackBio')}</p>

                    <dl className="tutor-meta">
                      <div><dt>{t('tutors.rating')}</dt><dd><Icon name="star" size={13} /> {Number(tutor.rating_avg || 0).toFixed(1)} ({tutor.rating_count || 0})</dd></div>
                    </dl>

                    <Link to={`/tutors/${tutor.id}`} className="btn btn-outline btn-sm btn-block">
                      {t('tutors.viewProfile')}
                      <Icon name="arrow-right" size={15} />
                    </Link>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-state">{t('tutors.noTutors')}</div>
            )}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
