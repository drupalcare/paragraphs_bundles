<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraph_bundle_carousel\FunctionalJavascript;

use Drupal\FunctionalJavascriptTests\WebDriverTestBase;
use Drupal\paragraphs\Entity\Paragraph;
use Drupal\Tests\paragraphs_bundles\Traits\ParagraphHostTrait;
use Drupal\Tests\paragraphs_bundles\Traits\ReducedMotionDriverTrait;
use Drupal\user\Entity\Role;
use Drupal\user\RoleInterface;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * An autoplay carousel does not advance when the visitor prefers less motion.
 *
 * The shared autoplay controller starts with `paused = motion.reducedMotion()`
 * (js/pb-autoplay.js), which the carousel uses through bindAutoplay()
 * (paragraph-bundle-carousel.js). Chrome is started with the reduced-motion
 * preference forced on; the first assertion proves the media query really
 * matches, so a switch Chrome does not honour fails loudly instead of passing
 * on a non-reduced browser.
 */
#[Group('paragraphs_bundles')]
#[RunTestsInSeparateProcesses]
final class PbCarouselReducedMotionJavascriptTest extends WebDriverTestBase {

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
    'paragraph_bundle_carousel',
    'paragraph_bundle_accordion',
  ];

  /**
   * The carousel stays on its first page and its toggle offers to play.
   */
  public function testCarouselDoesNotAutoAdvanceUnderReducedMotion(): void {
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

    // Autoplay on at the shortest allowed interval (3000 ms), one per page.
    $carousel = Paragraph::create([
      'type' => 'carousel_bundle',
      'pb_content_carousel_body' => $slides,
      'pb_display_navigation' => 'arrows',
      'pb_display_carousel_play_stop' => 3000,
      'pb_display_big_screen' => 1,
      'pb_display_small_screen' => 1,
    ]);
    $carousel->save();

    [$nodeType, $fieldName] = $this->discoverParagraphHost();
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
    $session = $this->getSession();

    // Guard: the browser really reports reduced motion.
    $this->assertTrue(
      (bool) $session->evaluateScript("return window.matchMedia('(prefers-reduced-motion: reduce)').matches;"),
      'Chrome reports prefers-reduced-motion: reduce; if not, the driver switch is wrong.',
    );

    // The template renders the toggle as playing; the controller must switch
    // it to paused on start.
    $this->assertSession()->waitForElement('css', '.pb-carousel__play-pause.pb-is-paused');
    $toggle = "document.querySelector('.pb-carousel__play-pause')";
    $this->assertJsCondition("!" . $toggle . ".classList.contains('pb-is-playing')");
    $this->assertJsCondition($toggle . ".getAttribute('aria-label') === 'Play carousel'");
    $this->assertJsCondition("!" . $toggle . ".hasAttribute('aria-pressed')");

    // Longer than one interval: the first slide is still the active one.
    $session->wait(3500, 'false');
    $this->assertJsCondition(
      "document.querySelectorAll('.pb-carousel__slide')[0].classList.contains('pb-is-active')",
    );
    $this->assertJsCondition(
      "!document.querySelectorAll('.pb-carousel__slide')[1].classList.contains('pb-is-active')",
    );
  }

}
