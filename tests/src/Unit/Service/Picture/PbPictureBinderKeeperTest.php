<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles\Unit\Service\Picture;

use Drupal\Core\Cache\Context\CacheContextsManager;
use Drupal\Core\DependencyInjection\ContainerBuilder;
use Drupal\Core\Entity\Display\EntityViewDisplayInterface;
use Drupal\Core\Entity\EntityDisplayRepositoryInterface;
use Drupal\Core\Entity\EntityTypeManagerInterface;
use Drupal\Core\Entity\EntityViewBuilderInterface;
use Drupal\Core\Field\FieldDefinitionInterface;
use Drupal\Core\Field\FieldItemListInterface;
use Drupal\Core\Field\FieldStorageDefinitionInterface;
use Drupal\Core\Language\LanguageInterface;
use Drupal\media\MediaInterface;
use Drupal\paragraphs\ParagraphInterface;
use Drupal\paragraphs_bundles\Service\Picture\PbPictureBinder;
use Drupal\paragraphs_bundles\Service\Picture\PbPictureMapProviderInterface;
use Drupal\paragraphs_bundles\Service\Picture\PbPictureViewModeKeeperInterface;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\TestCase;

/**
 * A media view mode a keeper claims is not re-drawn in a Pattern's mode.
 *
 * Measured on hx-cover 2026-12-01: hero_bundle's pb_content_image was set to
 * the APEX mode pb_apex_wide, and the binder re-drew it in the keyline
 * Pattern's pb_media_responsive_wide. A keeper (Paragraphs Bundles APEX
 * registers one) now keeps the display's choice. Without a keeper, base PB
 * behaves as before.
 *
 * Extends PHPUnit's TestCase: this suite runs with no Drupal bootstrap, so
 * UnitTestCase is not autoloadable (see PbApexRequirementsTest).
 *
 * @group paragraphs_bundles
 */
#[Group('paragraphs_bundles')]
final class PbPictureBinderKeeperTest extends TestCase {

  private const FIELD = 'pb_content_image';

  private const DISPLAY_TAG = 'config:core.entity_view_display.paragraph.hero_bundle.default';

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    // Cache::mergeContexts() asserts its tokens through this service.
    $contexts = $this->createMock(CacheContextsManager::class);
    $contexts->method('assertValidTokens')->willReturn(TRUE);
    $container = new ContainerBuilder();
    $container->set('cache_contexts_manager', $contexts);
    \Drupal::setContainer($container);
  }

  /**
   * {@inheritdoc}
   */
  protected function tearDown(): void {
    \Drupal::unsetContainer();
    parent::tearDown();
  }

  /**
   * A keeper claims the display's mode: the field is left as drawn.
   */
  public function testKeptModeIsNotRedrawn(): void {
    $binder = $this->binder(FALSE);
    $binder->addViewModeKeeper($this->keeper(['pb_apex_wide']));
    $build = $this->build('pb_apex_wide');

    $binder->bind($build, $this->paragraph(), $this->display('pb_apex_wide'), 'default');

    $this->assertSame('pb_apex_wide', $build[self::FIELD][0]['#view_mode']);
    $this->assertContains(self::DISPLAY_TAG, $build[self::FIELD]['#cache']['tags']);
  }

  /**
   * A mode no keeper claims follows the Pattern.
   */
  public function testUnclaimedModeFollowsPattern(): void {
    $binder = $this->binder(TRUE);
    $binder->addViewModeKeeper($this->keeper(['pb_apex_wide']));
    $build = $this->build('pb_media_card');

    $binder->bind($build, $this->paragraph(), $this->display('pb_media_card'), 'default');

    $this->assertSame('redrawn', $build[self::FIELD][0]['#marker']);
    $this->assertContains(self::DISPLAY_TAG, $build[self::FIELD]['#cache']['tags']);
  }

  /**
   * With no keeper registered, base PB re-draws as it always did.
   */
  public function testNoKeeperKeepsOldBehaviour(): void {
    $binder = $this->binder(TRUE);
    $build = $this->build('pb_apex_wide');

    $binder->bind($build, $this->paragraph(), $this->display('pb_apex_wide'), 'default');

    $this->assertSame('redrawn', $build[self::FIELD][0]['#marker']);
  }

  /**
   * Builds the binder with one Pattern that names pb_media_responsive_wide.
   *
   * @param bool $expect_redraw
   *   Whether the media view builder must be called exactly once.
   */
  private function binder(bool $expect_redraw): PbPictureBinder {
    $builder = $this->createMock(EntityViewBuilderInterface::class);
    $builder->method('view')->willReturn(['#marker' => 'redrawn']);
    $manager = $this->createMock(EntityTypeManagerInterface::class);
    $manager->expects($expect_redraw ? $this->once() : $this->never())
      ->method('getViewBuilder')->with('media')->willReturn($builder);
    $repository = $this->createMock(EntityDisplayRepositoryInterface::class);
    $repository->method('getViewModeOptionsByBundle')
      ->willReturn(['pb_media_responsive_wide' => 'Wide']);

    $binder = new PbPictureBinder($manager, $repository);
    $binder->addProvider(new class() implements PbPictureMapProviderInterface {

      /**
       * {@inheritdoc}
       */
      public function slots(): array {
        return ['hero_bundle.pb_content_image'];
      }

      /**
       * {@inheritdoc}
       */
      public function pictures(string $bundle, string $class): ?array {
        if ($class !== 'pb-pattern-keyline') {
          return NULL;
        }
        return [
          'hero_bundle.pb_content_image' => [
            'style' => '',
            'responsive' => TRUE,
            'view_mode' => 'pb_media_responsive_wide',
          ],
        ];
      }

    });
    return $binder;
  }

  /**
   * Returns a keeper that claims the given modes.
   *
   * @param list<string> $modes
   *   Media view mode ids.
   */
  private function keeper(array $modes): PbPictureViewModeKeeperInterface {
    return new class($modes) implements PbPictureViewModeKeeperInterface {

      /**
       * Constructs the keeper.
       *
       * @param list<string> $modes
       *   Media view mode ids.
       */
      public function __construct(private readonly array $modes) {}

      /**
       * {@inheritdoc}
       */
      public function keepsViewMode(string $view_mode): bool {
        return in_array($view_mode, $this->modes, TRUE);
      }

    };
  }

  /**
   * Returns the field render array the display drew.
   *
   * @return array<string, mixed>
   *   The build.
   */
  private function build(string $mode): array {
    $language = $this->createMock(LanguageInterface::class);
    $language->method('getId')->willReturn('en');
    $media = $this->createMock(MediaInterface::class);
    $media->method('bundle')->willReturn('pb_media_image');
    $media->method('language')->willReturn($language);
    return [self::FIELD => [0 => ['#media' => $media, '#view_mode' => $mode]]];
  }

  /**
   * Returns a hero_bundle paragraph carrying the keyline Pattern class.
   */
  private function paragraph(): ParagraphInterface {
    $classes = $this->createMock(FieldItemListInterface::class);
    $classes->method('getString')->willReturn('pb-pattern-keyline');
    $storage = $this->createMock(FieldStorageDefinitionInterface::class);
    $storage->method('getSetting')->willReturnMap([['target_type', 'media']]);
    $definition = $this->createMock(FieldDefinitionInterface::class);
    $definition->method('getFieldStorageDefinition')->willReturn($storage);

    $paragraph = $this->createMock(ParagraphInterface::class);
    $paragraph->method('bundle')->willReturn('hero_bundle');
    $paragraph->method('hasField')->willReturn(TRUE);
    $paragraph->method('get')->with(PbPictureBinder::CLASS_FIELD)->willReturn($classes);
    $paragraph->method('getFieldDefinition')->willReturn($definition);
    return $paragraph;
  }

  /**
   * Returns a display whose media field formatter draws the given mode.
   */
  private function display(string $mode): EntityViewDisplayInterface {
    $component = [
      'type' => 'entity_reference_entity_view',
      'settings' => ['view_mode' => $mode],
    ];
    $display = $this->createMock(EntityViewDisplayInterface::class);
    $display->method('getComponents')->willReturn([self::FIELD => $component]);
    $display->method('getComponent')->willReturnMap([[self::FIELD, $component]]);
    $display->method('getCacheTags')->willReturn([self::DISPLAY_TAG]);
    $display->method('getCacheContexts')->willReturn([]);
    $display->method('getCacheMaxAge')->willReturn(-1);
    return $display;
  }

}
