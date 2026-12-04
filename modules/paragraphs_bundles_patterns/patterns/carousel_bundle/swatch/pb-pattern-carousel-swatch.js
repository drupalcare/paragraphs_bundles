/**
 * @file
 * Pattern Swatch: magnetic arrows and the ring around Pause.
 *
 * The script follows PB's carousel through its events and never writes PB's
 * state: `pb:slidechange` and `pb:timerrestart` restart the ring, so it stays
 * in step with PB's rotation timer. The ring's fill is a CSS animation; the
 * class restarts it. The arrows lean towards a fine pointer, never under
 * reduced motion (paragraphs_bundles/motion).
 *
 * @license SPDX-License-Identifier: GPL-2.0-or-later
 */

((Drupal) => {
  const { attachWidgets, motion } = Drupal.paragraphsBundles;
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)');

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
   * Puts one arrow back in its resting place.
   *
   * @param {HTMLElement} button
   *   The arrow button.
   */
  const resetArrow = (button) => {
    button.style.setProperty('--pb-pattern-mx', '0px');
    button.style.setProperty('--pb-pattern-my', '0px');
  };

  /**
   * Wires the arrows of one Swatch: they lean towards the pointer.
   *
   * @param {HTMLElement} root
   *   The pattern root.
   * @param {AbortSignal} signal
   *   Stops the listeners.
   */
  const wireArrows = (root, signal) => {
    const buttons = [
      ...root.querySelectorAll('.pb-carousel__options-bar .pb-ui-btn'),
    ];
    buttons.forEach((button) => {
      button.addEventListener(
        'pointermove',
        (event) => {
          if (motion.reducedMotion() || !fine.matches) {
            return;
          }
          const box = button.getBoundingClientRect();
          const x =
            (event.clientX - box.left - box.width / 2) / (box.width / 2);
          const y =
            (event.clientY - box.top - box.height / 2) / (box.height / 2);
          button.style.setProperty(
            '--pb-pattern-mx',
            `${(x * 8).toFixed(1)}px`,
          );
          button.style.setProperty(
            '--pb-pattern-my',
            `${(y * 8).toFixed(1)}px`,
          );
        },
        { signal },
      );
      button.addEventListener('pointerleave', () => resetArrow(button), {
        signal,
      });
    });

    // Reduced motion switched on while an arrow leans: put it back at once.
    motion.onReducedMotionChange(signal, (reduced) => {
      if (reduced) {
        buttons.forEach(resetArrow);
      }
    });
    signal.addEventListener(
      'abort',
      () =>
        buttons.forEach((button) => {
          button.style.removeProperty('--pb-pattern-mx');
          button.style.removeProperty('--pb-pattern-my');
        }),
      { once: true },
    );
  };

  /**
   * Sets up one Swatch.
   *
   * @param {HTMLElement} root
   *   The pattern root.
   * @param {AbortSignal} signal
   *   The widget's signal from attachWidgets().
   */
  const setup = (root, signal) => {
    wireArrows(root, signal);

    const track = root.querySelector('.pb-carousel__slides');
    const play = root.querySelector('.pb-carousel__play-pause');
    const viewport = root.querySelector('.pb-carousel__viewport');
    if (!track || !play || !viewport) {
      return;
    }

    root.style.setProperty(
      '--pb-pattern-time',
      `${Number.parseInt(track.dataset.slideTime, 10) || 0}ms`,
    );

    const gap = window.getComputedStyle(track).columnGap;
    if (gap && gap !== 'normal') {
      root.style.setProperty('--pb-pattern-gap', gap);
    }

    restartRing(root);

    // Only this pattern's own carousel counts, never one nested in a slide.
    const onCarouselEvent = (event) => {
      if (event.target === viewport) {
        restartRing(root);
      }
    };
    root.addEventListener('pb:slidechange', onCarouselEvent, { signal });
    root.addEventListener('pb:timerrestart', onCarouselEvent, { signal });

    // The ring stops while PB's rotation is held: off screen or tab hidden.
    const io = new IntersectionObserver(
      (entries) =>
        root.classList.toggle('pb-pattern-is-held', !entries[0].isIntersecting),
      { threshold: 0.3 },
    );
    io.observe(viewport);
    signal.addEventListener('abort', () => io.disconnect(), { once: true });

    document.addEventListener(
      'visibilitychange',
      () => root.classList.toggle('pb-pattern-is-held', document.hidden),
      { signal },
    );

    // Keyboard focus inside the carousel holds PB's rotation until focus
    // leaves, so the ring stops too. This mirrors the shared autoplay rule
    // (paragraphs_bundles/autoplay): a trusted press of Play while focus is
    // inside lifts the hold until focus leaves; a script calling
    // play.click() does not.
    let focusInside = false;
    let playRequested = false;
    const syncFocusHold = () => {
      root.classList.toggle(
        'pb-pattern-is-focus-held',
        focusInside && !playRequested,
      );
    };
    root.addEventListener(
      'focusin',
      () => {
        if (!focusInside) {
          playRequested = false;
        }
        focusInside = true;
        syncFocusHold();
      },
      { signal },
    );
    root.addEventListener(
      'focusout',
      (event) => {
        if (event.relatedTarget && root.contains(event.relatedTarget)) {
          return;
        }
        focusInside = false;
        playRequested = false;
        syncFocusHold();
      },
      { signal },
    );
    play.addEventListener(
      'click',
      (event) => {
        const trusted = event.isTrusted;
        // Read PB's button after every click handler has run.
        setTimeout(() => {
          if (signal.aborted) {
            return;
          }
          playRequested = trusted && !play.classList.contains('pb-is-paused');
          syncFocusHold();
        }, 0);
      },
      { signal },
    );

    signal.addEventListener(
      'abort',
      () => {
        root.classList.remove(
          'pb-pattern-is-running',
          'pb-pattern-is-held',
          'pb-pattern-is-focus-held',
        );
      },
      { once: true },
    );
  };

  Drupal.behaviors.pbPatternCarouselSwatch = attachWidgets({
    onceId: 'pb-pattern-carousel-swatch',
    selector: '.pb-pattern--carousel-swatch',
    setup,
  });
})(Drupal);
