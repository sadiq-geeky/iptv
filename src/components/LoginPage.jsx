import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { saveSession } from '../App';
import { buildM3UUrl } from '../utils/m3u';

const CREDS_KEY = 'iptv_credentials';

export default function LoginPage() {
  const navigate = useNavigate();
  const saved = JSON.parse(localStorage.getItem(CREDS_KEY) || '{}');

  const [url, setUrl] = useState(saved.url || '');
  const [username, setUsername] = useState(saved.username || '');
  const [password, setPassword] = useState(saved.password || '');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    if (!url || !username || !password) { setError('All fields are required.'); return; }
    setLoading(true);
    setError('');

    const base = url.trim().replace(/\/$/, '');

    try {
      const apiUrl = `${base}/player_api.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}`;
      let userInfo = {};

      try {
        const res = await fetch(apiUrl, { signal: AbortSignal.timeout(12000) });
        if (res.ok) {
          const data = await res.json();
          if (data.user_info?.auth === 0 || data.user_info?.auth === '0') {
            throw new Error('Invalid username or password.');
          }
          userInfo = data.user_info || {};
        }
      } catch (innerErr) {
        // If it's an auth error re-throw, otherwise continue (server may not support player_api)
        if (innerErr.message === 'Invalid username or password.') throw innerErr;
      }

      const session = {
        url: base,
        username,
        password,
        userInfo,
        m3uUrl: buildM3UUrl(base, username, password),
      };

      localStorage.setItem(CREDS_KEY, JSON.stringify({ url: base, username, password }));
      saveSession(session);
      navigate('/home');
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-logo">
          <div className="logo-icon">📺</div>
          <div>
            <h1>StreamVault</h1>
            <span>IPTV Player</span>
          </div>
        </div>

        <h2>Connect to Server</h2>
        <p className="subtitle">Enter your IPTV provider credentials</p>

        {error && (
          <div className="error-banner">
            <span>⚠️</span>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} autoComplete="off">
          <div className="form-group">
            <label>Server URL</label>
            <div className="input-wrap">
              <input
                className="form-input"
                type="url"
                placeholder="http://provider.com:8080"
                value={url}
                onChange={e => setUrl(e.target.value)}
                disabled={loading}
                autoFocus
              />
              <span className="input-icon">🌐</span>
            </div>
          </div>

          <div className="form-group">
            <label>Username</label>
            <div className="input-wrap">
              <input
                className="form-input"
                type="text"
                placeholder="your_username"
                value={username}
                onChange={e => setUsername(e.target.value)}
                disabled={loading}
                autoComplete="off"
              />
              <span className="input-icon">👤</span>
            </div>
          </div>

          <div className="form-group">
            <label>Password</label>
            <div className="input-wrap">
              <input
                className="form-input"
                type={showPass ? 'text' : 'password'}
                placeholder="your_password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                disabled={loading}
                autoComplete="new-password"
              />
              <span className="input-icon">🔒</span>
              <button type="button" className="eye-btn" onClick={() => setShowPass(v => !v)} tabIndex={-1}>
                {showPass ? '🙈' : '👁️'}
              </button>
            </div>
          </div>

          <button className="btn-primary" type="submit" disabled={loading}>
            {loading && <span className="spinner" />}
            {loading ? 'Connecting…' : 'Connect'}
          </button>
        </form>
      </div>
    </div>
  );
}
