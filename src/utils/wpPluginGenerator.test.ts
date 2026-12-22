import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWordPressPluginFiles } from './wpPluginGenerator';
import { DEFAULT_PLUGIN_CONFIG, SEED_FORMS } from './seedData';

test('generates complete WordPress 6.8+ v1.9.0 plugin file set with native wp-admin SPA, Repeater field, upgraded Block API v3 Gutenberg block, REST CRUD, and importers', () => {
  const files = generateWordPressPluginFiles(DEFAULT_PLUGIN_CONFIG, SEED_FORMS);
  const paths = files.map((f) => f.path);

  assert.ok(paths.includes('formaforge/formaforge.php'));
  assert.ok(paths.includes('formaforge/includes/class-ff-activator.php'));
  assert.ok(paths.includes('formaforge/includes/class-ff-admin.php'));
  assert.ok(paths.includes('formaforge/includes/class-ff-recaptcha.php'));
  assert.ok(paths.includes('formaforge/includes/class-ff-mailer.php'));
  assert.ok(paths.includes('formaforge/includes/class-ff-importers.php'));
  assert.ok(paths.includes('formaforge/includes/class-ff-renderer.php'));
  assert.ok(paths.includes('formaforge/includes/class-ff-submissions.php'));
  assert.ok(paths.includes('formaforge/includes/class-ff-rest-api.php'));
  assert.ok(paths.includes('formaforge/assets/js/formaforge-admin.js'));
  assert.ok(paths.includes('formaforge/assets/css/formaforge-admin.css'));
  assert.ok(paths.includes('formaforge/assets/js/formaforge-frontend.js'));
  assert.ok(paths.includes('formaforge/assets/css/formaforge-frontend.css'));
  assert.ok(paths.includes('formaforge/blocks/form-block/block.json'));
  assert.ok(paths.includes('formaforge/blocks/form-block/editor.asset.php'));
  assert.ok(paths.includes('formaforge/blocks/form-block/editor.js'));
  assert.ok(paths.includes('formaforge/blocks/form-block/editor.css'));
  assert.ok(paths.includes('formaforge/blocks/form-block/render.php'));
  assert.ok(paths.includes('formaforge/data/bundled-forms.json'));
  assert.ok(paths.includes('formaforge/readme.txt'));

  const mainPhp = files.find((f) => f.path === 'formaforge/formaforge.php')!;
  assert.ok(mainPhp.content.includes(`Tested up to:      ${DEFAULT_PLUGIN_CONFIG.testedUpTo}`));
  assert.ok(mainPhp.content.includes(`Version:           1.9.0`));

  const activatorPhp = files.find((f) => f.path === 'formaforge/includes/class-ff-activator.php')!;
  assert.ok(activatorPhp.content.includes('_mail_logs'));

  const adminPhp = files.find((f) => f.path === 'formaforge/includes/class-ff-admin.php')!;
  assert.ok(adminPhp.content.includes('-builder'));
  assert.ok(adminPhp.content.includes('-entries'));
  assert.ok(adminPhp.content.includes('-import'));
  assert.ok(adminPhp.content.includes('-recaptcha'));
  assert.ok(adminPhp.content.includes('-mailer'));
  assert.ok(adminPhp.content.includes('formaforge-wp-admin-root'));

  const restPhp = files.find((f) => f.path === 'formaforge/includes/class-ff-rest-api.php')!;
  assert.ok(restPhp.content.includes('/forms/(?P<id>\\d+)'));
  assert.ok(restPhp.content.includes('/entries/export'));
  assert.ok(restPhp.content.includes('/import'));
  assert.ok(restPhp.content.includes('/export'));
  assert.ok(restPhp.content.includes('/settings/recaptcha'));
  assert.ok(restPhp.content.includes('/settings/mailer'));
  assert.ok(restPhp.content.includes('/settings/mailer/test'));
  assert.ok(restPhp.content.includes('/mail-logs'));
  assert.ok(restPhp.content.includes('manage_options'));

  const rendererPhp = files.find((f) => f.path === 'formaforge/includes/class-ff-renderer.php')!;
  assert.ok(rendererPhp.content.includes("add_action( 'init', array( __CLASS__, 'register_assets' ) )"));
  assert.ok(rendererPhp.content.includes('ff-page'));
  assert.ok(rendererPhp.content.includes('data-ff-schema'));
  assert.ok(rendererPhp.content.includes('calculation'));
  assert.ok(rendererPhp.content.includes('rating'));
  assert.ok(rendererPhp.content.includes('consent'));
  assert.ok(rendererPhp.content.includes('ff-repeater-tpl'));
  assert.ok(rendererPhp.content.includes('REST_REQUEST'));
  assert.ok(rendererPhp.content.includes('ff-recaptcha-editor-notice'));

  const blockJsonFile = files.find((f) => f.path === 'formaforge/blocks/form-block/block.json')!;
  const blockJson = JSON.parse(blockJsonFile.content);
  assert.equal(blockJson.apiVersion, 3);
  assert.equal(blockJson.name, 'formaforge/form');
  assert.equal(blockJson.editorScript, 'file:./editor.js');
  assert.equal(blockJson.editorStyle, 'file:./editor.css');
  assert.equal(blockJson.style, 'formaforge-frontend');
  assert.deepEqual(blockJson.supports.align, ['wide', 'full']);
  assert.equal(blockJson.attributes.themeStyle.default, 'default');
  assert.equal(blockJson.attributes.accentColor.default, '#2563eb');
  assert.equal(blockJson.attributes.borderRadius.default, 8);
  assert.equal(blockJson.attributes.containerPadding.default, 24);
  assert.equal(blockJson.attributes.ajaxSubmit.default, true);

  const editorAssetPhp = files.find((f) => f.path === 'formaforge/blocks/form-block/editor.asset.php')!;
  assert.ok(editorAssetPhp.content.includes('wp-server-side-render'));
  assert.ok(editorAssetPhp.content.includes('wp-block-editor'));
  assert.ok(editorAssetPhp.content.includes('1.9.0'));

  const editorJs = files.find((f) => f.path === 'formaforge/blocks/form-block/editor.js')!;
  assert.ok(editorJs.content.includes('serverSideRender'));
  assert.ok(editorJs.content.includes('BlockControls'));
  assert.ok(editorJs.content.includes('ColorPalette'));
  assert.ok(editorJs.content.includes('RangeControl'));

  const editorCss = files.find((f) => f.path === 'formaforge/blocks/form-block/editor.css')!;
  assert.ok(editorCss.content.includes('pointer-events: none'));

  const renderPhp = files.find((f) => f.path === 'formaforge/blocks/form-block/render.php')!;
  assert.ok(renderPhp.content.includes('get_block_wrapper_attributes'));
  assert.ok(renderPhp.content.includes('sanitize_hex_color'));
  assert.ok(renderPhp.content.includes('--ff-accent'));

  const frontendJs = files.find((f) => f.path === 'formaforge/assets/js/formaforge-frontend.js')!;
  assert.ok(frontendJs.content.includes('setupRepeaters'));
  assert.ok(frontendJs.content.includes('ff-repeater-add'));

  const adminJs = files.find((f) => f.path === 'formaforge/assets/js/formaforge-admin.js')!;
  assert.ok(adminJs.content.includes("['repeater', 'Repeater']"));
  assert.ok(adminJs.content.includes('Add Column'));

  const importersPhp = files.find((f) => f.path === 'formaforge/includes/class-ff-importers.php')!;
  assert.ok(importersPhp.content.includes('repeaterFields'));
  assert.ok(importersPhp.content.includes('parent_group'));

  const recaptchaPhp = files.find((f) => f.path === 'formaforge/includes/class-ff-recaptcha.php')!;
  assert.ok(recaptchaPhp.content.includes('https://www.google.com/recaptcha/api/siteverify'));
  assert.ok(recaptchaPhp.content.includes('FORMAFORGE_RECAPTCHA_SITE_KEY'));
  assert.ok(recaptchaPhp.content.includes('FORMAFORGE_RECAPTCHA_SECRET_KEY'));

  const mailerPhp = files.find((f) => f.path === 'formaforge/includes/class-ff-mailer.php')!;
  assert.ok(mailerPhp.content.includes('https://api.eu.mailgun.net'));
  assert.ok(mailerPhp.content.includes('phpmailer_init'));
  assert.ok(mailerPhp.content.includes('FORMAFORGE_MAILGUN_API_KEY'));
  assert.ok(mailerPhp.content.includes('FORMAFORGE_SMTP_PASSWORD'));

  const submissionsPhp = files.find((f) => f.path === 'formaforge/includes/class-ff-submissions.php')!;
  assert.ok(submissionsPhp.content.includes('FF_Recaptcha::verify_token'));
  assert.ok(submissionsPhp.content.includes('FF_Mailer::send'));
  assert.ok(submissionsPhp.content.includes('wp_safe_remote_post'));
  assert.ok(submissionsPhp.content.includes('sanitize_field_value'));
  assert.ok(submissionsPhp.content.includes('format_field_value'));

  const bundledJson = files.find((f) => f.path === 'formaforge/data/bundled-forms.json')!;
  const parsedBundle = JSON.parse(bundledJson.content);
  assert.equal(parsedBundle.forms.length, SEED_FORMS.length);
  assert.equal(parsedBundle.globalRecaptcha.version, 'v3');
  assert.equal(parsedBundle.globalMailer.provider, 'mailgun');
});

test('generated WordPress JavaScript assets parse cleanly with zero syntax errors', () => {
  const files = generateWordPressPluginFiles(DEFAULT_PLUGIN_CONFIG, SEED_FORMS);
  const jsFiles = files.filter((f) => f.path.endsWith('.js'));
  assert.equal(jsFiles.length, 3);
  for (const file of jsFiles) {
    assert.doesNotThrow(
      () => new Function(file.content),
      `Expected valid JS syntax in ${file.path}`
    );
  }
});

test('respects toggled optional plugin modules', () => {
  const minimal = generateWordPressPluginFiles(
    {
      ...DEFAULT_PLUGIN_CONFIG,
      includeWorkspaceForms: false,
      enableGutenbergBlock: false,
      enableRestApi: false,
      enableImporters: false,
    },
    SEED_FORMS
  );
  const paths = minimal.map((f) => f.path);
  assert.equal(paths.includes('formaforge/includes/class-ff-importers.php'), false);
  assert.equal(paths.includes('formaforge/blocks/form-block/block.json'), false);
  assert.equal(paths.includes('formaforge/blocks/form-block/editor.asset.php'), false);
  assert.equal(paths.includes('formaforge/blocks/form-block/editor.js'), false);
  assert.equal(paths.includes('formaforge/blocks/form-block/editor.css'), false);
  assert.equal(paths.includes('formaforge/blocks/form-block/render.php'), false);
  assert.equal(paths.includes('formaforge/data/bundled-forms.json'), false);
});
