/**
 * @file
 * Keyboard operation and face-down isolation for the 3D flip box.
 *
 * The CSS flips the box on `:hover` and on `:focus-within` of the faces. Both
 * are visual only: `backface-visibility` does not touch the accessibility
 * tree, so without this script both faces are exposed to assistive technology
 * at once and any link on the face that is turned away stays in the tab order
 * while invisible.
 *
 * Three things happen here:
 *   - the toggle button is revealed (it is rendered `hidden`, so a page
 *     without this script never shows a control that cannot work);
 *   - `inert` + `aria-hidden` follow whichever face is actually presented,
 *     and so do the icon's rotation and the button's spoken label;
 *   - the button flips the box for keyboard and touch users, which `:hover`
 *     alone never did.
 *
 * The presented face has three independent sources — the button, the pointer
 * and focus — tracked separately so they cannot overwrite each other. The
 * button's state is sticky: hovering away does not undo an explicit flip.
 *
 * Focus never turns away the face that holds it. Focus on the back face keeps
 * the back up (so a pointer leaving cannot make the focused link inert), and
 * focus on the front face keeps the front up against a hover. When the button
 * turns away the face that still holds focus (a press that does not move focus
 * to the button first), focus moves to the button before that face becomes
 * inert, so it never drops to the page.
 *
 * Built on the Paragraphs Bundles shared base: attachWidgets() owns the
 * once() id and the per-box lifecycle, and focus.moveFocusOutOfClosingRegion()
 * owns the focus hand-off.
 */
// The Drupal standard sniffs JavaScript with PHP rules; `false` is not a PHP
// constant here. Same exemption as the other bundle behaviours.
// phpcs:disable Drupal.NamingConventions.UpperCaseConstant
// phpcs:disable Generic.PHP.UpperCaseConstant
((Drupal) => {
  const { attachWidgets, focus } = Drupal.paragraphsBundles;

  /**
   * Applies the presented-face state to one flip box.
   *
   * @param {object} box
   *   Box state: scene, faces wrapper, front, back, toggle and the three
   *   flip sources.
   */
  function sync(box) {
    const showBack =
      box.focusedFace === 'back' ||
      box.pressed ||
      (box.hovered && box.focusedFace !== 'front');
    const up = showBack ? box.back : box.front;
    const down = showBack ? box.front : box.back;

    // Order matters: release the face coming up, hand focus to the button if
    // it is still inside the face going down, then isolate that face. Focus
    // is never inside an inert subtree. The hand-off fires focusout, which
    // re-enters sync() with the same result: only a press can put the focused
    // face down, and the press still decides the face.
    up.removeAttribute('inert');
    up.removeAttribute('aria-hidden');
    focus.moveFocusOutOfClosingRegion(down, box.toggle);
    down.setAttribute('inert', '');
    down.setAttribute('aria-hidden', 'true');

    box.scene.classList.toggle('pb-is-flipped', box.pressed);

    // `pb-is-flipped` tracks the BUTTON only, because it is what the sticky CSS
    // transform keys off. The icon needs the presented face instead: hovering
    // shows the back while leaving `pressed` false, and the control was still
    // drawing the front-facing icon over a back-facing card.
    box.scene.classList.toggle('pb-is-showing-back', showBack);

    // The label changes with the face, so the button carries no
    // aria-expanded (an older cached page may still print one).
    box.toggle.removeAttribute('aria-expanded');

    // Swap the spoken label with the state. Open/closed does not describe a
    // card with two equal sides -- "Show the front of X" / "Show the back of X"
    // names what pressing will DO. Both strings are translated in the template
    // and carried on the element.
    if (box.label) {
      const next = showBack
        ? box.label.dataset.pbLabelBack
        : box.label.dataset.pbLabelFront;
      if (next && box.label.textContent !== next) {
        box.label.textContent = next;
      }
    }
  }

  /**
   * Puts one flip box back as the server rendered it, so a re-attach starts
   * clean.
   *
   * @param {object} box
   *   Box state, as passed to sync().
   */
  function restore(box) {
    [box.front, box.back].forEach((face) => {
      face.removeAttribute('inert');
      face.removeAttribute('aria-hidden');
    });
    box.scene.classList.remove('pb-is-flipped', 'pb-is-showing-back');
    box.toggle.hidden = true;
    if (box.label && box.label.dataset.pbLabelFront) {
      box.label.textContent = box.label.dataset.pbLabelFront;
    }
  }

  /**
   * Wires one flip box.
   *
   * @param {HTMLElement} scene
   *   The `.pb-3d-flip-box__scene` element.
   * @param {AbortSignal} signal
   *   Aborted when the box is detached; removes every listener added here.
   */
  function initFlipBox(scene, signal) {
    const faces = scene.querySelector('.pb-3d-flip-box__inner');
    const front = scene.querySelector('.pb-3d-flip-box__front');
    const back = scene.querySelector('.pb-3d-flip-box__back');
    const toggle = scene.querySelector('.pb-3d-flip-box__toggle');
    // Optional: an older rendered page may still carry a static label.
    const label = toggle ? toggle.querySelector('[data-pb-label-front]') : null;

    if (!faces || !front || !back || !toggle) {
      return;
    }

    const box = {
      scene,
      faces,
      front,
      back,
      toggle,
      label,
      pressed: false,
      hovered: false,
      // 'front', 'back' or null: which face holds keyboard focus.
      focusedFace: null,
    };

    toggle.hidden = false;

    toggle.addEventListener(
      'click',
      () => {
        box.pressed = !box.pressed;
        sync(box);
      },
      { signal },
    );

    // The pointer sources mirror the CSS `:hover` rule. Without them a mouse
    // user hovering the box would see the back face and be unable to click
    // anything on it, which is worse than the defect being fixed.
    scene.addEventListener(
      'pointerenter',
      () => {
        box.hovered = true;
        sync(box);
      },
      { signal },
    );
    scene.addEventListener(
      'pointerleave',
      () => {
        box.hovered = false;
        sync(box);
      },
      { signal },
    );

    // Focus is tracked on the faces wrapper, not the scene: the toggle lives
    // in the scene, and treating focus on it as "show the back" would make
    // the button fight its own state. The face that holds focus is recorded,
    // so sync() never makes it inert.
    faces.addEventListener(
      'focusin',
      (event) => {
        if (back.contains(event.target)) {
          box.focusedFace = 'back';
        } else if (front.contains(event.target)) {
          box.focusedFace = 'front';
        }
        sync(box);
      },
      { signal },
    );
    faces.addEventListener(
      'focusout',
      (event) => {
        if (faces.contains(event.relatedTarget)) {
          return;
        }
        box.focusedFace = null;
        sync(box);
      },
      { signal },
    );

    signal.addEventListener('abort', () => restore(box), { once: true });

    sync(box);
  }

  Drupal.behaviors.pb3dFlipBox = attachWidgets({
    onceId: 'pb3dFlipBox',
    selector: '.pb-3d-flip-box__scene',
    setup: initFlipBox,
  });
})(Drupal);
