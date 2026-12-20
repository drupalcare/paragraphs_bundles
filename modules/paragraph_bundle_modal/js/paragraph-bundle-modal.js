/**
 * @file
 * Paragraph Bundle Modal.
 *
 * Opens and closes the modal with WCAG dialog semantics (aria-modal,
 * Drupal.announce). Built on the Paragraphs Bundles shared base:
 * attachWidgets() owns the lifecycle, focus keeps Tab inside the open dialog,
 * closes it on Escape, returns focus to the opener and makes the rest of the
 * page inert. Only one PB modal is open at a time.
 *
 * Filename:     paragraph-bundle-modal.js
 * Website:      https://www.flashwebcenter.com
 * Developer:    Alaa Haddad https://www.alaahaddad.com
 *
 * @param {Object} Drupal
 *   The Drupal global object.
 */

((Drupal) => {
  const { attachWidgets, focus } = Drupal.paragraphsBundles;

  const PARAGRAPHS_BUNDLES = 'paragraphs-bundles';
  const PB_MODAL = 'pb-modal';
  const PB_MODAL__DIALOG = 'pb-modal__dialog';
  const PB_MODAL__BUTTON = 'pb-modal__button';
  const PB_MODAL__CONTENT = 'pb-modal__content';
  const PB_MODAL__HEADER = 'pb-modal__header';
  const PB_MODAL__INNER = 'pb-modal__inner';
  const PB_UI_BTN = 'pb-ui-btn';
  const PB_IS_OPEN = 'pb-is-open';
  const PB_U_MODAL_OPEN = 'pb-u-modal-open';

  /** `.paragraphs-bundles.pb-modal` */
  const PARAGRAPHS_BUNDLES_PB_MODAL = `.${PARAGRAPHS_BUNDLES}.${PB_MODAL}`;

  /** `.paragraphs-bundles.pb-modal > .pb-modal__dialog` */
  const PARAGRAPHS_BUNDLES_PB_MODAL_PB_MODAL__DIALOG = `${PARAGRAPHS_BUNDLES_PB_MODAL} > .${PB_MODAL__DIALOG}`;

  /** The open button owned by one modal root. */
  const PB_MODAL_OWNED_OPEN_BUTTON = `:scope > .${PB_MODAL__BUTTON} > .${PB_UI_BTN}`;

  /** The content wrapper owned by one dialog. */
  const PB_MODAL__DIALOG_OWNED_CONTENT = `:scope > .${PB_MODAL__CONTENT}`;

  /** The close button owned by one dialog. */
  const PB_MODAL__DIALOG_OWNED_CLOSE = `:scope > .${PB_MODAL__CONTENT} > .${PB_MODAL__INNER} > .${PB_MODAL__HEADER} > .${PB_UI_BTN}`;

  /**
   * The modal that is open now; opening another one closes it first.
   *
   * @type {{ root: HTMLElement, hide: () => void }|null}
   */
  let openModalInstance = null;

  /**
   * @param {HTMLElement} dialog
   *   The dialog element whose accessible name is read.
   *
   * @return {string}
   *   The text of the aria-labelledby element, else the aria-label, else
   *   "Dialog".
   */
  const getDialogAccessibleName = (dialog) => {
    const labelledBy = dialog.getAttribute('aria-labelledby');
    if (labelledBy) {
      const label = document.getElementById(labelledBy);
      const labelText = label?.textContent?.trim();
      if (labelText) {
        return labelText;
      }
    }

    const ariaLabel = dialog.getAttribute('aria-label')?.trim();
    if (ariaLabel) {
      return ariaLabel;
    }

    return Drupal.t('Dialog');
  };

  /**
   * Sets up one modal dialog.
   *
   * @param {HTMLElement} dialog
   *   The `.pb-modal__dialog` element.
   * @param {AbortSignal} signal
   *   Aborted when the dialog is detached on unload.
   */
  const setup = (dialog, signal) => {
    const root = dialog.closest(PARAGRAPHS_BUNDLES_PB_MODAL);

    if (!(root instanceof HTMLElement)) {
      return;
    }

    const openButton = root.querySelector(PB_MODAL_OWNED_OPEN_BUTTON);
    const modalContent = dialog.querySelector(PB_MODAL__DIALOG_OWNED_CONTENT);
    const closeButton = dialog.querySelector(PB_MODAL__DIALOG_OWNED_CLOSE);

    if (!(openButton instanceof HTMLElement) || !modalContent) {
      return;
    }

    /**
     * Releases the focus trap and returns focus; NULL while closed.
     *
     * @type {Function|null}
     */
    let releaseFocus = null;
    /**
     * Restores the inert state outside the dialog; NULL while closed.
     *
     * @type {Function|null}
     */
    let restoreInert = null;

    const hideModal = () => {
      if (!releaseFocus) {
        return;
      }

      // The opener sits in an inert branch while the dialog is open, so the
      // page comes back first and focus returns to the opener after.
      restoreInert();
      restoreInert = null;

      dialog.classList.remove(PB_IS_OPEN);
      dialog.removeAttribute('aria-modal');
      dialog.setAttribute('aria-hidden', 'true');
      openButton.setAttribute('aria-expanded', 'false');

      releaseFocus();
      releaseFocus = null;

      Drupal.announce(Drupal.t('Dialog closed'), 'polite');

      if (openModalInstance?.root === root) {
        openModalInstance = null;
      }

      if (!openModalInstance) {
        document.documentElement.classList.remove(PB_U_MODAL_OPEN);
      }
    };

    const showModal = (event) => {
      event.stopPropagation();

      if (releaseFocus) {
        return;
      }

      if (openModalInstance && openModalInstance.root !== root) {
        openModalInstance.hide();
      }

      dialog.classList.add(PB_IS_OPEN);
      dialog.setAttribute('aria-modal', 'true');
      dialog.removeAttribute('aria-hidden');
      openButton.setAttribute('aria-expanded', 'true');
      document.documentElement.classList.add(PB_U_MODAL_OPEN);

      restoreInert = focus.inertOutside(dialog);

      // The dialog is shown before the trap starts, so the trap's first
      // tabbable element (or the dialog itself) can take focus.
      releaseFocus = focus.trapFocus(dialog, signal, {
        returnFocus: openButton,
        onEscape: hideModal,
      });

      Drupal.announce(
        Drupal.t('@title opened', {
          '@title': getDialogAccessibleName(dialog),
        }),
        'polite',
      );

      openModalInstance = { root, hide: hideModal };
    };

    openButton.addEventListener('click', showModal, { signal });
    closeButton?.addEventListener('click', hideModal, { signal });

    // The open dialog covers the viewport; a click on the dialog itself and
    // not on its content is a click on the backdrop.
    dialog.addEventListener(
      'click',
      (event) => {
        if (event.target === dialog) {
          hideModal();
        }
      },
      { signal },
    );

    // Registered before any trap exists, so on unload this runs before the
    // trap's own abort handler and focus still goes back to the opener.
    signal.addEventListener('abort', hideModal, { once: true });
  };

  /**
   * Drupal behavior for the modal bundle.
   *
   * @type {Drupal~behavior}
   */
  Drupal.behaviors.paragraphBundleModal = attachWidgets({
    onceId: 'pb-paragraph-bundle-modal-dialog',
    selector: PARAGRAPHS_BUNDLES_PB_MODAL_PB_MODAL__DIALOG,
    setup,
  });
})(Drupal);
