import { Link } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import Icon from './ui/Icon';

export default function Footer() {
  const { t } = useLanguage();

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <Link className="brand" to="/" aria-label="MENYA home">
              <span className="brand-mark" aria-hidden="true"><img src="/logo.png" alt="" /></span>
              <span className="brand-text"><span className="brand-mena">MENYA</span> <span className="brand-plus">Plus</span></span>
            </Link>
            <p>{t('footer.tagline')}</p>
          </div>
          <div className="footer-col">
            <h4>{t('footer.about')}</h4>
            <Link to="/services">{t('footer.services')}</Link>
            <Link to="/">{t('footer.howItWorks')}</Link>
            <Link to="/register">{t('footer.getStarted')}</Link>
          </div>
          <div className="footer-col">
            <h4>{t('footer.forStudents')}</h4>
            <Link to="/register">{t('footer.createAccount')}</Link>
            <Link to="/login">{t('footer.signIn')}</Link>
            <Link to="/dashboard">{t('footer.dashboard')}</Link>
          </div>
          <div className="footer-col">
            <h4>{t('footer.contactUs')}</h4>
            <div className="footer-contact">
              <div><Icon name="mail" size={15} /> menya@gmail.com</div>
              <div><Icon name="phone" size={15} /> 079 064 7563</div>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <span>{t('footer.rights')}</span>
          <span>{t('footer.motto')}</span>
        </div>
      </div>
    </footer>
  );
}
