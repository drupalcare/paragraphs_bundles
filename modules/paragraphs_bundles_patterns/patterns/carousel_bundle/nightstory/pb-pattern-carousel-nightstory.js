/**
 * @file
 * Pattern Nightstory: timer value for the story bars, and the rising words.
 *
 * @license SPDX-License-Identifier: GPL-2.0-or-later
 */

// cspell:ignore Nightstory nightstory Thaana

((Drupal) => {
  const { attachWidgets } = Drupal.paragraphsBundles;

  const RTL_LETTER =
    /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;
  const FIRST_LETTER = /\p{L}/u;

  /**
   * Splits a title into word spans, keeping one readable copy for screen readers.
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
