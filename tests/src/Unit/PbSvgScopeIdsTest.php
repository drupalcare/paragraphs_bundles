<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles\Unit;

use Drupal\paragraphs_bundles\Service\Svg\PbSvgLibrary;
use PHPUnit\Framework\Attributes\CoversNothing;
use PHPUnit\Framework\TestCase;

/**
 * One SVG file shown twice on a page keeps its internal ids unique.
 *
 * WHY THIS EXISTS. Measured 2026-12-25 with the W3C Nu HTML Checker on the
 * APEX Corporate demo: the Partners page showed one theme SVG in the hero and
 * again in a section, so its three clip-path ids appeared twice. PbSvgLibrary
 * now adds a suffix per paragraph to each id and to every reference to it.
 */
#[CoversNothing]
final class PbSvgScopeIdsTest extends TestCase {

  /**
   * Calls the private helper.
   */
  private static function scope(string $svg, string $suffix): string {
    $method = new \ReflectionMethod(PbSvgLibrary::class, 'scopeIds');
    return (string) $method->invoke(NULL, $svg, $suffix);
  }

  /**
   * Ids and the references that point at them get the suffix.
   */
  public function testIdsAndReferencesAreRenamed(): void {
    $svg = '<svg><defs><clipPath id="c1"><circle r="2"/></clipPath><linearGradient id="g"/></defs>'
      . '<g clip-path="url(#c1)" fill="url(\'#g\')"><use href="#c1"/></g></svg>';
    $out = self::scope($svg, 'ab12');
    $this->assertStringContainsString('id="c1-ab12"', $out);
    $this->assertStringContainsString('id="g-ab12"', $out);
    $this->assertStringContainsString('url(#c1-ab12)', $out);
    $this->assertStringContainsString("url('#g-ab12')", $out);
    $this->assertStringContainsString('href="#c1-ab12"', $out);
    $this->assertStringNotContainsString('id="c1"', $out);
  }

  /**
   * Two scopes give two different id sets; no ids means no change.
   */
  public function testScopesDifferAndPlainSvgIsUntouched(): void {
    $svg = '<svg><clipPath id="c"/><g clip-path="url(#c)"/></svg>';
    $this->assertNotSame(self::scope($svg, 'aaaa'), self::scope($svg, 'bbbb'));
    $plain = '<svg data-id="x"><path d="M0 0"/><a href="#top"/></svg>';
    $this->assertSame($plain, self::scope($plain, 'aaaa'));
  }

}
