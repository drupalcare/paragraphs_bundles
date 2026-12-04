/**
 * @file
 * Pattern Nightstory: timer value for the story bars, and the rising words.
 *
 * The bars are CSS animations restarted by PB's pb-is-active, so the script
 * never writes PB's state and needs no slide-change listener. PB's carousel
 * restarts its own rotation timer on every arrow, dot, key or swipe move
 * (shared autoplay, paragraphs_bundles/autoplay), so the bars stay in step
 * with the timer without any help from this script.
 *
 * @license SPDX-License-Identifier: GPL-2.0-or-later
 */

((Drupal) => {
  const { attachWidgets } = Drupal.paragraphsBundles;

  // Letters of right-to-left scripts, and the first letter of any script.
  const RTL_LETTER =
    /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;
  const FIRST_LETTER = /\p{L}/u;

  /**
   * Splits a title into word spans, keeping one readable copy for screen
   * readers. Running it twice changes nothing.
   *
   * @param {HTMLElement} title
   *   The title element.
   */
  const splitWords = (title) => {
    if (title.hasAttribute('data-pb-pattern-split')) {
      return;
    }
    title.setAttribute('data-pb-pattern-split', '');
    const all = title.textContent;
    // Word boxes run in the page's direction, so English on an Arabic page
    // printed back to front. The pieces follow the text's own direction.
    const first = all.match(FIRST_LETTER);
    if (first) {
      const textDir = RTL_LETTER.test(first[0]) ? 'rtl' : 'ltr';
      if (window.getComputedStyle(title).direction !== textDir) {
        title.setAttribute('dir', textDir);
      }
    }
    const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) {
      if (walker.currentNode.nodeValue.trim() !== '') {
        nodes.push(walker.currentNode);
      }
    }
    let index = 0;
    nodes.forEach((node) => {
      const fragment = document.createDocumentFragment();
      const hidden = document.createElement('span');
      hidden.className = 'visually-hidden';
      hidden.textContent = node.nodeValue;
      fragment.appendChild(hidden);
      node.nodeValue.split(/(\s+)/).forEach((part) => {
        if (part === '') {
          return;
        }
        if (/^\s+$/.test(part)) {
          const space = document.createElement('span');
          space.setAttribute('aria-hidden', 'true');
          space.textContent = ' ';
          fragment.appendChild(space);
          return;
        }
        const outer = document.createElement('span');
        outer.className = 'pb-pattern-word';
        outer.setAttribute('aria-hidden', 'true');
        outer.style.setProperty('--pb-pattern-i', String(index));
        index += 1;
        const inner = document.createElement('span');
        inner.textContent = part;
        outer.appendChild(inner);
        fragment.appendChild(outer);
      });
      node.replaceWith(fragment);
    });
  };

  /**
   * Sets up one Nightstory.
   *
   * @param {HTMLElement} root
   *   The pattern root.
   * @param {AbortSignal} signal
   *   The widget's signal from attachWidgets().
   */
  const setup = (root, signal) => {
    root
      .querySelectorAll('.pb-carousel__slide .pb-content__title')
      .forEach(splitWords);

    const track = root.querySelector('.pb-carousel__slides');
    const play = root.querySelector('.pb-carousel__play-pause');
    if (!track || !play) {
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

    // The bars stop while PB's rotation is held: off screen or tab hidden.
    const viewport = root.querySelector('.pb-carousel__viewport');
    if (viewport) {
      const io = new IntersectionObserver(
        (entries) =>
          root.classList.toggle(
            'pb-pattern-is-held',
            !entries[0].isIntersecting,
          ),
        { threshold: 0.3 },
      );
      io.observe(viewport);
      signal.addEventListener('abort', () => io.disconnect(), { once: true });
    }

    document.addEventListener(
      'visibilitychange',
      () => root.classList.toggle('pb-pattern-is-held', document.hidden),
      { signal },
    );

    // Keyboard focus inside the carousel holds PB's rotation until focus
    // leaves, so the bars stop too. This mirrors the shared autoplay rule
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
        root.classList.remove('pb-pattern-is-held', 'pb-pattern-is-focus-held');
      },
      { once: true },
    );
  };

  Drupal.behaviors.pbPatternCarouselNightstory = attachWidgets({
    onceId: 'pb-pattern-carousel-nightstory',
    selector: '.pb-pattern--carousel-nightstory',
    setup,
  });
})(Drupal);
