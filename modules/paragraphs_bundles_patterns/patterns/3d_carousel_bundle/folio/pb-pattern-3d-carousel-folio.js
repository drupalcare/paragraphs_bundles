/**
 * @file
 * Pattern Folio: the "Page 2 of 6" words under the ring.
 *
 * @license SPDX-License-Identifier: GPL-2.0-or-later
 */

// cspell:ignore slidechange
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
