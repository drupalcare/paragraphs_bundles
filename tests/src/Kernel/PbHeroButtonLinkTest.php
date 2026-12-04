<?php

declare(strict_types=1);

namespace Drupal\Tests\paragraphs_bundles\Kernel;

use Drupal\KernelTests\KernelTestBase;
use Drupal\paragraphs\Entity\Paragraph;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Hero: the "Button link" field, its markup and its post-update (O4).
 */
#[Group('paragraphs_bundles')]
#[RunTestsInSeparateProcesses]
final class PbHeroButtonLinkTest extends KernelTestBase {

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
    'entity_reference_revisions',
    'paragraphs',
    'field_group',
    'paragraphs_bundles',
    'paragraph_bundle_image',
    'paragraph_bundle_hero',
  ];

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    $this->installEntitySchema('user');
    $this->installEntitySchema('paragraph');
    // Paragraph types ship a default icon, which is a file entity.
    $this->installEntitySchema('file');
    $this->installSchema('file', ['file_usage']);
    $this->installEntitySchema('media');
    $this->installConfig(['system', 'filter']);
    $this->container->get('config.installer')->installOptionalConfig();
  }

  /**
   * Renders one hero.
   *
   * @param array<string, mixed> $values
   *   Field values.
   */
  private function renderHero(array $values): string {
    // The given values come first, so a title passed in replaces the default.
    $paragraph = Paragraph::create($values + ['type' => 'hero_bundle', 'pb_content_title' => 'Welcome']);
    $paragraph->save();
    $build = $this->container->get('entity_type.manager')->getViewBuilder('paragraph')->view($paragraph);
    return (string) $this->container->get('renderer')->renderRoot($build);
  }

  /**
   * Without a button, the panel link wraps the text exactly as before.
   */
  public function testNoButtonKeepsPanelLink(): void {
    $html = $this->renderHero(['pb_content_image_link' => ['uri' => 'https://example.com/panel']]);
    $this->assertStringContainsString('class="pb-ui-row pb-ui-link"', $html);
    $this->assertStringContainsString('href="https://example.com/panel"', $html);
    $this->assertStringNotContainsString('pb-hero__button', $html);
    $this->assertStringNotContainsString('pb-hero__action', $html);
  }

  /**
   * A button prints after the body, and the panel link is not opened.
   */
  public function testButtonReplacesPanelLink(): void {
    $html = $this->renderHero([
      'pb_content_body' => ['value' => '<p>Body text</p>', 'format' => 'plain_text'],
      'pb_content_image_link' => ['uri' => 'https://example.com/panel'],
      'pb_content_link' => ['uri' => 'https://example.com/go', 'title' => 'Get started'],
    ]);
    $this->assertStringContainsString('class="button pb-hero__button"', $html);
    $this->assertStringContainsString('href="https://example.com/go"', $html);
    $this->assertStringContainsString('Get started', $html);
    $this->assertStringNotContainsString('pb-ui-link', $html);
    $this->assertStringNotContainsString('https://example.com/panel', $html);
    $this->assertGreaterThan(strpos($html, 'Body text'), strpos($html, 'pb-hero__button'));
    $this->assertNoNestedLinks($html);
  }

  /**
   * A tel: link is a valid button target.
   */
  public function testTelLinkIsAccepted(): void {
    $paragraph = Paragraph::create([
      'type' => 'hero_bundle',
      'pb_content_link' => ['uri' => 'tel:+15125550142', 'title' => 'Call us'],
    ]);
    // Only the link field is under test: the hero's required body and its
    // image-or-SVG rule report on other fields of this bare paragraph.
    $this->assertCount(0, $paragraph->validate()->getByField('pb_content_link'));
    $html = $this->renderHero(['pb_content_link' => ['uri' => 'tel:+15125550142', 'title' => 'Call us']]);
    $this->assertStringContainsString('href="tel:+15125550142"', $html);
  }

  /**
   * Empty link text falls back to "Read more" plus the hidden hero title.
   */
  public function testEmptyLabelFallsBack(): void {
    $html = $this->renderHero(['pb_content_link' => ['uri' => 'https://example.com/go']]);
    $this->assertStringContainsString('Read more<span class="visually-hidden">: Welcome</span>', $html);
  }

  /**
   * The hero reuses the shared storage and sits after Kicker in Content.
   */
  public function testConfigShipsForNewSites(): void {
    $etm = $this->container->get('entity_type.manager');
    $storage = $etm->getStorage('field_storage_config')->load('paragraph.pb_content_link');
    $this->assertNotNull($storage);
    // One storage, owned by paragraphs_bundles: the hero ships no copy.
    $hero_path = $this->container->get('extension.list.module')->getPath('paragraph_bundle_hero');
    $this->assertFileDoesNotExist($hero_path . '/config/optional/field.storage.paragraph.pb_content_link.yml');
    $field = $etm->getStorage('field_config')->load('paragraph.hero_bundle.pb_content_link');
    $this->assertNotNull($field);
    $this->assertSame(1, (int) $field->getSetting('title'));
    $form = $etm->getStorage('entity_form_display')->load('paragraph.hero_bundle.default');
    $component = $form->getComponent('pb_content_link');
    $this->assertNotNull($component);
    $this->assertGreaterThan($form->getComponent('pb_content_kicker')['weight'], $component['weight']);
    $children = $form->getThirdPartySetting('field_group', 'group_pb_tab_content')['children'];
    $this->assertSame('pb_content_link', end($children));
    $view = $etm->getStorage('entity_view_display')->load('paragraph.hero_bundle.default');
    $this->assertSame('link', $view->getComponent('pb_content_link')['type']);
  }

  /**
   * The post-update adds the field to a site without it, and runs twice.
   */
  public function testPostUpdateIsIdempotent(): void {
    $etm = $this->container->get('entity_type.manager');
    $etm->getStorage('field_config')->load('paragraph.hero_bundle.pb_content_link')->delete();
    $form = $etm->getStorage('entity_form_display')->load('paragraph.hero_bundle.default');
    $this->assertNull($form->getComponent('pb_content_link'));

    $this->container->get('module_handler')->loadInclude('paragraph_bundle_hero', 'php', 'paragraph_bundle_hero.post_update');
    $first = paragraph_bundle_hero_post_update_button_link();
    $this->assertStringContainsString('added', $first);
    $this->assertNotNull($etm->getStorage('field_config')->load('paragraph.hero_bundle.pb_content_link'));
    $this->assertNotNull($etm->getStorage('entity_form_display')->load('paragraph.hero_bundle.default')->getComponent('pb_content_link'));
    $this->assertNotNull($etm->getStorage('entity_view_display')->load('paragraph.hero_bundle.default')->getComponent('pb_content_link'));

    $second = paragraph_bundle_hero_post_update_button_link();
    $this->assertStringContainsString('nothing to do', $second);
  }

  /**
   * A site's customised form component and help text survive the post-update.
   */
  public function testCustomisedSettingsAreKept(): void {
    $etm = $this->container->get('entity_type.manager');
    $form = $etm->getStorage('entity_form_display')->load('paragraph.hero_bundle.default');
    $component = $form->getComponent('pb_content_link');
    $component['weight'] = 42;
    $component['settings']['placeholder_title'] = 'Custom placeholder';
    $form->setComponent('pb_content_link', $component)->save();
    $image_link = $etm->getStorage('field_config')->load('paragraph.hero_bundle.pb_content_image_link');
    $image_link->setDescription('My own help text.')->save();

    $this->container->get('module_handler')->loadInclude('paragraph_bundle_hero', 'php', 'paragraph_bundle_hero.post_update');
    $message = paragraph_bundle_hero_post_update_button_link();
    $this->assertStringContainsString('nothing to do', $message);

    $kept = $etm->getStorage('entity_form_display')->load('paragraph.hero_bundle.default')->getComponent('pb_content_link');
    $this->assertSame(42, (int) $kept['weight']);
    $this->assertSame('Custom placeholder', $kept['settings']['placeholder_title']);
    $this->assertSame('My own help text.', $etm->getStorage('field_config')->load('paragraph.hero_bundle.pb_content_image_link')->getDescription());
  }

  /**
   * Asserts that no <a> element opens inside another <a> element.
   */
  private function assertNoNestedLinks(string $html): void {
    $depth = 0;
    preg_match_all('#<(/?)a\b#i', $html, $matches, PREG_SET_ORDER);
    foreach ($matches as $match) {
      $depth += $match[1] === '/' ? -1 : 1;
      $this->assertLessThanOrEqual(1, $depth, 'A link opens inside another link.');
    }
  }

}
