(() => {
  const container = document.getElementById('fluid-container');

  if (!container) {
    console.error('[fluid] #fluid-container element not found in the DOM');
    return;
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const lifecycleListeners = new AbortController();
  let fluidSim;
  let pointerListeners;
  let initialized = false;
  let active = false;
  let paintReady = false;
  let disposed = false;

  const canRun = () => paintReady && !disposed && !document.hidden &&
    !reducedMotion.matches && finePointer.matches;

  const attachPointerListeners = canvas => {
    pointerListeners?.abort();
    pointerListeners = new AbortController();
    const options = { passive: true, signal: pointerListeners.signal };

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
      if (event.touches[0]) {
        relay(canvas, 'mousemove', event.touches[0].clientX, event.touches[0].clientY);
      }
    }, options);

    window.addEventListener('touchstart', event => {
      if (event.touches[0]) {
        relay(canvas, 'mousedown', event.touches[0].clientX, event.touches[0].clientY);
      }
    }, options);
  };

  const stopSimulation = () => {
    pointerListeners?.abort();
    pointerListeners = null;
    if (active) {
      fluidSim.stop();
      active = false;
    }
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
      fluidSim = new Ctor(container);
      const canvas = container.querySelector('canvas');
      if (!canvas) {
        throw new Error('WebGLFluidEnhanced did not create a canvas inside #fluid-container');
      }
      canvas.id = 'fluid-cursor-canvas';
      canvas.setAttribute('aria-hidden', 'true');

      fluidSim.setConfig({
        colorPalette: ['#0051ff', '#080854', '#351781cc', '#139ae2'],
        brightness: 0.9,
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
      });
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
      attachPointerListeners(container.querySelector('canvas'));
    } catch (error) {
      stopSimulation();
      console.warn('[fluid] WebGL cursor could not start; continuing without the optional effect.', error);
    }
  };

  const dispose = () => {
    stopSimulation();
    disposed = true;
    lifecycleListeners.abort();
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