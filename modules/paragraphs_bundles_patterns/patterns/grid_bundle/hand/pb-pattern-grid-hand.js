/**
 * @file
 * Pattern Hand: click-only turning, and the deal-in class.
 *
 * @param {Object} Drupal
 *   The Drupal global object.
 */

((Drupal) => {
  const { attachWidgets } = Drupal.paragraphsBundles;

  /**
   * Holds PB's pointer and focus sources back from a card's flip state.
   *
   * @param {HTMLElement} root
   *   The Pattern's root.
   * @param {AbortSignal} signal
   *   Removes the listeners when aborted.
   */
  function holdClickOnly(root, signal) {
    const stopForScene = (event) => {
      if (
        event.target instanceof Element &&
        event.target.matches('.pb-3d-flip-box__scene')
      ) {
        event.stopPropagation();
      }
    };
    const stopForFaces = (event) => {
      if (
        event.target instanceof Element &&
        event.target.closest('.pb-3d-flip-box__inner')
      ) {
        event.stopPropagation();
      }
    };
    const options = { capture: true, signal };
    root.addEventListener('pointerenter', stopForScene, options);
    root.addEventListener('pointerleave', stopForScene, options);
    root.addEventListener('focusin', stopForFaces, options);
    root.addEventListener('focusout', stopForFaces, options);
  }

  Drupal.behaviors.pbPatternGridHand = attachWidgets({
    onceId: 'pb-pattern-grid-hand',
    selector: '.pb-pattern--grid-hand',
    setup(root, signal) {
      holdClickOnly(root, signal);
      root.classList.add('pb-pattern-is-in');
      signal.addEventListener(
        'abort',
        () => root.classList.remove('pb-pattern-is-in'),
        { once: true },
      );
    },
  });
})(Drupal);
