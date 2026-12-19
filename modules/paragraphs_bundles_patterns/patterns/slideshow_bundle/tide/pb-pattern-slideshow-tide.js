/**
 * @file
 * Pattern Tide: visible control words and the photo drift for the Slideshow.
 *
 * @license SPDX-License-Identifier: GPL-2.0-or-later
 *
 * @param {Object} Drupal
 *   The Drupal global object.
 */

((Drupal) => {
  const { attachWidgets } = Drupal.paragraphsBundles;

  /**
   * Writes an attribute and removes it again on abort.
   *
   * @param {HTMLElement} element
   *   The element.
   * @param {string} name
   *   The attribute name.
   * @param {string} value
   *   The value.
   * @param {AbortSignal} signal
   *   The wiring's abort signal.
   */
  const label = (element, name, value, signal) => {
    element.setAttribute(name, value);
    signal.addEventListener('abort', () => element.removeAttribute(name));
  };

  /**
   * Wires one Tide slideshow.
   *
   * @param {HTMLElement} root
   *   The pattern root.
   * @param {AbortSignal} signal
   *   The widget's signal from attachWidgets().
   */
  const setup = (root, signal) => {
    const stage = root.querySelector('.pb-slideshow__stage');
    if (!stage) {
      return;
    }

    const nav = stage.querySelector(':scope > .pb-slideshow__nav');
    const arrows = stage.querySelector(':scope > .pb-slideshow__arrows');

    arrows
      ?.querySelectorAll(':scope > :is(.pb-nav__prev, .pb-nav__next)')
      .forEach((button) => {
        const hidden = button.querySelector(':scope > .visually-hidden');
        const words = hidden ? hidden.textContent.trim() : '';
        if (words) {
          label(button, 'data-pb-pattern-label', words, signal);
        }
      });

    const play = nav?.querySelector(':scope > .pb-nav__play') ?? null;
    if (play && !play.classList.contains('pb-nav__play--labelled')) {
      const playIcon = play.querySelector(':scope > .pb-nav__play-icon');
      const pauseIcon = play.querySelector(':scope > .pb-nav__pause-icon');
      if (playIcon) {
        label(playIcon, 'data-pb-pattern-label', Drupal.t('Play'), signal);
      }
      if (pauseIcon) {
        label(pauseIcon, 'data-pb-pattern-label', Drupal.t('Pause'), signal);
      }
    }

    const measure = () => {
      const width =
        (nav ? nav.getBoundingClientRect().width : 0) +
        (arrows ? arrows.getBoundingClientRect().width : 0);
      root.style.setProperty('--pb-pattern-tide-room', `${Math.ceil(width)}px`);
      root.classList.add('pb-pattern-tide-is-measured');
    };
    if ('ResizeObserver' in window && (nav || arrows)) {
      const resize = new ResizeObserver(measure);
      [nav, arrows].forEach((element) => {
        if (element) {
          resize.observe(element);
        }
      });
      signal.addEventListener('abort', () => resize.disconnect());
      measure();
    }

    const time = Number.parseInt(stage.dataset.slideTime, 10) || 0;
    if (time > 0 && play) {
      root.style.setProperty('--pb-pattern-time', `${time}ms`);
      root.classList.add('pb-pattern-tide-drifts');

      /** @type {Set<string>} */
      const holds = new Set();
      const hold = (reason, on) => {
        if (on) {
          holds.add(reason);
        } else {
          holds.delete(reason);
        }
        root.classList.toggle('pb-pattern-is-held', holds.size > 0);
      };

      const playObserver = new MutationObserver(() =>
        hold('paused', play.classList.contains('pb-is-paused')),
      );
      playObserver.observe(play, {
        attributes: true,
        attributeFilter: ['class'],
      });
      signal.addEventListener('abort', () => playObserver.disconnect());

      document.addEventListener(
        'visibilitychange',
        () => hold('hidden', document.hidden),
        { signal },
      );
      hold('paused', play.classList.contains('pb-is-paused'));
    }

    signal.addEventListener('abort', () => {
      root.style.removeProperty('--pb-pattern-tide-room');
      root.style.removeProperty('--pb-pattern-time');
      root.classList.remove(
        'pb-pattern-tide-is-measured',
        'pb-pattern-tide-drifts',
        'pb-pattern-is-held',
      );
    });
  };

  Drupal.behaviors.pbPatternSlideshowTide = attachWidgets({
    onceId: 'pb-pattern-slideshow-tide',
    selector: '.pb-pattern--slideshow-tide',
    setup,
  });
})(Drupal);
