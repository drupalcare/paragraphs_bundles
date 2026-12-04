<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles\Kernel;

use Drupal\KernelTests\KernelTestBase;
use Drupal\paragraphs\Entity\Paragraph;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * A title with an ampersand and quotes is escaped once in four bundles (bug 19).
 *
 * The image grid section, 3D flip box, carousel and modal each print the raw
 * title into an attribute or a translated label. Asserting on the decoded DOM
 * catches both a double escape (the decoded value would read `&amp;`) and a
 * regression to the rendered title.
 */
#[Group('paragraphs_bundles')]
#[RunTestsInSeparateProcesses]
final class PbBundleTitleEscapingTest extends KernelTestBase {

  /**
   * {@inheritdoc}
   *
   * @var list<string>
   */
  protected static $modules = [
    'system',
    'user',
    'field',
    'text',
    'filter',
    'file',
    'image',
    'link',
    'options',
    'views',
    'media',
    'media_library',
    'node',
    'entity_reference_revisions',
    'paragraphs',
    'field_group',
    'paragraphs_bundles',
    // Declared dependency of paragraph_bundle_image_grid: it owns the image
    // field storages, without which the section's view display is skipped.
    'paragraph_bundle_image',
    'paragraph_bundle_image_grid',
    'paragraph_bundle_3d_flip_box',
    'paragraph_bundle_carousel',
    'paragraph_bundle_modal',
  ];

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    $this->installEntitySchema('user');
    $this->installEntitySchema('node');
    $this->installEntitySchema('paragraph');
    // Paragraph types ship a default icon, which is a file entity.
    $this->installEntitySchema('file');
    $this->installSchema('file', ['file_usage']);
    $this->installEntitySchema('media');
    $this->installConfig(['system', 'filter']);
    $this->container->get('config.installer')->installOptionalConfig();
  }

  /**
   * Cases: bundle, XPath to the printed value, and the expected decoded value.
   *
   * @return array<string, array{0: string, 1: string, 2: string}>
   *   The cases.
   */
  public static function bundleProvider(): array {
    $title = 'Fish & "Chips"';
    return [
      'image grid section' => [
        'image_grid_section_bundle',
        '//button[contains(concat(" ", normalize-space(@class), " "), " pb-grid__expand ")]/@aria-label',
        'Enlarge image: ' . $title,
      ],
      '3D flip box' => [
        '3d_flip_box_bundle',
        '//span[@data-pb-label-front]/@data-pb-label-front',
        'Show the back of ' . $title,
      ],
      'carousel' => [
        'carousel_bundle',
        '//div[@role="region"]/@aria-label',
        $title,
      ],
      'modal' => [
        'modal_bundle',
        '//div[@role="dialog"]/@aria-label',
        $title,
      ],
    ];
  }

  /**
   * The printed title decodes to the original once, and is never double-escaped.
   */
  #[DataProvider('bundleProvider')]
  public function testTitleIsEscapedOnce(string $bundle, string $xpath, string $expected): void {
    $paragraph = Paragraph::create(['type' => $bundle, 'pb_content_title' => 'Fish & "Chips"']);
    $paragraph->save();
    $build = $this->container->get('entity_type.manager')->getViewBuilder('paragraph')->view($paragraph);
    $html = (string) $this->container->get('renderer')->renderRoot($build);

    $this->assertStringNotContainsString('&amp;amp;', $html);

    $document = new \DOMDocument();
    $previous = libxml_use_internal_errors(TRUE);
    $document->loadHTML('<?xml encoding="utf-8" ?><body>' . $html . '</body>');
    libxml_clear_errors();
    libxml_use_internal_errors($previous);
    $values = [];
    foreach ((new \DOMXPath($document))->query($xpath) as $node) {
      $values[] = $node->nodeValue ?? '';
    }
    $this->assertContains($expected, $values, sprintf('Bundle %s prints the title once, decoded.', $bundle));
  }

}
