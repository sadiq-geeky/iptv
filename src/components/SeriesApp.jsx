import { useState, useEffect, useMemo, useTransition, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import SimplePlayer from './SimplePlayer';

const SESSION_KEY = 'iptv_session';
function getSession() {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch { return null; }
}

const SPECIAL_ALL    = '__ALL__';
const SPECIAL_RECENT = '__RECENT__';
const PAGE_SIZE      = 80;

const SORT_OPTIONS = [
  { id: 'default',   label: '↕ Default' },
  { id: 'name_asc',  label: 'A → Z' },
  { id: 'name_desc', label: 'Z → A' },
  { id: 'recent',    label: '🕐 Recent' },
];

export default function SeriesApp() {
  const navigate = useNavigate();
  const { url, username, password } = getSession() || {};

  const [allSeries, setAllSeries]   = useState([]);
  const [grouped, setGrouped]       = useState({});
  const [catCounts, setCatCounts]   = useState({});
  const [categories, setCategories] = useState([]);
  const [totalCount, setTotalCount] = useState(0);

  const [catSearch, setCatSearch]     = useState('');
  const [gridSearch, setGridSearch]   = useState('');
  const [selectedCat, setSelectedCat] = useState(null);
  const [sortBy, setSortBy]           = useState('default');


  // Performance / Infinite Scroll
  const [isPending, startTransition] = useTransition();
  const [displayLimit, setDisplayLimit] = useState(PAGE_SIZE);
  const sentinelRef = useRef(null);

  // Detail / Episode state
  const [activeSeries, setActiveSeries]   = useState(null);
  const [seasons, setSeasons]             = useState([]);
  const [episodes, setEpisodes]           = useState({});
  const [activeSeason, setActiveSeason]   = useState(null);
  const [activeEpisode, setActiveEpisode] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [loading, setLoading]     = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => { loadData(); }, []);

  // Infinite Scroll Observer
  useEffect(() => {
    if (!sentinelRef.current) return;
    const obs = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) {
        setDisplayLimit(prev => prev + PAGE_SIZE);
      }
    }, { threshold: 0.1 });
    obs.observe(sentinelRef.current);
    return () => obs.disconnect();
  }, [selectedCat, isPending, gridSearch, sortBy]);

  async function api(action, extra = '') {
    const res = await fetch(
      `${url}/player_api.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}&action=${action}${extra}`,
      { signal: AbortSignal.timeout(20000) }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function loadData() {
    setLoading(true); setLoadError('');
    try {
      const [cats, series] = await Promise.all([api('get_series_categories'), api('get_series')]);
      const catMap = {};
      for (const c of cats) catMap[c.category_id] = c.category_name;

      const all = series.map((v, idx) => ({
        series_id: v.series_id, name: v.name, logo: v.cover || v.stream_icon || '',
        group: catMap[v.category_id] || 'Uncategorized',
        rating: v.rating, year: v.releaseDate ? v.releaseDate.substring(0,4) : '',
        apiOrder: idx,
      }));

      const g = {}, counts = {};
      for (const s of all) {
        if (!g[s.group]) g[s.group] = [];
        g[s.group].push(s);
        counts[s.group] = (counts[s.group] || 0) + 1;
      }

      setAllSeries(all); setGrouped(g); setCatCounts(counts);
      setCategories(Object.keys(g).sort()); setTotalCount(all.length);
    } catch (err) { setLoadError(err.message); }
    finally { setLoading(false); }
  }

  async function openSeries(s) {
    setActiveSeries(s); setActiveSeason(null); setActiveEpisode(null);
    setSeasons([]); setEpisodes({}); setDetailLoading(true);
    try {
      const data = await api('get_series_info', `&series_id=${s.series_id}`);
      const eps = data.episodes || {};
      const sns = Object.keys(eps).sort((a,b) => Number(a)-Number(b));
      setSeasons(sns); setEpisodes(eps);
      if (sns.length > 0) setActiveSeason(sns[0]);
    } catch(_) {}
    finally { setDetailLoading(false); }
  }

  function episodeUrl(ep) {
    return `${url}/series/${encodeURIComponent(username)}/${encodeURIComponent(password)}/${ep.id}.${ep.container_extension||'mp4'}`;
  }

  const currentEpisodes = activeSeason ? (episodes[activeSeason] || []) : [];

  function playNextEpisode() {
    if (!activeEpisode || !currentEpisodes.length) return;
    const idx = currentEpisodes.findIndex(e => e.id === activeEpisode.id);
    if (idx < currentEpisodes.length - 1) {
      setActiveEpisode(currentEpisodes[idx + 1]);
    }
  }

  function playPrevEpisode() {
    if (!activeEpisode || !currentEpisodes.length) return;
    const idx = currentEpisodes.findIndex(e => e.id === activeEpisode.id);
    if (idx > 0) {
      setActiveEpisode(currentEpisodes[idx - 1]);
    }
  }

  const baseList = useMemo(() => {
    if (selectedCat === SPECIAL_ALL) return allSeries;
    if (selectedCat === SPECIAL_RECENT) return [...allSeries].sort((a,b) => b.apiOrder - a.apiOrder).slice(0, 200);
    return selectedCat ? (grouped[selectedCat] || []) : [];
  }, [selectedCat, allSeries, grouped]);

  const filteredList = useMemo(() => {
    let list = baseList.filter(s => !gridSearch || s.name.toLowerCase().includes(gridSearch.toLowerCase()));
    if (sortBy === 'name_asc')  list = [...list].sort((a,b) => a.name.localeCompare(b.name));
    if (sortBy === 'name_desc') list = [...list].sort((a,b) => b.name.localeCompare(a.name));
    if (sortBy === 'recent')    list = [...list].sort((a,b) => b.apiOrder - a.apiOrder);
    return list;
  }, [baseList, gridSearch, sortBy]);

  const visibleTiles = filteredList.slice(0, displayLimit);
  const hasMore = displayLimit < filteredList.length;

  const filteredCats = categories.filter(c => !catSearch || c.toLowerCase().includes(catSearch.toLowerCase()));
  const showSortBar  = selectedCat === SPECIAL_ALL || selectedCat === SPECIAL_RECENT;
  const catLabel     = selectedCat === SPECIAL_ALL ? 'All Series' : selectedCat === SPECIAL_RECENT ? 'Recently Added' : selectedCat || '';

  function pickCat(cat) {
    setDisplayLimit(PAGE_SIZE);
    startTransition(() => {
      setSelectedCat(cat);
      setGridSearch('');
      setSortBy('default');
      setActiveSeries(null);
      setActiveEpisode(null);
    });
  }

  if (loading) return <div className="loading-screen"><div className="big-spinner"/><p>Loading series…</p><div className="progress-wrap"><div className="progress-bar"/></div></div>;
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
          <div className="panel-logo"><div className="logo-icon">🎭</div><span>Series</span></div>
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
          <span className="cat-name">🌐 All Series</span><span className="cat-badge">{totalCount}</span>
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

      {/* ── Main Content Area ── */}
      <div className="content-area">

        {/* Topbar */}
        <div className="content-topbar">
          {activeSeries ? (
            <>
              <button className="back-btn" onClick={() => { setActiveSeries(null); setActiveEpisode(null); }}>← Back</button>
              <h3>{activeSeries.name}</h3>
              {activeEpisode && (
                <>
                  <span className="live-badge" style={{background:'rgba(0,201,167,0.15)',borderColor:'rgba(0,201,167,0.3)',color:'#00c9a7'}}>
                    S{activeEpisode.season} E{activeEpisode.episode_num}
                  </span>
                  <button className="back-btn" style={{ marginLeft: 'auto', background: 'var(--accent)', color: 'white' }} onClick={playNextEpisode}>Next Episode ›</button>
                </>
              )}
            </>
          ) : selectedCat ? (
            <>
              <h3>{catLabel}</h3>
              <div className="browse-search">
                <span className="search-icon">🔍</span>
                <input placeholder="Search series…" value={gridSearch} 
                  onChange={e => { setDisplayLimit(PAGE_SIZE); setGridSearch(e.target.value); }} autoFocus />
              </div>
              {showSortBar && SORT_OPTIONS.map(opt => (
                <button key={opt.id} className={`sort-btn ${sortBy===opt.id?'active':''}`} 
                  onClick={() => { setDisplayLimit(PAGE_SIZE); setSortBy(opt.id); }}>{opt.label}</button>
              ))}
              <span className="count-badge">{filteredList.length.toLocaleString()} titles</span>
            </>
          ) : (
            <h3>🎭 Series — {totalCount.toLocaleString()} shows</h3>
          )}
        </div>

        {/* Content */}
        {activeSeries ? (
          <>
            {/* Player */}
            {activeEpisode
              ? <SimplePlayer src={episodeUrl(activeEpisode)} title={`${activeSeries?.name} — S${activeEpisode.season} E${activeEpisode.episode_num}`} 
                  onNext={playNextEpisode} onPrev={playPrevEpisode} />
              : <div className="video-wrap">
                  <div className="player-placeholder">
                    {detailLoading ? <div className="big-spinner"/> : <><div className="play-icon">🎭</div><p>Pick an episode below</p></>}
                  </div>
                </div>
            }
            {/* Season / episode picker */}
            {!detailLoading && seasons.length > 0 && (
              <div className="series-picker">
                <div className="season-tabs">
                  {seasons.map(s => (
                    <button key={s} className={`season-tab ${activeSeason===s?'active':''}`}
                      onClick={() => { setActiveSeason(s); setActiveEpisode(null); }}>
                      Season {s}
                    </button>
                  ))}
                </div>
                <div className="episode-list">
                  {currentEpisodes.map(ep => (
                    <button key={ep.id} className={`episode-item ${activeEpisode?.id===ep.id?'active':''}`}
                      onClick={() => setActiveEpisode(ep)}>
                      <span className="ep-num">E{ep.episode_num}</span>
                      <span className="ep-title">{ep.title || `Episode ${ep.episode_num}`}</span>
                      {ep.info?.duration && <span className="ep-dur">{ep.info.duration}</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : isPending ? (
          <div style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:16}}>
            <div className="big-spinner"/>
            <p style={{color:'var(--text-secondary)',fontSize:14}}>Loading tiles…</p>
          </div>
        ) : selectedCat ? (
          <div className="tile-grid-wrap">
            {filteredList.length === 0
              ? <div className="empty-state"><div className="empty-icon">📭</div><p>No series found</p></div>
              : <>
                  <div className="tile-grid">
                    {visibleTiles.map(s => (
                      <div key={s.series_id} className="media-tile" onClick={() => openSeries(s)}>
                        <div className="tile-poster">
                          {s.logo
                            ? <img src={s.logo} alt={s.name} loading="lazy" onError={e => { e.target.style.display='none'; }} />
                            : <span className="tile-no-img">🎭</span>}
                        </div>
                        <div className="tile-info">
                          <div className="tile-title">{s.name}</div>
                          <div className="tile-meta">{[s.year, s.rating ? `⭐ ${s.rating}` : ''].filter(Boolean).join(' · ')}</div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Infinite Scroll Sentinel */}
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
        ) : (
          <div className="grid-placeholder">
            <div className="big-icon">🎭</div>
            <p>Select a genre to browse series</p>
          </div>
        )}

        <div className="stats-bar">
          <div className="stat-item"><span>🎭</span><span>{totalCount.toLocaleString()} Series</span></div>
          <div className="stat-item"><span>📡</span><span>{url}</span></div>
          <div className="stat-item" style={{marginLeft:'auto'}}>
            <button onClick={()=>navigate('/home')} style={{background:'none',border:'1px solid var(--border)',borderRadius:6,color:'var(--text-secondary)',cursor:'pointer',fontSize:12,padding:'4px 12px',fontFamily:'inherit'}}>⌂ Home</button>
          </div>
        </div>
      </div>
    </div>
  );
}
