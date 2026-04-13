import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { clearSession } from '../App';
import VideoPlayer from './VideoPlayer';

const SESSION_KEY = 'iptv_session';
function getSession() {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch { return null; }
}

const SPECIAL_ALL = '__ALL__';
const SPECIAL_FAVORITES = '__FAVORITES__';

export default function MainApp() {
  const navigate = useNavigate();
  const { url, username, password, userInfo = {} } = getSession() || {};

  const [allChannels, setAllChannels] = useState([]);
  const [grouped, setGrouped] = useState({});
  const [catCounts, setCatCounts] = useState({});
  const [categories, setCategories] = useState([]);

  const [catSearch, setCatSearch] = useState('');
  const [chSearch, setChSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState(null);
  const [activeChannel, setActiveChannel] = useState(null);
  const [favorites, setFavorites] = useState(() => {
    try { return JSON.parse(localStorage.getItem('iptv_favorites') || '[]'); } catch { return []; }
  });

  useEffect(() => {
    localStorage.setItem('iptv_favorites', JSON.stringify(favorites));
  }, [favorites]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => { loadData(); }, []);

  async function api(action) {
    const res = await fetch(
      `${url}/player_api.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}&action=${action}`,
      { signal: AbortSignal.timeout(20000) }
    );
    if (!res.ok) throw new Error(`Server error ${res.status}`);
    return res.json();
  }

  async function loadData() {
    setLoading(true); setLoadError('');
    try {
      const [cats, streams] = await Promise.all([api('get_live_categories'), api('get_live_streams')]);
      const catMap = {};
      for (const c of cats) catMap[c.category_id] = c.category_name;

      const chs = streams.map(s => ({
        name: s.name, logo: s.stream_icon || '',
        group: catMap[s.category_id] || 'Uncategorized',
        stream_id: s.stream_id, num: s.num,
        url: `${url}/live/${encodeURIComponent(username)}/${encodeURIComponent(password)}/${s.stream_id}.${s.container_extension || 'm3u8'}`,
      }));

      const g = {};
      const counts = {};
      for (const ch of chs) {
        if (!g[ch.group]) g[ch.group] = [];
        g[ch.group].push(ch);
        counts[ch.group] = (counts[ch.group] || 0) + 1;
      }

      setAllChannels(chs);
      setGrouped(g);
      setCatCounts(counts);
      setCategories(Object.keys(g).sort());
    } catch (err) { setLoadError(err.message); }
    finally { setLoading(false); }
  }

  // Panel 1: filtered categories
  const filteredCats = categories.filter(c =>
    !catSearch || c.toLowerCase().includes(catSearch.toLowerCase())
  );

  // Panel 2: channels for selected category, filtered by chSearch
  const channelsInCat = useMemo(() => {
    if (selectedCat === SPECIAL_ALL) return allChannels;
    if (selectedCat === SPECIAL_FAVORITES) return allChannels.filter(ch => favorites.includes(ch.stream_id));
    return selectedCat ? (grouped[selectedCat] || []) : [];
  }, [selectedCat, allChannels, grouped, favorites]);

  const filteredChannels = channelsInCat.filter(ch =>
    !chSearch || ch.name.toLowerCase().includes(chSearch.toLowerCase())
  );

  function toggleFavorite(e, ch) {
    e.stopPropagation();
    setFavorites(prev =>
      prev.includes(ch.stream_id)
        ? prev.filter(id => id !== ch.stream_id)
        : [...prev, ch.stream_id]
    );
  }

  function pickChannel(ch) {
    setActiveChannel(ch);
  }

  function playNext() {
    if (!activeChannel || filteredChannels.length <= 1) return;
    const idx = filteredChannels.findIndex(c => c.stream_id === activeChannel.stream_id);
    const nextIdx = (idx + 1) % filteredChannels.length;
    setActiveChannel(filteredChannels[nextIdx]);
  }

  function playPrev() {
    if (!activeChannel || filteredChannels.length <= 1) return;
    const idx = filteredChannels.findIndex(c => c.stream_id === activeChannel.stream_id);
    const prevIdx = (idx - 1 + filteredChannels.length) % filteredChannels.length;
    setActiveChannel(filteredChannels[prevIdx]);
  }

  if (loading) return (
    <div className="loading-screen">
      <div className="big-spinner" /><p>Loading channels…</p>
      <div className="progress-wrap"><div className="progress-bar" /></div>
    </div>
  );
  if (loadError) return (
    <div className="loading-screen">
      <span style={{ fontSize: 40 }}>⚠️</span>
      <p style={{ color: 'var(--error)', maxWidth: 360, textAlign: 'center' }}>{loadError}</p>
      <button className="retry-btn" style={{ marginTop: 12 }} onClick={loadData}>↩ Retry</button>
      <button className="retry-btn" style={{ marginTop: 8 }} onClick={() => navigate('/home')}>← Home</button>
    </div>
  );

  return (
    <div className="app-layout">

      {/* ── Panel 1: Categories ── */}
      <div className="panel-cat">
        <div className="panel-header">
          <div className="panel-logo">
            <div className="logo-icon">📡</div>
            <span>Live TV</span>
          </div>
          <button className="logout-btn" onClick={() => navigate('/home')}>⌂</button>
        </div>
        <div className="panel-search">
          <div className="search-input-wrap">
            <span className="search-icon">🔍</span>
            <input className="search-input" placeholder="Search categories…"
              value={catSearch} onChange={e => setCatSearch(e.target.value)} />
          </div>
        </div>
        <div className="section-label">Quick</div>
        <div
          className={`cat-item ${selectedCat === SPECIAL_ALL ? 'active' : ''}`}
          onClick={() => { setSelectedCat(SPECIAL_ALL); setChSearch(''); setActiveChannel(null); }}
        >
          <span className="cat-name">🌐 All Channels</span>
          <span className="cat-badge">{allChannels.length}</span>
        </div>
        <div
          className={`cat-item ${selectedCat === SPECIAL_FAVORITES ? 'active' : ''}`}
          onClick={() => { setSelectedCat(SPECIAL_FAVORITES); setChSearch(''); setActiveChannel(null); }}
        >
          <span className="cat-name">⭐ Favorites</span>
          <span className="cat-badge">{favorites.length}</span>
        </div>

        <div className="section-label">{filteredCats.length} categories</div>
        <div className="cat-list">
          {filteredCats.map(cat => (
            <div
              key={cat}
              className={`cat-item ${selectedCat === cat ? 'active' : ''}`}
              onClick={() => { setSelectedCat(cat); setChSearch(''); setActiveChannel(null); }}
            >
              <span className="cat-name">{cat}</span>
              <span className="cat-badge">{catCounts[cat] || 0}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── Panel 2: Channels in selected category ── */}
      {selectedCat && (
        <div className="panel-channels">
          <div className="panel-header">
            <span className="panel-title">
              {selectedCat === SPECIAL_ALL ? 'All Channels' : (selectedCat === SPECIAL_FAVORITES ? 'Favorites' : selectedCat)}
            </span>
            <button className="logout-btn" onClick={() => { setSelectedCat(null); setActiveChannel(null); }}>✕</button>
          </div>
          <div className="panel-search">
            <div className="search-input-wrap">
              <span className="search-icon">🔍</span>
              <input className="search-input" placeholder="Search channels…"
                value={chSearch} onChange={e => setChSearch(e.target.value)}
                autoFocus />
            </div>
          </div>
          <div className="section-label">{filteredChannels.length} channels</div>
          <div className="channel-list">
            {filteredChannels.length === 0
              ? <div className="empty-state"><div className="empty-icon">📭</div><p>No channels found</p></div>
              : filteredChannels.map((ch, idx) => (
                <div
                  key={ch.stream_id}
                  className={`channel-list-item ${activeChannel?.stream_id === ch.stream_id ? 'active' : ''}`}
                  onClick={() => pickChannel(ch)}
                >
                  <span className="channel-num">{ch.num || idx + 1}</span>
                  <div className="channel-avatar">
                    {ch.logo ? <img src={ch.logo} alt={ch.name} onError={e => { e.target.style.display = 'none'; }} /> : '📺'}
                  </div>
                  <div className="channel-info">
                    <div className="channel-name">{ch.name}</div>
                  </div>
                  <button className="fav-btn-inline" onClick={(e) => toggleFavorite(e, ch)}>
                    {favorites.includes(ch.stream_id) ? '★' : '☆'}
                  </button>
                </div>
              ))
            }
          </div>
        </div>
      )}

      {/* ── Player Area ── */}
      <main className="player-area">
        <div className="player-topbar">
          {activeChannel ? (
            <>
              <div className="channel-avatar" style={{ width: 36, height: 36, borderRadius: 8, border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }}>
                {activeChannel.logo
                  ? <img src={activeChannel.logo} alt={activeChannel.name} style={{ width: '100%', height: '100%', objectFit: 'contain', padding: 2 }} onError={e => { e.target.style.display = 'none'; }} />
                  : '📺'}
              </div>
              <div className="now-playing-info">
                <h3>{activeChannel.name}</h3>
                <p>{selectedCat === SPECIAL_ALL || selectedCat === SPECIAL_FAVORITES ? activeChannel.group : selectedCat}</p>
              </div>
              <button
                className={`fav-toggle-btn ${favorites.includes(activeChannel.stream_id) ? 'is-fav' : ''}`}
                onClick={(e) => toggleFavorite(e, activeChannel)}
              >
                {favorites.includes(activeChannel.stream_id) ? '★ Favorite' : '☆ Mark Favorite'}
              </button>
              <span className="live-badge">LIVE</span>
              <button className="back-btn" style={{ marginLeft: 'auto', background: 'var(--accent)', color: 'white' }} onClick={playNext}>Next Channel ›</button>
            </>
          ) : (
            <div className="now-playing-info">
              <h3>Live TV</h3>
              <p>{allChannels.length.toLocaleString()} channels · {username}@{url}</p>
            </div>
          )}
        </div>

        <div className="main-player-area">
          <VideoPlayer
            channel={activeChannel}
            onNext={playNext}
            onPrev={playPrev}
          />
        </div>

        <div className="stats-bar">
          <div className="stat-item"><span>👤</span><span>{username}</span></div>
          <div className="stat-item"><span>📡</span><span>{url}</span></div>
          {userInfo?.expdate && <div className="stat-item"><span>📅</span><span>Exp: {new Date(Number(userInfo.expdate) * 1000).toLocaleDateString()}</span></div>}
          <div className="stat-item" style={{ marginLeft: 'auto' }}>
            <button onClick={() => navigate('/home')} style={{ background: 'none', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 12, padding: '4px 12px', fontFamily: 'inherit' }}>⌂ Home</button>
          </div>
        </div>
      </main>
    </div>
  );
}
