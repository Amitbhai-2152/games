export function createCinematicLifecycle({ key, storage }) {
  let stage = 'idle';
  function stored() {
    try { return storage?.getItem(key) === 'seen'; } catch { return false; }
  }
  function markSeen() {
    try { storage?.setItem(key, 'seen'); } catch { /* in-memory lifecycle still deduplicates */ }
  }
  function start({ phase, multiplayer = false, authoritative = false } = {}) {
    if (stage !== 'idle' || phase !== 'GAME_OVER' || (multiplayer && !authoritative) || stored()) return false;
    stage = 'intro';
    return true;
  }
  function showVideo() {
    if (stage !== 'intro') return false;
    stage = 'video';
    return true;
  }
  function closeVideo() {
    if (stage !== 'video') return false;
    stage = 'closing';
    markSeen();
    return true;
  }
  function replay() {
    if (stage === 'idle') return false;
    stage = 'intro';
    return true;
  }
  function finish() {
    stage = 'done';
    markSeen();
  }
  return { start, showVideo, closeVideo, replay, finish, get stage() { return stage; } };
}

/** Mobile-only immersive controls for the full cinematic lifetime. */
export function createMobileCinematicDisplay({
  root,
  documentRef,
  windowRef,
  screenRef,
  isMobile = () => false,
  isLandscape = () => screenRef?.orientation?.type?.startsWith('landscape') === true,
  onChange = () => {}
}) {
  let previous = null;
  let active = false;
  let fullscreenAccepted = false;
  let orientationLocked = false;
  let requestVersion = 0;
  let pendingRequest = null;

  function snapshot() {
    if (previous) return;
    previous = {
      fullscreenElement: documentRef?.fullscreenElement || null,
      orientationType: screenRef?.orientation?.type || null
    };
  }

  function state() {
    const mobile = isMobile();
    const landscape = isLandscape();
    return {
      active,
      mobile,
      fullscreen: fullscreenAccepted || documentRef?.fullscreenElement === root,
      orientationLocked,
      landscape,
      showFullscreenControl: active && mobile && (!fullscreenAccepted || !orientationLocked),
      showRotateHint: active && mobile && !landscape,
      previousOrientationType: previous?.orientationType || null
    };
  }

  function publish() {
    try { onChange(state()); } catch { /* optional guidance cannot interrupt the cinematic */ }
  }

  function observe() {
    if (documentRef?.fullscreenElement !== root) fullscreenAccepted = false;
    else fullscreenAccepted = true;
    publish();
  }

  function requestDisplay() {
    if (!active || !isMobile()) return Promise.resolve(state());
    if (pendingRequest) return pendingRequest;
    const version = ++requestVersion;
    let fullscreenRequest;
    let orientationRequest;
    try {
      fullscreenRequest = documentRef?.fullscreenElement === root
        ? Promise.resolve(true)
        : typeof root?.requestFullscreen === 'function'
          ? Promise.resolve(root.requestFullscreen({ navigationUI: 'hide' }))
          : Promise.reject(new Error('Fullscreen is unavailable'));
    } catch (error) {
      fullscreenRequest = Promise.reject(error);
    }
    // Many Android browsers allow orientation locking only after fullscreen has been entered.
    // Attempt it after fullscreen settles, including the standalone/unsupported fullscreen case.
    orientationRequest = Promise.resolve(fullscreenRequest).catch(() => {}).then(() => {
      if (typeof screenRef?.orientation?.lock !== 'function') throw new Error('Orientation lock is unavailable');
      return screenRef.orientation.lock('landscape');
    });
    const request = Promise.allSettled([fullscreenRequest, orientationRequest]).then(([fullscreenResult, orientationResult]) => {
      fullscreenAccepted = fullscreenResult.status === 'fulfilled' || documentRef?.fullscreenElement === root;
      orientationLocked = orientationResult.status === 'fulfilled';
      if (version === requestVersion && active) publish();
      return state();
    });
    pendingRequest = request;
    request.then(() => {
      if (pendingRequest === request) pendingRequest = null;
    }, () => {
      if (pendingRequest === request) pendingRequest = null;
    });
    return request;
  }

  function enter() {
    if (!isMobile()) return Promise.resolve(state());
    snapshot();
    active = true;
    publish();
    return requestDisplay();
  }

  // Called directly by the visible control so browser APIs receive user activation.
  function requestFromGesture() {
    if (!isMobile()) return Promise.resolve(state());
    if (!previous) snapshot();
    if (!active) {
      snapshot();
      active = true;
    }
    return requestDisplay();
  }

  async function restore({ keepFallback = false } = {}) {
    if (!previous && !active) return false;
    const saved = previous;
    active = keepFallback;
    previous = null;
    requestVersion += 1;
    const pending = pendingRequest;
    if (pending) {
      try { await pending; } catch { /* API failures are reflected in the restored state */ }
    }
    const shouldUnlock = orientationLocked;
    orientationLocked = false;
    try {
      if (documentRef?.fullscreenElement === root && saved?.fullscreenElement !== root &&
          typeof documentRef.exitFullscreen === 'function') await documentRef.exitFullscreen();
    } catch { /* browser may already have exited fullscreen */ }
    if (shouldUnlock) {
      try { await screenRef?.orientation?.unlock?.(); } catch { /* orientation APIs vary by browser */ }
    }
    if (saved?.fullscreenElement && saved.fullscreenElement !== root &&
        documentRef?.fullscreenElement !== saved.fullscreenElement &&
        saved.fullscreenElement.isConnected !== false && typeof saved.fullscreenElement.requestFullscreen === 'function') {
      try { await saved.fullscreenElement.requestFullscreen(); } catch { /* previous fullscreen may no longer be available */ }
    }
    fullscreenAccepted = documentRef?.fullscreenElement === root;
    publish();
    return true;
  }

  documentRef?.addEventListener?.('fullscreenchange', observe);
  screenRef?.orientation?.addEventListener?.('change', publish);
  windowRef?.addEventListener?.('resize', publish);
  return {
    enter,
    requestFromGesture,
    restore,
    refresh: publish,
    state,
    dispose() {
      documentRef?.removeEventListener?.('fullscreenchange', observe);
      screenRef?.orientation?.removeEventListener?.('change', publish);
      windowRef?.removeEventListener?.('resize', publish);
      return restore();
    }
  };
}

/** Download the whole same-origin MP4 once, so playback never depends on HTTP range delivery. */
export async function downloadCinematicAsset(source, {
  signal,
  fetchRef = globalThis.fetch,
  urlRef = globalThis.URL,
  maxBytes = 32 * 1024 * 1024
} = {}) {
  const response = await fetchRef(source, { signal, credentials: 'same-origin' });
  if (!response.ok || response.status !== 200) throw new Error('A complete video response is required');
  const length = Number(response.headers.get('content-length') || 0);
  if (length > maxBytes) throw new Error('Video is too large for complete preloading');
  let blob;
  if (response.body?.getReader) {
    const reader = response.body.getReader();
    const chunks = [];
    let bytes = 0;
    try {
      while (true) {
        if (signal?.aborted) throw new Error('Video download cancelled');
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > maxBytes) throw new Error('Video is too large for complete preloading');
        chunks.push(value);
      }
    } catch (error) {
      try { await reader.cancel(); } catch { /* request may already have been aborted */ }
      throw error;
    } finally {
      reader.releaseLock();
    }
    blob = new Blob(chunks, { type: 'video/mp4' });
  } else {
    if (!length || length > maxBytes) throw new Error('Video download size is unavailable');
    const received = await response.blob();
    blob = new Blob([received], { type: 'video/mp4' });
  }
  if (signal?.aborted || !blob.size || blob.size > maxBytes) throw new Error('Incomplete or oversized video download');
  // Content-Length is the compressed transport length when content encoding is used.
  // Normal static MP4 responses are uncompressed; verify their size when available.
  if (length && !response.headers.get('content-encoding') && blob.size !== length) {
    throw new Error('Incomplete video download');
  }
  const url = urlRef.createObjectURL(blob);
  let released = false;
  return { url, release() { if (!released) { released = true; urlRef.revokeObjectURL(url); } } };
}

/** Sound-first playback with a visible recovery path instead of silent autoplay or auto-skip. */
export function createCinematicPlayback({
  video, source, onState = () => {}, onEnded = () => {},
  loadSource = null, schedule = setTimeout, cancel = clearTimeout, timeoutMs = 15000, downloadTimeoutMs = 90000
}) {
  let active = false;
  let attemptId = 0;
  let watchdog = null;
  let status = 'idle';
  let message = '';
  let waitingAt = 0;
  let downloadVersion = 0;
  let downloadController = null;
  let downloadTimer = null;
  let asset = null;
  let downloadFailed = false;
  const publish = (next, text = '') => {
    status = next;
    message = text;
    onState({ status, message, muted: video.muted });
  };
  function clearWatchdog() {
    if (watchdog !== null) cancel(watchdog);
    watchdog = null;
  }
  function recover(next, text) {
    clearWatchdog();
    attemptId++;
    publish(next, text);
    video.pause();
  }
  function armWatchdog() {
    clearWatchdog();
    const id = attemptId;
    watchdog = schedule(() => {
      if (active && id === attemptId && ['loading', 'buffering'].includes(status)) {
        recover('retry', 'The video is taking longer than expected. Retry the video or continue to the ending.');
      }
    }, timeoutMs);
  }
  function cancelDownload() {
    downloadVersion++;
    if (downloadTimer !== null) cancel(downloadTimer);
    downloadTimer = null;
    downloadController?.abort();
    downloadController = null;
  }
  function download() {
    if (!loadSource || downloadController || asset) return;
    downloadFailed = false;
    const version = ++downloadVersion;
    const controller = new AbortController();
    downloadController = controller;
    const fail = () => {
      if (version !== downloadVersion) return;
      cancelDownload();
      downloadFailed = true;
      if (active) recover('retry', 'The video could not finish downloading. Retry or continue to the ending.');
    };
    downloadTimer = schedule(fail, downloadTimeoutMs);
    if (active) publish('downloading', 'Preparing the full cinematic…');
    Promise.resolve().then(() => {
      if (controller.signal.aborted) throw new Error('Download cancelled');
      return loadSource(source, { signal: controller.signal });
    }).then(result => {
      if (version !== downloadVersion || controller.signal.aborted) {
        result.release();
        return;
      }
      if (downloadTimer !== null) cancel(downloadTimer);
      downloadTimer = null;
      downloadController = null;
      asset = result;
      video.src = asset.url;
      video.load();
      if (active) attempt();
    }).catch(fail);
  }
  function attempt() {
    if (!active) return;
    const id = ++attemptId;
    publish('loading', 'Loading cinematic…');
    armWatchdog();
    try {
      Promise.resolve(video.play()).then(() => {
        if (!active || id !== attemptId) return;
        if (!video.paused && status !== 'buffering') {
          clearWatchdog();
          publish('playing');
        }
      }, error => {
        if (!active || id !== attemptId) return;
        if (error?.name === 'NotAllowedError') {
          recover('gesture', 'Tap Play with sound to watch the cinematic.');
        } else {
          recover('retry', 'The video could not start. Retry or continue to the ending.');
        }
      });
    } catch (error) {
      if (active && id === attemptId) {
        recover(error?.name === 'NotAllowedError' ? 'gesture' : 'retry',
          error?.name === 'NotAllowedError' ? 'Tap Play with sound to watch the cinematic.' : 'The video could not start. Retry or continue to the ending.');
      }
    }
  }
  function stop() {
    active = false;
    attemptId++;
    clearWatchdog();
    cancelDownload();
    for (const event of ['playing', 'waiting', 'stalled', 'timeupdate', 'pause', 'ended', 'error', 'volumechange']) video['on' + event] = null;
    video.pause();
    video.removeAttribute('src');
    video.load();
    asset?.release();
    asset = null;
    downloadFailed = false;
    publish('idle');
  }
  function prepare() {
    stop();
    video.preload = 'auto';
    video.muted = false;
    if (loadSource) download();
    else {
      video.src = source;
      video.load();
    }
  }
  function start() {
    if (active) return;
    active = true;
    video.onplaying = () => {
      if (!active || !['loading', 'buffering', 'playing'].includes(status)) return;
      clearWatchdog();
      publish('playing');
    };
    video.onwaiting = () => {
      // Normal decoder/network waits should be invisible. Keep the last frame on
      // screen, retain audio controls, and arm recovery only for a sustained wait.
      // A startup wait already has a deadline; repeated events must not reset it.
      if (!active || status !== 'playing') return;
      waitingAt = video.currentTime;
      publish('buffering');
      armWatchdog();
    };
    // A network 'stalled' event does not necessarily mean playback stopped:
    // buffered frames may still be advancing. Only 'waiting' signals a real wait.
    video.onstalled = null;
    video.ontimeupdate = () => {
      if (active && status === 'buffering' && !video.paused &&
          (video.readyState >= 3 || video.currentTime > waitingAt + 0.05)) {
        clearWatchdog();
        publish('playing');
      }
    };
    video.onpause = () => {
      if (active && !video.ended && ['playing', 'buffering'].includes(status)) {
        clearWatchdog();
        publish('paused', 'Playback paused. Tap to resume.');
      }
    };
    video.onended = () => {
      if (active && video.ended) {
        clearWatchdog();
        onEnded();
      }
    };
    video.onerror = () => {
      if (active && video.error) recover('retry', 'The video could not be loaded. Retry or continue to the ending.');
    };
    video.onvolumechange = () => { if (active) publish(status, message); };
    if (loadSource && !asset) {
      if (downloadFailed) recover('retry', 'The video could not finish downloading. Retry or continue to the ending.');
      else {
        publish('downloading', 'Preparing the full cinematic…');
        download();
      }
    } else if (video.error) recover('retry', 'The video could not be loaded. Retry or continue to the ending.');
    else attempt();
  }
  function retry() {
    if (!active || !['gesture', 'paused', 'retry'].includes(status)) return;
    if (status === 'retry' && loadSource && !asset) {
      download();
      return;
    }
    if (status === 'retry') {
      // A new load discards a failed request. Audio preference remains unchanged.
      video.load();
    }
    // Keep this synchronous: the Play button must supply browser user activation.
    attempt();
  }
  function toggleMute() {
    video.muted = !video.muted;
    if (active) publish(status, message);
  }
  return { prepare, start, retry, toggleMute, stop, get status() { return status; } };
}
