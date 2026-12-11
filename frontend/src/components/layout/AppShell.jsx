import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import LanguageSwitcher from '../LanguageSwitcher';
import Icon from '../ui/Icon';

const ROLE_KEYS = { user: 'shell.role.user', tutor: 'shell.role.tutor', parent: 'shell.role.parent', admin: 'shell.role.admin' };

export default function AppShell({ title, subtitle, navItems = [], activeKey, onNavigate, actions, children }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { t } = useLanguage();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, activeKey]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const role = t(ROLE_KEYS[user?.role] || 'shell.role.user');
  const initial = user?.name?.charAt(0).toUpperCase() || 'M';

  const navigate = (key) => {
    if (onNavigate) onNavigate(key);
    setOpen(false);
  };

  return (
    <div className="app-shell">
      <a className="skip-link" href="#app-main">{t('shell.skip')}</a>

      <header className="app-topbar">
        <div className="app-topbar-inner">
          <button
            type="button"
            className="app-menu-btn"
            onClick={() => setOpen((value) => !value)}
            aria-label={t('shell.toggleNav')}
            aria-expanded={open}
          >
            <Icon name={open ? 'close' : 'menu'} size={19} />
          </button>

          <Link to="/" className="app-brand" aria-label={t('shell.home')}>
            <span className="brand-mark" aria-hidden="true"><img src="/logo.png" alt="" /></span>
            <span className="app-brand-name brand-text"><span className="brand-mena">MENYA</span> <span className="brand-plus">Plus</span></span>
          </Link>

          <span className="app-topbar-divider" aria-hidden="true" />
          <div className="app-topbar-context">
            <span className="app-topbar-role">{role}</span>
            {title && <span className="app-topbar-title">{title}</span>}
          </div>

          <div className="app-topbar-actions">
            <LanguageSwitcher />
            <button className="theme-toggle" onClick={toggleTheme} aria-label={t('shell.theme')} type="button">
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
            </button>
            <div className="app-user">
              <span className="avatar-initial" aria-hidden="true">{initial}</span>
              <div className="app-user-meta">
                <span>{user?.name}</span>
                <span>{role}</span>
              </div>
              <button className="link-button" type="button" onClick={logout}>{t('nav.logout')}</button>
            </div>
          </div>
        </div>
      </header>

      <div className="app-frame">
        {open && <button type="button" className="app-overlay" aria-label={t('shell.closeNav')} onClick={() => setOpen(false)} />}

        <aside className={`app-sidebar ${open ? 'is-open' : ''}`} aria-label={t('shell.sectionNav')}>
          <div className="app-sidebar-profile">
            <span className="avatar-initial avatar-lg" aria-hidden="true">{initial}</span>
            <div>
              <p className="app-sidebar-name">{user?.name}</p>
              <p className="app-sidebar-role">{user?.email}</p>
            </div>
          </div>

          <nav className="app-sidebar-nav">
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`app-nav-item ${activeKey === item.key ? 'is-active' : ''}`}
                onClick={() => navigate(item.key)}
                aria-current={activeKey === item.key ? 'page' : undefined}
              >
                <Icon name={item.icon} path={item.path} className="app-nav-icon" size={18} />
                <span>{item.label}</span>
                {item.badge ? <span className="app-nav-badge">{item.badge}</span> : null}
              </button>
            ))}
          </nav>

          <div className="app-sidebar-footer">
            {user?.role !== 'user' && <Link className="app-side-link" to="/hub"><Icon name="sparkles" size={16} />{t('shell.hub')}</Link>}
            <Link className="app-side-link" to="/dashboard"><Icon name="dashboard" size={16} />{t('shell.dashboard')}</Link>
            {user?.role === 'admin' && <Link className="app-side-link" to="/admin"><Icon name="shield" size={16} />{t('shell.admin')}</Link>}
            <Link className="app-side-link" to="/"><Icon name="home" size={16} />{t('shell.mainSite')}</Link>
          </div>
        </aside>

        <main className="app-main" id="app-main">
          <div className="app-page-header">
            <div>
              <h1 className="app-page-title">{title}</h1>
              {subtitle && <p className="app-page-subtitle">{subtitle}</p>}
            </div>
            {actions && <div className="app-page-actions">{actions}</div>}
          </div>
          <div className="app-content">{children}</div>
        </main>
      </div>
    </div>
  );
}
