<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraph_bundle_3d_carousel\FunctionalJavascript;

use Drupal\FunctionalJavascriptTests\WebDriverTestBase;
use Drupal\paragraphs\Entity\Paragraph;
use Drupal\Tests\paragraphs_bundles\Traits\ParagraphHostTrait;
use Drupal\Tests\paragraphs_bundles\Traits\SlideKeyFocusTrait;
use Drupal\user\Entity\Role;
use Drupal\user\RoleInterface;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Keyboard moves keep focus on the 3D carousel's new active slide.
 *
 * The ring's keydown handler (paragraph-bundle-3d-carousel.js) makes the old
 * slide inert; focus that was in it moves to the new active slide instead of
 * falling to the body. The ring style stops at its ends.
 */
#[Group('paragraphs_bundles')]
#[RunTestsInSeparateProcesses]
final class Pb3dCarouselKeyFocusJavascriptTest extends WebDriverTestBase {

  use ParagraphHostTrait;
  use SlideKeyFocusTrait;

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
    'paragraph_bundle_3d_carousel',
    'paragraph_bundle_accordion',
  ];

  /**
   * The CSS selector of the ring's own slides.
   */
  private const SLIDES = '.pb-3d-carousel__ring > .pb-3d-carousel__slide';

  /**
   * Arrow, End and Home keys move the active slide and focus with it.
   */
  public function testKeysKeepFocusOnActiveSlide(): void {
    Role::load(RoleInterface::ANONYMOUS_ID)
      ->grantPermission('access content')
      ->save();

    $slides = [];
    foreach (['Slide one', 'Slide two', 'Slide three'] as $label) {
      $slide = Paragraph::create([
        'type' => 'accordion_section_bundle',
        'pb_content_accordion_title' => $label,
      ]);
      $slide->save();
      $slides[] = [
        'target_id' => $slide->id(),
        'target_revision_id' => $slide->getRevisionId(),
      ];
    }

    $carousel = Paragraph::create([
      'type' => '3d_carousel_bundle',
      'pb_content_3d_car_body' => $slides,
      // Autoplay off, so only the keys change the active slide.
      'pb_display_3d_play_stop' => 0,
      'pb_display_3d_car_style' => 'ring',
    ]);
    $carousel->save();

    [$nodeType, $fieldName] = $this->discoverParagraphHost();
    $this->assertNotNull($nodeType, 'A node type with a paragraphs field exists.');
    $node = $this->drupalCreateNode([
      'type' => $nodeType,
      $fieldName => [
        [
          'target_id' => $carousel->id(),
          'target_revision_id' => $carousel->getRevisionId(),
        ],
      ],
    ]);

    $this->drupalGet($node->toUrl());
    $assert = $this->assertSession();
    $assert->waitForElement('css', self::SLIDES . '.pb-is-active');

    // Focus moves only when it was in the old active slide, so the walk
    // starts with focus on slide one (the template gives it tabindex 0).
    $this->getSession()->executeScript(
      "document.querySelectorAll('" . self::SLIDES . "')[0].focus();",
    );
    $this->assertJsCondition(
      "document.activeElement === document.querySelectorAll('" . self::SLIDES . "')[0]",
    );

    $this->pressKey('ArrowRight');
    $this->assertActiveAndFocused(self::SLIDES, 1);

    $this->pressKey('End');
    $this->assertActiveAndFocused(self::SLIDES, 2);

    // The ring does not loop: ArrowRight on the last slide stays there.
    $this->pressKey('ArrowRight');
    $this->assertActiveAndFocused(self::SLIDES, 2);

    $this->pressKey('ArrowLeft');
    $this->assertActiveAndFocused(self::SLIDES, 1);

    $this->pressKey('Home');
    $this->assertActiveAndFocused(self::SLIDES, 0);

    // Nor at the start: ArrowLeft on the first slide stays there.
    $this->pressKey('ArrowLeft');
    $this->assertActiveAndFocused(self::SLIDES, 0);
  }

}
