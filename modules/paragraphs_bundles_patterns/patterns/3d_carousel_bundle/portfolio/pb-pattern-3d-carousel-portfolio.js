/**
 * @file
 * Pattern Portfolio: writes the total for the vertical counter.
 *
 * The counter's current number and its accessible name stay PB's own; the
 * script only writes the slide total into data-pb-pattern-total once, which
 * CSS prints under a short rule, as Orbit dock does. It listens to nothing.
 *
 * @license SPDX-License-Identifier: GPL-2.0-or-later
 */

((Drupal) => {
  const { attachWidgets } = Drupal.paragraphsBundles;

  /**
   * Wires one Portfolio.
   *
   * @param {HTMLElement} root
   *   The pattern root.
   * @param {AbortSignal} signal
   *   Removes the total when aborted.
   */
  const setup = (root, signal) => {
    const ring = root.querySelector('.pb-3d-carousel__ring');
    const number = root.querySelector('.pb-slideshow__number');
    if (!ring || !number) {
      return;
    }
    const slides = ring.querySelectorAll(':scope > .pb-3d-carousel__slide');
    number.setAttribute('data-pb-pattern-total', String(slides.length));
    signal.addEventListener(
      'abort',
      () => number.removeAttribute('data-pb-pattern-total'),
      { once: true },
    );
  };

  Drupal.behaviors.pbPattern3dCarouselPortfolio = attachWidgets({
    onceId: 'pb-pattern-3d-carousel-portfolio',
    selector: '.pb-pattern--3d-carousel-portfolio',
    setup,
  });
})(Drupal);
