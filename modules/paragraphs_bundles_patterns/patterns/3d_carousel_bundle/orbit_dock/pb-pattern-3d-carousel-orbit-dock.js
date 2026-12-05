/**
 * @file
 * Pattern Orbit dock: total slide count and the ring around Pause.
 *
 * @license SPDX-License-Identifier: GPL-2.0-or-later
 */

// cspell:ignore slidechange timerrestart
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
      if (event.target === ring) {
        restartRing(root);
      }
    };
    ring.addEventListener('pb:slidechange', onRingEvent, { signal });
    ring.addEventListener('pb:timerrestart', onRingEvent, { signal });
    restartRing(root);

    // Same threshold as VISIBLE_RATIO in paragraph-bundle-3d-carousel.js:53.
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
