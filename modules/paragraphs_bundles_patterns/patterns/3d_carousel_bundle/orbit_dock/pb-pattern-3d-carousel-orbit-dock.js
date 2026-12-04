/**
 * @file
 * Pattern Orbit dock: total slide count and the ring around Pause.
 *
 * The script reads PB's own state and never writes it: the ring's fill is a
 * CSS animation, and the class restarts it in step with PB's timer. PB's 3D
 * carousel fires pb:slidechange on the ring for every slide shown (timer
 * ticks and visitor moves) and pb:timerrestart each time its rotation timer
 * starts (after a move, on Play, when the ring comes back into view or the
 * tab is shown again), both from js/pb-autoplay.js. The fill restarts on
 * either.
 *
 * Runs after PB's 3D carousel: pattern.yml declares its library, so its
 * behavior is attached first in the same pass.
 *
 * @license SPDX-License-Identifier: GPL-2.0-or-later
 */

((Drupal) => {
  const { attachWidgets } = Drupal.paragraphsBundles;

  /**
   * Restarts the CSS animation that draws the ring.
   *
   * @param {HTMLElement} root
   *   The pattern root.
   */
  const restartRing = (root) => {
    root.classList.remove('pb-pattern-is-running');
    root.getBoundingClientRect();
    root.classList.add('pb-pattern-is-running');
  };

  /**
   * Wires one Orbit dock.
   *
   * @param {HTMLElement} root
   *   The pattern root.
   * @param {AbortSignal} signal
   *   Stops listening when aborted.
   */
  const setup = (root, signal) => {
    const ring = root.querySelector('.pb-3d-carousel__ring');
    if (!ring) {
      return;
    }

    const slides = ring.querySelectorAll(':scope > .pb-3d-carousel__slide');
    const number = root.querySelector('.pb-slideshow__number');
    if (number) {
      number.setAttribute('data-pb-pattern-total', String(slides.length));
    }

    root.style.setProperty(
      '--pb-pattern-time',
      `${Number.parseInt(ring.dataset.rotationDelay, 10) || 0}ms`,
    );

    const onRingEvent = (event) => {
      // A carousel nested in a slide reports on its own ring.
      if (event.target === ring) {
        restartRing(root);
      }
    };
    ring.addEventListener('pb:slidechange', onRingEvent, { signal });
    ring.addEventListener('pb:timerrestart', onRingEvent, { signal });
    restartRing(root);

    // Matches PB's own visibility test for the ring (20 percent).
    const io = new IntersectionObserver(
      (entries) =>
        root.classList.toggle('pb-pattern-is-held', !entries[0].isIntersecting),
      { threshold: 0.2 },
    );
    io.observe(ring);

    document.addEventListener(
      'visibilitychange',
      () => root.classList.toggle('pb-pattern-is-held', document.hidden),
      { signal },
    );

    signal.addEventListener(
      'abort',
      () => {
        io.disconnect();
        root.classList.remove('pb-pattern-is-running', 'pb-pattern-is-held');
        root.style.removeProperty('--pb-pattern-time');
        number?.removeAttribute('data-pb-pattern-total');
      },
      { once: true },
    );
  };

  Drupal.behaviors.pbPattern3dCarouselOrbitDock = attachWidgets({
    onceId: 'pb-pattern-3d-carousel-orbit-dock',
    selector: '.pb-pattern--3d-carousel-orbit-dock',
    setup,
  });
})(Drupal);
