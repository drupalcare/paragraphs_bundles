<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraph_bundle_carousel\FunctionalJavascript;

use Drupal\FunctionalJavascriptTests\WebDriverTestBase;
use Drupal\paragraphs\Entity\Paragraph;
use Drupal\Tests\paragraphs_bundles\Traits\ParagraphHostTrait;
use Drupal\user\Entity\Role;
use Drupal\user\RoleInterface;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * A dot click restarts the carousel's rotation timer.
 *
 * BindDots() moves through userMove(), which calls state.rotation.restart()
 * (paragraph-bundle-carousel.js); the shared controller then fires one
 * bubbling pb:timerrestart with `{interval}` from the viewport
 * (js/pb-autoplay.js start()). The dot is clicked by script on purpose: a
 * WebDriver click moves the pointer over the wrapper (the hover hold) and
 * focuses the dot (the focus hold), and either hold stops start() from firing.
 */
#[Group('paragraphs_bundles')]
#[RunTestsInSeparateProcesses]
final class PbCarouselDotTimerRestartJavascriptTest extends WebDriverTestBase {

  use ParagraphHostTrait;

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
   * Clicking the third dot fires pb:timerrestart once and shows slide three.
   */
  public function testDotClickRestartsTimer(): void {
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

    // Dots, autoplay every 3000 ms, one slide per page: three dots.
    $carousel = Paragraph::create([
      'type' => 'carousel_bundle',
      'pb_content_carousel_body' => $slides,
      'pb_display_navigation' => 'dots',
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
    $this->assertSession()->waitForElement('css', '.pb-carousel__dot');
    $this->assertJsCondition("document.querySelectorAll('.pb-carousel__dot').length === 3");

    // Wait for one automatic advance. It proves the timer runs, and that the
    // timer's first pb:timerrestart (fired on first visibility) has passed,
    // so the count below holds only the dot click's restart. The template
    // renders the toggle as pb-is-playing, so that class alone proves nothing.
    $this->assertJsCondition(
      "document.querySelectorAll('.pb-carousel__slide')[1].classList.contains('pb-is-active')",
      6000,
    );

    // Listen and click in one script, so no tick can fall in between.
    $this->getSession()->executeScript(
      "window.pbRestarts = [];"
      . " document.addEventListener('pb:timerrestart', (event) => {"
      . "   window.pbRestarts.push(event.detail);"
      . " });"
      . " document.querySelectorAll('.pb-carousel__dot')[2].click();"
    );

    // Well under the 3000 ms interval: a dot that landed on the wrong page
    // must not be rescued by the next autoplay tick reaching slide three.
    $this->assertJsCondition(
      "document.querySelectorAll('.pb-carousel__slide')[2].classList.contains('pb-is-active')",
      1000,
      'The third dot shows the third slide before any autoplay tick.',
    );
    $this->assertJsCondition('window.pbRestarts.length === 1');
    $this->assertSame(
      3000,
      $this->getSession()->evaluateScript('return window.pbRestarts[0].interval;'),
      'pb:timerrestart carries the configured interval.',
    );
  }

}
