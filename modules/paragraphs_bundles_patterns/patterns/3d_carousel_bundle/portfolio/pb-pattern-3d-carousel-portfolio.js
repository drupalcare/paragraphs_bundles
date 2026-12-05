/**
 * @file
 * Pattern Portfolio: the counter's total and the front card's draw scale.
 *
 * @license SPDX-License-Identifier: GPL-2.0-or-later
 */

// cspell:ignore slidechange
((Drupal) => {
  const { attachWidgets } = Drupal.paragraphsBundles;

  /**
   * Hands the front card's draw scale to the stylesheet.
   *
   * @param {HTMLElement} root
   *   The pattern root.
   * @param {NodeListOf<HTMLElement>} slides
   *   The ring's slides.
   */
  const readScale = (root, slides) => {
    const scales = Array.from(slides, (slide) => {
      const match = /scale\(([\d.]+)\)/.exec(slide.style.transform);
      return match ? Number.parseFloat(match[1]) : 0;
    });
    const front = Math.max(0, ...scales);
    if (front > 0 && front <= 1) {
      root.style.setProperty('--pb-pattern-portfolio-scale', String(front));
    }
  };

  /**
   * Wires one Portfolio.
   *
   * @param {HTMLElement} root
   *   The pattern root.
   * @param {AbortSignal} signal
   *   Removes the total and the scale when aborted.
   */
  const setup = (root, signal) => {
    const ring = root.querySelector('.pb-3d-carousel__ring');
    const number = root.querySelector('.pb-slideshow__number');
    if (!ring || !number) {
      return;
    }
    const slides = ring.querySelectorAll(':scope > .pb-3d-carousel__slide');
    number.setAttribute('data-pb-pattern-total', String(slides.length));
    ring.addEventListener(
      'pb:slidechange',
      (event) => {
        if (event.target === ring) {
          readScale(root, slides);
        }
      },
      { signal },
    );
    readScale(root, slides);
    signal.addEventListener(
      'abort',
      () => {
        number.removeAttribute('data-pb-pattern-total');
        root.style.removeProperty('--pb-pattern-portfolio-scale');
      },
      { once: true },
    );
  };

  Drupal.behaviors.pbPattern3dCarouselPortfolio = attachWidgets({
    onceId: 'pb-pattern-3d-carousel-portfolio',
    selector: '.pb-pattern--3d-carousel-portfolio',
    setup,
  });
})(Drupal);
