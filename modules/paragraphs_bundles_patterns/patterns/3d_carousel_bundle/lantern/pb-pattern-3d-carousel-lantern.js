/**
 * @file
 * Pattern Lantern: slides the counter knob along its track.
 *
 * @license SPDX-License-Identifier: GPL-2.0-or-later
 */

// cspell:ignore slidechange
((Drupal) => {
  const { attachWidgets } = Drupal.paragraphsBundles;

  /**
   * Places the knob.
   *
   * @param {HTMLElement} controls
   *   PB's controls row, which carries the custom property.
   * @param {number} index
   *   The slide shown, from 0.
   * @param {number} total
   *   The number of slides.
   */
  const place = (controls, index, total) => {
    const position = total > 1 ? index / (total - 1) : 0;
    controls.style.setProperty('--pb-pattern-pos', String(position));
  };

  /**
   * Wires one Lantern.
   *
   * @param {HTMLElement} root
   *   The pattern root.
   * @param {AbortSignal} signal
   *   Stops listening when aborted.
   */
  const setup = (root, signal) => {
    const ring = root.querySelector('.pb-3d-carousel__ring');
    const controls = root.querySelector('.pb-3d-carousel__options-inner');
    if (!ring || !controls) {
      return;
    }

    ring.addEventListener(
      'pb:slidechange',
      (event) => {
        if (event.target === ring) {
          place(controls, event.detail.index, event.detail.total);
        }
      },
      { signal },
    );

    signal.addEventListener(
      'abort',
      () => controls.style.removeProperty('--pb-pattern-pos'),
      { once: true },
    );

    const cells = Array.from(
      ring.querySelectorAll(':scope > .pb-3d-carousel__slide'),
    );
    place(
      controls,
      Math.max(
        0,
        cells.findIndex((cell) => cell.classList.contains('pb-is-active')),
      ),
      cells.length,
    );
  };

  Drupal.behaviors.pbPattern3dCarouselLantern = attachWidgets({
    onceId: 'pb-pattern-3d-carousel-lantern',
    selector: '.pb-pattern--3d-carousel-lantern',
    setup,
  });
})(Drupal);
