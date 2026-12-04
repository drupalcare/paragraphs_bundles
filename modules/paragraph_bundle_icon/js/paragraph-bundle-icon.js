/**
 * @file
 * Paragraph Bundle Icon.
 *
 * Reveals GMS icon wrappers once the page's fonts have loaded, or have failed
 * to load. Built on the Paragraphs Bundles shared base: attachWidgets() owns
 * the lifecycle.
 *
 * document.fonts is Baseline Widely available, across browsers since January
 * 2020 (https://developer.mozilla.org/en-US/docs/Web/API/Document/fonts), so
 * the script waits on document.fonts.ready alone; the 500 ms timer kept for
 * browsers without it is gone.
 *
 * Filename:     paragraph-bundle-icon.js
 * Website:      https://www.flashwebcenter.com
 * Developer:    Alaa Haddad https://www.alaahaddad.com.
 */
// phpcs:disable Drupal.NamingConventions.UpperCaseConstant
// phpcs:disable Generic.PHP.UpperCaseConstant
// phpcs:disable Squiz.WhiteSpace.OperatorSpacing

((Drupal) => {
  const { attachWidgets } = Drupal.paragraphsBundles;

  const PARAGRAPHS_BUNDLES = 'paragraphs-bundles';
  const PB_ICON = 'pb-icon';
  const PARAGRAPHS_BUNDLES_PB_ICON = `.${PARAGRAPHS_BUNDLES}.${PB_ICON}`;
  const ONCE_PB_PARAGRAPH_BUNDLE_ICON = 'pb-paragraph-bundle-icon';
  const MATERIAL_ICONS_HIDDEN = 'material-icons-hidden';
  const ICON_WRAPPER = 'icon-wrapper';

  /**
   * Shows the icon wrappers that belong to this paragraph, not nested ones.
   *
   * @param {HTMLElement} paragraph
   *   The icon paragraph.
   */
  const fadeInIcons = (paragraph) => {
    paragraph
      .querySelectorAll(`.${ICON_WRAPPER}.${MATERIAL_ICONS_HIDDEN}`)
      .forEach((iconWrapper) => {
        if (iconWrapper.closest(PARAGRAPHS_BUNDLES_PB_ICON) !== paragraph) {
          return;
        }
        iconWrapper.classList.remove(MATERIAL_ICONS_HIDDEN);
      });
  };

  /**
   * @type {Drupal~behavior}
   */
  Drupal.behaviors.paragraphBundleIcon = attachWidgets({
    onceId: ONCE_PB_PARAGRAPH_BUNDLE_ICON,
    selector: PARAGRAPHS_BUNDLES_PB_ICON,
    setup(paragraph, signal) {
      const reveal = () => {
        if (!signal.aborted) {
          fadeInIcons(paragraph);
        }
      };
      // A font that fails to load must not leave the icons hidden.
      document.fonts.ready.then(reveal, reveal);
    },
  });
})(Drupal);
