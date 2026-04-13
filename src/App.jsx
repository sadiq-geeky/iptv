import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './components/LoginPage';
import HomeScreen from './components/HomeScreen';
import MainApp from './components/MainApp';
import MoviesApp from './components/MoviesApp';
import SeriesApp from './components/SeriesApp';
import { buildM3UUrl } from './utils/m3u';
import './index.css';

const SESSION_KEY = 'iptv_session';

// Default credentials — auto-login
const DEFAULT_CREDS = {
  url: 'http://otv.to:8080',
  username: 'Hammystorepk3',
  password: 'Hammypk4',
};

function getSession() {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch { return null; }
}

export function saveSession(data) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(data));
}

export function clearSession() {
  sessionStorage.removeItem(SESSION_KEY);
}

// Wraps routes that require a logged-in session
function RequireAuth({ children }) {
  const session = getSession();
  if (!session) return <Navigate to="/login" replace />;
  return children;
}

// Attempts auto-login with default credentials
async function tryAutoLogin() {
  const { url, username, password } = DEFAULT_CREDS;
  try {
    const apiUrl = `${url}/player_api.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}`;
    const res = await fetch(apiUrl, { signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw new Error('Server error');

    const data = await res.json();
    if (data.user_info?.auth === 0 || data.user_info?.auth === '0') {
      throw new Error('Credentials expired or invalid');
    }

    const userInfo = data.user_info || {};
    const session = {
      url,
      username,
      password,
      userInfo,
      m3uUrl: buildM3UUrl(url, username, password),
    };

    saveSession(session);
    return true;
  } catch (err) {
    console.warn('Auto-login failed:', err.message);
    return false;
  }
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [autoLoginOk, setAutoLoginOk] = useState(false);

  useEffect(() => {
    async function init() {
      // If we already have a session, skip auto-login
      const existing = getSession();
      if (existing) {
        setAutoLoginOk(true);
        setReady(true);
        return;
      }

      // Try auto-login with default credentials
      const success = await tryAutoLogin();
      setAutoLoginOk(success);
      setReady(true);
    }
    init();
  }, []);

  if (!ready) {
    return (
      <>
        <div id="rotate-warning">
          <div className="rotate-content">
            <div className="rotate-phone">
              <div className="phone-body">
                <div className="phone-screen">📺</div>
              </div>
            </div>
            <h2>Rotate Your Device</h2>
            <p>Please switch to landscape mode for the best IPTV experience</p>
          </div>
        </div>
        <div className="loading-screen">
          <div className="big-spinner" />
          <p>Connecting…</p>
          <div className="progress-wrap"><div className="progress-bar" /></div>
        </div>
      </>
    );
  }

  return (
    <>
      {/* Portrait orientation warning — hidden by CSS in landscape */}
      <div id="rotate-warning">
        <div className="rotate-content">
          <div className="rotate-phone">
            <div className="phone-body">
              <div className="phone-screen">📺</div>
            </div>
          </div>
          <h2>Rotate Your Device</h2>
          <p>Please switch to landscape mode for the best IPTV experience</p>
        </div>
      </div>

      <BrowserRouter>
        <Routes>
          {/* Public — only reachable if auto-login failed */}
          <Route path="/login" element={<LoginPage />} />

          {/* Protected */}
          <Route path="/home" element={
            <RequireAuth><HomeScreen /></RequireAuth>
          } />
          <Route path="/live" element={
            <RequireAuth><MainApp /></RequireAuth>
          } />
          <Route path="/movies" element={
            <RequireAuth><MoviesApp /></RequireAuth>
          } />
          <Route path="/series" element={
            <RequireAuth><SeriesApp /></RequireAuth>
          } />

          {/* Default: go to home if logged in, login if not */}
          <Route path="*" element={
            autoLoginOk ? <Navigate to="/home" replace /> : <Navigate to="/login" replace />
          } />
        </Routes>
      </BrowserRouter>
    </>
  );
}
