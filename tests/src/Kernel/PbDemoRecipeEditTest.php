<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles\Kernel;

use Drupal\Core\Entity\Entity\EntityFormDisplay;
use Drupal\Core\Recipe\Recipe;
use Drupal\Core\Recipe\RecipeRunner;
use Drupal\KernelTests\KernelTestBase;
use Drupal\Tests\user\Traits\UserCreationTrait;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * The demo recipe leaves content an editor can change.
 */
#[Group('paragraphs_bundles')]
#[RunTestsInSeparateProcesses]
final class PbDemoRecipeEditTest extends KernelTestBase {

  use UserCreationTrait;

  /**
   * {@inheritdoc}
   *
   * @var list<string>
   */
  protected static $modules = ['system', 'user', 'field', 'text', 'filter', 'path_alias'];

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    $this->installEntitySchema('user');
    $this->installEntitySchema('path_alias');
    $this->installConfig(['system', 'user', 'field', 'filter']);

    // The importer creates the demo page as the administrator.
    $this->createUser([], NULL, TRUE);
  }

  /**
   * Applies the demo recipe.
   */
  private function applyRecipe(): void {
    $path = $this->container->get('extension.list.module')->getPath('paragraphs_bundles');
    RecipeRunner::processRecipe(Recipe::createFromDirectory($this->root . "/$path/recipes/paragraphs_bundles_demo"));
  }

  /**
   * A second run adds what is missing and leaves the rest as it is.
   */
  public function testSecondRunCompletesTheSite(): void {
    $this->applyRecipe();
    $displays = \Drupal::entityTypeManager()->getStorage('entity_form_display');
    $displays->load('paragraph.hero_bundle.default')->delete();
    $displays->resetCache();
    $this->assertNull($displays->load('paragraph.hero_bundle.default'));
    // Saved through the entity: paragraph types are cached in memory.
    \Drupal::entityTypeManager()->getStorage('paragraphs_type')->load('hero_bundle')->set('label', 'Our own name')->save();

    $this->applyRecipe();

    $manager = \Drupal::entityTypeManager();
    $restored = $manager->getStorage('entity_form_display')->load('paragraph.hero_bundle.default');
    $this->assertNotNull($restored, 'The missing form display is back.');
    $this->assertNotNull($restored->getComponent('pb_content_title'));
    $this->assertSame('Our own name', $manager->getStorage('paragraphs_type')->loadUnchanged('hero_bundle')->label(), 'A changed label is kept.');
    $this->assertCount(1, $manager->getStorage('node')->loadByProperties(['type' => 'pb_content']), 'The demo page is not created twice.');
  }

  /**
   * Every bundle of the demo page has its field widgets after the recipe ran.
   */
  public function testDemoContentHasWidgets(): void {
    $this->applyRecipe();

    $manager = \Drupal::entityTypeManager();
    $nodes = $manager->getStorage('node')->loadByProperties(['type' => 'pb_content']);
    $this->assertCount(1, $nodes);
    $display = EntityFormDisplay::collectRenderDisplay(reset($nodes), 'default');
    $this->assertFalse($display->isNew(), 'The node form display was imported.');
    $this->assertNotNull($display->getComponent('pb_content_type_body'), 'The node form has the Paragraph field.');

    $bundles = [];
    foreach ($manager->getStorage('paragraph')->loadMultiple() as $paragraph) {
      $bundles[$paragraph->bundle()] = $paragraph;
    }
    $this->assertNotSame([], $bundles, 'The demo page has paragraphs.');
    foreach ($bundles as $bundle => $paragraph) {
      $display = EntityFormDisplay::collectRenderDisplay($paragraph, 'default');
      $this->assertFalse($display->isNew(), "$bundle has its form display.");
      foreach (array_keys($paragraph->getFieldDefinitions()) as $field) {
        if (str_starts_with($field, 'pb_content_') && !$paragraph->get($field)->isEmpty()) {
          $this->assertNotNull($display->getComponent($field), "$bundle: $field, used by the demo, has a widget.");
        }
      }
    }
  }

}
