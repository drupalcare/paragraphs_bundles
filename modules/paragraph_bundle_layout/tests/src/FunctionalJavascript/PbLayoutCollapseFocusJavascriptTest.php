<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraph_bundle_layout\FunctionalJavascript;

use Drupal\FunctionalJavascriptTests\WebDriverTestBase;
use Drupal\paragraphs\Entity\Paragraph;
use Drupal\Tests\paragraphs_bundles\Traits\ParagraphHostTrait;
use Drupal\user\Entity\Role;
use Drupal\user\RoleInterface;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Collapsing a layout column that holds focus hands focus to its toggle.
 *
 * Requires a WebDriver (chromedriver/selenium). Builds a two-column layout
 * with a toggle on the left column, focuses a control inside that column and
 * collapses it. An inert region drops the focus it holds to the body, so the
 * column toggle must take focus before the column turns inert.
 */
#[Group('paragraphs_bundles')]
#[RunTestsInSeparateProcesses]
final class PbLayoutCollapseFocusJavascriptTest extends WebDriverTestBase {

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
    'paragraph_bundle_layout',
  ];

  /**
   * Collapsing the focused column moves focus to the column's toggle.
   */
  public function testCollapseMovesFocusToToggle(): void {
    // A minimal install grants anonymous no permissions; allow viewing content
    // so the node renders without a login step.
    Role::load(RoleInterface::ANONYMOUS_ID)
      ->grantPermission('access content')
      ->save();

    $layout = Paragraph::create([
      'type' => 'two_columns_bundle',
      'pb_display_two_columns' => 'l6_l6',
      // The toggle works only above the layout breakpoint. The smallest
      // breakpoint (36rem) sits well inside core's 1024px test window.
      'pb_display_layout_breakpoints' => 'pb__576',
      'pb_display_2c_l_tgl' => 1,
      'pb_display_2c_l_def' => 'open',
    ]);
    $layout->save();

    [$nodeType, $fieldName] = $this->discoverParagraphHost();
    $this->assertNotNull($nodeType, 'A node type references paragraphs.');
    $node = $this->drupalCreateNode([
      'type' => $nodeType,
      $fieldName => [
        [
          'target_id' => $layout->id(),
          'target_revision_id' => $layout->getRevisionId(),
        ],
      ],
    ]);

    $this->drupalGet($node->toUrl());
    $assert = $this->assertSession();

    $toggle = $assert->waitForElement('css', '.pb-layout-col__toggle[data-col-toggle="left"]');
    $this->assertNotNull($toggle, 'The left column toggle rendered.');

    // Guard: the click handler ignores clicks below the breakpoint, so a
    // narrow window must fail here, not later with a misleading message.
    $this->assertJsCondition(
      "window.matchMedia('(min-width: 36rem)').matches",
      1000,
      'The window is above the layout breakpoint.',
    );
    // The behaviour attached and the column starts open.
    $this->assertJsCondition(
      "document.querySelector('.pb-layout-col__toggle[data-col-toggle=\"left\"]').getAttribute('aria-expanded') === 'true'"
      . " && document.querySelector('[data-col=\"left\"] > .pb-layout-col__content').getAttribute('aria-hidden') === 'false'",
      5000,
      'The left column starts open.',
    );

    // Put a focusable control inside the left column and focus it.
    $this->getSession()->executeScript(
      "const content = document.querySelector('[data-col=\"left\"] > .pb-layout-col__content');"
      . " const target = document.createElement('button');"
      . " target.type = 'button';"
      . " target.className = 'pb-test-focus-target';"
      . " target.textContent = 'Inside the left column';"
      . " content.appendChild(target);"
      . " target.focus();",
    );
    $this->assertJsCondition(
      "document.activeElement === document.querySelector('.pb-test-focus-target')",
      1000,
      'Focus starts inside the left column.',
    );

    // A WebDriver click would focus the toggle itself and prove nothing, so
    // click by script: focus stays inside the column until the JS moves it.
    $this->getSession()->executeScript(
      "document.querySelector('.pb-layout-col__toggle[data-col-toggle=\"left\"]').click();",
    );

    $this->assertJsCondition(
      "(() => { const toggle = document.querySelector('.pb-layout-col__toggle[data-col-toggle=\"left\"]');"
      . " const col = document.querySelector('[data-col=\"left\"]');"
      . " const content = col.querySelector(':scope > .pb-layout-col__content');"
      . " return col.hasAttribute('data-collapsed')"
      . " && toggle.getAttribute('aria-expanded') === 'false'"
      . " && content.getAttribute('aria-hidden') === 'true'"
      . " && content.inert; })()",
      5000,
      'The left column collapsed and turned inert.',
    );
    $this->assertJsCondition(
      "document.activeElement === document.querySelector('.pb-layout-col__toggle[data-col-toggle=\"left\"]')",
      1000,
      'Focus moved to the left column toggle, not the body.',
    );
  }

}
