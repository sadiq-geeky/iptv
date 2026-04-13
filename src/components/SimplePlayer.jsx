import { useState, useRef, useEffect } from 'react';

/**
 * SimplePlayer — wraps a <video> element with loading + error states.
 * Used for VOD (movies) and series episodes which are plain MP4/direct streams.
 */
export default function SimplePlayer({ src, title, onNext, onPrev }) {
  const videoRef = useRef(null);
  const wrapRef = useRef(null);
  const [status, setStatus] = useState('loading'); // loading | playing | paused | error
  const [errorMsg, setErrorMsg] = useState('');
  const [key, setKey] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const maxRetries = 3;

  function toggleFullscreen() {
    const video = videoRef.current;
    const wrap = wrapRef.current;
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      return;
    }
    if (video && video.webkitEnterFullscreen) {
      video.webkitEnterFullscreen();
      return;
    }
    if (wrap) {
      if (wrap.requestFullscreen) wrap.requestFullscreen();
      else if (wrap.webkitRequestFullscreen) wrap.webkitRequestFullscreen();
    }
  }

  useEffect(() => {
    function onFsChange() {
      setIsFullscreen(!!(document.fullscreenElement || document.webkitFullscreenElement));
    }
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  // Sync / Reset logic
  useEffect(() => {
    setStatus('loading');
    setErrorMsg('');

    const handleKeyDown = (e) => {
      if (e.key === 'ArrowRight' && onNext) {
        e.preventDefault();
        onNext();
      } else if (e.key === 'ArrowLeft' && onPrev) {
        e.preventDefault();
        onPrev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [src, key, onNext, onPrev]);

  function handleCanPlay() {
    setRetryCount(0);
    const video = videoRef.current;
    if (video) {
      const playPromise = video.play();
      if (playPromise !== undefined) {
        playPromise.then(() => {
          setStatus('playing');
        }).catch(() => {
          // Autoplay blocked (iOS) — show tap-to-play
          setStatus('paused');
        });
      } else {
        setStatus('playing');
      }
    }
  }

  function handleTapToPlay() {
    const video = videoRef.current;
    if (video) {
      video.play().then(() => {
        setStatus('playing');
      }).catch(() => {
        setStatus('error');
        setErrorMsg('Playback blocked by browser. Try tapping the video controls directly.');
      });
    }
  }

  function handleWaiting() {
    setStatus(prev => prev === 'error' ? prev : 'loading');
  }

  function handlePlaying() {
    setStatus('playing');
  }

  function handleError(e) {
    const video = videoRef.current;
    
    // 551 or similar 5xx errors: auto-retry a few times with a delay
    if (retryCount < maxRetries) {
      setTimeout(() => {
        setRetryCount(prev => prev + 1);
        setKey(k => k + 1); // remount to trigger browser reload
      }, 2000);
      return;
    }

    let msg = 'This stream could not be played.';
    if (video?.error) {
      switch (video.error.code) {
        case 1: msg = 'Playback aborted by the browser.'; break;
        case 2: msg = 'Network error — the server may be down or geo-restricted.'; break;
        case 3: msg = 'Video decoding failed — unsupported format or corrupt file.'; break;
        case 4: msg = 'Server error (HTTP 5xx). The server may be busy or your line limit reached.'; break;
        default: msg = video.error.message || msg;
      }
    }

    setStatus('error');
    setErrorMsg(msg);
  }

  function manualRetry() {
    setRetryCount(0);
    setKey(k => k + 1);
  }

  return (
    <div className="video-wrap" ref={wrapRef}>
      <video
        key={key}
        ref={videoRef}
        src={src}
        controls
        playsInline
        preload="auto"
        style={{ width: '100%', height: '100%', objectFit: 'contain', display: (status === 'error') ? 'none' : 'block' }}
        onCanPlay={handleCanPlay}
        onPlaying={handlePlaying}
        onWaiting={handleWaiting}
        onError={handleError}
      />

      {/* Fullscreen button */}
      <button className="fullscreen-btn" onClick={toggleFullscreen} title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}>
        {isFullscreen ? '⊗' : '⛶'}
      </button>

      {/* Navigation and Skip Overlays */}
      <div className="player-nav-overlay">
        {/* Left Side: Prev + Skip Backward Group */}
        <div className="skip-group">
          {onPrev && (
            <button className="nav-btn prev" onClick={onPrev} title="Previous">
              <span>‹</span>
            </button>
          )}
          <button className="skip-btn" onClick={() => { if (videoRef.current) videoRef.current.currentTime -= 300; }} title="Backward 5m">
            <span className="time">5m</span>
            <span className="icon">⏪</span>
          </button>
          <button className="skip-btn" onClick={() => { if (videoRef.current) videoRef.current.currentTime -= 60; }} title="Backward 1m">
            <span className="time">1m</span>
            <span className="icon">⏪</span>
          </button>
          <button className="skip-btn" onClick={() => { if (videoRef.current) videoRef.current.currentTime -= 10; }} title="Backward 10s">
            <span className="time">10s</span>
            <span className="icon">↺</span>
          </button>
        </div>

        {/* Right Side: Skip Forward Group + Next */}
        <div className="skip-group">
          {onNext && (
            <button className="nav-btn next" onClick={onNext} title="Next">
              <span>›</span>
            </button>
          )}
          <button className="skip-btn" onClick={() => { if (videoRef.current) videoRef.current.currentTime += 10; }} title="Forward 10s">
            <span className="time">10s</span>
            <span className="icon">↻</span>
          </button>
          <button className="skip-btn" onClick={() => { if (videoRef.current) videoRef.current.currentTime += 60; }} title="Forward 1m">
            <span className="time">1m</span>
            <span className="icon">⏩</span>
          </button>
          <button className="skip-btn" onClick={() => { if (videoRef.current) videoRef.current.currentTime += 300; }} title="Forward 5m">
            <span className="time">5m</span>
            <span className="icon">⏩</span>
          </button>
        </div>
      </div>

      {status === 'loading' && (
        <div className="player-overlay">
          <div className="big-spinner" />
          <span className="loading-text">
            {retryCount > 0 ? `Server busy, retrying (${retryCount}/${maxRetries})…` : 'Loading stream…'}
          </span>
        </div>
      )}

      {status === 'paused' && (
        <div className="player-overlay tap-to-play" onClick={handleTapToPlay}>
          <div className="play-btn-circle">▶</div>
          <span className="loading-text">Tap to Play</span>
        </div>
      )}

      {status === 'error' && (
        <div className="player-error">
          <span className="err-icon">⛔</span>
          <p style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: 15 }}>Playback Failed</p>
          <p>{errorMsg}</p>
          {title && <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{title}</p>}
          <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
            <button className="retry-btn" onClick={manualRetry}>↩ Retry</button>
            {onNext && <button className="retry-btn" style={{ background: 'var(--accent)', borderColor: 'var(--accent)' }} onClick={onNext}>Next Movie ›</button>}
          </div>
        </div>
      )}
    </div>
  );
}
