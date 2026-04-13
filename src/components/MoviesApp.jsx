import { useState, useEffect, useMemo, useTransition, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import SimplePlayer from './SimplePlayer';

const SESSION_KEY = 'iptv_session';
function getSession() {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch { return null; }
}

const SPECIAL_ALL    = '__ALL__';
const SPECIAL_RECENT = '__RECENT__';
const PAGE_SIZE      = 80;   // tiles per chunk

const SORT_OPTIONS = [
  { id: 'default',   label: '↕ Default' },
  { id: 'name_asc',  label: 'A → Z' },
  { id: 'name_desc', label: 'Z → A' },
  { id: 'recent',    label: '🕐 Recent' },
];

export default function MoviesApp() {
  const navigate = useNavigate();
  const { url, username, password } = getSession() || {};

  const [allMovies, setAllMovies]     = useState([]);
  const [grouped, setGrouped]         = useState({});
  const [catCounts, setCatCounts]     = useState({});
  const [categories, setCategories]   = useState([]);
  const [totalCount, setTotalCount]   = useState(0);

  const [catSearch, setCatSearch]     = useState('');
  const [gridSearch, setGridSearch]   = useState('');
  const [selectedCat, setSelectedCat] = useState(null);
  const [activeMovie, setActiveMovie] = useState(null);
  const [sortBy, setSortBy]           = useState('default');

  // Chunked rendering state
  const [displayLimit, setDisplayLimit] = useState(PAGE_SIZE);
  const sentinelRef = useRef(null);

  // useTransition — defers heavy state updates so UI stays responsive
  const [isPending, startTransition]  = useTransition();

  const [loading, setLoading]         = useState(true);
  const [loadError, setLoadError]     = useState('');

  useEffect(() => { loadData(); }, []);

  // IntersectionObserver — loads more tiles when sentinel scrolls into view
  useEffect(() => {
    if (!sentinelRef.current) return;
    const obs = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) {
        setDisplayLimit(prev => prev + PAGE_SIZE);
      }
    }, { threshold: 0.1 });
    obs.observe(sentinelRef.current);
    return () => obs.disconnect();
  }, [selectedCat, isPending]);

  async function api(action) {
    const res = await fetch(
      `${url}/player_api.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}&action=${action}`,
      { signal: AbortSignal.timeout(20000) }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function loadData() {
    setLoading(true); setLoadError('');
    try {
      const [cats, vods] = await Promise.all([api('get_vod_categories'), api('get_vod_streams')]);
      const catMap = {};
      for (const c of cats) catMap[c.category_id] = c.category_name;

      const movies = vods.map((v, idx) => ({
        stream_id: v.stream_id, name: v.name, logo: v.stream_icon || '',
        group: catMap[v.category_id] || 'Uncategorized',
        rating: v.rating, year: v.year, apiOrder: idx,
        url: `${url}/movie/${encodeURIComponent(username)}/${encodeURIComponent(password)}/${v.stream_id}.${v.container_extension || 'mp4'}`,
      }));

      const g = {}, counts = {};
      for (const m of movies) {
        if (!g[m.group]) g[m.group] = [];
        g[m.group].push(m);
        counts[m.group] = (counts[m.group] || 0) + 1;
      }

      setAllMovies(movies); setGrouped(g); setCatCounts(counts);
      setCategories(Object.keys(g).sort()); setTotalCount(movies.length);
    } catch (err) { setLoadError(err.message); }
    finally { setLoading(false); }
  }

  const baseList = useMemo(() => {
    if (selectedCat === SPECIAL_ALL)    return allMovies;
    if (selectedCat === SPECIAL_RECENT) return [...allMovies].sort((a,b) => b.apiOrder - a.apiOrder).slice(0, 200);
    return selectedCat ? (grouped[selectedCat] || []) : [];
  }, [selectedCat, allMovies, grouped]);

  const filteredList = useMemo(() => {
    let list = baseList.filter(m => !gridSearch || m.name.toLowerCase().includes(gridSearch.toLowerCase()));
    if (sortBy === 'name_asc')  list = [...list].sort((a,b) => a.name.localeCompare(b.name));
    if (sortBy === 'name_desc') list = [...list].sort((a,b) => b.name.localeCompare(a.name));
    if (sortBy === 'recent')    list = [...list].sort((a,b) => b.apiOrder - a.apiOrder);
    return list;
  }, [baseList, gridSearch, sortBy]);

  // Only render up to displayLimit tiles — rest load as user scrolls
  const visibleTiles = filteredList.slice(0, displayLimit);
  const hasMore = displayLimit < filteredList.length;

  const filteredCats = categories.filter(c => !catSearch || c.toLowerCase().includes(catSearch.toLowerCase()));
  const showSortBar  = selectedCat === SPECIAL_ALL || selectedCat === SPECIAL_RECENT;
  const catLabel     = selectedCat === SPECIAL_ALL ? 'All Movies' : selectedCat === SPECIAL_RECENT ? 'Recently Added' : selectedCat || '';

  function pickCat(cat) {
    // Reset limit first (synchronous, cheap)
    setDisplayLimit(PAGE_SIZE);
    // Defer the heavy render with startTransition
    startTransition(() => {
      setSelectedCat(cat);
      setGridSearch('');
      setSortBy('default');
      setActiveMovie(null);
    });
  }

  function playNext() {
    if (!activeMovie || filteredList.length <= 1) return;
    const idx = filteredList.findIndex(m => m.stream_id === activeMovie.stream_id);
    const nextIdx = (idx + 1) % filteredList.length;
    setActiveMovie(filteredList[nextIdx]);
  }

  function playPrev() {
    if (!activeMovie || filteredList.length <= 1) return;
    const idx = filteredList.findIndex(m => m.stream_id === activeMovie.stream_id);
    const prevIdx = (idx - 1 + filteredList.length) % filteredList.length;
    setActiveMovie(filteredList[prevIdx]);
  }

  if (loading) return (
    <div className="loading-screen">
      <div className="big-spinner"/><p>Loading movies…</p>
      <div className="progress-wrap"><div className="progress-bar"/></div>
    </div>
  );
  if (loadError) return (
    <div className="loading-screen">
      <span style={{fontSize:40}}>⚠️</span>
      <p style={{color:'var(--error)',textAlign:'center',maxWidth:360}}>{loadError}</p>
      <button className="retry-btn" style={{marginTop:12}} onClick={loadData}>↩ Retry</button>
      <button className="retry-btn" style={{marginTop:8}} onClick={()=>navigate('/home')}>← Home</button>
    </div>
  );

  return (
    <div className="app-layout">

      {/* ── Category Panel ── */}
      <div className="panel-cat">
        <div className="panel-header">
          <div className="panel-logo"><div className="logo-icon">🎬</div><span>Movies</span></div>
          <button className="logout-btn" onClick={() => navigate('/home')}>⌂</button>
        </div>
        <div className="panel-search">
          <div className="search-input-wrap">
            <span className="search-icon">🔍</span>
            <input className="search-input" placeholder="Search genres…" value={catSearch} onChange={e => setCatSearch(e.target.value)} />
          </div>
        </div>

        <div className="section-label">Quick</div>
        <div className={`cat-item ${selectedCat===SPECIAL_ALL?'active':''}`} onClick={() => pickCat(SPECIAL_ALL)}>
          <span className="cat-name">🌐 All Movies</span><span className="cat-badge">{totalCount}</span>
        </div>
        <div className={`cat-item ${selectedCat===SPECIAL_RECENT?'active':''}`} onClick={() => pickCat(SPECIAL_RECENT)}>
          <span className="cat-name">🕐 Recently Added</span><span className="cat-badge">200</span>
        </div>

        <div className="section-label">{filteredCats.length} genres</div>
        <div className="cat-list">
          {filteredCats.map(cat => (
            <div key={cat} className={`cat-item ${selectedCat===cat?'active':''}`} onClick={() => pickCat(cat)}>
              <span className="cat-name">{cat}</span><span className="cat-badge">{catCounts[cat]||0}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── View Area: Player or Tile Grid ── */}
      {activeMovie ? (
        <>
          {/* Middle Panel for Movies */}
          <div className="panel-channels" style={{ width: 330, flexShrink: 0, borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', background: 'var(--surface-50)' }}>
            <div className="panel-header">
              <span className="panel-title">{catLabel}</span>
              <button className="logout-btn" onClick={() => setActiveMovie(null)}>✕</button>
            </div>
            <div className="panel-search">
              <div className="search-input-wrap">
                <span className="search-icon">🔍</span>
                <input className="search-input" placeholder="Search movies…" value={gridSearch} onChange={e => setGridSearch(e.target.value)} />
              </div>
            </div>
            <div className="section-label">{filteredList.length} movies</div>
            <div className="channel-list">
              {filteredList.map((m, idx) => (
                <div key={m.stream_id} className={`channel-list-item ${activeMovie?.stream_id === m.stream_id ? 'active' : ''}`} onClick={() => setActiveMovie(m)}>
                  <span className="channel-num">{idx + 1}</span>
                  <div className="channel-avatar">
                    {m.logo ? <img src={m.logo} alt={m.name} loading="lazy" onError={e => { e.target.style.display = 'none'; }} /> : '🎬'}
                  </div>
                  <div className="channel-info">
                    <div className="channel-name">{m.name}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Player Area */}
          <main className="player-area">
            <div className="player-topbar">
              <div className="now-playing-info">
                <h3>{activeMovie.name}</h3>
                <p>{activeMovie.year}{activeMovie.rating ? ` · ⭐ ${activeMovie.rating}` : ''}</p>
              </div>
              <span className="live-badge" style={{background:'rgba(255,107,53,0.15)',borderColor:'rgba(255,107,53,0.3)',color:'#ff8c5a'}}>VOD</span>
              <button className="back-btn" style={{ marginLeft: 'auto', background: 'var(--accent)', color: 'white' }} onClick={playNext}>Next Movie ›</button>
            </div>

            <div className="main-player-area">
              <SimplePlayer src={activeMovie.url} title={activeMovie.name} onNext={playNext} onPrev={playPrev} />
            </div>

            <div className="stats-bar">
              <div className="stat-item"><span>👤</span><span>{username}</span></div>
              <div className="stat-item"><span>📡</span><span>{url}</span></div>
              <div className="stat-item" style={{marginLeft:'auto'}}>
                <button onClick={()=>navigate('/home')} style={{background:'none',border:'1px solid var(--border)',borderRadius:6,color:'var(--text-secondary)',cursor:'pointer',fontSize:12,padding:'4px 12px',fontFamily:'inherit'}}>⌂ Home</button>
              </div>
            </div>
          </main>
        </>
      ) : (
        <div className="content-area">
          {selectedCat ? (
            /* ── Tile Grid ── */
          <>
            <div className="content-topbar">
              <h3>{catLabel}</h3>
              <div className="browse-search">
                <span className="search-icon">🔍</span>
                <input placeholder="Search movies…" value={gridSearch}
                  onChange={e => { setDisplayLimit(PAGE_SIZE); setGridSearch(e.target.value); }} />
              </div>
              {showSortBar && SORT_OPTIONS.map(opt => (
                <button key={opt.id} className={`sort-btn ${sortBy===opt.id?'active':''}`}
                  onClick={() => { setDisplayLimit(PAGE_SIZE); setSortBy(opt.id); }}>
                  {opt.label}
                </button>
              ))}
              <span className="count-badge">{filteredList.length.toLocaleString()} titles</span>
            </div>

            {/* Pending overlay while React renders the new batch */}
            {isPending ? (
              <div style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:16}}>
                <div className="big-spinner"/>
                <p style={{color:'var(--text-secondary)',fontSize:14}}>Loading tiles…</p>
              </div>
            ) : (
              <div className="tile-grid-wrap">
                {filteredList.length === 0
                  ? <div className="empty-state"><div className="empty-icon">📭</div><p>No movies found</p></div>
                  : <>
                      <div className="tile-grid">
                        {visibleTiles.map(m => (
                          <div key={m.stream_id} className="media-tile" onClick={() => setActiveMovie(m)}>
                            <div className="tile-poster">
                              {m.logo
                                ? <img src={m.logo} alt={m.name} loading="lazy"
                                    onError={e => { e.target.style.display='none'; }} />
                                : <span className="tile-no-img">🎬</span>}
                            </div>
                            <div className="tile-info">
                              <div className="tile-title">{m.name}</div>
                              <div className="tile-meta">{[m.year, m.rating ? `⭐ ${m.rating}` : ''].filter(Boolean).join(' · ')}</div>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Sentinel — triggers loading more tiles when visible */}
                      {hasMore && (
                        <div ref={sentinelRef} style={{height:60,display:'flex',alignItems:'center',justifyContent:'center',marginTop:8}}>
                          <div className="big-spinner" style={{width:28,height:28,borderWidth:2}}/>
                        </div>
                      )}
                      {!hasMore && filteredList.length > PAGE_SIZE && (
                        <div style={{textAlign:'center',padding:'20px 0',color:'var(--text-muted)',fontSize:12}}>
                          All {filteredList.length.toLocaleString()} titles shown
                        </div>
                      )}
                    </>
                }
              </div>
            )}
          </>

        ) : (
          <div className="grid-placeholder">
            <div className="big-icon">🎬</div>
            <p>Select a genre to browse movies</p>
          </div>
        )}

          <div className="stats-bar">
            <div className="stat-item"><span>🎬</span><span>{totalCount.toLocaleString()} Movies</span></div>
            <div className="stat-item"><span>📡</span><span>{url}</span></div>
            <div className="stat-item" style={{marginLeft:'auto'}}>
              <button onClick={()=>navigate('/home')} style={{background:'none',border:'1px solid var(--border)',borderRadius:6,color:'var(--text-secondary)',cursor:'pointer',fontSize:12,padding:'4px 12px',fontFamily:'inherit'}}>⌂ Home</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
