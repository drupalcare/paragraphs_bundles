/**
 * @file
 * Pattern Lantern: slides the counter knob along its track.
 *
 * PB's 3D carousel fires pb:slidechange {index, total} on the ring each time
 * the slide shown changes (js/pb-autoplay.js), for timer ticks and visitor
 * moves alike. The script writes the position of the front card as a fraction
 * from 0 to 1 into --pb-pattern-pos on the controls; CSS turns that into the
 * knob's place on the track. The knob's number and its accessible name stay
 * PB's own.
 *
 * Runs after PB's 3D carousel: pattern.yml declares its library, so its
 * behavior is attached first in the same pass. That first pass reports the
 * first slide before this script listens, so the knob is also placed once
 * from the ring's `pb-is-active` card.
 *
 * @license SPDX-License-Identifier: GPL-2.0-or-later
 */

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
        // A carousel nested in a slide reports on its own ring.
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
