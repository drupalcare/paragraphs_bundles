/**
 * @file
 * Pattern Folio: the "Page 2 of 6" words under the ring.
 *
 * PB's 3D carousel prints only the current number in its counter. Its script
 * fires pb:slidechange {index, total} on the ring each time the slide shown
 * changes (js/pb-autoplay.js), for timer ticks and visitor moves alike. The
 * script writes the translated words (Drupal.t) into data-pb-pattern-page on
 * PB's counter; CSS prints them in place of the bare number. The counter's
 * accessible name and live announcement stay PB's own.
 *
 * Runs after PB's 3D carousel: pattern.yml declares its library, so its
 * behavior is attached first in the same pass. That first pass reports the
 * first slide before this script listens, so the words are also written once
 * from the ring's `pb-is-active` card.
 *
 * @license SPDX-License-Identifier: GPL-2.0-or-later
 */

((Drupal) => {
  const { attachWidgets } = Drupal.paragraphsBundles;

  /**
   * Writes the page words on PB's counter.
   *
   * @param {HTMLElement} number
   *   PB's slide counter.
   * @param {number} index
   *   The slide shown, from 0.
   * @param {number} total
   *   The number of slides.
   */
  const write = (number, index, total) => {
    number.setAttribute(
      'data-pb-pattern-page',
      Drupal.t('Page @current of @total', {
        '@current': index + 1,
        '@total': total,
      }),
    );
  };

  /**
   * Wires one Folio.
   *
   * @param {HTMLElement} root
   *   The pattern root.
   * @param {AbortSignal} signal
   *   Stops listening when aborted.
   */
  const setup = (root, signal) => {
    const ring = root.querySelector('.pb-3d-carousel__ring');
    const number = root.querySelector(
      '.pb-3d-carousel__options-inner > .pb-slideshow__number',
    );
    if (!ring || !number) {
      return;
    }

    const cells = Array.from(
      ring.querySelectorAll(':scope > .pb-3d-carousel__slide'),
    );
    if (!cells.length) {
      return;
    }

    ring.addEventListener(
      'pb:slidechange',
      (event) => {
        // A carousel nested in a slide reports on its own ring.
        if (event.target === ring) {
          write(number, event.detail.index, event.detail.total);
        }
      },
      { signal },
    );

    signal.addEventListener(
      'abort',
      () => number.removeAttribute('data-pb-pattern-page'),
      { once: true },
    );

    write(
      number,
      Math.max(
        0,
        cells.findIndex((cell) => cell.classList.contains('pb-is-active')),
      ),
      cells.length,
    );
  };

  Drupal.behaviors.pbPattern3dCarouselFolio = attachWidgets({
    onceId: 'pb-pattern-3d-carousel-folio',
    selector: '.pb-pattern--3d-carousel-folio',
    setup,
  });
})(Drupal);
