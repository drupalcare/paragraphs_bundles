/**
 * @file
 * Pattern Plans: a segmented switch turns every card in a wave, click-only.
 *
 * The cards turn through PB's own toggle buttons, so PB keeps inert and
 * aria-hidden on the face-down side. PB's hover and focus sources are stopped
 * on their way to PB's listeners; the CSS removes the matching flips. Without
 * this script the cards turn as PB's default and no switch is added.
 */

((Drupal) => {
  const { attachWidgets, motion } = Drupal.paragraphsBundles;

  /**
   * The delay between two cards of the wave, in milliseconds.
   */
  const WAVE_STEP_MS = 90;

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

  /**
   * Builds the switch and turns every card when it changes.
   *
   * @param {HTMLElement} root
   *   The Pattern's root.
   * @param {HTMLElement} grid
   *   The `.pb-grid__wrapper` element.
   * @param {AbortSignal} signal
   *   Removes the switch, its listeners and pending turns when aborted.
   */
  function addSwitch(root, grid, signal) {
    const group = document.createElement('div');
    group.className = 'pb-pattern-plans__switch';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', Drupal.t('Show on every card'));
    const buttons = [Drupal.t('Overview'), Drupal.t('What is included')].map(
      (text, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'control-btn';
        button.textContent = text;
        button.setAttribute('aria-pressed', index === 0 ? 'true' : 'false');
        group.append(button);
        return button;
      },
    );
    let timers = [];
    const clearTimers = () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers = [];
    };
    buttons.forEach((button, side) => {
      button.addEventListener(
        'click',
        () => {
          buttons.forEach((item, i) => {
            item.setAttribute('aria-pressed', i === side ? 'true' : 'false');
          });
          clearTimers();
          // Read at click time, so a preference changed since load applies.
          const step = motion.reducedMotion() ? 0 : WAVE_STEP_MS;
          root
            .querySelectorAll('.pb-3d-flip-box__scene')
            .forEach((scene, i) => {
              timers.push(
                window.setTimeout(() => {
                  if (
                    scene.classList.contains('pb-is-flipped') !==
                    (side === 1)
                  ) {
                    scene.querySelector('.pb-3d-flip-box__toggle')?.click();
                  }
                }, i * step),
              );
            });
        },
        { signal },
      );
    });
    grid.before(group);
    signal.addEventListener(
      'abort',
      () => {
        clearTimers();
        group.remove();
      },
      { once: true },
    );
  }

  Drupal.behaviors.pbPatternGridPlans = attachWidgets({
    onceId: 'pb-pattern-grid-plans',
    selector: '.pb-pattern--grid-plans',
    setup(root, signal) {
      holdClickOnly(root, signal);
      const grid = root.querySelector('.pb-grid__wrapper');
      if (grid) {
        addSwitch(root, grid, signal);
      }
    },
  });
})(Drupal);
