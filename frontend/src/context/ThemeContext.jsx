import { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';

const ThemeContext = createContext(null);

function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

export function ThemeProvider({ children }) {
  const { user } = useAuth();
  const storageKey = user?.id ? `theme:${user.id}` : 'theme:guest';
  const [theme, setTheme] = useState(() => localStorage.getItem(storageKey) || 'light');

  useEffect(() => {
    const saved = localStorage.getItem(storageKey) || 'light';
    setTheme(saved);
    applyTheme(saved);
  }, [storageKey]);

  const setThemeValue = (next) => {
    setTheme(next);
    localStorage.setItem(storageKey, next);
    applyTheme(next);
  };

  const toggleTheme = () => {
    setThemeValue(theme === 'dark' ? 'light' : 'dark');
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme: setThemeValue, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
