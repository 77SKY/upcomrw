import { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('token'));
  const [loading, setLoading] = useState(true);
  const [deactivatedInfo, setDeactivatedInfo] = useState(null);

  useEffect(() => {
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      axios.get('/api/auth/me')
        .then(res => setUser(res.data))
        .catch(err => {
          if (err.response?.data?.deactivated) setDeactivatedInfo(err.response.data);
          localStorage.removeItem('token');
          setToken(null);
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [token]);

  const authenticate = (nextToken, nextUser) => {
    localStorage.setItem('token', nextToken);
    axios.defaults.headers.common['Authorization'] = `Bearer ${nextToken}`;
    setToken(nextToken);
    setUser(nextUser);
  };

  const login = async (email, password) => {
    const res = await axios.post('/api/auth/login', { email, password }).catch(err => {
      if (err.response?.data?.deactivated) setDeactivatedInfo(err.response.data);
      throw err;
    });
    localStorage.setItem('token', res.data.token);
    axios.defaults.headers.common['Authorization'] = `Bearer ${res.data.token}`;
    setToken(res.data.token);
    setUser(res.data.user);
    return res.data;
  };

  const register = async (name, email, password, role) => {
    const body = typeof name === 'object' ? name : { name, email, password, role };
    const res = await axios.post('/api/auth/register', body);
    localStorage.setItem('token', res.data.token);
    axios.defaults.headers.common['Authorization'] = `Bearer ${res.data.token}`;
    setToken(res.data.token);
    setUser(res.data.user);
    return res.data;
  };

  const logout = () => {
    localStorage.removeItem('token');
    delete axios.defaults.headers.common['Authorization'];
    setToken(null);
    setUser(null);
    setDeactivatedInfo(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, authenticate, deactivatedInfo, clearDeactivated: () => setDeactivatedInfo(null), setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() { return useContext(AuthContext); }
