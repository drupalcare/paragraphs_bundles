/**
 * @file
 * Pattern Stage for the Accordion: autoplay, Pause, one open step.
 *
 * @param {Object} Drupal
 *   The Drupal global object.
 */

((Drupal) => {
  const { attachWidgets, motion } = Drupal.paragraphsBundles;
  const BUTTON =
    ':scope > .pb-accordion__item > .pb-accordion__heading > .pb-accordion__button';
  const PLAYING = 'pb-pattern-stage--playing';
  const HELD = 'pb-pattern-stage--held';
  const ANIMATION = 'pb-pattern-accordion-stage-fill';

  /**
   * Builds one Stage instance.
   *
   * @param {HTMLElement} root
   *   The paragraph carrying the Pattern class.
   * @param {AbortSignal} signal
   *   Stops listening when aborted.
   */
  const setup = (root, signal) => {
    const sections = root.querySelector('.pb-accordion__sections');
    if (!sections) {
      return;
    }
    const buttons = Array.from(sections.querySelectorAll(BUTTON));
    const total = buttons.length;
    if (total < 2) {
      return;
    }
    const isOpen = (button) => button.getAttribute('aria-expanded') === 'true';
    const current = () => buttons.findIndex(isOpen);

    buttons.forEach((button) => button.removeAttribute('data-fragment'));

    sections.addEventListener(
      'click',
      (event) => {
        const button = event.target.closest('.pb-accordion__button');
        if (!button || !buttons.includes(button) || !isOpen(button)) {
          return;
        }
        buttons.forEach((other) => {
          if (other !== button && isOpen(other)) {
            other.click();
          }
        });
      },
      { signal },
    );

    const open = (index) => {
      const target = buttons[((index % total) + total) % total];
      if (!isOpen(target)) {
        target.click();
      }
    };

    const controls = document.createElement('div');
    controls.className = 'pb-pattern-stage-controls';
    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'pb-ui-btn pb-pattern-stage-play control-btn';
    const label = document.createElement('span');
    play.appendChild(label);
    const count = document.createElement('p');
    count.className = 'pb-pattern-stage-count';
    const now = document.createElement('span');
    now.className = 'pb-pattern-stage-count-now';
    count.append(now, ` / ${total}`);
    controls.append(play, count);
    (root.querySelector('.pb-content__full') || sections).appendChild(controls);

    const setPlaying = (playing) => {
      root.classList.toggle(PLAYING, playing);
      play.classList.toggle('is-stopped', !playing);
      label.textContent = playing ? Drupal.t('Pause') : Drupal.t('Play');
    };
    const playing = () => root.classList.contains(PLAYING);

    const hold = (value) => root.classList.toggle(HELD, value);
    root.addEventListener('pointerenter', () => hold(true), { signal });
    root.addEventListener('pointerleave', () => hold(false), { signal });
    root.addEventListener('focusin', () => hold(true), { signal });
    root.addEventListener(
      'focusout',
      (event) => {
        if (!root.contains(event.relatedTarget)) {
          hold(false);
        }
      },
      { signal },
    );
    document.addEventListener('visibilitychange', () => hold(document.hidden), {
      signal,
    });

    sections.addEventListener(
      'animationend',
      (event) => {
        if (
          event.animationName === ANIMATION &&
          playing() &&
          !root.classList.contains(HELD)
        ) {
          open(current() + 1);
        }
      },
      { signal },
    );

    sections.addEventListener(
      'click',
      (event) => {
        if (event.isTrusted && event.target.closest('.pb-accordion__button')) {
          setPlaying(false);
        }
      },
      { signal },
    );
    play.addEventListener(
      'click',
      () => {
        setPlaying(!playing());
        if (playing() && current() < 0) {
          open(0);
        }
      },
      { signal },
    );

    const render = () => {
      now.textContent = String(current() + 1);
    };
    render();
    const stateObserver = new MutationObserver(render);
    buttons.forEach((button) =>
      stateObserver.observe(button, {
        attributes: true,
        attributeFilter: ['aria-expanded'],
      }),
    );

    setPlaying(!motion.reducedMotion());
    motion.onReducedMotionChange(signal, (reduced) => {
      if (reduced) {
        setPlaying(false);
      }
    });

    if (current() < 0) {
      open(0);
    }

    signal.addEventListener(
      'abort',
      () => {
        stateObserver.disconnect();
        controls.remove();
        root.classList.remove(PLAYING, HELD);
      },
      { once: true },
    );
  };

  Drupal.behaviors.pbPatternAccordionStage = attachWidgets({
    onceId: 'pb-pattern-accordion-stage',
    selector: '.pb-pattern--accordion-stage',
    setup,
  });
})(Drupal);
