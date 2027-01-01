<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles\Kernel;

use Drupal\Component\Serialization\Yaml;
use Drupal\field\Entity\FieldConfig;
use Drupal\field\Entity\FieldStorageConfig;
use Drupal\KernelTests\KernelTestBase;
use Drupal\paragraphs\Entity\ParagraphsType;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * The grid update replaces the one help text that was wrong, and no other.
 */
#[Group('paragraphs_bundles')]
#[RunTestsInSeparateProcesses]
final class PbGridHelpUpdateTest extends KernelTestBase {

  /**
   * The text shipped until 2.2.1, with the wrong column counts.
   */
  private const string WRONG = 'Use them to adjust the grid layout for a particular screen or device size. Dynamically adjusts the grid layout for screens larger than 36rem, even column counts (4, 6, 8, 10, 12) display as 2 columns, and odd column counts (3, 5, 7, 9, 11) display as 3 columns.';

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
    'paragraph_bundle_grid',
  ];

  /**
   * Runs the update on each text a site can hold.
   */
  public function testOnlyTheWrongTextIsReplaced(): void {
    $this->installEntitySchema('user');
    $this->installEntitySchema('paragraph');
    // A PB hook creates fields when a bundle appears.
    $this->installEntitySchema('file');
    $this->installEntitySchema('media');
    $this->installConfig(['system', 'field']);
    ParagraphsType::create(['id' => 'grid_bundle', 'label' => 'Grid'])->save();
    // The same hook may have made the field already.
    if (FieldStorageConfig::loadByName('paragraph', 'pb_display_grid_breakpoints') === NULL) {
      FieldStorageConfig::create([
        'field_name' => 'pb_display_grid_breakpoints',
        'entity_type' => 'paragraph',
        'type' => 'string',
      ])->save();
    }
    if (FieldConfig::loadByName('paragraph', 'grid_bundle', 'pb_display_grid_breakpoints') === NULL) {
      FieldConfig::create([
        'field_name' => 'pb_display_grid_breakpoints',
        'entity_type' => 'paragraph',
        'bundle' => 'grid_bundle',
      ])->save();
    }

    $module = $this->root . '/' . $this->container->get('extension.list.module')->getPath('paragraph_bundle_grid');
    $shipped = Yaml::decode((string) file_get_contents($module . '/config/optional/field.field.paragraph.grid_bundle.pb_display_grid_breakpoints.yml'))['description'];
    $this->assertNotSame(self::WRONG, $shipped);
    $this->assertContains('paragraph_bundle_grid_post_update_breakpoints_help', $this->container->get('update.post_update_registry')->getUpdateFunctions('paragraph_bundle_grid'));

    $older = 'Use them to adjust the grid layout for a particular screen or device size.';
    $cases = [
      [self::WRONG, $shipped, '1 updated'],
      [$older, $older, '1 kept'],
      ['Our own words.', 'Our own words.', '1 kept'],
      [$shipped, $shipped, '1 already current'],
    ];
    foreach ($cases as [$before, $after, $message]) {
      FieldConfig::loadByName('paragraph', 'grid_bundle', 'pb_display_grid_breakpoints')->setDescription($before)->save();
      $this->assertStringContainsString($message, paragraph_bundle_grid_post_update_breakpoints_help());
      $this->assertSame($after, FieldConfig::loadByName('paragraph', 'grid_bundle', 'pb_display_grid_breakpoints')->getDescription());
    }
  }

}
