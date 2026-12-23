import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateWordPressPluginFileCount,
  generateWordPressPluginFiles,
} from './wpPluginGenerator';
import {
  generateWpFrontendCss,
  generateWpFrontendJs,
} from './wpFrontendRuntimeGenerator';
import { DEFAULT_PLUGIN_CONFIG, SEED_FORMS } from './seedData';

test('generates complete WordPress 6.8+ v1.13.3 plugin file set with Gutenberg ServerSideRender third-party attribute guard, FF_Updater Google Drive auto-updater, strict 10-128 char Drive link normalizer, blank-option upgrade backfill, FF_Cache object caching, composite SQL indexes, deferred minified assets, Anti-Spam suite, disabled-by-default reCAPTCHA, 6 preset themes, floating labels, native wp-admin SPA, Repeater field, Block API v3 Gutenberg block, REST CRUD, and importers', () => {
  const files = generateWordPressPluginFiles(DEFAULT_PLUGIN_CONFIG, SEED_FORMS);
  const paths = files.map((f) => f.path);

  assert.equal(estimateWordPressPluginFileCount(DEFAULT_PLUGIN_CONFIG), files.length);

  assert.ok(paths.includes('formaforge/formaforge.php'));
  assert.ok(paths.includes('formaforge/includes/class-ff-cache.php'));
  assert.ok(paths.includes('formaforge/includes/class-ff-activator.php'));
  assert.ok(paths.includes('formaforge/includes/class-ff-admin.php'));
  assert.ok(paths.includes('formaforge/includes/class-ff-updater.php'));
  assert.ok(paths.includes('formaforge/includes/class-ff-antispam.php'));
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
  assert.ok(mainPhp.content.includes(`Version:           1.13.3`));
  assert.ok(mainPhp.content.includes('Update URI:        https://drive.google.com/formaforge-updates'));
  assert.ok(mainPhp.content.includes('FORMAFORGE_PLUGIN_BASENAME'));
  assert.ok(mainPhp.content.includes('class-ff-cache.php'));
  assert.ok(mainPhp.content.includes('class-ff-updater.php'));
  assert.ok(mainPhp.content.includes('class-ff-antispam.php'));
  assert.ok(mainPhp.content.includes('FF_AntiSpam::init()'));
  assert.ok(mainPhp.content.includes('FF_Updater::init()'));
  assert.ok(mainPhp.content.includes('wp_doing_cron()'));
  assert.ok(mainPhp.content.includes("'rest_pre_dispatch'"));
  assert.ok(mainPhp.content.includes("'/wp/v2/block-renderer/formaforge/form'"));
  assert.ok(mainPhp.content.includes('WP_Block_Type_Registry::get_instance()'));
  assert.ok(mainPhp.content.includes('array_intersect_key( $attrs, $allowed )'));

  const cachePhp = files.find((f) => f.path === 'formaforge/includes/class-ff-cache.php')!;
  assert.ok(cachePhp.content.includes('wp_cache_get'));
  assert.ok(cachePhp.content.includes('wp_cache_set'));
  assert.ok(cachePhp.content.includes('wp_cache_delete'));
  assert.ok(cachePhp.content.includes('get_option_cached'));

  const activatorPhp = files.find((f) => f.path === 'formaforge/includes/class-ff-activator.php')!;
  assert.ok(activatorPhp.content.includes('_mail_logs'));
  assert.ok(activatorPhp.content.includes('_antispam_settings'));
  assert.ok(activatorPhp.content.includes("'enabled'         => false"));
  assert.ok(activatorPhp.content.includes('KEY status_updated (status, updated_at)'));
  assert.ok(activatorPhp.content.includes('KEY form_status_created (form_id, status, created_at)'));
  assert.ok(activatorPhp.content.includes('KEY starred_created (is_starred, created_at)'));
  assert.ok(activatorPhp.content.includes('KEY entry_sent (entry_id, sent_at)'));
  assert.ok(activatorPhp.content.includes('KEY form_status_sent (form_id, status, sent_at)'));

  const adminPhp = files.find((f) => f.path === 'formaforge/includes/class-ff-admin.php')!;
  assert.ok(adminPhp.content.includes('-builder'));
  assert.ok(adminPhp.content.includes('-entries'));
  assert.ok(adminPhp.content.includes('-import'));
  assert.ok(adminPhp.content.includes('-recaptcha'));
  assert.ok(adminPhp.content.includes('Anti-Spam'));
  assert.ok(adminPhp.content.includes('-mailer'));
  assert.ok(adminPhp.content.includes('-updates'));
  assert.ok(adminPhp.content.includes('pluginsUrl'));
  assert.ok(adminPhp.content.includes('formaforge-wp-admin-root'));

  const updaterPhp = files.find((f) => f.path === 'formaforge/includes/class-ff-updater.php')!;
  assert.ok(updaterPhp.content.includes('pre_set_site_transient_update_plugins'));
  assert.ok(updaterPhp.content.includes('no_update'));
  assert.ok(updaterPhp.content.includes('plugins_api'));
  assert.ok(updaterPhp.content.includes('upgrader_pre_download'));
  assert.ok(updaterPhp.content.includes('upgrader_source_selection'));
  assert.ok(updaterPhp.content.includes('is_allowed_drive_url'));
  assert.ok(updaterPhp.content.includes('default_manifest_url'));
  assert.ok(updaterPhp.content.includes('normalize_drive_url'));
  assert.ok(updaterPhp.content.includes('{10,128}'));
  assert.ok(
    updaterPhp.content.includes(
      "return 'https://drive.google.com/uc?export=download&id=' . rawurlencode( $file_id );"
    )
  );
  assert.ok(updaterPhp.content.includes('bundled_manifest_url'));
  assert.ok(updaterPhp.content.includes('auto_filled_default'));
  assert.ok(updaterPhp.content.includes("hash_file( 'sha256'"));
  assert.ok(updaterPhp.content.includes('hash_equals'));
  assert.ok(updaterPhp.content.includes('FORMAFORGE_UPDATE_MANIFEST_URL'));
  assert.ok(updaterPhp.content.includes("current_user_can( 'update_plugins' )"));

  const restPhp = files.find((f) => f.path === 'formaforge/includes/class-ff-rest-api.php')!;
  assert.ok(restPhp.content.includes('/forms/(?P<id>\\d+)'));
  assert.ok(restPhp.content.includes('/entries/export'));
  assert.ok(restPhp.content.includes('/import'));
  assert.ok(restPhp.content.includes('/export'));
  assert.ok(restPhp.content.includes('/settings/antispam'));
  assert.ok(restPhp.content.includes('/settings/recaptcha'));
  assert.ok(restPhp.content.includes('/settings/mailer'));
  assert.ok(restPhp.content.includes('/settings/mailer/test'));
  assert.ok(restPhp.content.includes('/settings/updater'));
  assert.ok(restPhp.content.includes('FF_Updater::normalize_drive_url'));
  assert.ok(restPhp.content.includes("status['converted']"));
  assert.ok(restPhp.content.includes('/updater/check'));
  assert.ok(restPhp.content.includes('can_update_plugins'));
  assert.ok(restPhp.content.includes('/mail-logs'));
  assert.ok(restPhp.content.includes('manage_options'));
  assert.ok(restPhp.content.includes('has_turnstile_secret'));
  assert.ok(restPhp.content.includes('has_hcaptcha_secret'));
  assert.ok(restPhp.content.includes('FF_Cache::invalidate_form'));
  assert.ok(restPhp.content.includes('FF_Cache::invalidate_option'));

  const rendererPhp = files.find((f) => f.path === 'formaforge/includes/class-ff-renderer.php')!;
  assert.ok(rendererPhp.content.includes("add_action( 'init', array( __CLASS__, 'register_assets' ) )"));
  assert.ok(rendererPhp.content.includes("'strategy'  => 'defer'"));
  assert.ok(rendererPhp.content.includes('wp_resource_hints'));
  assert.ok(rendererPhp.content.includes('FF_Cache::get_form'));
  assert.ok(rendererPhp.content.includes('resolve_theme'));
  assert.ok(rendererPhp.content.includes('floating_inside'));
  assert.ok(rendererPhp.content.includes('floating_notch'));
  assert.ok(rendererPhp.content.includes('ff-float-wrap'));
  assert.ok(rendererPhp.content.includes('sanitize_hex_color'));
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
  assert.equal(blockJson.attributes.themeStyle.default, 'inherit');
  assert.equal(blockJson.attributes.accentColor.default, '');
  assert.equal(blockJson.attributes.borderRadius.default, -1);
  assert.equal(blockJson.attributes.containerPadding.default, -1);
  assert.equal(blockJson.attributes.ajaxSubmit.default, true);

  const editorAssetPhp = files.find((f) => f.path === 'formaforge/blocks/form-block/editor.asset.php')!;
  assert.ok(editorAssetPhp.content.includes('wp-server-side-render'));
  assert.ok(editorAssetPhp.content.includes('wp-block-editor'));
  assert.ok(editorAssetPhp.content.includes('1.13.3'));

  const editorJs = files.find((f) => f.path === 'formaforge/blocks/form-block/editor.js')!;
  assert.ok(editorJs.content.includes('serverSideRender'));
  assert.ok(editorJs.content.includes('skipBlockSupportAttributes: true'));
  assert.ok(editorJs.content.includes('BlockControls'));
  assert.ok(editorJs.content.includes('ColorPalette'));
  assert.ok(editorJs.content.includes('RangeControl'));
  assert.ok(editorJs.content.includes('Inherit Form Theme'));
  assert.ok(editorJs.content.includes('editorial'));

  const editorCss = files.find((f) => f.path === 'formaforge/blocks/form-block/editor.css')!;
  assert.ok(editorCss.content.includes('pointer-events: none'));

  const renderPhp = files.find((f) => f.path === 'formaforge/blocks/form-block/render.php')!;
  assert.ok(renderPhp.content.includes('get_block_wrapper_attributes'));
  assert.ok(renderPhp.content.includes('sanitize_hex_color'));
  assert.ok(renderPhp.content.includes('theme_override'));
  assert.ok(renderPhp.content.includes('--ff-accent'));

  const frontendJs = files.find((f) => f.path === 'formaforge/assets/js/formaforge-frontend.js')!;
  assert.ok(frontendJs.content.includes('setupRepeaters'));
  assert.ok(frontendJs.content.includes('setupFloatingSelects'));
  assert.ok(frontendJs.content.includes('buildFormDomCache'));
  assert.ok(frontendJs.content.includes('ff-repeater-add'));
  assert.ok(frontendJs.content.length < generateWpFrontendJs('formaforge').length);

  const frontendCss = files.find((f) => f.path === 'formaforge/assets/css/formaforge-frontend.css')!;
  assert.ok(frontendCss.content.includes('.ff-theme-dark'));
  assert.ok(frontendCss.content.includes('.ff-theme-editorial'));
  assert.ok(frontendCss.content.includes('.ff-theme-bold'));
  assert.ok(frontendCss.content.includes('.ff-label-floating-inside'));
  assert.ok(frontendCss.content.includes('.ff-label-floating-notch'));
  assert.ok(frontendCss.content.includes('--ff-notch-bg'));
  assert.ok(frontendCss.content.length < generateWpFrontendCss().length);

  const adminJs = files.find((f) => f.path === 'formaforge/assets/js/formaforge-admin.js')!;
  assert.ok(adminJs.content.includes("['repeater', 'Repeater']"));
  assert.ok(adminJs.content.includes("['theme', 'Theme']"));
  assert.ok(adminJs.content.includes('floating_inside'));
  assert.ok(adminJs.content.includes('floating_notch'));
  assert.ok(adminJs.content.includes('Add Column'));

  const importersPhp = files.find((f) => f.path === 'formaforge/includes/class-ff-importers.php')!;
  assert.ok(importersPhp.content.includes('repeaterFields'));
  assert.ok(importersPhp.content.includes('parent_group'));

  const antiSpamPhp = files.find((f) => f.path === 'formaforge/includes/class-ff-antispam.php')!;
  assert.ok(antiSpamPhp.content.includes('https://challenges.cloudflare.com/turnstile/v0/siteverify'));
  assert.ok(antiSpamPhp.content.includes('https://api.hcaptcha.com/siteverify'));
  assert.ok(antiSpamPhp.content.includes('FORMAFORGE_TURNSTILE_SITE_KEY'));
  assert.ok(antiSpamPhp.content.includes('FORMAFORGE_TURNSTILE_SECRET_KEY'));
  assert.ok(antiSpamPhp.content.includes('FORMAFORGE_HCAPTCHA_SITE_KEY'));
  assert.ok(antiSpamPhp.content.includes('FORMAFORGE_HCAPTCHA_SECRET_KEY'));
  assert.ok(antiSpamPhp.content.includes('FF_Cache::get_option_cached'));
  assert.ok(antiSpamPhp.content.includes('hash_hmac'));
  assert.ok(antiSpamPhp.content.includes('hash_equals'));
  assert.ok(antiSpamPhp.content.includes('mailinator.com'));
  assert.ok(antiSpamPhp.content.includes('Akismet::http_post'));

  const recaptchaPhp = files.find((f) => f.path === 'formaforge/includes/class-ff-recaptcha.php')!;
  assert.ok(recaptchaPhp.content.includes('https://www.google.com/recaptcha/api/siteverify'));
  assert.ok(recaptchaPhp.content.includes('FORMAFORGE_RECAPTCHA_SITE_KEY'));
  assert.ok(recaptchaPhp.content.includes('FORMAFORGE_RECAPTCHA_SECRET_KEY'));
  assert.ok(recaptchaPhp.content.includes('FF_Cache::get_option_cached'));

  const mailerPhp = files.find((f) => f.path === 'formaforge/includes/class-ff-mailer.php')!;
  assert.ok(mailerPhp.content.includes('https://api.eu.mailgun.net'));
  assert.ok(mailerPhp.content.includes('phpmailer_init'));
  assert.ok(mailerPhp.content.includes('FORMAFORGE_MAILGUN_API_KEY'));
  assert.ok(mailerPhp.content.includes('FORMAFORGE_SMTP_PASSWORD'));
  assert.ok(mailerPhp.content.includes('FF_Cache::get_option_cached'));

  const submissionsPhp = files.find((f) => f.path === 'formaforge/includes/class-ff-submissions.php')!;
  assert.ok(submissionsPhp.content.includes('FF_Cache::get_form'));
  assert.ok(submissionsPhp.content.includes('FF_AntiSpam::verify_submission'));
  assert.ok(submissionsPhp.content.includes('FF_Recaptcha::verify_token'));
  assert.ok(submissionsPhp.content.includes('FF_Mailer::send'));
  assert.ok(submissionsPhp.content.includes('wp_safe_remote_post'));
  assert.ok(submissionsPhp.content.includes('sanitize_field_value'));
  assert.ok(submissionsPhp.content.includes('format_field_value'));
  assert.ok(submissionsPhp.content.includes('ff_inactive'));
  assert.ok(submissionsPhp.content.includes('ff_login_required'));
  assert.ok(submissionsPhp.content.includes('$insert_formats'));

  // Regression checks for v1.11.0 Studio-WP parity & security hardening
  assert.ok(restPhp.content.includes('_ff_hp_email'));
  assert.ok(rendererPhp.content.includes('FF_AntiSpam::resolve_form_policy'));
  assert.ok(rendererPhp.content.includes('FF_AntiSpam::create_time_token'));
  assert.ok(rendererPhp.content.includes('FF_AntiSpam::create_math_challenge'));
  assert.ok(rendererPhp.content.includes('3 === strlen( $clean )'));
  assert.ok(rendererPhp.content.includes("'accent'       => '#0284c7'"));
  assert.ok(rendererPhp.content.includes("'accent'       => '#1c1917'"));
  assert.ok(frontendJs.content.includes("case 'starts_with':"));
  assert.ok(frontendJs.content.includes('window.turnstile'));
  assert.ok(frontendJs.content.includes('window.hcaptcha'));
  assert.ok(adminJs.content.includes("['starts_with', 'starts with']"));
  assert.ok(adminJs.content.includes('/settings/antispam'));
  assert.ok(adminJs.content.includes('/settings/updater'));
  assert.ok(adminJs.content.includes('/updater/check'));
  assert.ok(adminJs.content.includes('normalizeDriveUrl'));
  assert.ok(adminJs.content.includes('{10,128}'));
  assert.ok(adminJs.content.includes('Restore Bundled URL'));
  assert.ok(recaptchaPhp.content.includes("'recaptcha'"));

  const bundledJson = files.find((f) => f.path === 'formaforge/data/bundled-forms.json')!;
  const parsedBundle = JSON.parse(bundledJson.content);
  assert.equal(parsedBundle.forms.length, SEED_FORMS.length);
  assert.equal(parsedBundle.globalRecaptcha.enabled, false);
  assert.equal(parsedBundle.globalRecaptcha.version, 'v3');
  assert.equal(parsedBundle.globalAntiSpam.timeTrapEnabled, true);
  assert.equal(parsedBundle.globalAntiSpam.rateLimitEnabled, true);
  assert.equal(parsedBundle.globalAntiSpam.blockDisposableEmails, true);
  assert.equal(parsedBundle.globalMailer.provider, 'mailgun');
  assert.equal(parsedBundle.globalUpdater.enabled, true);
  assert.equal(parsedBundle.globalUpdater.verifySha256, true);
});

test('escapes apostrophes and backslashes safely in generated PHP string literals', () => {
  const files = generateWordPressPluginFiles(
    {
      ...DEFAULT_PLUGIN_CONFIG,
      pluginName: "Acme's Form\\Builder",
      mailer: {
        ...DEFAULT_PLUGIN_CONFIG.mailer,
        fromName: "O'Connor Support",
      },
    },
    SEED_FORMS
  );
  const adminPhp = files.find((f) => f.path === 'formaforge/includes/class-ff-admin.php')!;
  assert.ok(adminPhp.content.includes("Acme\\'s Form\\\\Builder"));
  const mailerPhp = files.find((f) => f.path === 'formaforge/includes/class-ff-mailer.php')!;
  assert.ok(mailerPhp.content.includes("O\\'Connor Support"));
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
  const minimalConfig = {
    ...DEFAULT_PLUGIN_CONFIG,
    includeWorkspaceForms: false,
    enableGutenbergBlock: false,
    enableRestApi: false,
    enableImporters: false,
  };
  const minimal = generateWordPressPluginFiles(minimalConfig, SEED_FORMS);
  assert.equal(estimateWordPressPluginFileCount(minimalConfig), minimal.length);
  const paths = minimal.map((f) => f.path);
  assert.equal(paths.includes('formaforge/includes/class-ff-importers.php'), false);
  assert.equal(paths.includes('formaforge/blocks/form-block/block.json'), false);
  assert.equal(paths.includes('formaforge/blocks/form-block/editor.asset.php'), false);
  assert.equal(paths.includes('formaforge/blocks/form-block/editor.js'), false);
  assert.equal(paths.includes('formaforge/blocks/form-block/editor.css'), false);
  assert.equal(paths.includes('formaforge/blocks/form-block/render.php'), false);
  assert.equal(paths.includes('formaforge/data/bundled-forms.json'), false);
});
