/**
 * @file
 * Pattern Monolith: total slide count and the draining fill on Pause.
 *
 * The script reads PB's own state and never writes it, as Orbit dock does:
 * it writes the total for the "/ N" beside the big number, and restarts the
 * CSS animation that drains Pause in step with PB's timer. PB's 3D carousel
 * fires pb:slidechange on the ring for every slide shown (timer ticks and
 * visitor moves) and pb:timerrestart each time its rotation timer starts
 * (after a move, on Play, when the ring comes back into view or the tab is
 * shown again), both from js/pb-autoplay.js. The fill restarts on either.
 * On each it also reads the front card's draw scale for the stylesheet
 * (see readScale). Once, it hands the stylesheet the editor's slab height
 * (see readHeight), which the wide-band rule grows with the slab.
 *
 * Runs after PB's 3D carousel: pattern.yml declares its library, so its
 * behavior is attached first in the same pass.
 *
 * @license SPDX-License-Identifier: GPL-2.0-or-later
 */

// cspell:ignore lheight slidechange timerrestart
((Drupal) => {
  const { attachWidgets } = Drupal.paragraphsBundles;

  /**
   * Restarts the CSS animation that drains Pause.
   *
   * @param {HTMLElement} root
   *   The pattern root.
   */
  const restartDrain = (root) => {
    root.classList.remove('pb-pattern-is-running');
    root.getBoundingClientRect();
    root.classList.add('pb-pattern-is-running');
  };

  /**
   * Hands the front card's draw scale to the stylesheet.
   *
   * PB's fan shrinks every card by an inline transform; the front card
   * carries the largest scale. The stylesheet divides the band's word sizes
   * and the narrow-ring slab width by it, so reading it here keeps PB's
   * script the one source of the number. Nothing is written until a scale
   * has been read; the stylesheet's 0.62 covers that moment.
   *
   * @param {HTMLElement} root
   *   The pattern root.
   * @param {NodeListOf<HTMLElement>} slides
   *   The ring's slides.
   */
  const readScale = (root, slides) => {
    const scales = Array.from(slides, (slide) => {
      const match = /scale\(([\d.]+)\)/.exec(slide.style.transform);
      return match ? Number.parseFloat(match[1]) : 0;
    });
    const front = Math.max(0, ...scales);
    if (front > 0 && front <= 1) {
      root.style.setProperty('--pb-pattern-monolith-scale', String(front));
    }
  };

  /**
   * Hands the editor's slab height to the stylesheet.
   *
   * PB writes the Large height setting as a class on the root
   * (pb-3d-carousel--h550 for 550px). On a wide band the stylesheet grows the
   * slab by one factor, width and height together, and needs that height as
   * a length, which CSS cannot read from a class name. Reading it here keeps
   * the editor's setting the one source. No class, no attribute: the
   * stylesheet then keeps PB's own height.
   *
   * @param {HTMLElement} root
   *   The pattern root.
   */
  const readHeight = (root) => {
    const heights = Array.from(root.classList, (name) => {
      const match = /^pb-3d-carousel--h(\d+)$/.exec(name);
      return match ? Number.parseInt(match[1], 10) : 0;
    });
    const height = Math.max(0, ...heights);
    if (height > 0) {
      root.style.setProperty('--pb-pattern-monolith-lheight', `${height}px`);
      root.setAttribute('data-pb-pattern-lheight', String(height));
    }
  };

  /**
   * Wires one Monolith.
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

    readHeight(root);

    root.style.setProperty(
      '--pb-pattern-time',
      `${Number.parseInt(ring.dataset.rotationDelay, 10) || 0}ms`,
    );

    const onRingEvent = (event) => {
      // A carousel nested in a slide reports on its own ring.
      if (event.target === ring) {
        readScale(root, slides);
        restartDrain(root);
      }
    };
    ring.addEventListener('pb:slidechange', onRingEvent, { signal });
    ring.addEventListener('pb:timerrestart', onRingEvent, { signal });
    readScale(root, slides);
    restartDrain(root);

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
        root.style.removeProperty('--pb-pattern-monolith-scale');
        root.style.removeProperty('--pb-pattern-monolith-lheight');
        root.removeAttribute('data-pb-pattern-lheight');
        number?.removeAttribute('data-pb-pattern-total');
      },
      { once: true },
    );
  };

  Drupal.behaviors.pbPattern3dCarouselMonolith = attachWidgets({
    onceId: 'pb-pattern-3d-carousel-monolith',
    selector: '.pb-pattern--3d-carousel-monolith',
    setup,
  });
})(Drupal);
