/**
 * @param Drupal
 * @file
 * Pattern Spotlight for the Accordion: the bottom bar and one open panel.
 *
 * Opening and closing always go through PB's button, so PB keeps its ARIA and
 * its collapse; the collapse (paragraphs_bundles/collapse) also keeps a closed
 * pane inert. The photos stay painted by pb-pattern-accordion-spotlight.css,
 * which places them from the item, not the pane.
 *
 * Runs after PB's accordion: pattern.yml declares the accordion library, so
 * its behavior is attached first in the same pass.
 */

((Drupal) => {
  const { attachWidgets } = Drupal.paragraphsBundles;
  const BUTTON =
    ':scope > .pb-accordion__item > .pb-accordion__heading > .pb-accordion__button';

  /**
   * Builds one Spotlight instance.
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
    const pad = (n) =>
      String(n).padStart(
        String(total).length < 2 ? 2 : String(total).length,
        '0',
      );

    // A panel that opens must not rewrite the address.
    buttons.forEach((button) => button.removeAttribute('data-fragment'));

    // One open at a time: PB has no setting for it, so close the others.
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

    const nav = document.createElement('div');
    nav.className = 'pb-pattern-spotlight-nav';
    const count = document.createElement('p');
    count.className = 'pb-pattern-spotlight-count';
    const now = document.createElement('span');
    now.className = 'pb-pattern-spotlight-count-now';
    count.append(now, ` / ${pad(total)}`);

    const bars = document.createElement('div');
    bars.className = 'pb-pattern-spotlight-bars';
    bars.setAttribute('role', 'group');
    bars.setAttribute('aria-label', Drupal.t('Panels'));
    const barButtons = buttons.map((button, index) => {
      const title =
        button.querySelector('.pb-ui-btn__title')?.textContent.trim() ||
        String(index + 1);
      const bar = document.createElement('button');
      bar.type = 'button';
      bar.className = 'pb-ui-btn pb-pattern-spotlight-bar control-btn';
      bar.setAttribute(
        'aria-label',
        Drupal.t('Show !title', { '!title': title }),
      );
      bar.addEventListener('click', () => open(index), { signal });
      bars.appendChild(bar);
      return bar;
    });

    const arrows = document.createElement('div');
    arrows.className = 'pb-pattern-spotlight-arrows';
    const makeArrow = (extra, label, delta) => {
      const arrow = document.createElement('button');
      arrow.type = 'button';
      arrow.className = `pb-ui-btn pb-pattern-spotlight-btn ${extra} control-btn`;
      arrow.setAttribute('aria-label', label);
      arrow.addEventListener(
        'click',
        () => {
          const c = current();
          open(c < 0 ? 0 : c + delta);
        },
        { signal },
      );
      return arrow;
    };
    arrows.append(
      makeArrow('pb-pattern-spotlight-prev', Drupal.t('Previous'), -1),
      makeArrow('pb-pattern-spotlight-next', Drupal.t('Next'), 1),
    );
    nav.append(count, bars, arrows);
    (root.querySelector('.pb-content__full') || sections).appendChild(nav);

    const render = () => {
      const c = current();
      now.textContent = pad(c + 1);
      barButtons.forEach((bar, i) => {
        bar.setAttribute('aria-current', String(i === c));
      });
    };
    render();
    const stateObserver = new MutationObserver(render);
    buttons.forEach((button) =>
      stateObserver.observe(button, {
        attributes: true,
        attributeFilter: ['aria-expanded'],
      }),
    );

    // Open the first panel without PB's page-load scroll.
    if (current() < 0) {
      open(0);
    }

    signal.addEventListener(
      'abort',
      () => {
        stateObserver.disconnect();
        nav.remove();
      },
      { once: true },
    );
  };

  Drupal.behaviors.pbPatternAccordionSpotlight = attachWidgets({
    onceId: 'pb-pattern-accordion-spotlight',
    selector: '.pb-pattern--accordion-spotlight',
    setup,
  });
})(Drupal);
