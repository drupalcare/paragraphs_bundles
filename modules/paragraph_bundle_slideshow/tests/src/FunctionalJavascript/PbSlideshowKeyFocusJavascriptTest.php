<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraph_bundle_slideshow\FunctionalJavascript;

use Drupal\FunctionalJavascriptTests\WebDriverTestBase;
use Drupal\paragraphs\Entity\Paragraph;
use Drupal\Tests\paragraphs_bundles\Traits\ParagraphHostTrait;
use Drupal\Tests\paragraphs_bundles\Traits\SlideKeyFocusTrait;
use Drupal\user\Entity\Role;
use Drupal\user\RoleInterface;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Keyboard moves keep focus on the slideshow's new active slide.
 *
 * A key press with focus in the slides makes the old slide inert; a browser
 * drops focus from an inert subtree to the body, where the next key reaches
 * nothing. keyboardMove() (paragraph-bundle-slideshow.js) moves focus to the
 * new active slide instead.
 */
#[Group('paragraphs_bundles')]
#[RunTestsInSeparateProcesses]
final class PbSlideshowKeyFocusJavascriptTest extends WebDriverTestBase {

  use ParagraphHostTrait;
  use SlideKeyFocusTrait;

  /**
   * Every slide of the slideshow, in order.
   */
  private const SLIDES = '.pb-slideshow__slide';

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
    'paragraphs_bundles',
    'paragraph_bundle_content',
    'paragraph_bundle_slideshow',
  ];

  /**
   * Arrow, End and Home keys move the active slide and focus with it.
   */
  public function testKeysKeepFocusOnActiveSlide(): void {
    Role::load(RoleInterface::ANONYMOUS_ID)
      ->grantPermission('access content')
      ->save();

    $sections = [];
    foreach (['Slide one', 'Slide two', 'Slide three'] as $label) {
      $section = Paragraph::create([
        'type' => 'slideshow_section_bundle',
        'pb_content_slideshow_title' => $label,
      ]);
      $section->save();
      $sections[] = [
        'target_id' => $section->id(),
        'target_revision_id' => $section->getRevisionId(),
      ];
    }

    $slideshow = Paragraph::create([
      'type' => 'slideshow_bundle',
      'pb_content_slideshow_section' => $sections,
      // Autoplay off, so only the keys change the active slide.
      'pb_display_slide_prev_next' => 1,
      'pb_display_slide_play_stop' => 0,
    ]);
    $slideshow->save();

    [$nodeType, $fieldName] = $this->discoverParagraphHost();
    $this->assertNotNull($nodeType, 'A node type with a paragraphs field exists.');
    $node = $this->drupalCreateNode([
      'type' => $nodeType,
      $fieldName => [
        [
          'target_id' => $slideshow->id(),
          'target_revision_id' => $slideshow->getRevisionId(),
        ],
      ],
    ]);

    $this->drupalGet($node->toUrl());
    $assert = $this->assertSession();
    $assert->waitForElement('css', '.pb-slideshow__slide.pb-is-active');

    // keyboardMove() hands focus on only when focus was inside the slides, so
    // the walk starts as a visitor would: on a control inside slide one. The
    // test adds the button because the fixture has no authored link; slide
    // one keeps no tabindex, so returning to it later exercises the branch
    // where keyboardMove() adds tabindex="-1" itself.
    $this->getSession()->executeScript(
      "const s = document.querySelectorAll('" . self::SLIDES . "')[0];"
      . " const b = document.createElement('button');"
      . " b.type = 'button'; b.textContent = 'Inside slide one';"
      . " s.appendChild(b); b.focus();",
    );
    $this->assertJsCondition(
      "document.querySelectorAll('" . self::SLIDES . "')[0].contains(document.activeElement)"
      . " && document.activeElement.tagName === 'BUTTON'"
      . " && !document.querySelectorAll('" . self::SLIDES . "')[0].hasAttribute('tabindex')",
    );

    $this->pressKey('ArrowRight');
    $this->assertActiveAndFocused(self::SLIDES, 1);

    $this->pressKey('End');
    $this->assertActiveAndFocused(self::SLIDES, 2);

    // The slideshow loops: ArrowRight on the last slide wraps to the first.
    $this->pressKey('ArrowRight');
    $this->assertActiveAndFocused(self::SLIDES, 0);

    $this->pressKey('End');
    $this->assertActiveAndFocused(self::SLIDES, 2);

    $this->pressKey('Home');
    $this->assertActiveAndFocused(self::SLIDES, 0);

    $this->pressKey('ArrowLeft');
    $this->assertActiveAndFocused(self::SLIDES, 2);
  }

}
