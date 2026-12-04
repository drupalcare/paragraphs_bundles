<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraph_bundle_3d_flip_box\FunctionalJavascript;

use Drupal\FunctionalJavascriptTests\WebDriverTestBase;
use Drupal\paragraphs\Entity\Paragraph;
use Drupal\Tests\paragraphs_bundles\Traits\ParagraphHostTrait;
use Drupal\user\Entity\Role;
use Drupal\user\RoleInterface;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Turning away the face that holds focus hands focus to the flip control.
 *
 * Sync() (paragraph-bundle-3d-flip-box.js) calls
 * focus.moveFocusOutOfClosingRegion() (js/pb-focus.js) before the face going
 * down turns inert, so focus never falls to the body.
 */
#[Group('paragraphs_bundles')]
#[RunTestsInSeparateProcesses]
final class PbFlipBoxFocusHandOffJavascriptTest extends WebDriverTestBase {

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
    'paragraph_bundle_3d_flip_box',
  ];

  /**
   * Flipping with focus in the front face moves focus to the toggle.
   */
  public function testClosingFaceHandsFocusToToggle(): void {
    Role::load(RoleInterface::ANONYMOUS_ID)
      ->grantPermission('access content')
      ->save();

    $flipBox = Paragraph::create([
      'type' => '3d_flip_box_bundle',
      'pb_display_flip_xy' => 'flip_y',
    ]);
    $flipBox->save();

    [$nodeType, $fieldName] = $this->discoverParagraphHost();
    $this->assertNotNull($nodeType, 'A node type with a paragraphs field exists.');
    $node = $this->drupalCreateNode([
      'type' => $nodeType,
      $fieldName => [
        [
          'target_id' => $flipBox->id(),
          'target_revision_id' => $flipBox->getRevisionId(),
        ],
      ],
    ]);

    $this->drupalGet($node->toUrl());
    $assert = $this->assertSession();
    // The behaviour reveals the toggle, so this also proves it attached.
    $assert->waitForElement('css', '.pb-3d-flip-box__toggle:not([hidden])');

    // The fixture's faces hold no focusable content, so the test adds one
    // button to the front face and focuses it.
    $this->getSession()->executeScript(
      "var b = document.createElement('button'); b.type = 'button';"
      . " b.className = 'pb-test-front-control'; b.textContent = 'Front control';"
      . " document.querySelector('.pb-3d-flip-box__front').appendChild(b); b.focus();",
    );
    $this->assertJsCondition(
      "document.activeElement === document.querySelector('.pb-test-front-control')",
    );
    $this->assertJsCondition(
      "document.querySelector('.pb-3d-flip-box__front').hasAttribute('inert') === false",
    );

    // A script click presses the toggle without moving the pointer into the
    // scene (hover shows the back in CSS) and without focusing the toggle,
    // so only the hand-off can put focus there.
    $this->getSession()->executeScript(
      "document.querySelector('.pb-3d-flip-box__toggle').click();",
    );

    $this->assertJsCondition(
      "document.querySelector('.pb-3d-flip-box__scene').classList.contains('pb-is-flipped')",
    );
    $this->assertJsCondition(
      "document.activeElement === document.querySelector('.pb-3d-flip-box__toggle')",
    );
    $this->assertJsCondition(
      "document.querySelector('.pb-3d-flip-box__front').hasAttribute('inert')"
      . " && document.querySelector('.pb-3d-flip-box__front').getAttribute('aria-hidden') === 'true'",
    );
    $this->assertJsCondition(
      "document.querySelector('.pb-3d-flip-box__back').hasAttribute('inert') === false",
    );
  }

}
