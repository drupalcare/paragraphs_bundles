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
use Drupal\paragraphs_bundles\Service\Picture\PbPictureViewModeMapperInterface;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\TestCase;

/**
 * A mapper's mode replaces a Pattern's mode where the media type has it.
 *
 * Order: the mapped mode, then the Pattern's mode, then the bundle display.
 * A keeper still wins over both.
 *
 * Extends PHPUnit's TestCase: this suite runs with no Drupal bootstrap, so
 * UnitTestCase is not autoloadable (see PbApexRequirementsTest).
 *
 * @group paragraphs_bundles
 */
#[Group('paragraphs_bundles')]
final class PbPictureBinderMapperTest extends TestCase {

  private const FIELD = 'pb_content_image';

  private const PATTERN_MODE = 'pb_media_responsive_wide';

  private const MAPPED_MODE = 'pb_apex_wide';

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
   * The mapped mode exists for the media type: it is drawn in that mode.
   */
  public function testMappedModeIsUsed(): void {
    $binder = $this->binder([self::PATTERN_MODE, self::MAPPED_MODE], TRUE);
    $binder->addViewModeMapper($this->mapper([self::PATTERN_MODE => self::MAPPED_MODE]));
    $build = $this->build('pb_media_card');

    $binder->bind($build, $this->paragraph(), $this->display('pb_media_card'), 'default');

    $this->assertSame(self::MAPPED_MODE, $build[self::FIELD][0]['#marker']);
  }

  /**
   * The mapped mode is missing for the media type: the Pattern's mode is used.
   */
  public function testMissingMappedModeFallsBackToPatternMode(): void {
    $binder = $this->binder([self::PATTERN_MODE], TRUE);
    $binder->addViewModeMapper($this->mapper([self::PATTERN_MODE => self::MAPPED_MODE]));
    $build = $this->build('pb_media_card');

    $binder->bind($build, $this->paragraph(), $this->display('pb_media_card'), 'default');

    $this->assertSame(self::PATTERN_MODE, $build[self::FIELD][0]['#marker']);
  }

  /**
   * Neither mode exists for the media type: the bundle display is kept.
   */
  public function testNoModeKeepsBundleDisplay(): void {
    $binder = $this->binder([], FALSE);
    $binder->addViewModeMapper($this->mapper([self::PATTERN_MODE => self::MAPPED_MODE]));
    $build = $this->build('pb_media_card');

    $binder->bind($build, $this->paragraph(), $this->display('pb_media_card'), 'default');

    $this->assertSame('pb_media_card', $build[self::FIELD][0]['#view_mode']);
    $this->assertArrayNotHasKey('#marker', $build[self::FIELD][0]);
  }

  /**
   * An item already drawn in the mapped mode is not drawn again.
   */
  public function testItemAlreadyInMappedModeIsLeft(): void {
    $binder = $this->binder([self::PATTERN_MODE, self::MAPPED_MODE], FALSE);
    $binder->addViewModeMapper($this->mapper([self::PATTERN_MODE => self::MAPPED_MODE]));
    $build = $this->build(self::MAPPED_MODE);

    $binder->bind($build, $this->paragraph(), $this->display('pb_media_card'), 'default');

    $this->assertArrayNotHasKey('#marker', $build[self::FIELD][0]);
  }

  /**
   * A keeper still wins: the display's own mode is kept despite a mapper.
   */
  public function testKeeperWinsOverMapper(): void {
    $binder = $this->binder([self::PATTERN_MODE, self::MAPPED_MODE], FALSE);
    $binder->addViewModeMapper($this->mapper([self::PATTERN_MODE => self::MAPPED_MODE]));
    $binder->addViewModeKeeper($this->keeper(['pb_apex_narrow']));
    $build = $this->build('pb_apex_narrow');

    $binder->bind($build, $this->paragraph(), $this->display('pb_apex_narrow'), 'default');

    $this->assertSame('pb_apex_narrow', $build[self::FIELD][0]['#view_mode']);
    $this->assertArrayNotHasKey('#marker', $build[self::FIELD][0]);
  }

  /**
   * A mapper that does not name the mode leaves the Pattern's mode.
   */
  public function testUnmappedModeKeepsPatternMode(): void {
    $binder = $this->binder([self::PATTERN_MODE, self::MAPPED_MODE], TRUE);
    $binder->addViewModeMapper($this->mapper(['pb_media_card' => 'pb_apex_card']));
    $build = $this->build('pb_media_card');

    $binder->bind($build, $this->paragraph(), $this->display('pb_media_card'), 'default');

    $this->assertSame(self::PATTERN_MODE, $build[self::FIELD][0]['#marker']);
  }

  /**
   * Builds the binder with one Pattern that names the wide PB mode.
   *
   * @param list<string> $modes
   *   The media view modes the media type has a display for.
   * @param bool $expect_redraw
   *   Whether the media view builder must be called exactly once.
   */
  private function binder(array $modes, bool $expect_redraw): PbPictureBinder {
    $builder = $this->createMock(EntityViewBuilderInterface::class);
    $builder->method('view')->willReturnCallback(
      static fn (MediaInterface $media, string $view_mode): array => ['#marker' => $view_mode],
    );
    $manager = $this->createMock(EntityTypeManagerInterface::class);
    $manager->expects($expect_redraw ? $this->once() : $this->never())
      ->method('getViewBuilder')->with('media')->willReturn($builder);
    $repository = $this->createMock(EntityDisplayRepositoryInterface::class);
    $repository->method('getViewModeOptionsByBundle')
      ->willReturn(array_fill_keys($modes, 'Label'));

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
        if ($class !== 'pb-pattern-banner') {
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
   * Returns a mapper with a fixed map.
   *
   * @param array<string, string> $map
   *   Pattern mode to replacement mode.
   */
  private function mapper(array $map): PbPictureViewModeMapperInterface {
    return new class($map) implements PbPictureViewModeMapperInterface {

      /**
       * Constructs the mapper.
       *
       * @param array<string, string> $map
       *   Pattern mode to replacement mode.
       */
      public function __construct(private readonly array $map) {}

      /**
       * {@inheritdoc}
       */
      public function mapViewMode(string $view_mode): ?string {
        return $this->map[$view_mode] ?? NULL;
      }

    };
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
   * Returns a hero_bundle paragraph carrying the banner Pattern class.
   */
  private function paragraph(): ParagraphInterface {
    $classes = $this->createMock(FieldItemListInterface::class);
    $classes->method('getString')->willReturn('pb-pattern-banner');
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
    $display->method('getCacheTags')->willReturn(['config:core.entity_view_display.paragraph.hero_bundle.default']);
    $display->method('getCacheContexts')->willReturn([]);
    $display->method('getCacheMaxAge')->willReturn(-1);
    return $display;
  }

}
