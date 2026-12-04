<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraph_bundle_video\FunctionalJavascript;

use Drupal\file\Entity\File;
use Drupal\FunctionalJavascriptTests\WebDriverTestBase;
use Drupal\media\Entity\Media;
use Drupal\paragraphs\Entity\Paragraph;
use Drupal\Tests\paragraphs_bundles\Traits\ParagraphHostTrait;
use Drupal\Tests\TestFileCreationTrait;
use Drupal\user\Entity\Role;
use Drupal\user\RoleInterface;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Pins the cross-bundle contract between the video and accordion bundles.
 *
 * A background video watches the aria-hidden state of the panes around it
 * (paragraph-bundle-video.js, hidingAncestors()). Inside a closed accordion
 * pane the film gets no <source> children, so nothing is downloaded; opening
 * the pane attaches them, and closing it removes them again.
 */
#[Group('paragraphs_bundles')]
#[RunTestsInSeparateProcesses]
final class PbVideoInAccordionJavascriptTest extends WebDriverTestBase {

  use ParagraphHostTrait;
  use TestFileCreationTrait;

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
    'paragraph_bundle_image',
    'paragraph_bundle_video',
  ];

  /**
   * The film's sources follow the accordion pane that holds it.
   */
  public function testBackgroundVideoFollowsAccordionPane(): void {
    Role::load(RoleInterface::ANONYMOUS_ID)
      ->grantPermission('access content')
      ->grantPermission('view media')
      ->save();

    // Wide enough for the default breakpoint, so only the pane gates the film.
    $this->getSession()->resizeWindow(1400, 1000);

    $image = File::create([
      'uri' => $this->getTestFiles('image')[0]->uri,
      'status' => 1,
    ]);
    $image->save();
    $poster = Media::create([
      'bundle' => 'pb_media_image',
      'name' => 'Poster',
      'pb_image_field' => [
        'target_id' => $image->id(),
        'alt' => 'Poster',
      ],
    ]);
    $poster->save();

    // The bytes are never played: the test reads the <source> elements only.
    file_put_contents('public://pb-video-test.mp4', 'not a real video');
    $file = File::create([
      'uri' => 'public://pb-video-test.mp4',
      'status' => 1,
    ]);
    $file->save();
    $media = Media::create([
      'bundle' => 'pb_media_video',
      'name' => 'Film',
      'pb_video_file' => ['target_id' => $file->id()],
    ]);
    $media->save();

    $video = Paragraph::create([
      'type' => 'video_bundle',
      'pb_display_video_mode' => 'background',
      'pb_content_video' => [$media],
      'pb_content_image' => [$poster],
    ]);
    $video->save();

    $section = Paragraph::create([
      'type' => 'accordion_section_bundle',
      'pb_content_accordion_title' => 'Video section',
      'pb_content_accordion_body' => [
        [
          'target_id' => $video->id(),
          'target_revision_id' => $video->getRevisionId(),
        ],
      ],
    ]);
    $section->save();

    $accordion = Paragraph::create([
      'type' => 'accordion_bundle',
      'pb_display_accor_open_first' => 0,
      'pb_content_accordion_section' => [
        [
          'target_id' => $section->id(),
          'target_revision_id' => $section->getRevisionId(),
        ],
      ],
    ]);
    $accordion->save();

    [$nodeType, $fieldName] = $this->discoverParagraphHost();
    $this->assertNotNull($nodeType, 'A node type with a paragraphs field exists.');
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
    $assert->waitForElement('css', '.pb-video--background .pb-video__film');

    // Guard: the film is gated on the video's own min-width breakpoint, so a
    // resize that did not take must fail here, not later on the source count.
    $this->assertJsCondition(
      "(() => { const root = document.querySelector('[data-pb-video-breakpoint]');"
      . " const breakpoint = parseInt(root.dataset.pbVideoBreakpoint || '0', 10);"
      . " return window.matchMedia('(min-width: ' + breakpoint + 'px)').matches; })()",
      1000,
      'The window is above the video breakpoint.',
    );
    $button = $assert->waitForElement('css', '.pb-accordion__button');
    $this->assertNotNull($button, 'The accordion section button rendered.');

    $count = "document.querySelectorAll('.pb-video--background .pb-video__film source').length";

    // Closed pane: no sources, nothing fetched.
    $this->assertSame(0, (int) $this->getSession()->evaluateScript($count));

    // Opening the pane attaches the film's sources.
    $button->click();
    $this->assertJsCondition("$count > 0");

    // Closing it detaches them again.
    $button->click();
    $this->assertJsCondition("$count === 0");
  }

}
