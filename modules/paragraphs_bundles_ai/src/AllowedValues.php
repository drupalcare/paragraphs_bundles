<?php

declare(strict_types=1);

namespace Drupal\paragraphs_bundles_ai;

use Drupal\Core\Field\FieldStorageDefinitionInterface;
use Drupal\options\OptionsAllowedValuesInterface;

/**
 * Reads a list field's allowed values on every supported core version.
 *
 * Drupal 11.5 deprecated options_allowed_values() in favour of the
 * OptionsAllowedValuesInterface service, which 11.3 and 11.4 do not have.
 * This uses the service where it exists and the function otherwise, so the
 * module raises no deprecation on 11.5+ and still works on 11.3.
 *
 * @see https://www.drupal.org/node/3572185
 */
final class AllowedValues {

  /**
   * Returns the allowed values of a list field storage.
   *
   * @param \Drupal\Core\Field\FieldStorageDefinitionInterface $storage
   *   The field storage.
   *
   * @return array<int|string, mixed>
   *   Stored value => label, or an empty array when the options module is off.
   */
  public static function of(FieldStorageDefinitionInterface $storage): array {
    if (interface_exists(OptionsAllowedValuesInterface::class) && \Drupal::hasService(OptionsAllowedValuesInterface::class)) {
      $service = \Drupal::service(OptionsAllowedValuesInterface::class);
      assert($service instanceof OptionsAllowedValuesInterface);
      return $service->getAllowedValues($storage);
    }
    return function_exists('options_allowed_values') ? options_allowed_values($storage) : [];
  }

}
