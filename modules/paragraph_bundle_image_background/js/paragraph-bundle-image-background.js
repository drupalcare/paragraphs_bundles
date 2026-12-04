/**
 * @file
 * Paragraph Bundle Image Background.
 *
 * Swaps large/small background images at a configured viewport breakpoint.
 * Built on the Paragraphs Bundles shared base: attachWidgets() owns the
 * lifecycle and cssUrl() writes the url() value. The image changes only when
 * the viewport crosses the breakpoint (a MediaQueryList change event,
 * https://developer.mozilla.org/en-US/docs/Web/API/MediaQueryList/change_event),
 * not on every resize.
 *
 * Filename:     paragraph-bundle-image-background.js
 * Website:      https://www.flashwebcenter.com
 * Developer:    Alaa Haddad https://www.alaahaddad.com.
 */
// phpcs:disable Drupal.NamingConventions.UpperCaseConstant
// phpcs:disable Generic.PHP.UpperCaseConstant
// phpcs:disable Squiz.WhiteSpace.OperatorSpacing

((Drupal) => {
  const { attachWidgets, cssUrl } = Drupal.paragraphsBundles;

  const PARAGRAPHS_BUNDLES = 'paragraphs-bundles';
  const PB_IMAGE_BACKGROUND = 'pb-image-background';

  const PARAGRAPHS_BUNDLES_PB_IMAGE_BACKGROUND = `.${PARAGRAPHS_BUNDLES}.${PB_IMAGE_BACKGROUND}`;

  const ONCE_PB_PARAGRAPH_BUNDLE_IMAGE_BACKGROUND =
    'pb-paragraph-bundle-image-background';

  /**
   * @type {Drupal~behavior}
   */
  Drupal.behaviors.paragraphBundleImageBackground = attachWidgets({
    onceId: ONCE_PB_PARAGRAPH_BUNDLE_IMAGE_BACKGROUND,
    selector: PARAGRAPHS_BUNDLES_PB_IMAGE_BACKGROUND,
    setup(paragraph, signal) {
      const breakpoint = parseInt(paragraph.dataset.breakpoint || '0', 10);
      const imageBig = paragraph.dataset.imageBig;
      const imageSmall = paragraph.dataset.imageSmall || imageBig;

      signal.addEventListener(
        'abort',
        () => {
          paragraph.style.backgroundImage = '';
        },
        { once: true },
      );

      if (!imageBig) {
        paragraph.style.backgroundImage = '';
        return;
      }

      // No breakpoint (0, or not a number): the large image at every width.
      if (!(breakpoint > 0)) {
        paragraph.style.backgroundImage = cssUrl(imageBig);
        return;
      }

      // max-width is inclusive, as the old innerWidth <= breakpoint test was.
      const small = window.matchMedia(`(max-width: ${breakpoint}px)`);
      const apply = () => {
        paragraph.style.backgroundImage = cssUrl(
          small.matches ? imageSmall : imageBig,
        );
      };
      apply();
      small.addEventListener('change', apply, { signal });
    },
  });
})(Drupal);
