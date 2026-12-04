<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraph_bundle_slideshow\FunctionalJavascript;

use Drupal\FunctionalJavascriptTests\WebDriverTestBase;
use Drupal\paragraphs\Entity\Paragraph;
use Drupal\Tests\paragraphs_bundles\Traits\ParagraphHostTrait;
use Drupal\Tests\paragraphs_bundles\Traits\ReducedMotionDriverTrait;
use Drupal\user\Entity\Role;
use Drupal\user\RoleInterface;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * An autoplay slideshow starts paused when the visitor prefers reduced motion.
 *
 * The shared autoplay controller starts with `paused = motion.reducedMotion()`
 * (js/pb-autoplay.js), and the slideshow mirrors the preference as the
 * pb-u-reduced-motion class on its slides (paragraph-bundle-slideshow.js).
 * Chrome is started with the reduced-motion preference forced on; the first
 * assertion proves the media query really matches, so a switch Chrome does
 * not honour fails loudly instead of passing on a non-reduced browser.
 */
#[Group('paragraphs_bundles')]
#[RunTestsInSeparateProcesses]
final class PbSlideshowReducedMotionJavascriptTest extends WebDriverTestBase {

  use ParagraphHostTrait;
  use ReducedMotionDriverTrait;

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
   * The slideshow does not rotate and its button offers to play.
   */
  public function testSlideshowStartsPausedUnderReducedMotion(): void {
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

    // Autoplay on at the shortest allowed interval (3000 ms).
    $slideshow = Paragraph::create([
      'type' => 'slideshow_bundle',
      'pb_content_slideshow_section' => $sections,
      'pb_display_slide_prev_next' => 1,
      'pb_display_slide_play_stop' => 3000,
    ]);
    $slideshow->save();

    [$nodeType, $fieldName] = $this->discoverParagraphHost();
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
    $session = $this->getSession();

    // Guard: the browser really reports reduced motion.
    $this->assertTrue(
      (bool) $session->evaluateScript("return window.matchMedia('(prefers-reduced-motion: reduce)').matches;"),
      'Chrome reports prefers-reduced-motion: reduce; if not, the driver switch is wrong.',
    );

    $this->assertSession()->waitForElement('css', '.pb-slideshow__slides.pb-u-reduced-motion');
    $play = "document.querySelector('.pb-slideshow__nav > .pb-nav__play')";
    $this->assertJsCondition($play . ".classList.contains('pb-is-paused')");
    $this->assertJsCondition("!" . $play . ".classList.contains('pb-is-playing')");
    $this->assertJsCondition($play . ".getAttribute('aria-label') === 'Play slideshow'");
    $this->assertJsCondition("!" . $play . ".hasAttribute('aria-pressed')");

    // Longer than one interval: the first slide is still the active one.
    $session->wait(3500, 'false');
    $this->assertJsCondition(
      "document.querySelectorAll('.pb-slideshow__slide')[0].classList.contains('pb-is-active')",
    );
    $this->assertJsCondition(
      "!document.querySelectorAll('.pb-slideshow__slide')[1].classList.contains('pb-is-active')",
    );
  }

}
