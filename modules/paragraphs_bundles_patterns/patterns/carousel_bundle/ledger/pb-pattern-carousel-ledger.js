/**
 * @file
 * Pattern Ledger: page counter and progress line for the rail.
 *
 * The script follows PB's carousel through its events and never writes PB's
 * state: `pb:slidechange` {index, total} writes the two counter cells and
 * restarts the line, and `pb:timerrestart` restarts the line whenever PB's
 * rotation timer starts again, so the line stays in step with the timer. The
 * line's fill is a CSS animation; the class restarts it.
 *
 * @license SPDX-License-Identifier: GPL-2.0-or-later
 */

((Drupal) => {
  const { attachWidgets } = Drupal.paragraphsBundles;

  /**
   * Restarts the CSS animation that draws the line.
   *
   * @param {HTMLElement} root
   *   The pattern root.
   */
  const restartLine = (root) => {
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
   * @param {{current: HTMLElement, total: HTMLElement}} cells
   *   The number elements.
   */
  const writeFirstCounter = (track, cells) => {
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
    cells.current.textContent = String(
      Math.min(Math.floor(first / perPage) + 1, pages),
    );
    cells.total.textContent = String(pages);
  };

  /**
   * Sets up one Ledger.
   *
   * @param {HTMLElement} root
   *   The pattern root.
   * @param {AbortSignal} signal
   *   The widget's signal from attachWidgets().
   */
  const setup = (root, signal) => {
    const track = root.querySelector('.pb-carousel__slides');
    const bar = root.querySelector('.pb-carousel__options-bar');
    const play = root.querySelector('.pb-carousel__play-pause');
    const viewport = root.querySelector('.pb-carousel__viewport');
    if (!track || !bar || !play || !viewport) {
      return;
    }

    // Decorative copy: PB's announcer already tells screen readers the page.
    const counter = document.createElement('span');
    counter.className = 'pb-pattern-ledger__counter';
    counter.setAttribute('aria-hidden', 'true');
    const current = document.createElement('span');
    current.className = 'pb-pattern-ledger__current';
    const sep = document.createElement('span');
    sep.className = 'pb-pattern-ledger__sep';
    const total = document.createElement('span');
    total.className = 'pb-pattern-ledger__total';
    counter.append(current, sep, total);

    const progress = document.createElement('span');
    progress.className = 'pb-pattern-ledger__progress';
    progress.setAttribute('aria-hidden', 'true');
    progress.appendChild(document.createElement('span'));

    bar.append(counter, progress);

    root.style.setProperty(
      '--pb-pattern-time',
      `${Number.parseInt(track.dataset.slideTime, 10) || 0}ms`,
    );

    const cells = { current, total };
    restartLine(root);
    writeFirstCounter(track, cells);

    // Only this pattern's own carousel counts, never one nested in a slide.
    root.addEventListener(
      'pb:slidechange',
      (event) => {
        if (event.target !== viewport) {
          return;
        }
        const { index, total: pages } = event.detail;
        current.textContent = String(index + 1);
        total.textContent = String(pages);
        restartLine(root);
      },
      { signal },
    );
    root.addEventListener(
      'pb:timerrestart',
      (event) => {
        if (event.target === viewport) {
          restartLine(root);
        }
      },
      { signal },
    );

    // The line stops while PB's rotation is held: off screen or tab hidden.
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
    // leaves, so the line stops too. This mirrors the shared autoplay rule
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
        progress.remove();
        root.classList.remove(
          'pb-pattern-is-running',
          'pb-pattern-is-held',
          'pb-pattern-is-focus-held',
        );
      },
      { once: true },
    );
  };

  Drupal.behaviors.pbPatternCarouselLedger = attachWidgets({
    onceId: 'pb-pattern-carousel-ledger',
    selector: '.pb-pattern--carousel-ledger',
    setup,
  });
})(Drupal);
