export function createCinematicLifecycle({ key, storage }) {
  let stage = 'idle';
  function stored() {
    try { return storage?.getItem(key) === 'seen'; } catch { return false; }
  }
  function markSeen() {
    try { storage?.setItem(key, 'seen'); } catch { /* in-memory lifecycle still deduplicates */ }
  }
  function start({ phase, multiplayer = false, authoritative = false } = {}) {
    if (phase !== 'GAME_OVER' || (multiplayer && !authoritative) || stored()) return false;
    markSeen();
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
    return true;
  }
  function replay() {
    if (stage === 'idle') return false;
    stage = 'intro';
    return true;
  }
  function finish() {
    stage = 'done';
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
    try {
      orientationRequest = typeof screenRef?.orientation?.lock === 'function'
        ? Promise.resolve(screenRef.orientation.lock('landscape'))
        : Promise.reject(new Error('Orientation lock is unavailable'));
    } catch (error) {
      orientationRequest = Promise.reject(error);
    }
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
