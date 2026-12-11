import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import LanguageSwitcher from './LanguageSwitcher';
import Icon from './ui/Icon';
import { useState, useEffect } from 'react';
import axios from 'axios';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { t } = useLanguage();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [unread, setUnread] = useState({ unreadNotifications: 0, pendingReports: 0, unreadMessages: 0 });

  useEffect(() => {
    if (!user) return;
    const fetchUnread = () => {
      axios.get('/api/notifications/unread-count')
        .then(res => setUnread(res.data))
        .catch(() => {});
    };
    fetchUnread();
    const interval = setInterval(fetchUnread, 15000);
    return () => clearInterval(interval);
  }, [user]);

  const totalUnread = (unread.unreadNotifications || 0) + (unread.pendingReports || 0) + (unread.unreadMessages || 0);
  const closeMenu = () => setMenuOpen(false);
  const isActive = (path) => location.pathname === path ? 'is-active' : '';

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="site-header">
        <div className="container nav">
        <Link to="/" className="brand" onClick={closeMenu} aria-label="MENYA home">
          <span className="brand-mark" aria-hidden="true"><img src="/logo.png" alt="" /></span>
          <span className="brand-text"><span className="brand-mena">MENYA</span> <span className="brand-plus">Plus</span></span>
        </Link>

        <nav className={`nav-links ${menuOpen ? 'open' : ''}`} aria-label="Primary">
          <Link className={isActive('/')} to="/" onClick={closeMenu}>{t('nav.home')}</Link>
          <Link className={isActive('/services')} to="/services" onClick={closeMenu}>{t('nav.services')}</Link>
          <Link className={isActive('/tutors')} to="/tutors" onClick={closeMenu}>{t('nav.tutors')}</Link>
          {user && <Link className={`nav-badge ${isActive('/dashboard')}`} to="/dashboard" onClick={closeMenu}>{t('nav.dashboard')}{totalUnread > 0 && <span>{totalUnread}</span>}</Link>}
          {user && user.role !== 'user' && <Link className={isActive('/hub')} to="/hub" onClick={closeMenu}>Learning Hub</Link>}
          {user?.role === 'admin' && <Link className={isActive('/admin')} to="/admin" onClick={closeMenu}>{t('nav.admin')}</Link>}
        </nav>

        <div className="nav-actions">
          <LanguageSwitcher />
          {user ? (
            <>
              <span className="avatar-initial" aria-hidden="true">{user.name?.charAt(0).toUpperCase()}</span>
              {user.role === 'admin' && <span className="role-pill">Admin</span>}
              <button className="link-button" onClick={() => { logout(); closeMenu(); }}>{t('nav.logout')}</button>
            </>
          ) : (
            <>
              <Link className="btn btn-outline btn-sm" to="/login" onClick={closeMenu}>{t('nav.login')}</Link>
              <Link className="btn btn-dark btn-sm" to="/register" onClick={closeMenu}>{t('nav.getStarted')}</Link>
            </>
          )}
          <button className="theme-toggle" onClick={toggleTheme} title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} aria-label="Toggle color theme" type="button">
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
          </button>
          <button className="menu-toggle" aria-label="Toggle menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(open => !open)}>
            <span /><span /><span />
          </button>
        </div>
        </div>
      </header>
    </>
  );
}
