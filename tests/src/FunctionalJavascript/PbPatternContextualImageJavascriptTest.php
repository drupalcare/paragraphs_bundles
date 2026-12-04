<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles\FunctionalJavascript;

use Drupal\FunctionalJavascriptTests\WebDriverTestBase;
use Drupal\node\Entity\Node;
use Drupal\paragraphs_bundles_patterns\PatternInserter;
use Drupal\paragraphs_bundles_patterns\PatternRepository;
use Drupal\Tests\paragraphs_bundles\Traits\ParagraphHostTrait;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Pattern photos show for a visitor who can see contextual links.
 *
 * For a user with "access contextual links", core adds `.contextual-region`
 * (position: relative) and a `data-contextual-id="media:..."` placeholder to
 * every rendered media item. Many Patterns position the photo absolutely
 * against their own image frame; with that wrapper in between, the photo
 * sized against a zero-height box and every slide and card was empty for a
 * logged-in editor, while anonymous visitors saw it filled. The fix is the
 * `.contextual-region:has(> [data-contextual-id^="media:"])` rule in
 * paragraphs_bundles_patterns/css/pb-patterns-base.css.
 *
 * This test inserts four such Patterns with the same inserter the editor's
 * "Insert a Pattern" form uses (sample words and pictures included), views
 * the page as a user with view permissions and "access contextual links"
 * only, and asserts that the contextual markup is there and that every
 * rendered image in each Pattern has a height. Measured with the bug
 * (2026-12-03, node/53): 28 of 28 images 0 px tall.
 *
 * A view-only user is offered no contextual link itself (core renders the
 * button only when a link is accessible), but core still adds the region and
 * placeholder that caused the bug; those are what this test requires.
 *
 * The static side is PatternContextualImageCssTest.
 */
#[Group('paragraphs_bundles')]
#[RunTestsInSeparateProcesses]
final class PbPatternContextualImageJavascriptTest extends WebDriverTestBase {

  use ParagraphHostTrait;

  /**
   * Patterns that position their images absolutely, as bundle => name.
   *
   * One carousel (Dockrail, the page the bug was reported on), one slideshow,
   * one grid of hero cards and one hero.
   */
  private const PATTERNS = [
    ['carousel_bundle', 'dockrail'],
    ['slideshow_bundle', 'tide'],
    ['grid_bundle', 'bento'],
    ['hero_bundle', 'masthead'],
  ];

  /**
   * {@inheritdoc}
   */
  protected $defaultTheme = 'stark';

  /**
   * {@inheritdoc}
   *
   * @var list<string>
   */
  protected static $modules = [
    'node',
    'menu_ui',
    'block',
    'block_content',
    'contextual',
    'media',
    'paragraphs_bundles',
    'paragraphs_bundles_patterns',
    'paragraph_bundle_content',
    'paragraph_bundle_image',
    'paragraph_bundle_carousel',
    'paragraph_bundle_slideshow',
    'paragraph_bundle_grid',
    'paragraph_bundle_hero',
  ];

  /**
   * Every rendered Pattern image has a height for a contextual-links user.
   */
  public function testPatternImagesShowWithContextualLinks(): void {
    [$nodeType, $fieldName] = $this->discoverParagraphHost();
    if ($nodeType === NULL || $fieldName === NULL) {
      $this->fail('No node type with a paragraph reference field was found.');
    }

    // The sample pictures are saved as media; building them needs a user who
    // may create that media, as on the editor's insert form.
    $builder = $this->drupalCreateUser([
      'access content',
      'view media',
      'create pb_media_image media',
    ]);
    $switcher = $this->container->get('account_switcher');
    $switcher->switchTo($builder);
    try {
      $node = Node::create(['type' => $nodeType, 'title' => 'Pattern images', 'status' => 1]);
      $repository = $this->container->get(PatternRepository::class);
      $inserter = $this->container->get(PatternInserter::class);
      $sections = [];
      $classes = [];
      foreach (self::PATTERNS as [$bundle, $name]) {
        $pattern = $repository->get($bundle, $name);
        $this->assertNotNull($pattern, "Pattern $bundle/$name exists.");
        $built = $inserter->build($pattern, $node, $fieldName);
        $this->assertSame([], array_map('strval', $built['messages']), "Pattern $bundle/$name was built with all its sample pictures.");
        $sections[] = $built['paragraph'];
        $classes[$bundle . '/' . $name] = $pattern['class'];
      }
      $node->set($fieldName, $sections);
      $node->save();
    }
    finally {
      $switcher->switchBack();
    }

    // View permissions and contextual links only.
    $this->drupalLogin($this->drupalCreateUser([
      'access content',
      'view media',
      'access contextual links',
    ]));
    $this->drupalGet($node->toUrl());
    $assert = $this->assertSession();
    foreach (self::PATTERNS as [$bundle]) {
      $assert->waitForElement('css', '.paragraphs-bundles.pb-pattern.pb-' . str_replace('_', '-', substr($bundle, 0, -7)));
    }

    // Control: core's contextual stylesheet is loaded and makes a region
    // relative, so a pass below is not a page without the bug's cause.
    $this->assertJsCondition(
      "Array.from(document.querySelectorAll('.contextual-region')).some((r) => !r.closest('.pb-pattern') && getComputedStyle(r).position === 'relative')",
      10000,
      'Core\'s .contextual-region rule is active on the page.',
    );

    foreach ($classes as $label => $class) {
      $root = '.paragraphs-bundles.pb-pattern.' . $class;
      $assert->elementExists('css', $root);

      // The bug's cause: core's region and media placeholder in the Pattern.
      $regions = (int) $this->getSession()->evaluateScript(
        "document.querySelectorAll('$root .contextual-region > [data-contextual-id^=\"media:\"]').length",
      );
      $this->assertGreaterThan(0, $regions, "$label renders core's contextual region around its media.");

      // Every image with a layout box (not display: none, not hidden) has a
      // height. offsetHeight is the layout height, so entrance transforms and
      // clip-paths do not affect it.
      $script = "Array.from(document.querySelectorAll('$root img'))"
        . ".filter((img) => img.getClientRects().length > 0 && getComputedStyle(img).visibility !== 'hidden')";
      $this->getSession()->wait(10000, "$script.length > 0 && $script.every((img) => img.offsetHeight > 0)");
      $shown = (int) $this->getSession()->evaluateScript("$script.length");
      $this->assertGreaterThan(0, $shown, "$label shows at least one image.");
      $empty = $this->getSession()->evaluateScript(
        "$script.filter((img) => img.offsetHeight === 0).map((img) => img.getAttribute('src'))",
      );
      $this->assertSame([], $empty, "$label images with no height for a user with contextual links (" . $shown . ' shown).');
    }
  }

}
