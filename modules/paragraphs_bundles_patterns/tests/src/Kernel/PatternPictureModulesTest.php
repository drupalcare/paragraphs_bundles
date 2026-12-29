<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles_patterns\Kernel;

use Drupal\KernelTests\KernelTestBase;
use Drupal\paragraphs_bundles_patterns\PatternPictureModules;
use Drupal\paragraphs_bundles_patterns\PatternRepository;
use PHPUnit\Framework\Attributes\CoversClass;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * A Pattern whose picture mode comes from a module that is off names it.
 */
#[CoversClass(PatternPictureModules::class)]
#[Group('paragraphs_bundles')]
#[RunTestsInSeparateProcesses]
final class PatternPictureModulesTest extends KernelTestBase {

  /**
   * {@inheritdoc}
   *
   * @var list<string>
   */
  protected static $modules = [
    'system',
    'user',
    'field',
    'text',
    'filter',
    'file',
    'image',
    'breakpoint',
    'responsive_image',
    'link',
    'options',
    'views',
    'media',
    'media_library',
    'block',
    'block_content',
    'node',
    'entity_reference_revisions',
    'paragraphs',
    'field_group',
    'paragraphs_bundles',
    'paragraphs_bundles_patterns',
    'paragraph_bundle_image',
  ];

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    // Bundle modules create paragraph field storage when they install.
    $this->installEntitySchema('paragraph');
    // Installing a bundle module saves paragraph types that ship a default
    // icon, and Paragraphs looks that icon up as a file entity.
    $this->installEntitySchema('file');
    $this->installSchema('file', ['file_usage']);
  }

  /**
   * Ticket draws its picture in pb_media_card, shipped by the Card module.
   */
  public function testCardModuleIsNamedWhileOff(): void {
    $ticket = $this->container->get(PatternRepository::class)->get('image_bundle', 'ticket');
    $this->assertNotNull($ticket);
    $this->assertSame('pb_media_card', $ticket['pictures']['image_bundle.pb_content_image']['view_mode']);
    $missing = $this->container->get(PatternPictureModules::class)->missing($ticket);
    $this->assertSame(['Paragraph Bundle Card'], $missing);
  }

  /**
   * Once the owning module is on, nothing is missing.
   */
  public function testNothingMissingWhenOwnerIsOn(): void {
    $this->container->get('module_installer')->install(['paragraph_bundle_card']);
    $ticket = $this->container->get(PatternRepository::class)->get('image_bundle', 'ticket');
    $this->assertNotNull($ticket);
    $this->assertSame([], $this->container->get(PatternPictureModules::class)->missing($ticket));
  }

  /**
   * A Pattern drawn by the Image module's own modes needs nothing more.
   */
  public function testImageModesNeedNoExtraModule(): void {
    $repository = $this->container->get(PatternRepository::class);
    $checked = 0;
    foreach ($repository->forBundle('image_bundle') as $pattern) {
      $modes = array_column($pattern['pictures'], 'view_mode');
      if ($modes !== [] && array_diff($modes, ['pb_media_responsive_narrow', 'pb_media_responsive_wide']) === []) {
        $checked++;
        $this->assertSame([], $this->container->get(PatternPictureModules::class)->missing($pattern));
      }
    }
    $this->assertGreaterThan(0, $checked);
  }

}
