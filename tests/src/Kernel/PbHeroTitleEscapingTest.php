<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles\Kernel;

use Drupal\Core\Cache\CacheableMetadata;
use Drupal\KernelTests\KernelTestBase;
use Drupal\paragraphs\Entity\Paragraph;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Hero: titles are escaped once, and the link field's cache metadata bubbles (bug 19).
 */
#[Group('paragraphs_bundles')]
#[RunTestsInSeparateProcesses]
final class PbHeroTitleEscapingTest extends KernelTestBase {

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
    'entity_reference_revisions',
    'paragraphs',
    'field_group',
    'paragraphs_bundles',
    'paragraph_bundle_image',
    'paragraph_bundle_hero',
  ];

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    $this->installEntitySchema('user');
    $this->installEntitySchema('paragraph');
    // Paragraph types ship a default icon, which is a file entity.
    $this->installEntitySchema('file');
    $this->installSchema('file', ['file_usage']);
    $this->installEntitySchema('media');
    $this->installConfig(['system', 'filter']);
    $this->container->get('config.installer')->installOptionalConfig();
  }

  /**
   * Renders one hero and returns the render array after rendering.
   *
   * @param array<string, mixed> $values
   *   Field values.
   *
   * @return array{0: string, 1: array<string, mixed>}
   *   The markup and the build, whose #cache holds the bubbled metadata.
   */
  private function renderHero(array $values): array {
    // The given values come first, so a title passed in replaces the default.
    $paragraph = Paragraph::create($values + ['type' => 'hero_bundle', 'pb_content_title' => 'Welcome']);
    $paragraph->save();
    $build = $this->container->get('entity_type.manager')->getViewBuilder('paragraph')->view($paragraph);
    $html = (string) $this->container->get('renderer')->renderRoot($build);
    return [$html, $build];
  }

  /**
   * Collects the values of an attribute and the text of nodes, from the DOM.
   *
   * @param string $html
   *   The rendered markup.
   * @param string $xpath
   *   The XPath expression to run.
   *
   * @return list<string>
   *   For attribute nodes the decoded value, for elements the text content.
   */
  private function queryValues(string $html, string $xpath): array {
    $document = new \DOMDocument();
    $previous = libxml_use_internal_errors(TRUE);
    $document->loadHTML('<?xml encoding="utf-8" ?><body>' . $html . '</body>');
    libxml_clear_errors();
    libxml_use_internal_errors($previous);
    $values = [];
    foreach ((new \DOMXPath($document))->query($xpath) as $node) {
      $values[] = $node->nodeValue ?? '';
    }
    return $values;
  }

  /**
   * A title with an ampersand and quotes is escaped once, never twice.
   *
   * Asserts on the decoded DOM, so it does not depend on which entity form
   * (`&quot;` or `&#34;`) the renderer chooses.
   */
  public function testTitleIsEscapedOnce(): void {
    $title = 'Fish & "Chips"';
    [$html] = $this->renderHero([
      'pb_content_title' => $title,
      'pb_content_image_link' => ['uri' => 'https://example.com/panel'],
      'pb_content_image_link_title' => $title,
    ]);
    $this->assertStringNotContainsString('&amp;amp;', $html);
    $this->assertContains($title, $this->queryValues($html, '//@title'), 'The panel link title attribute decodes to the title once.');

    [$html] = $this->renderHero([
      'pb_content_title' => $title,
      'pb_content_link' => ['uri' => 'https://example.com/go'],
    ]);
    $this->assertStringNotContainsString('&amp;amp;', $html);
    $this->assertContains(': ' . $title, $this->queryValues($html, '//span[contains(concat(" ", normalize-space(@class), " "), " visually-hidden ")]'), 'The button hidden text decodes to the title once.');
  }

  /**
   * The rendered link's cache metadata reaches the parent hero build.
   *
   * An absolute internal link is used because core adds the `url.site` cache
   * context for it: UrlGenerator::generateFromRoute()
   * (core/lib/Drupal/Core/Routing/UrlGenerator.php:398-399), reached through
   * LinkGenerator::generate() ($url->toString(TRUE),
   * core/lib/Drupal/Core/Utility/LinkGenerator.php:174-177), with the link
   * field's `options` applied by LinkFormatter::buildUrl()
   * (core/modules/link/src/Plugin/Field/FieldFormatter/LinkFormatter.php:233-249).
   * A plain relative internal link emits none, which made the earlier version
   * of this test vacuous.
   */
  public function testLinkCacheMetadataBubbles(): void {
    $link = [
      'uri' => 'internal:/user/login',
      'title' => 'Sign in',
      'options' => ['absolute' => TRUE],
    ];
    [, $build] = $this->renderHero(['pb_content_link' => $link]);
    $bubbled = CacheableMetadata::createFromRenderArray($build);

    // What the link field alone contributes when rendered on its own.
    $paragraph = Paragraph::create(['type' => 'hero_bundle', 'pb_content_link' => $link]);
    $field_build = $paragraph->get('pb_content_link')->view(['label' => 'hidden']);
    $this->container->get('renderer')->renderRoot($field_build);
    $expected = CacheableMetadata::createFromRenderArray($field_build);

    // Self-control: an empty expectation would make the loops below assert
    // nothing, so it fails loudly instead.
    $this->assertNotEmpty(
      array_merge($expected->getCacheContexts(), $expected->getCacheTags()),
      'The link field emits cache metadata, so the comparison is not vacuous.',
    );
    $this->assertContains('url.site', $expected->getCacheContexts(), 'An absolute link carries the url.site context.');
    $this->assertContains('url.site', $bubbled->getCacheContexts(), 'The hero build carries url.site from the link.');

    foreach ($expected->getCacheContexts() as $context) {
      $this->assertContains($context, $bubbled->getCacheContexts());
    }
    foreach ($expected->getCacheTags() as $tag) {
      $this->assertContains($tag, $bubbled->getCacheTags());
    }
  }

}
