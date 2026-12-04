<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles\FunctionalJavascript;

use Drupal\FunctionalJavascriptTests\WebDriverTestBase;
use Drupal\paragraphs\Entity\Paragraph;
use Drupal\Tests\paragraphs_bundles\Traits\AxeTestTrait;
use Drupal\Tests\paragraphs_bundles\Traits\ParagraphHostTrait;
use Drupal\user\Entity\Role;
use Drupal\user\RoleInterface;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Drives the accordion bundle's toggle behaviour in a real browser.
 *
 * Requires a WebDriver (chromedriver/selenium). Builds a two-section accordion
 * on a node, then asserts the JS toggle contract: clicking a section button
 * flips aria-expanded, reveals the pane (aria-hidden), and marks the item
 * active; clicking again collapses it.
 */
#[Group('paragraphs_bundles')]
#[RunTestsInSeparateProcesses]
final class PbAccordionJavascriptTest extends WebDriverTestBase {

  use AxeTestTrait;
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
    'paragraph_bundle_accordion',
  ];

  /**
   * Clicking a section button expands and collapses it, updating ARIA.
   */
  public function testAccordionTogglesSection(): void {
    // A minimal install grants anonymous no permissions; allow viewing content
    // so the node renders without a login step.
    Role::load(RoleInterface::ANONYMOUS_ID)
      ->grantPermission('access content')
      ->save();

    $sectionOne = Paragraph::create([
      'type' => 'accordion_section_bundle',
      'pb_content_accordion_title' => 'First section',
    ]);
    $sectionOne->save();
    $sectionTwo = Paragraph::create([
      'type' => 'accordion_section_bundle',
      'pb_content_accordion_title' => 'Second section',
    ]);
    $sectionTwo->save();

    $accordion = Paragraph::create([
      'type' => 'accordion_bundle',
      // "Expand First Accordion Item" defaults to on; force it off so the
      // section starts collapsed and the toggle contract is deterministic.
      'pb_display_accor_open_first' => 0,
      'pb_content_accordion_section' => [
        [
          'target_id' => $sectionOne->id(),
          'target_revision_id' => $sectionOne->getRevisionId(),
        ],
        [
          'target_id' => $sectionTwo->id(),
          'target_revision_id' => $sectionTwo->getRevisionId(),
        ],
      ],
    ]);
    $accordion->save();

    [$nodeType, $fieldName] = $this->discoverParagraphHost();
    $node = $this->drupalCreateNode([
      'type' => $nodeType,
      $fieldName => [
        [
          'target_id' => $accordion->id(),
          'target_revision_id' => $accordion->getRevisionId(),
        ],
      ],
    ]);

    $this->drupalGet($node->toUrl());
    $assert = $this->assertSession();

    // The first section button renders and starts collapsed.
    $button = $assert->waitForElement('css', '.pb-accordion__button');
    $this->assertNotNull($button, 'The accordion section button rendered.');
    $this->assertSame('false', $button->getAttribute('aria-expanded'));

    // Clicking expands: aria-expanded flips, the item is active, pane revealed.
    $button->click();
    $this->assertJsCondition(
      "document.querySelector('.pb-accordion__button').getAttribute('aria-expanded') === 'true'",
    );
    $this->assertJsCondition(
      "document.querySelector('.pb-accordion__item').classList.contains('pb-is-active')",
    );
    $this->assertJsCondition(
      "document.querySelector('.pb-accordion__pane').getAttribute('aria-hidden') === 'false'",
    );

    // Clicking again collapses it.
    $button->click();
    $this->assertJsCondition(
      "document.querySelector('.pb-accordion__button').getAttribute('aria-expanded') === 'false'",
    );
    $this->assertJsCondition(
      "document.querySelector('.pb-accordion__pane').getAttribute('aria-hidden') === 'true'",
    );

    // A closed pane is height 0 and inert, never display: none.
    $this->assertJsCondition(
      "(() => { const pane = document.querySelector('.pb-accordion__pane');"
      . " return pane.getAttribute('data-pb-collapse') === 'closed' && pane.inert"
      . " && getComputedStyle(pane).display !== 'none'; })()",
      5000,
      'The closed pane settles closed and inert, without display: none.',
    );

    // Reopen before the 300ms close ends: all three clicks (open, close at
    // 350ms, reopen at 450ms) in one script, so no WebDriver round trip lets
    // the close finish first. The pane state is recorded just before the
    // reopen click, to prove it really landed mid-close. Core's browser tests
    // turn every CSS transition off (css_disable_transitions_test, an
    // !important rule), so a pane would close at once; an inline !important
    // transition gives this one pane the collapse's real 300ms height
    // transition for this check. The pane must end
    // open with no inline height, visible to assistive tech and not inert,
    // and the stale close must not mark the item inactive afterwards.
    $this->getSession()->executeScript(
      "const button = document.querySelector('.pb-accordion__button');"
      . " const pane = document.querySelector('.pb-accordion__pane');"
      . " window.pbStateAtReopen = null;"
      . " pane.style.setProperty('transition', 'height 300ms ease-in-out', 'important');"
      . " button.click();"
      . " setTimeout(() => button.click(), 350);"
      . " setTimeout(() => {"
      . "   window.pbStateAtReopen = pane.getAttribute('data-pb-collapse');"
      . "   window.pbReopenDiag = {"
      . "     state: window.pbStateAtReopen,"
      . "     reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,"
      . "     duration: getComputedStyle(pane).transitionDuration,"
      . "   };"
      . "   button.click();"
      . " }, 450);",
    );
    // Wait for the reopen click, then check its state with the pane's
    // reduced-motion and duration reading in the message, so a failure says
    // whether the transition was off or the timers ran late.
    $this->assertJsCondition('window.pbStateAtReopen !== null', 5000);
    $diag = $this->getSession()->evaluateScript('return window.pbReopenDiag;');
    $this->assertSame(
      'closing',
      $diag['state'] ?? NULL,
      'The reopen click ran while the pane was still closing. Seen: ' . json_encode($diag),
    );
    $this->assertJsCondition(
      "(() => { const pane = document.querySelector('.pb-accordion__pane');"
      . " const item = document.querySelector('.pb-accordion__item');"
      . " return pane.getAttribute('data-pb-collapse') === 'open'"
      . " && pane.style.height === ''"
      . " && pane.getAttribute('aria-hidden') === 'false'"
      . " && !pane.inert"
      . " && item.classList.contains('pb-is-active')"
      . " && document.querySelector('.pb-accordion__button').getAttribute('aria-expanded') === 'true'; })()",
      5000,
      'A pane reopened mid-close ends fully open.',
    );
    // Long enough for any stale close callback to have fired.
    $this->getSession()->wait(800);
    $this->assertJsCondition(
      "document.querySelector('.pb-accordion__item').classList.contains('pb-is-active')"
      . " && document.querySelector('.pb-accordion__pane').getAttribute('data-pb-collapse') === 'open'",
      1000,
      'No late close callback shut the reopened pane.',
    );

    // The sections list, items, buttons and expand-all row are grid/flex
    // containers: the base clearfix pseudo-elements must not become empty
    // items there.
    $this->assertJsCondition(
      "[...document.querySelectorAll('.pb-accordion__sections, .pb-accordion__item, .pb-accordion__button, .pb-grid__expand-button')]"
      . ".every((el) => ['::before', '::after']"
      . ".every((p) => getComputedStyle(el, p).content === 'none'))"
      . " && document.querySelectorAll('.pb-accordion__sections, .pb-accordion__item, .pb-accordion__button, .pb-grid__expand-button').length > 0",
      5000,
      'The flex/grid rows carry no clearfix pseudo-elements.',
    );

    // No serious/critical accessibility violations in the rendered widget.
    $this->assertNoAxeViolations('.pb-accordion');
  }

}
