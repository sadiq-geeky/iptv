import { useNavigate } from 'react-router-dom';
import { clearSession } from '../App';

const SESSION_KEY = 'iptv_session';

function getSession() {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch { return null; }
}

export default function HomeScreen() {
  const navigate = useNavigate();
  const session = getSession();
  const { username, userInfo = {} } = session || {};

  // API may return expiry as "expdate" or "exp_date"
  const expiryDate = userInfo?.expdate || userInfo?.exp_date || null;
  console.log('userInfo:', userInfo);

  function logout() {
    clearSession();
    navigate('/login');
  }

  const cards = [
    {
      id: 'live',
      icon: '📡',
      label: 'Live TV',
      description: 'Watch live channels in real time',
      gradient: 'linear-gradient(135deg, #6c63ff 0%, #3b3aff 100%)',
      glow: 'rgba(108,99,255,0.35)',
      badge: 'LIVE',
      route: '/live',
    },
    {
      id: 'movies',
      icon: '🎬',
      label: 'Movies',
      description: 'Browse and stream on-demand films',
      gradient: 'linear-gradient(135deg, #ff6b35 0%, #f7194a 100%)',
      glow: 'rgba(255,107,53,0.35)',
      badge: 'VOD',
      route: '/movies',
    },
    {
      id: 'series',
      icon: '🎭',
      label: 'Series',
      description: 'TV shows, seasons and episodes',
      gradient: 'linear-gradient(135deg, #00c9a7 0%, #0096c7 100%)',
      glow: 'rgba(0,201,167,0.35)',
      badge: 'TV',
      route: '/series',
    },
  ];

  return (
    <div className="home-page">
      <header className="home-header">
        <div className="home-logo">
          <div className="logo-icon">📺</div>
          <span>StreamVault</span>
        </div>
        <div className="home-user">
          <span className="home-username">👤 {username}</span>
          <button className="logout-btn" onClick={logout}>⏏ Disconnect</button>
        </div>
      </header>

      <div className="home-hero">
        <h1>What do you want to watch?</h1>
        <p>Choose your content type to get started</p>
      </div>

      <div className="home-cards">
        {cards.map(card => (
          <button
            key={card.id}
            className="home-card"
            style={{ '--card-gradient': card.gradient, '--card-glow': card.glow }}
            onClick={() => navigate(card.route)}
          >
            <div className="card-badge">{card.badge}</div>
            <div className="card-icon">{card.icon}</div>
            <h2 className="card-label">{card.label}</h2>
            <p className="card-desc">{card.description}</p>
            <div className="card-arrow">→</div>
          </button>
        ))}
      </div>

      <div className={`home-footer ${expiryDate ? 'has-expiry' : ''}`}>
        {expiryDate && (
          <span className="home-expiry-badge">
            📅 Expires {new Date(Number(expiryDate) * 1000).toLocaleDateString()}
          </span>
        )}
        <span>Connected to {session?.url}</span>
      </div>
    </div>
  );
}
