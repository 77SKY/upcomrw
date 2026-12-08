import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { useLanguage } from '../context/LanguageContext';
import Icon from '../components/ui/Icon';
import Reveal from '../components/ui/Reveal';
import CountUp from '../components/ui/CountUp';
import heroImage from '../assets/tutoring-hero.svg';

const quotes = [
  { key: 'home.quote.1', author: 'Malcolm X' },
  { key: 'home.quote.2', author: 'B.B. King' },
  { key: 'home.quote.3', author: 'Benjamin Franklin' },
  { key: 'home.quote.4', author: 'Steve Jobs' },
  { key: 'home.quote.5', author: 'Mahatma Gandhi' },
  { key: 'home.quote.6', author: 'Helen Hayes' },
];

const studyTips = [
  { titleKey: 'home.tip.1.title', descKey: 'home.tip.1.desc', icon: 'calendar' },
  { titleKey: 'home.tip.2.title', descKey: 'home.tip.2.desc', icon: 'brain' },
  { titleKey: 'home.tip.3.title', descKey: 'home.tip.3.desc', icon: 'pen' },
  { titleKey: 'home.tip.4.title', descKey: 'home.tip.4.desc', icon: 'message' },
  { titleKey: 'home.tip.5.title', descKey: 'home.tip.5.desc', icon: 'clock' },
  { titleKey: 'home.tip.6.title', descKey: 'home.tip.6.desc', icon: 'sparkles' },
];

const tutorTypes = [
  { titleKey: 'home.tutorType.teacher.title', descKey: 'home.tutorType.teacher.desc', icon: 'graduation' },
  { titleKey: 'home.tutorType.university.title', descKey: 'home.tutorType.university.desc', icon: 'user' },
  { titleKey: 'home.tutorType.highschool.title', descKey: 'home.tutorType.highschool.desc', icon: 'star' },
];

const studentLevels = [
  { titleKey: 'home.level.primary.title', descKey: 'home.level.primary.desc', icon: 'book' },
  { titleKey: 'home.level.secondary.title', descKey: 'home.level.secondary.desc', icon: 'graduation' },
];

const stats = [
  { value: '10K+', labelKey: 'home.stats.students' },
  { value: '500+', labelKey: 'home.stats.tutors' },
  { value: '98%', labelKey: 'home.stats.satisfaction' },
  { value: '50+', labelKey: 'home.stats.subjects' },
];

const steps = [
  { num: '01', titleKey: 'home.step1.title', textKey: 'home.step1.text', icon: 'user' },
  { num: '02', titleKey: 'home.step2.title', textKey: 'home.step2.text', icon: 'calendar' },
  { num: '03', titleKey: 'home.step3.title', textKey: 'home.step3.text', icon: 'chart' },
];

const promises = ['home.promise.1', 'home.promise.2', 'home.promise.3'];

const subjects = [
  { key: 'home.search.math', value: 'Mathematics' },
  { key: 'home.search.english', value: 'English' },
  { key: 'home.search.science', value: 'Science' },
  { key: 'home.search.physics', value: 'Physics' },
  { key: 'home.search.kinyarwanda', value: 'Kinyarwanda' },
  { key: 'home.search.french', value: 'French' },
];

const levels = [
  { key: 'home.search.level.primary', value: 'Primary' },
  { key: 'home.search.level.secondary', value: 'Secondary' },
  { key: 'home.search.level.exam', value: 'Exam preparation' },
];

const schoolTypes = [
  { key: 'home.schools.1', icon: 'book' },
  { key: 'home.schools.2', icon: 'graduation' },
];

const faqs = [
  { q: 'home.faq.q1', a: 'home.faq.a1' },
  { q: 'home.faq.q2', a: 'home.faq.a2' },
  { q: 'home.faq.q3', a: 'home.faq.a3' },
  { q: 'home.faq.q4', a: 'home.faq.a4' },
  { q: 'home.faq.q5', a: 'home.faq.a5' },
];

const menyaPrompts = ['home.menya.prompt1', 'home.menya.prompt2', 'home.menya.prompt3'];

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function Arrow() {
  return <span aria-hidden="true">→</span>;
}

export default function HomePage() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [quoteIndex, setQuoteIndex] = useState(0);
  const [fade, setFade] = useState(true);
  const [subject, setSubject] = useState('');
  const [level, setLevel] = useState('');
  const [featuredTutors, setFeaturedTutors] = useState([]);
  const [featuredLoading, setFeaturedLoading] = useState(true);
  const heroRef = useRef(null);

  const title = t('home.title');
  const titleWords = title.trim().split(/\s+/);
  const accentCount = Math.min(2, Math.max(1, titleWords.length - 1));
  const titleLead = titleWords.slice(0, titleWords.length - accentCount).join(' ');
  const titleAccent = titleWords.slice(titleWords.length - accentCount).join(' ');

  const goSearch = (value) => {
    const term = String(value || '').trim();
    navigate(term ? `/tutors?subject=${encodeURIComponent(term)}` : '/tutors');
  };

  const submitSearch = (event) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (subject.trim()) params.set('subject', subject.trim());
    if (level) params.set('level', level);
    const query = params.toString();
    navigate(query ? `/tutors?${query}` : '/tutors');
  };

  const openMenya = (prompt, options = {}) => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('menya:open', {
      detail: { ...(prompt ? { prompt } : {}), ...(options.send ? { send: true } : {}) },
    }));
  };

  useEffect(() => {
    let active = true;
    axios.get('/api/public/tutors', { params: { sort: 'rating' } })
      .then(({ data }) => {
        if (!active) return;
        setFeaturedTutors((Array.isArray(data) ? data : []).slice(0, 3));
      })
      .catch(() => {
        if (active) setFeaturedTutors([]);
      })
      .finally(() => {
        if (active) setFeaturedLoading(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setFade(false);
      setTimeout(() => {
        setQuoteIndex(prev => (prev + 1) % quotes.length);
        setFade(true);
      }, 500);
    }, 6000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const reduce = typeof window !== 'undefined' && window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return undefined;
    const el = heroRef.current;
    if (!el) return undefined;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        el.style.setProperty('--hp-parallax', `${Math.min(window.scrollY || 0, 480)}px`);
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="app-site">
      <Navbar />

      <main id="main">
        <section className="hp-hero" ref={heroRef}>
          <div className="container hp-hero-inner">
            <div className="hp-hero-copy">
              <span className="hp-pill"><span className="hp-pill-dot" />{t('home.eyebrow')}</span>
              <h1 className="hp-title">{titleLead ? `${titleLead} ` : ''}<span className="hp-title-accent">{titleAccent}</span></h1>
              <p className="hp-lead">{t('home.lead')}</p>
              <form className="hp-search" onSubmit={submitSearch} role="search">
                <label className="hp-search-field">
                  <Icon name="book" size={18} />
                  <span className="hp-search-control">
                    <span className="hp-search-caption">{t('home.search.subjectLabel')}</span>
                    <select
                      value={subject}
                      onChange={(event) => setSubject(event.target.value)}
                      aria-label={t('home.search.subjectLabel')}
                    >
                      <option value="">{t('home.search.anySubject')}</option>
                      {subjects.map((item) => <option key={item.value} value={item.value}>{t(item.key)}</option>)}
                    </select>
                  </span>
                </label>
                <label className="hp-search-field">
                  <Icon name="graduation" size={18} />
                  <span className="hp-search-control">
                    <span className="hp-search-caption">{t('home.search.levelLabel')}</span>
                    <select
                      value={level}
                      onChange={(event) => setLevel(event.target.value)}
                      aria-label={t('home.search.levelLabel')}
                    >
                      <option value="">{t('home.search.level.any')}</option>
                      {levels.map((item) => <option key={item.value} value={item.value}>{t(item.key)}</option>)}
                    </select>
                  </span>
                </label>
                <button className="btn btn-dark btn-shine hp-search-submit" type="submit">
                  <Icon name="search" size={16} />
                  {t('home.search.action')}
                </button>
              </form>
              <div className="hp-search-chips">
                <span>{t('home.search.popular')}</span>
                {subjects.slice(0, 4).map((item) => (
                  <button key={item.value} type="button" className="hp-chip" onClick={() => goSearch(item.value)}>{t(item.key)}</button>
                ))}
              </div>
              <div className="hp-actions">
                <Link className="btn btn-dark btn-shine" to="/register">{t('home.startFree')} <Arrow /></Link>
                <Link className="btn btn-light" to="/services">{t('home.exploreServices')}</Link>
              </div>
              <div className="hp-trust" aria-label={t('home.trust.aria')}>
                <div className="hp-avatars" aria-hidden="true">
                  <span className="hp-avatar">A</span>
                  <span className="hp-avatar">M</span>
                  <span className="hp-avatar">S</span>
                  <span className="hp-avatar hp-avatar-more">+</span>
                </div>
                <div className="hp-trust-copy">
                  <span className="hp-stars" aria-hidden="true">
                    {Array.from({ length: 5 }).map((_, index) => <Icon key={index} name="star" size={13} fill="currentColor" />)}
                  </span>
                  <span>{t('home.trust.rating')}</span>
                  <span className="hp-trust-dot" aria-hidden="true" />
                  <span>{t('home.trust.learners')}</span>
                </div>
              </div>
              <div className="hp-checks">
                <span><CheckIcon /> {t('home.badge.expert')}</span>
                <span><CheckIcon /> {t('home.badge.personalized')}</span>
                <span><CheckIcon /> {t('home.badge.tracking')}</span>
              </div>
            </div>

            <div className="hp-hero-visual">
              <div className="hp-hero-image">
                <img src={heroImage} alt={t('home.heroAlt')} />
              </div>
              <div className="hp-float hp-float-a">
                <span className="hp-float-icon"><Icon name="graduation" size={20} /></span>
                <div><strong>{t('home.badge.expert')}</strong><span>{t('home.sticker.support')}</span></div>
              </div>
              <div className="hp-float hp-float-b">
                <div className="hp-float-badge">{t('home.guarantee.badge1')}</div>
                <div><strong>{t('home.stats.satisfaction')}</strong><span>{t('home.sticker.satisfaction')}</span></div>
              </div>
              <div className="hp-float hp-float-c"><Icon name="sparkles" size={16} /> {t('home.sticker.oneOnOne')}</div>
            </div>
          </div>

          <div className="container hp-stats">
            {stats.map((stat) => (
              <div className="hp-stat" key={stat.labelKey}>
                <div className="hp-stat-value"><CountUp value={stat.value} /></div>
                <div className="hp-stat-label">{t(stat.labelKey)}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="hp-schools" aria-label={t('home.schools.eyebrow')}>
          <div className="container hp-schools-inner">
            <div className="hp-schools-label">
              <p className="eyebrow">{t('home.schools.eyebrow')}</p>
              <p>{t('home.schools.lead')}</p>
            </div>
            <div className="hp-school-logos">
              {schoolTypes.map((school) => (
                <span className="hp-school-mark" key={school.key}>
                  <Icon name={school.icon} size={16} />
                  {t(school.key)}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="section hp-featured" id="featured">
          <div className="container">
            <div className="hp-head">
              <div>
                <p className="eyebrow">{t('home.featured.eyebrow')}</p>
                <h2 className="section-title">{t('home.featured.title')}</h2>
                <p className="section-lead">{t('home.featured.lead')}</p>
              </div>
              <Link className="btn btn-outline" to="/tutors">{t('home.featured.cta')} <Arrow /></Link>
            </div>
            {featuredLoading ? (
              <div className="hp-featured-grid" aria-busy="true">
                {[0, 1, 2].map((key) => (
                  <div className="hp-feat-card hp-feat-skeleton" key={key}>
                    <span className="skeleton hp-feat-skel-avatar" />
                    <span className="skeleton hp-feat-skel-line" />
                    <span className="skeleton hp-feat-skel-line is-short" />
                    <span className="skeleton hp-feat-skel-block" />
                  </div>
                ))}
              </div>
            ) : featuredTutors.length ? (
              <div className="hp-featured-grid">
                {featuredTutors.map((tutor, index) => {
                  const rating = Number(tutor.rating_avg || 0);
                  return (
                    <Reveal as="article" className="hp-feat-card" key={tutor.id} delay={index * 70}>
                      <div className="hp-feat-head">
                        {tutor.avatar_url ? (
                          <img className="hp-feat-avatar" src={tutor.avatar_url} alt="" loading="lazy" />
                        ) : (
                          <span className="hp-feat-avatar hp-feat-avatar-fallback" aria-hidden="true">
                            {tutor.name?.[0]?.toUpperCase() || 'M'}
                          </span>
                        )}
                        <div className="hp-feat-identity">
                          <h3>{tutor.name}</h3>
                          <p>{tutor.subject || t('home.featured.fallbackSubject')}</p>
                        </div>
                        {tutor.is_verified && (
                          <span className="hp-feat-verified" title={t('home.featured.verified')}>
                            <Icon name="shield" size={13} />
                          </span>
                        )}
                      </div>
                      <p className="hp-feat-headline">{tutor.headline || tutor.bio || t('home.featured.fallbackSubject')}</p>
                      <div className="hp-feat-rating">
                        <span className="hp-feat-stars" aria-hidden="true">
                          {Array.from({ length: 5 }).map((_, star) => (
                            <Icon
                              key={star}
                              name="star"
                              size={13}
                              fill="currentColor"
                              className={star < Math.round(rating) ? '' : 'is-off'}
                            />
                          ))}
                        </span>
                        <strong>{rating.toFixed(1)}</strong>
                        <span>({tutor.rating_count || 0} {t('home.featured.reviews')})</span>
                      </div>
                      <div className="hp-feat-footer">
                        <Link className="btn btn-outline btn-sm" to={`/tutors/${tutor.id}`}>
                          {t('home.featured.view')}
                          <Icon name="arrow-right" size={14} />
                        </Link>
                      </div>
                    </Reveal>
                  );
                })}
              </div>
            ) : (
              <div className="hp-featured-empty">
                <p>{t('home.featured.empty')}</p>
                <Link className="btn btn-dark btn-shine" to="/tutors">{t('home.featured.cta')} <Arrow /></Link>
              </div>
            )}
          </div>
        </section>

        <section className="hp-menya" id="menya">
          <div className="container hp-menya-inner">
            <div className="hp-menya-copy">
              <span className="hp-pill hp-pill-warm"><Icon name="sparkles" size={14} /> {t('home.menya.badge')}</span>
              <p className="eyebrow">{t('home.menya.eyebrow')}</p>
              <h2 className="section-title">{t('home.menya.title')}</h2>
              <p className="hp-menya-lead">{t('home.menya.lead')}</p>
              <div className="hp-menya-prompts">
                {menyaPrompts.map((key) => (
                  <button type="button" className="hp-menya-prompt" key={key} onClick={() => openMenya(t(key))}>
                    <Icon name="message" size={14} />
                    {t(key)}
                  </button>
                ))}
              </div>
              <div className="hp-actions">
                <button type="button" className="btn btn-warm btn-shine" onClick={() => openMenya()}>
                  <Icon name="sparkles" size={17} />
                  {t('home.menya.cta')}
                </button>
                <span className="hp-menya-note">{t('home.menya.note')}</span>
              </div>
            </div>
            <div className="hp-chat" aria-label={t('home.menya.title')}>
              <div className="hp-chat-head">
                <span className="hp-chat-avatar" aria-hidden="true">M</span>
                <div className="hp-chat-title">
                  <strong>Menya</strong>
                  <span><span className="hp-chat-status" /> Online</span>
                </div>
                <span className="hp-chat-badge"><Icon name="sparkles" size={12} /> AI</span>
              </div>
              <div className="hp-chat-body">
                <div className="hp-chat-bubble is-bot">{t('home.menya.mock.greeting')}</div>
                <div className="hp-chat-bubble is-user">{t('home.menya.prompt1')}</div>
                <div className="hp-chat-bubble is-bot">{t('home.menya.mock.reply')}</div>
                <div className="hp-chat-typing" aria-hidden="true"><span /><span /><span /></div>
              </div>
              <div className="hp-chat-input">
                <button type="button" className="hp-chat-input-open" onClick={() => openMenya()}>
                  Ask Menya anything...
                </button>
                <button
                  type="button"
                  className="hp-chat-send"
                  onClick={() => openMenya(t('home.menya.prompt1'), { send: true })}
                  aria-label={t('home.menya.cta')}
                >
                  <Icon name="send" size={15} />
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="section hp-tips" id="tips">
          <div className="container">
            <div className="hp-head">
              <div>
                <p className="eyebrow">{t('home.tips.eyebrow')}</p>
                <h2 className="section-title">{t('home.tips.title')}</h2>
                <p className="section-lead">{t('home.tips.lead')}</p>
              </div>
              <Link className="btn btn-outline" to="/services">{t('home.tips.cta')} <Arrow /></Link>
            </div>
            <div className="hp-tip-grid">
              {studyTips.map((tip, index) => (
                <Reveal as="article" className={`hp-tip-card ${index === 0 ? 'is-feature' : ''}`} key={tip.titleKey} delay={index * 60}>
                  <div className="hp-tip-top">
                    <span className="hp-tip-icon"><Icon name={tip.icon} size={20} /></span>
                    <span className="hp-tip-index">{String(index + 1).padStart(2, '0')}</span>
                  </div>
                  <h3>{t(tip.titleKey)}</h3>
                  <p>{t(tip.descKey)}</p>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section className="section hp-tutor-section" id="tutors">
          <div className="container">
            <div className="hp-head">
              <div>
                <p className="eyebrow">{t('home.tutors.eyebrow')}</p>
                <h2 className="section-title">{t('home.tutors.title')}</h2>
                <p className="section-lead">{t('home.tutors.lead')}</p>
              </div>
              <Link className="btn btn-outline" to="/tutors">{t('home.tutors.cta')} <Arrow /></Link>
            </div>
            <div className="hp-tutor-types">
              {tutorTypes.map((type, index) => (
                <Reveal as="article" className="hp-tutor-card" key={type.titleKey} delay={index * 70}>
                  <span className="hp-tutor-number">{String(index + 1).padStart(2, '0')}</span>
                  <span className="hp-tutor-icon"><Icon name={type.icon} size={26} /></span>
                  <h3>{t(type.titleKey)}</h3>
                  <p>{t(type.descKey)}</p>
                </Reveal>
              ))}
            </div>

            <div className="hp-levels">
              <div className="hp-levels-head">
                <p className="eyebrow">{t('home.levels.eyebrow')}</p>
                <h3 className="hp-levels-title">{t('home.levels.title')}</h3>
                <p className="section-lead">{t('home.levels.lead')}</p>
              </div>
              <div className="hp-level-grid">
                {studentLevels.map((level, index) => (
                  <Reveal as="article" className="hp-level-card" key={level.titleKey} delay={index * 70}>
                    <span className="hp-level-icon"><Icon name={level.icon} size={24} /></span>
                    <div>
                      <h3>{t(level.titleKey)}</h3>
                      <p>{t(level.descKey)}</p>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="hp-how" id="how">
          <div className="container">
            <div className="hp-how-head">
              <p className="eyebrow">{t('home.how.eyebrow')}</p>
              <h2 className="section-title">{t('home.how.title')}</h2>
              <p className="section-lead">{t('home.how.lead')}</p>
            </div>
            <div className="hp-timeline">
              {steps.map((step, index) => (
                <Reveal as="article" className="hp-step" key={step.num} delay={index * 80}>
                  <div className="hp-step-marker">
                    <span className="hp-step-num">{step.num}</span>
                    <span className="hp-step-icon"><Icon name={step.icon} size={20} /></span>
                  </div>
                  <div className="hp-step-body">
                    <h3>{t(step.titleKey)}</h3>
                    <p>{t(step.textKey)}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section className="section">
          <div className="container hp-why">
            <div className="hp-why-copy">
              <p className="eyebrow">{t('home.why.eyebrow')}</p>
              <h2 className="section-title">{t('home.why.title')}</h2>
              <p className="section-lead">{t('home.why.lead')}</p>
              <ul className="hp-promise-list">
                {promises.map((promise) => (
                  <li key={promise}><span className="hp-check"><CheckIcon /></span><span>{t(promise)}</span></li>
                ))}
              </ul>
            </div>
            <Reveal as="aside" className="hp-guarantee" delay={80}>
              <div className="hp-guarantee-badge">
                <strong>{t('home.guarantee.badge1')}</strong>
                <span>{t('home.guarantee.badge2')}</span>
              </div>
              <p className="eyebrow">{t('home.guarantee.eyebrow')}</p>
              <h2>{t('home.guarantee.title')}</h2>
              <p>{t('home.guarantee.text')}</p>
            </Reveal>
          </div>
        </section>

        <section className="section hp-stories" id="stories">
          <div className="container">
            <div className="hp-head">
              <div>
                <p className="eyebrow">{t('home.stories.eyebrow')}</p>
                <h2 className="section-title">{t('home.stories.title')}</h2>
                <p className="section-lead">{t('home.stories.lead')}</p>
              </div>
            </div>
            <div className="hp-story-grid">
              <Reveal as="article" className="hp-quote-card">
                <span className="hp-quote-mark" aria-hidden="true">“</span>
                <p className={`hp-quote ${fade ? '' : 'is-fading'}`}>{t(quotes[quoteIndex].key)}</p>
                <div className="hp-quote-who">
                  <span className="hp-quote-avatar" aria-hidden="true">{quotes[quoteIndex].author.charAt(0)}</span>
                  <div><strong>{quotes[quoteIndex].author}</strong><span>{t('home.quote.label')}</span></div>
                </div>
              </Reveal>
              <Reveal as="article" className="hp-story-card" delay={90}>
                <p>“{t('home.testimonial.1')}”</p>
                <div className="hp-quote-who">
                  <span className="hp-quote-avatar" aria-hidden="true">U</span>
                  <div><strong>{t('home.testimonial.who')}</strong><span>{t('home.testimonial.primary')}</span></div>
                </div>
              </Reveal>
              <Reveal as="article" className="hp-story-card" delay={160}>
                <p>“{t('home.testimonial.2')}”</p>
                <div className="hp-quote-who">
                  <span className="hp-quote-avatar" aria-hidden="true">S</span>
                  <div><strong>{t('home.testimonial.who')}</strong><span>{t('home.testimonial.secondary')}</span></div>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        <section className="section hp-faq-section" id="faq">
          <div className="container hp-faq">
            <div className="hp-faq-copy">
              <p className="eyebrow">{t('home.faq.eyebrow')}</p>
              <h2 className="section-title">{t('home.faq.title')}</h2>
              <p className="section-lead">{t('home.faq.lead')}</p>
              <button type="button" className="btn btn-outline hp-faq-ask" onClick={() => openMenya()}>
                <Icon name="sparkles" size={16} />
                {t('home.menya.cta')}
              </button>
            </div>
            <div className="hp-faq-list">
              {faqs.map((item, index) => (
                <Reveal as="details" className="hp-faq-item" key={item.q} delay={index * 50}>
                  <summary>
                    <span>{t(item.q)}</span>
                  </summary>
                  <p>{t(item.a)}</p>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section className="section">
          <div className="container">
            <div className="hp-cta">
              <div className="hp-cta-copy">
                <p className="eyebrow">{t('home.cta.eyebrow')}</p>
                <h2>{t('home.cta.title')}</h2>
                <p>{t('home.cta.text')}</p>
                <div className="hp-actions">
                  <Link className="btn btn-dark btn-shine" to="/register">{t('home.cta.create')} <Arrow /></Link>
                  <Link className="btn btn-light" to="/login">{t('home.cta.signIn')}</Link>
                </div>
              </div>
              <div className="hp-cta-visual" aria-hidden="true">
                <span className="hp-cta-ring" />
                <Icon name="graduation" size={64} />
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
