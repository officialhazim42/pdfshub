(() => {
  const instanceKey = '__pdfhubFluidCursorInitialized';
  if (window[instanceKey]) return;
  window[instanceKey] = true;

  let container = document.getElementById('fluid-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'fluid-container';
    container.setAttribute('aria-hidden', 'true');
  }
  if (container.parentElement !== document.body) document.body.appendChild(container);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const touchCapable = () => navigator.maxTouchPoints > 0 ||
    window.matchMedia('(hover: none)').matches;
  const lifecycleListeners = new AbortController();
  let fluidSim;
  let canvas;
  let pointerListeners;
  let initialized = false;
  let active = false;
  let paintReady = false;
  let disposed = false;

  const canRun = () => paintReady && !disposed && !document.hidden &&
    !reducedMotion.matches && (finePointer.matches || touchCapable());

  const isLightTheme = () => document.documentElement.classList.contains('light') ||
    document.body.classList.contains('light') || localStorage.getItem('pdfhub-theme') === 'light';

  const simulationConfig = () => {
    const light = isLightTheme();
    const styles = getComputedStyle(document.documentElement);
    const themeColor = (property, fallback) =>
      styles.getPropertyValue(property).trim() || fallback;
    return {
      colorPalette: [
        themeColor('--accent', light ? '#5b47e0' : '#7c6aff'),
        themeColor('--a3', light ? '#047857' : '#00e5a0'),
        themeColor('--sec', light ? '#b45309' : '#facc15'),
        themeColor('--accent', light ? '#5b47e0' : '#7c6aff')
      ],
      brightness: light ? 0.62 : 0.9,
      colorful: true,
      colorUpdateSpeed: 4,
      transparent: true,
      simResolution: 128,
      dyeResolution: 512,
      densityDissipation: 2.5,
      velocityDissipation: 2,
      pressure: 0.8,
      pressureIterations: 10,
      curl: 15,
      splatRadius: 0.12,
      splatForce: 2500,
      shading: true,
      bloom: false
    };
  };

  const attachPointerListeners = canvas => {
    pointerListeners?.abort();
    pointerListeners = new AbortController();
    const options = { passive: true, signal: pointerListeners.signal };
    let lastTouch;

    window.addEventListener('mousemove', event => {
      relay(canvas, 'mousemove', event.clientX, event.clientY);
    }, options);

    window.addEventListener('mousedown', event => {
      relay(canvas, 'mousedown', event.clientX, event.clientY);
    }, options);

    window.addEventListener('mouseup', event => {
      relay(canvas, 'mouseup', event.clientX, event.clientY);
    }, options);

    window.addEventListener('touchmove', event => {
      const touch = event.touches[0];
      if (touch) {
        const now = event.timeStamp;
        if (lastTouch) {
          const elapsed = Math.max(1, now - lastTouch.time);
          const dx = touch.clientX - lastTouch.x;
          const dy = touch.clientY - lastTouch.y;
          const speed = Math.hypot(dx, dy) / elapsed * 1000;
          const bursts = Math.min(4, Math.max(1, Math.ceil(speed / 900)));
          for (let i = 1; i <= bursts; i++) {
            const progress = i / bursts;
            relay(canvas, 'mousemove',
              lastTouch.x + dx * progress,
              lastTouch.y + dy * progress);
          }
        } else {
          relay(canvas, 'mousemove', touch.clientX, touch.clientY);
        }
        lastTouch = { x: touch.clientX, y: touch.clientY, time: now };
      }
    }, options);

    window.addEventListener('touchstart', event => {
      const touch = event.touches[0];
      if (touch) {
        lastTouch = { x: touch.clientX, y: touch.clientY, time: event.timeStamp };
        relay(canvas, 'mousedown', touch.clientX, touch.clientY);
      }
    }, options);

    const endTouch = event => {
      const touch = event.changedTouches[0];
      if (touch) relay(canvas, 'mouseup', touch.clientX, touch.clientY);
      lastTouch = null;
    };
    window.addEventListener('touchend', endTouch, options);
    window.addEventListener('touchcancel', endTouch, options);
  };

  const stopSimulation = () => {
    pointerListeners?.abort();
    pointerListeners = null;
    if (active) {
      fluidSim.stop();
      active = false;
    }
    canvas?.classList.remove('is-active');
    container.classList.remove('is-active');
  };

  const initializeSimulation = () => {
    if (initialized) return;
    initialized = true;

    const Ctor = window.WebGLFluidEnhanced &&
      (window.WebGLFluidEnhanced.default || window.WebGLFluidEnhanced);

    if (typeof Ctor !== 'function') {
      console.warn('[fluid] WebGL cursor is unavailable; continuing without the optional effect.');
      return;
    }

    try {
      container.querySelectorAll('canvas').forEach(item => item.remove());
      fluidSim = new Ctor(container);
      canvas = container.querySelector('canvas') || document.getElementById('fluid-cursor-canvas');
      if (!canvas) {
        throw new Error('WebGLFluidEnhanced did not create a canvas inside #fluid-container');
      }
      canvas.id = 'fluid-cursor-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      container.querySelectorAll('canvas').forEach(item => {
        if (item !== canvas) item.remove();
      });
      if (canvas.parentElement !== document.body) document.body.appendChild(canvas);
      fluidSim.setConfig(simulationConfig());
    } catch (error) {
      fluidSim = undefined;
      console.warn('[fluid] WebGL cursor could not initialize; continuing without the optional effect.', error);
    }
  };

  const updatePlayback = () => {
    if (!canRun()) {
      stopSimulation();
      return;
    }

    initializeSimulation();
    if (!fluidSim || active) return;

    try {
      active = true;
      fluidSim.start();
      container.classList.add('is-active');
      canvas.classList.add('is-active');
      attachPointerListeners(canvas);
    } catch (error) {
      stopSimulation();
      console.warn('[fluid] WebGL cursor could not start; continuing without the optional effect.', error);
    }
  };

  const syncTheme = () => {
    if (!fluidSim) return;
    try {
      fluidSim.setConfig(simulationConfig());
    } catch (error) {
      console.warn('[fluid] WebGL cursor theme could not be updated.', error);
    }
  };

  const themeObserver = new MutationObserver(syncTheme);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  themeObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('storage', event => {
    if (event.key === 'pdfhub-theme') syncTheme();
  }, { signal: lifecycleListeners.signal });

  const dispose = () => {
    stopSimulation();
    disposed = true;
    lifecycleListeners.abort();
    themeObserver.disconnect();
    reducedMotion.removeEventListener('change', updatePlayback);
    finePointer.removeEventListener('change', updatePlayback);
  };

  reducedMotion.addEventListener('change', updatePlayback);
  finePointer.addEventListener('change', updatePlayback);
  document.addEventListener('visibilitychange', updatePlayback, { signal: lifecycleListeners.signal });
  window.addEventListener('pagehide', event => {
    stopSimulation();
    if (!event.persisted) dispose();
  }, { signal: lifecycleListeners.signal });
  window.addEventListener('pageshow', event => {
    if (event.persisted) updatePlayback();
  }, { signal: lifecycleListeners.signal });

  requestAnimationFrame(() => requestAnimationFrame(() => {
    paintReady = true;
    updatePlayback();
  }));

  function relay(canvas, type, clientX, clientY) {
    const event = new MouseEvent(type, {
      clientX,
      clientY,
      bubbles: false,
      cancelable: true,
      view: window
    });
    canvas.dispatchEvent(event);
  }
})();