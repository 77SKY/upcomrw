import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { useLanguage } from '../context/LanguageContext';
import Icon from '../components/ui/Icon';

const services = [
  { titleKey: 'services.one.title', icon: 'user', descKey: 'services.one.desc', featurePrefix: 'services.one', count: 5 },
  { titleKey: 'services.group.title', icon: 'users', descKey: 'services.group.desc', featurePrefix: 'services.group', count: 5 },
  { titleKey: 'services.test.title', icon: 'clipboard', descKey: 'services.test.desc', featurePrefix: 'services.test', count: 0 },
  { titleKey: 'services.homework.title', icon: 'book', descKey: 'services.homework.desc', featurePrefix: 'services.homework', count: 5 },
  { titleKey: 'services.online.title', icon: 'monitor', descKey: 'services.online.desc', featurePrefix: 'services.online', count: 5 },
  { titleKey: 'services.coaching.title', icon: 'target', descKey: 'services.coaching.desc', featurePrefix: 'services.coaching', count: 5 },
];

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export default function ServicesPage() {
  const { t } = useLanguage();
  return (
    <div className="app-site">
      <Navbar />

      <main id="main">
        <section className="page-hero">
          <div className="container center">
            <p className="eyebrow">{t('services.eyebrow')}</p>
            <h1>{t('services.title')}</h1>
            <p>{t('services.lead')}</p>
          </div>
        </section>

        <section className="section">
          <div className="container">
            <div className="service-grid">
              {services.map((service) => {
                const features = Array.from({ length: service.count }, (_, i) => `${service.featurePrefix}.f${i + 1}`);
                return (
                  <article className="service-card" key={service.titleKey}>
                    <div className="service-icon" aria-hidden="true"><Icon name={service.icon} /></div>
                    <h2>{t(service.titleKey)}</h2>
                    <p>{t(service.descKey)}</p>
                    {features.length > 0 && (
                      <ul className="feature-list">
                        {features.map((feature) => (
                          <li key={feature}><span className="check"><CheckIcon /></span><span>{t(feature)}</span></li>
                        ))}
                      </ul>
                    )}
                  </article>
                );
              })}
            </div>

            <div className="about-panel center">
              <div className="feature-grid">
                <div>
                  <img className="about-logo" src="/logo.png" alt="MENYA" />
                  <h2>{t('services.about.title')}</h2>
                </div>
                <div>
                  <p>{t('services.about.p1')}</p>
                  <p>{t('services.about.p2')}</p>
                </div>
              </div>
            </div>

            <div className="guarantee" style={{ marginTop: '64px' }}>
              <div>
                <p className="eyebrow">{t('services.cta.eyebrow')}</p>
                <h2>{t('services.cta.title')}</h2>
                <p>{t('services.cta.text')}</p>
              </div>
              <Link className="btn btn-dark" to="/register">{t('services.cta.button')}</Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
