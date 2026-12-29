<?php

declare(strict_types=1);

namespace Drupal\paragraphs_bundles_patterns;

use Drupal\Core\Extension\ModuleExtensionList;
use Drupal\Core\Extension\ModuleHandlerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * Names the modules a Pattern's picture slots need that are not turned on.
 *
 * A picture slot names a media view mode and an image style. Each is shipped
 * as a config file by one `paragraph_bundle_*` module; that file's location is
 * the one source of which module owns it, so nothing here repeats it. Without
 * the owning module the picture binder has no mode to draw the slot with and
 * the picture would come out at its original size, which no Pattern may do.
 *
 * @phpstan-import-type PatternDefinition from \Drupal\paragraphs_bundles_patterns\PatternRepository
 */
final class PatternPictureModules {

  /**
   * Only modules with this prefix ship picture config.
   *
   * Check C3 of scripts/check-pattern-pictures.py enforces it.
   */
  public const OWNER_PREFIX = 'paragraph_bundle_';

  /**
   * Owning module names by config file name, memoized for the request.
   *
   * @var array<string, list<string>>
   */
  private array $owners = [];

  public function __construct(
    private readonly ModuleExtensionList $moduleExtensionList,
    private readonly ModuleHandlerInterface $moduleHandler,
    #[Autowire(param: 'app.root')]
    private readonly string $appRoot,
  ) {}

  /**
   * Lists the modules to turn on before a Pattern's pictures can be drawn.
   *
   * @param PatternDefinition $pattern
   *   The Pattern.
   *
   * @return list<string>
   *   Module names as people see them; empty when every owner is on, or when
   *   no module ships the file (a site's own mode is not ours to name).
   */
  public function missing(array $pattern): array {
    $files = [];
    foreach ($pattern['pictures'] ?? [] as $picture) {
      if ($picture['view_mode'] !== '') {
        $files[] = 'core.entity_view_display.media.pb_media_image.' . $picture['view_mode'] . '.yml';
      }
      $files[] = ($picture['responsive'] ? 'responsive_image.styles.' : 'image.style.') . $picture['style'] . '.yml';
    }
    $info = $this->moduleExtensionList->getAllAvailableInfo();
    $missing = [];
    foreach (array_unique($files) as $file) {
      $owners = $this->ownersOf($file);
      if ($owners === [] || array_filter($owners, $this->moduleHandler->moduleExists(...)) !== []) {
        continue;
      }
      foreach ($owners as $module) {
        $label = $info[$module]['name'] ?? $module;
        $missing[] = is_scalar($label) || $label instanceof \Stringable ? (string) $label : $module;
      }
    }
    return array_values(array_unique($missing));
  }

  /**
   * Finds the modules that ship a config file, enabled or not.
   *
   * @param string $file
   *   The config file name.
   *
   * @return list<string>
   *   Module machine names.
   */
  private function ownersOf(string $file): array {
    if (isset($this->owners[$file])) {
      return $this->owners[$file];
    }
    $owners = [];
    foreach ($this->moduleExtensionList->getList() as $name => $extension) {
      if (!str_starts_with($name, self::OWNER_PREFIX)) {
        continue;
      }
      foreach (['optional', 'install'] as $folder) {
        if (is_file($this->appRoot . '/' . $extension->getPath() . '/config/' . $folder . '/' . $file)) {
          $owners[] = $name;
          break;
        }
      }
    }
    return $this->owners[$file] = $owners;
  }

}
