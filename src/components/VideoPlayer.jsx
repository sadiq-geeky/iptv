import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';

export default function VideoPlayer({ channel, onNext, onPrev }) {
  const videoRef = useRef(null);
  const wrapRef = useRef(null);
  const hlsRef = useRef(null);
  const [state, setState] = useState('idle'); // idle | loading | playing | error
  const [errorMsg, setErrorMsg] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const maxRetries = 5;

  // Fullscreen toggle — iOS uses webkitEnterFullscreen on <video>, others use standard API
  function toggleFullscreen() {
    const video = videoRef.current;
    const wrap = wrapRef.current;

    // Check if already in fullscreen
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      return;
    }

    // iOS Safari — only video element supports fullscreen
    if (video && video.webkitEnterFullscreen) {
      video.webkitEnterFullscreen();
      return;
    }

    // Standard Fullscreen API on the wrapper
    if (wrap) {
      if (wrap.requestFullscreen) wrap.requestFullscreen();
      else if (wrap.webkitRequestFullscreen) wrap.webkitRequestFullscreen();
    }
  }

  // Track fullscreen state changes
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

  // Function to initialize playback
  const loadStream = (url, isRetry = false) => {
    if (!url) return;
    
    const video = videoRef.current;
    if (!video) return;

    if (!isRetry) {
      setRetryCount(0);
      setState('loading');
      setErrorMsg('');
    }

    // Destroy previous HLS instance
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 90,
        manifestLoadingMaxRetry: 2, 
        levelLoadingMaxRetry: 2,
        manifestLoadingTimeOut: 20000,
        fragLoadingTimeOut: 20000,
        levelLoadingTimeOut: 20000,
      });
      hlsRef.current = hls;
      hls.loadSource(url);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        video.play().catch(() => {});
      });

      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) {
          handleFatalError(data, url);
        }
      });
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = url;
      video.play().catch(() => {});
    } else {
      video.src = url;
      video.play().catch(e => {
        handleFatalError({ type: 'OTHER', details: 'Browser support error' });
      });
    }
  };

  const handleFatalError = (data, url) => {
    console.error('HLS Fatal Error:', data.type, data.details, data);

    // If it's a manifest parsing error or unreachable, sometimes it's literally
    // just a raw MPEG-TS or MP4 being served from the API rather than an M3U8.
    // In these cases, we fallback to directly using the video element before giving up.
    if (
      data.details === Hls.ErrorDetails.MANIFEST_PARSING_ERROR ||
      data.details === Hls.ErrorDetails.MANIFEST_LOAD_ERROR || 
      data.details === Hls.ErrorDetails.MANIFEST_LOAD_TIMEOUT ||
      data.details === Hls.ErrorDetails.LEVEL_LOAD_ERROR ||
      data.details === Hls.ErrorDetails.KEY_LOAD_ERROR
    ) {
      console.warn('HLS.js rejected the stream. Falling back to native HTML5 <video> src injection.');
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      const video = videoRef.current;
      if (video && url) {
        video.src = url;
        video.play().catch(e => {
          setErrorMsg('Cannot resolve stream address or server is unreachable.');
          setState('error');
          setRetryCount(0);
        });
      }
      return;
    }

    setRetryCount(prev => {
      const nextCount = prev + 1;
      if (nextCount <= maxRetries) {
        setState('loading');
        // Immediate retry for responsiveness
        if (channel?.url) loadStream(channel.url, true);
        return nextCount;
      } else {
        setErrorMsg('Stream failed after multiple attempts.');
        setState('error');
        return prev;
      }
    });
  };

  useEffect(() => {
    if (!channel?.url) {
      setState('idle');
      setRetryCount(0);
      return;
    }
    loadStream(channel.url);

    const video = videoRef.current;
    const onPlaying = () => {
      setState('playing');
      setRetryCount(0);
    };
    const onWaiting = () => {
      if (state !== 'error') setState('loading');
    };
    const onError = () => {
      handleFatalError({ type: 'VIDEO_ELEMENT_ERROR' });
    };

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
    video.addEventListener('playing', onPlaying);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('error', onError);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('error', onError);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [channel?.url, onNext, onPrev]);

  function manualRetry() {
    setRetryCount(0);
    if (channel?.url) loadStream(channel.url);
  }

  return (
    <div className="video-wrap" ref={wrapRef}>
      <video ref={videoRef} controls playsInline style={{ display: state === 'idle' ? 'none' : 'block' }} />

      {/* Fullscreen button */}
      {channel && state !== 'idle' && (
        <button className="fullscreen-btn" onClick={toggleFullscreen} title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}>
          {isFullscreen ? '⊗' : '⛶'}
        </button>
      )}

      {/* Navigation Overlays */}
      {channel && (
        <div className="player-nav-overlay">
          <button className="nav-btn prev" onClick={onPrev} title="Previous Channel">
            <span>‹</span>
          </button>
          <button className="nav-btn next" onClick={onNext} title="Next Channel">
            <span>›</span>
          </button>
        </div>
      )}

      {state === 'idle' && (
        <div className="player-placeholder">
          <div className="play-icon">📺</div>
          <p>Select a channel to start watching</p>
        </div>
      )}

      {state === 'loading' && (
        <div className="player-overlay">
          <div className="big-spinner" />
          <span className="loading-text">
            {retryCount > 0 ? `Retrying (${retryCount}/${maxRetries})…` : 'Loading stream…'}
          </span>
        </div>
      )}

      {state === 'error' && (
        <div className="player-error">
          <span className="err-icon">⚠️</span>
          <p>{errorMsg || 'Stream error.'}</p>
          <button className="retry-btn" onClick={manualRetry}>↩ Retry</button>
        </div>
      )}
    </div>
  );
}
