/**
 * @file
 * Pattern Dockrail: page counter, and the ring around Pause.
 *
 * The script follows PB's carousel through its events and never writes PB's
 * state: `pb:slidechange` {index, total} writes the counter and restarts the
 * ring, and `pb:timerrestart` restarts the ring whenever PB's rotation timer
 * starts again, so the ring stays in step with the timer. The ring's fill is a
 * CSS animation; the class restarts it.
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
   * Writes the first page counter from PB's active slides.
   *
   * PB reported its first page before this script attached, so the starting
   * value is read from the slides once; every later value comes from
   * pb:slidechange.
   *
   * @param {HTMLElement} track
   *   The slides element.
   * @param {HTMLElement} counter
   *   The counter element.
   */
  const writeFirstCounter = (track, counter) => {
    const slides = [...track.children].filter((el) =>
      el.classList.contains('pb-carousel__slide'),
    );
    const active = slides.filter((el) => el.classList.contains('pb-is-active'));
    if (!active.length) {
      return;
    }
    const perPage = active.length;
    const pages = Math.ceil(slides.length / perPage);
    const first = slides.indexOf(active[0]);
    const current = Math.min(Math.floor(first / perPage) + 1, pages);
    counter.textContent = `${current} / ${pages}`;
  };

  /**
   * Sets up one Dockrail.
   *
   * @param {HTMLElement} root
   *   The pattern root.
   * @param {AbortSignal} signal
   *   The widget's signal from attachWidgets().
   */
  const setup = (root, signal) => {
    const track = root.querySelector('.pb-carousel__slides');
    const bar = root.querySelector('.pb-carousel__bottom-bar');
    const play = root.querySelector('.pb-carousel__play-pause');
    const viewport = root.querySelector('.pb-carousel__viewport');
    if (!track || !bar || !play || !viewport) {
      return;
    }

    // Decorative copy: PB's announcer already tells screen readers the page.
    const counter = document.createElement('span');
    counter.className = 'pb-pattern-dockrail__counter';
    counter.setAttribute('aria-hidden', 'true');
    bar.appendChild(counter);

    root.style.setProperty(
      '--pb-pattern-time',
      `${Number.parseInt(track.dataset.slideTime, 10) || 0}ms`,
    );

    const gap = window.getComputedStyle(track).columnGap;
    if (gap && gap !== 'normal') {
      root.style.setProperty('--pb-pattern-gap', gap);
    }

    restartRing(root);
    writeFirstCounter(track, counter);

    // Only this pattern's own carousel counts, never one nested in a slide.
    root.addEventListener(
      'pb:slidechange',
      (event) => {
        if (event.target !== viewport) {
          return;
        }
        const { index, total } = event.detail;
        counter.textContent = `${index + 1} / ${total}`;
        restartRing(root);
      },
      { signal },
    );
    root.addEventListener(
      'pb:timerrestart',
      (event) => {
        if (event.target === viewport) {
          restartRing(root);
        }
      },
      { signal },
    );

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
        counter.remove();
        root.classList.remove(
          'pb-pattern-is-running',
          'pb-pattern-is-held',
          'pb-pattern-is-focus-held',
        );
      },
      { once: true },
    );
  };

  Drupal.behaviors.pbPatternCarouselDockrail = attachWidgets({
    onceId: 'pb-pattern-carousel-dockrail',
    selector: '.pb-pattern--carousel-dockrail',
    setup,
  });
})(Drupal);
