import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWordPressPluginFiles } from './wpPluginGenerator';
import { DEFAULT_PLUGIN_CONFIG, SEED_FORMS } from './seedData';

test('generates complete WordPress 6.8+ plugin file set with importers, Gutenberg block, REST API, and bundled forms', () => {
  const files = generateWordPressPluginFiles(DEFAULT_PLUGIN_CONFIG, SEED_FORMS);
  const paths = files.map((f) => f.path);

  assert.ok(paths.includes('formaforge/formaforge.php'));
  assert.ok(paths.includes('formaforge/includes/class-ff-activator.php'));
  assert.ok(paths.includes('formaforge/includes/class-ff-recaptcha.php'));
  assert.ok(paths.includes('formaforge/includes/class-ff-mailer.php'));
  assert.ok(paths.includes('formaforge/includes/class-ff-importers.php'));
  assert.ok(paths.includes('formaforge/includes/class-ff-renderer.php'));
  assert.ok(paths.includes('formaforge/includes/class-ff-submissions.php'));
  assert.ok(paths.includes('formaforge/includes/class-ff-rest-api.php'));
  assert.ok(paths.includes('formaforge/blocks/form-block/block.json'));
  assert.ok(paths.includes('formaforge/data/bundled-forms.json'));
  assert.ok(paths.includes('formaforge/readme.txt'));

  const mainPhp = files.find((f) => f.path === 'formaforge/formaforge.php')!;
  assert.ok(mainPhp.content.includes(`Tested up to:      ${DEFAULT_PLUGIN_CONFIG.testedUpTo}`));
  assert.ok(mainPhp.content.includes(`Version:           1.6.0`));

  const activatorPhp = files.find((f) => f.path === 'formaforge/includes/class-ff-activator.php')!;
  assert.ok(activatorPhp.content.includes('_mail_logs'));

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

  const bundledJson = files.find((f) => f.path === 'formaforge/data/bundled-forms.json')!;
  const parsedBundle = JSON.parse(bundledJson.content);
  assert.equal(parsedBundle.forms.length, SEED_FORMS.length);
  assert.equal(parsedBundle.globalRecaptcha.version, 'v3');
  assert.equal(parsedBundle.globalMailer.provider, 'mailgun');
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
  assert.equal(paths.includes('formaforge/data/bundled-forms.json'), false);
});
