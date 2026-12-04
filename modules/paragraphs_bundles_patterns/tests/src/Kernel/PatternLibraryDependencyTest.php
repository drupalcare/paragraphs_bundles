<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles_patterns\Kernel;

use Drupal\Core\Cache\CacheBackendInterface;
use Drupal\Core\Cache\MemoryBackend;
use Drupal\Core\Extension\ModuleExtensionList;
use Drupal\KernelTests\KernelTestBase;
use Drupal\paragraphs_bundles_patterns\Hook\PatternHooks;
use Drupal\paragraphs_bundles_patterns\PatternInserter;
use Drupal\paragraphs_bundles_patterns\PatternPicker;
use Drupal\paragraphs_bundles_patterns\PatternRepository;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * A Pattern's declared libraries are filtered, install-checked and merged.
 *
 * The fixture Patterns live in the paragraph_bundle_patterns_test module. The
 * repository is built here with a module list that points the Patterns module
 * path at that fixture, so the real Pattern list is never changed. The same
 * test module is the "bundle module" whose library a fixture Pattern declares.
 */
#[Group('paragraphs_bundles')]
#[RunTestsInSeparateProcesses]
final class PatternLibraryDependencyTest extends KernelTestBase {

  /**
   * The fixture bundle module, which is also the fixture's home.
   */
  private const FIXTURE_MODULE = 'paragraph_bundle_patterns_test';

  /**
   * The fixture module's own library, as a Pattern declares it.
   */
  private const FIXTURE_LIBRARY = 'paragraph_bundle_patterns_test/paragraph-bundle-patterns-test';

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
    'menu_ui',
    'node',
    'entity_reference_revisions',
    'paragraphs',
    'field_group',
    'paragraphs_bundles',
  ];

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    $this->installEntitySchema('user');
    $this->installEntitySchema('node');
    $this->installEntitySchema('paragraph');
    $this->installEntitySchema('file');
    $this->installSchema('file', ['file_usage']);
    $this->installSchema('user', ['users_data']);
    $this->installEntitySchema('block_content');
    $this->installEntitySchema('media');
    $this->installConfig(['system']);
    $this->container->get('module_installer')->install(['paragraphs_bundles_patterns']);
  }

  /**
   * An id outside LIBRARY_PATTERN is dropped; allowed ids are kept once.
   */
  public function testUnknownIdsAreDropped(): void {
    $repository = $this->repository($this->newCache());
    $pattern = $repository->get('test_bundle', 'scripted');
    $this->assertNotNull($pattern, 'The fixture Pattern is found: the fixture path is wrong otherwise.');
    $this->assertSame([
      'paragraphs_bundles/widget',
      'paragraphs_bundles/motion',
      self::FIXTURE_LIBRARY,
      'paragraph_bundle_absent/paragraph-bundle-absent',
    ], $pattern['libraries']);
  }

  /**
   * The Pattern library depends on base, core and the declared libraries once.
   */
  public function testDependenciesAreMerged(): void {
    $libraries = $this->hooks($this->repository($this->newCache()))->libraryInfoBuild();

    $scripted = $libraries['pattern.test_bundle.scripted']['dependencies'] ?? NULL;
    $this->assertSame([
      'paragraphs_bundles_patterns/base',
      'core/drupal',
      'core/once',
      'paragraphs_bundles/widget',
      'paragraphs_bundles/motion',
    ], $scripted, 'Shared ids are kept; a bundle id whose module is off is not.');
    $this->assertSame(array_values(array_unique((array) $scripted)), $scripted, 'No dependency is listed twice.');

    // No script: nothing it could need beyond the Pattern base.
    $this->assertSame(['paragraphs_bundles_patterns/base'], $libraries['pattern.test_bundle.still']['dependencies'] ?? NULL);
    $this->assertArrayNotHasKey('js', $libraries['pattern.test_bundle.still']);
  }

  /**
   * A bundle module installed after discovery was cached adds its library.
   */
  public function testBundleInstalledAfterDiscoveryIsCached(): void {
    // One cache object outlives the container rebuild of the install below, as
    // the database-backed cache.discovery bin does on a site. The kernel test
    // container's memory bins are rebuilt with it, so they cannot stand in.
    $cache = $this->newCache();
    $repository = $this->repository($cache);
    $pattern = $repository->get('test_bundle', 'scripted');
    $this->assertNotNull($pattern);
    $this->assertFalse($this->container->get('module_handler')->moduleExists(self::FIXTURE_MODULE));
    $this->assertNotContains(self::FIXTURE_LIBRARY, $repository->dependencies($pattern));

    $this->container->get('module_installer')->install([self::FIXTURE_MODULE]);
    $this->assertTrue($this->container->get('module_handler')->moduleExists(self::FIXTURE_MODULE));

    // A repository that reads the cached definitions only: it must not
    // discover again, or the test would not prove the cached case.
    $cached = $this->repository($cache, FALSE);
    $pattern = $cached->get('test_bundle', 'scripted');
    $this->assertNotNull($pattern, 'The definitions come from the cache.');
    $this->assertSame([
      'paragraphs_bundles/widget',
      'paragraphs_bundles/motion',
      self::FIXTURE_LIBRARY,
    ], $cached->dependencies($pattern));

    $libraries = $this->hooks($cached)->libraryInfoBuild();
    $this->assertSame([
      'paragraphs_bundles_patterns/base',
      'core/drupal',
      'core/once',
      'paragraphs_bundles/widget',
      'paragraphs_bundles/motion',
      self::FIXTURE_LIBRARY,
    ], $libraries['pattern.test_bundle.scripted']['dependencies'] ?? NULL);
  }

  /**
   * Returns a cache bin owned by the test, not by the container.
   */
  private function newCache(): CacheBackendInterface {
    return new MemoryBackend($this->container->get('datetime.time'));
  }

  /**
   * Builds a repository that reads the fixture Patterns.
   *
   * @param \Drupal\Core\Cache\CacheBackendInterface $cache
   *   The definitions cache.
   * @param bool $discover
   *   FALSE when the definitions must come from the cache: reading the module
   *   path then fails the test.
   */
  private function repository(CacheBackendInterface $cache, bool $discover = TRUE): PatternRepository {
    $list = $this->createMock(ModuleExtensionList::class);
    if ($discover) {
      $list->expects($this->atLeastOnce())
        ->method('getPath')
        ->with('paragraphs_bundles_patterns')
        ->willReturn(dirname(__DIR__, 2) . '/modules/' . self::FIXTURE_MODULE);
    }
    else {
      $list->expects($this->never())->method('getPath');
    }
    return new PatternRepository($list, $cache, $this->container->get('module_handler'));
  }

  /**
   * Builds the library hook around a repository.
   */
  private function hooks(PatternRepository $repository): PatternHooks {
    return new PatternHooks(
      $repository,
      $this->container->get(PatternInserter::class),
      $this->container->get(PatternPicker::class),
      $this->container->get('current_user'),
    );
  }

}
