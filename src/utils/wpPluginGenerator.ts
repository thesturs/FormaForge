import type {
  GeneratedPluginFile,
  PluginBundleConfig,
  WordPressForm,
} from '../types/forms';
import { minifyCss, minifyJs } from './assetMinifier';
import {
  generateWpAdminAppCss,
  generateWpAdminAppJs,
} from './wpAdminAppGenerator';
import {
  generateWpBlockEditorAssetPhp,
  generateWpBlockEditorCss,
  generateWpBlockEditorJs,
  generateWpBlockRenderPhp,
  generateWpFrontendCss,
  generateWpFrontendJs,
} from './wpFrontendRuntimeGenerator';

export function estimateWordPressPluginFileCount(
  config: PluginBundleConfig
): number {
  let count = 16; // Core PHP modules (including FF_Cache & FF_Updater) + admin/frontend JS/CSS + readme.txt
  if (config.enableImporters) count += 1;
  if (config.enableGutenbergBlock) count += 5;
  if (config.includeWorkspaceForms) count += 1;
  return count;
}

function sanitizeSlug(slug: string): string {
  const cleaned = slug
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'formaforge';
}

function phpSingleQuoteEscape(value: string): string {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'");
}

export function generateWordPressPluginFiles(
  config: PluginBundleConfig,
  forms: WordPressForm[]
): GeneratedPluginFile[] {
  const slug = sanitizeSlug(config.pluginSlug);
  const prefix = slug.replace(/-/g, '_');
  const constPrefix = prefix.toUpperCase();
  const rc = config.recaptcha;
  const spam = config.antiSpam;
  const mail = config.mailer;
  const upd = config.updater || {
    enabled: true,
    source: 'google_drive',
    fallbackToSecondary: true,
    manifestUrl: '',
    githubRepo: '',
    githubAssetName: '',
    githubIncludePrereleases: false,
    verifySha256: true,
    keepVersionedArchives: true,
  };
  const updateSource = upd.source === 'github' ? 'github' : 'google_drive';
  const safeGithubRepo = (upd.githubRepo || '').trim();
  const updateUri =
    updateSource === 'github'
      ? safeGithubRepo
        ? `https://github.com/${safeGithubRepo}`
        : `https://github.com/${slug}-updates`
      : `https://drive.google.com/${slug}-updates`;

  const files: GeneratedPluginFile[] = [];

  // 1. Main Plugin Bootstrap File
  files.push({
    path: `${slug}/${slug}.php`,
    language: 'php',
    description: 'Main WordPress plugin header (with Update URI), hooks, activation lifecycle, and module loader (Anti-Spam Suite, optional Google reCAPTCHA v2/v3, Mailgun & SMTP mailer, native Google Drive & GitHub Releases auto-updater).',
    content: `<?php
/**
 * Plugin Name:       ${config.pluginName}
 * Plugin URI:        https://formaforge.dev
 * Update URI:        ${updateUri}
 * Description:       Complete WordPress form builder with multi-page forms, conditional logic, live calculations, privacy-first Anti-Spam Suite (Turnstile, hCaptcha, Math Challenge, Time-Trap, Rate Limiting, Disposable Email & Keyword Filters, Akismet, optional reCAPTCHA v2/v3), Mailgun & SMTP delivery, entries ledger, webhooks, native Google Drive & GitHub Releases auto-updates, and seamless Gravity Forms, WPForms & Forminator importers.
 * Version:           ${config.pluginVersion}
 * Requires at least: 6.4
 * Tested up to:      ${config.testedUpTo}
 * Requires PHP:      ${config.requiresPhp}
 * Author:            ${config.authorName}
 * License:           GPL-2.0-or-later
 * Text Domain:       ${slug}
 */

if ( ! defined( 'ABSPATH' ) ) {
\texit;
}

define( '${constPrefix}_VERSION', '${config.pluginVersion}' );
define( '${constPrefix}_PLUGIN_FILE', __FILE__ );
define( '${constPrefix}_PLUGIN_BASENAME', plugin_basename( __FILE__ ) );
define( '${constPrefix}_PLUGIN_DIR', plugin_dir_path( __FILE__ ) );
define( '${constPrefix}_PLUGIN_URL', plugin_dir_url( __FILE__ ) );

require_once ${constPrefix}_PLUGIN_DIR . 'includes/class-ff-cache.php';
require_once ${constPrefix}_PLUGIN_DIR . 'includes/class-ff-activator.php';
require_once ${constPrefix}_PLUGIN_DIR . 'includes/class-ff-antispam.php';
require_once ${constPrefix}_PLUGIN_DIR . 'includes/class-ff-recaptcha.php';
require_once ${constPrefix}_PLUGIN_DIR . 'includes/class-ff-mailer.php';
require_once ${constPrefix}_PLUGIN_DIR . 'includes/class-ff-renderer.php';
require_once ${constPrefix}_PLUGIN_DIR . 'includes/class-ff-submissions.php';
${config.enableImporters ? `require_once ${constPrefix}_PLUGIN_DIR . 'includes/class-ff-importers.php';` : ''}
require_once ${constPrefix}_PLUGIN_DIR . 'includes/class-ff-rest-api.php';
require_once ${constPrefix}_PLUGIN_DIR . 'includes/class-ff-admin.php';
require_once ${constPrefix}_PLUGIN_DIR . 'includes/class-ff-updater.php';

register_activation_hook( __FILE__, array( 'FF_Activator', 'activate' ) );

add_action( 'plugins_loaded', function () {
\tFF_AntiSpam::init();
\tFF_Recaptcha::init();
\tFF_Mailer::init();
\tFF_Renderer::init();
\tFF_Submissions::init();
\tFF_Admin::init();
\tFF_Rest_Api::init();
\tif ( is_admin() || wp_doing_cron() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) ) {
\t\tFF_Updater::init();
\t}
${
  config.enableGutenbergBlock
    ? `\tadd_action( 'init', function() {\n\t\tregister_block_type( ${constPrefix}_PLUGIN_DIR . 'blocks/form-block' );\n\t}, 10 );\n\tadd_filter(\n\t\t'rest_pre_dispatch',\n\t\tfunction ( $result, $server, $request ) {\n\t\t\tif ( ! ( $request instanceof WP_REST_Request ) ) {\n\t\t\t\treturn $result;\n\t\t\t}\n\t\t\tif ( '/wp/v2/block-renderer/${slug}/form' !== untrailingslashit( (string) $request->get_route() ) ) {\n\t\t\t\treturn $result;\n\t\t\t}\n\t\t\t$attrs = $request->get_param( 'attributes' );\n\t\t\tif ( ! is_array( $attrs ) || empty( $attrs ) ) {\n\t\t\t\treturn $result;\n\t\t\t}\n\t\t\t$block_type = WP_Block_Type_Registry::get_instance()->get_registered( '${slug}/form' );\n\t\t\tif ( ! $block_type ) {\n\t\t\t\treturn $result;\n\t\t\t}\n\t\t\t$allowed = $block_type->get_attributes();\n\t\t\tif ( ! is_array( $allowed ) ) {\n\t\t\t\treturn $result;\n\t\t\t}\n\t\t\t$filtered = array();\n\t\t\tforeach ( $attrs as $key => $val ) {\n\t\t\t\tif ( ! array_key_exists( $key, $allowed ) ) {\n\t\t\t\t\tcontinue;\n\t\t\t\t}\n\t\t\t\t$schema = is_array( $allowed[ $key ] ) ? $allowed[ $key ] : array();\n\t\t\t\t$type   = $schema['type'] ?? '';\n\t\t\t\tif ( null === $val ) {\n\t\t\t\t\tif ( array_key_exists( 'default', $schema ) ) {\n\t\t\t\t\t\t$filtered[ $key ] = $schema['default'];\n\t\t\t\t\t}\n\t\t\t\t\tcontinue;\n\t\t\t\t}\n\t\t\t\tif ( 'number' === $type || 'integer' === $type ) {\n\t\t\t\t\t$filtered[ $key ] = is_numeric( $val ) ? (int) $val : ( $schema['default'] ?? 0 );\n\t\t\t\t} elseif ( 'boolean' === $type ) {\n\t\t\t\t\t$filtered[ $key ] = rest_sanitize_boolean( $val );\n\t\t\t\t} elseif ( 'string' === $type ) {\n\t\t\t\t\t$filtered[ $key ] = is_scalar( $val ) ? (string) $val : ( $schema['default'] ?? '' );\n\t\t\t\t} else {\n\t\t\t\t\t$filtered[ $key ] = $val;\n\t\t\t\t}\n\t\t\t}\n\t\t\t$request->set_param( 'attributes', $filtered );\n\t\t\treturn $result;\n\t\t},\n\t\t10,\n\t\t3\n\t);`
    : ''
}
} );
`,
  });

  // 1b. WordPress Object Cache Layer (FF_Cache)
  files.push({
    path: `${slug}/includes/class-ff-cache.php`,
    language: 'php',
    description: 'WordPress Object Cache layer (wp_cache_get/set/delete) for decoded form schemas and plugin settings with deterministic invalidation.',
    content: `<?php
if ( ! defined( 'ABSPATH' ) ) {
\texit;
}

class FF_Cache {
\tconst GROUP = '${prefix}';
\tconst TTL   = 300;

\tpublic static function get_form( int $form_id, bool $active_only = false ): ?array {
\t\tif ( $form_id <= 0 ) {
\t\t\treturn null;
\t\t}
\t\t$key    = ( $active_only ? 'form_active_' : 'form_' ) . $form_id;
\t\t$found  = false;
\t\t$cached = wp_cache_get( $key, self::GROUP, false, $found );
\t\tif ( $found ) {
\t\t\treturn is_array( $cached ) ? $cached : null;
\t\t}

\t\tglobal $wpdb;
\t\t$table = $wpdb->prefix . '${prefix}_forms';
\t\t$sql   = $active_only
\t\t\t? $wpdb->prepare( "SELECT * FROM {$table} WHERE id = %d AND status = 'active'", $form_id )
\t\t\t: $wpdb->prepare( "SELECT * FROM {$table} WHERE id = %d", $form_id );
\t\t$row   = $wpdb->get_row( $sql, ARRAY_A );
\t\tif ( ! $row ) {
\t\t\twp_cache_set( $key, false, self::GROUP, 60 );
\t\t\treturn null;
\t\t}

\t\t$decoded       = json_decode( (string) $row['schema_json'], true );
\t\t$row['schema'] = is_array( $decoded ) ? $decoded : array();
\t\twp_cache_set( $key, $row, self::GROUP, self::TTL );
\t\treturn $row;
\t}

\tpublic static function invalidate_form( int $form_id ): void {
\t\tif ( $form_id <= 0 ) {
\t\t\treturn;
\t\t}
\t\twp_cache_delete( 'form_' . $form_id, self::GROUP );
\t\twp_cache_delete( 'form_active_' . $form_id, self::GROUP );
\t}

\tpublic static function get_option_cached( string $option_name, array $defaults = array() ): array {
\t\t$key    = 'opt_' . $option_name;
\t\t$found  = false;
\t\t$cached = wp_cache_get( $key, self::GROUP, false, $found );
\t\tif ( $found && is_array( $cached ) ) {
\t\t\treturn $cached;
\t\t}
\t\t$saved = get_option( $option_name, array() );
\t\t$out   = wp_parse_args( is_array( $saved ) ? $saved : array(), $defaults );
\t\twp_cache_set( $key, $out, self::GROUP, self::TTL );
\t\treturn $out;
\t}

\tpublic static function invalidate_option( string $option_name ): void {
\t\twp_cache_delete( 'opt_' . $option_name, self::GROUP );
\t}
}
`,
  });

  // 2. Database Activator & Schema
  files.push({
    path: `${slug}/includes/class-ff-activator.php`,
    language: 'php',
    description: 'Creates custom wpdb tables with composite SQL indexes for forms, entries & mail logs, seeds defaults, and installs bundled Studio forms.',
    content: `<?php
if ( ! defined( 'ABSPATH' ) ) {
\texit;
}

class FF_Activator {
\tpublic static function activate(): void {
\t\tglobal $wpdb;
\t\t$charset = $wpdb->get_charset_collate();

\t\t$forms_table     = $wpdb->prefix . '${prefix}_forms';
\t\t$entries_table   = $wpdb->prefix . '${prefix}_entries';
\t\t$mail_logs_table = $wpdb->prefix . '${prefix}_mail_logs';

\t\trequire_once ABSPATH . 'wp-admin/includes/upgrade.php';

\t\t$sql_forms = "CREATE TABLE {$forms_table} (
\t\t\tid BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
\t\t\ttitle VARCHAR(255) NOT NULL,
\t\t\tsource VARCHAR(40) NOT NULL DEFAULT 'native',
\t\t\tstatus VARCHAR(20) NOT NULL DEFAULT 'active',
\t\t\tschema_json LONGTEXT NOT NULL,
\t\t\tcreated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
\t\t\tupdated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
\t\t\tPRIMARY KEY (id),
\t\t\tKEY status (status),
\t\t\tKEY status_updated (status, updated_at)
\t\t) {$charset};";

\t\t$sql_entries = "CREATE TABLE {$entries_table} (
\t\t\tid BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
\t\t\tform_id BIGINT(20) UNSIGNED NOT NULL,
\t\t\tstatus VARCHAR(20) NOT NULL DEFAULT 'unread',
\t\t\tis_starred TINYINT(1) NOT NULL DEFAULT 0,
\t\t\tcalculated_total DECIMAL(12,2) NULL,
\t\t\tcaptcha_score DECIMAL(4,2) NULL,
\t\t\tentry_json LONGTEXT NOT NULL,
\t\t\tsource_url TEXT NULL,
\t\t\tuser_agent VARCHAR(255) NULL,
\t\t\tcreated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
\t\t\tPRIMARY KEY (id),
\t\t\tKEY form_id (form_id),
\t\t\tKEY status (status),
\t\t\tKEY form_status_created (form_id, status, created_at),
\t\t\tKEY starred_created (is_starred, created_at)
\t\t) {$charset};";

\t\t$sql_mail_logs = "CREATE TABLE {$mail_logs_table} (
\t\t\tid BIGINT(20) UNSIGNED NOT NULL AUTO_INCREMENT,
\t\t\tentry_id BIGINT(20) UNSIGNED NULL,
\t\t\tform_id BIGINT(20) UNSIGNED NULL,
\t\t\tprovider VARCHAR(30) NOT NULL,
\t\t\tattempted_provider VARCHAR(30) NOT NULL,
\t\t\trecipient VARCHAR(255) NOT NULL,
\t\t\tsubject VARCHAR(255) NOT NULL,
\t\t\tstatus VARCHAR(30) NOT NULL,
\t\t\tused_fallback TINYINT(1) NOT NULL DEFAULT 0,
\t\t\tmessage_id VARCHAR(255) NULL,
\t\t\terror_message TEXT NULL,
\t\t\tsent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
\t\t\tPRIMARY KEY (id),
\t\t\tKEY entry_id (entry_id),
\t\t\tKEY status (status),
\t\t\tKEY entry_sent (entry_id, sent_at),
\t\t\tKEY form_status_sent (form_id, status, sent_at)
\t\t) {$charset};";

\t\tdbDelta( $sql_forms );
\t\tdbDelta( $sql_entries );
\t\tdbDelta( $sql_mail_logs );

\t\tupdate_option( '${prefix}_db_version', ${constPrefix}_VERSION );

\t\tif ( false === get_option( '${prefix}_antispam_settings' ) ) {
\t\t\tadd_option(
\t\t\t\t'${prefix}_antispam_settings',
\t\t\t\tarray(
\t\t\t\t\t'challenge_provider'        => '${spam.challengeProvider}',
\t\t\t\t\t'turnstile_mode'            => '${spam.turnstileMode}',
\t\t\t\t\t'turnstile_theme'           => '${spam.turnstileTheme}',
\t\t\t\t\t'turnstile_site_key'        => '',
\t\t\t\t\t'turnstile_secret_key'      => '',
\t\t\t\t\t'hcaptcha_theme'            => '${spam.hcaptchaTheme}',
\t\t\t\t\t'hcaptcha_size'             => '${spam.hcaptchaSize}',
\t\t\t\t\t'hcaptcha_site_key'         => '',
\t\t\t\t\t'hcaptcha_secret_key'       => '',
\t\t\t\t\t'time_trap_enabled'         => ${spam.timeTrapEnabled ? 'true' : 'false'},
\t\t\t\t\t'min_submit_seconds'        => ${spam.minSubmitSeconds},
\t\t\t\t\t'rate_limit_enabled'        => ${spam.rateLimitEnabled ? 'true' : 'false'},
\t\t\t\t\t'rate_limit_max'            => ${spam.rateLimitMax},
\t\t\t\t\t'rate_limit_window_minutes' => ${spam.rateLimitWindowMinutes},
\t\t\t\t\t'keyword_blocklist_enabled' => ${spam.keywordBlocklistEnabled ? 'true' : 'false'},
\t\t\t\t\t'blocked_keywords'          => '${phpSingleQuoteEscape(spam.blockedKeywords)}',
\t\t\t\t\t'block_disposable_emails'   => ${spam.blockDisposableEmails ? 'true' : 'false'},
\t\t\t\t\t'max_links_allowed'         => ${spam.maxLinksAllowed},
\t\t\t\t\t'akismet_enabled'           => ${spam.akismetEnabled ? 'true' : 'false'},
\t\t\t\t)
\t\t\t);
\t\t}

\t\tif ( false === get_option( '${prefix}_recaptcha_settings' ) ) {
\t\t\tadd_option(
\t\t\t\t'${prefix}_recaptcha_settings',
\t\t\t\tarray(
\t\t\t\t\t'enabled'         => ${rc.enabled ? 'true' : 'false'},
\t\t\t\t\t'version'         => '${rc.version}',
\t\t\t\t\t'score_threshold' => ${rc.scoreThreshold.toFixed(1)},
\t\t\t\t\t'theme'           => '${rc.theme}',
\t\t\t\t\t'size'            => '${rc.size}',
\t\t\t\t\t'badge_position'  => '${rc.badgePosition}',
\t\t\t\t\t'site_key'        => '',
\t\t\t\t\t'secret_key'      => '',
\t\t\t\t)
\t\t\t);
\t\t}

\t\tif ( false === get_option( '${prefix}_mailer_settings' ) ) {
\t\t\tadd_option(
\t\t\t\t'${prefix}_mailer_settings',
\t\t\t\tarray(
\t\t\t\t\t'provider'             => '${mail.provider}',
\t\t\t\t\t'from_name'            => '${phpSingleQuoteEscape(mail.fromName)}',
\t\t\t\t\t'from_email'           => '${phpSingleQuoteEscape(mail.fromEmail)}',
\t\t\t\t\t'force_from'           => ${mail.forceFrom ? 'true' : 'false'},
\t\t\t\t\t'fallback_to_wp_mail'  => ${mail.fallbackToWpMail ? 'true' : 'false'},
\t\t\t\t\t'log_emails'           => ${mail.logEmails ? 'true' : 'false'},
\t\t\t\t\t'mailgun_region'       => '${mail.mailgun.region}',
\t\t\t\t\t'mailgun_domain'       => '${phpSingleQuoteEscape(mail.mailgun.domain)}',
\t\t\t\t\t'mailgun_api_key'      => '',
\t\t\t\t\t'mailgun_track_clicks' => ${mail.mailgun.trackClicks ? 'true' : 'false'},
\t\t\t\t\t'mailgun_track_opens'  => ${mail.mailgun.trackOpens ? 'true' : 'false'},
\t\t\t\t\t'smtp_host'            => '${phpSingleQuoteEscape(mail.smtp.host)}',
\t\t\t\t\t'smtp_port'            => ${mail.smtp.port},
\t\t\t\t\t'smtp_encryption'      => '${mail.smtp.encryption}',
\t\t\t\t\t'smtp_auth'            => ${mail.smtp.auth ? 'true' : 'false'},
\t\t\t\t\t'smtp_username'        => '${phpSingleQuoteEscape(mail.smtp.username)}',
\t\t\t\t\t'smtp_password'        => '',
\t\t\t\t\t'smtp_auto_tls'        => ${mail.smtp.autoTls ? 'true' : 'false'},
\t\t\t\t)
\t\t\t);
\t\t}

\t\tif ( false === get_option( '${prefix}_updater_settings' ) ) {
\t\t\tadd_option(
\t\t\t\t'${prefix}_updater_settings',
\t\t\t\tarray(
\t\t\t\t\t'enabled'                    => ${upd.enabled ? 'true' : 'false'},
\t\t\t\t\t'source'                     => '${updateSource}',
\t\t\t\t\t'fallback_to_secondary'      => ${upd.fallbackToSecondary !== false ? 'true' : 'false'},
\t\t\t\t\t'manifest_url'               => '${phpSingleQuoteEscape(upd.manifestUrl || '')}',
\t\t\t\t\t'github_repo'                => '${phpSingleQuoteEscape(safeGithubRepo)}',
\t\t\t\t\t'github_asset_name'          => '${phpSingleQuoteEscape(upd.githubAssetName || '')}',
\t\t\t\t\t'github_include_prereleases' => ${upd.githubIncludePrereleases ? 'true' : 'false'},
\t\t\t\t\t'github_token'               => '',
\t\t\t\t\t'verify_sha256'              => ${upd.verifySha256 ? 'true' : 'false'},
\t\t\t\t)
\t\t\t);
\t\t}
${
  config.includeWorkspaceForms
    ? `
\t\t// Seed bundled workspace forms if table is empty.
\t\t$count = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$forms_table}" );
\t\t$bundle = ${constPrefix}_PLUGIN_DIR . 'data/bundled-forms.json';
\t\tif ( 0 === $count && file_exists( $bundle ) ) {
\t\t\t$decoded = json_decode( file_get_contents( $bundle ), true );
\t\t\tif ( is_array( $decoded ) && ! empty( $decoded['forms'] ) ) {
\t\t\t\tforeach ( $decoded['forms'] as $form ) {
\t\t\t\t\t$wpdb->insert(
\t\t\t\t\t\t$forms_table,
\t\t\t\t\t\tarray(
\t\t\t\t\t\t\t'title'       => sanitize_text_field( $form['title'] ?? 'Untitled Form' ),
\t\t\t\t\t\t\t'source'      => sanitize_key( $form['source'] ?? 'native' ),
\t\t\t\t\t\t\t'status'      => sanitize_key( $form['status'] ?? 'active' ),
\t\t\t\t\t\t\t'schema_json' => wp_json_encode( $form ),
\t\t\t\t\t\t),
\t\t\t\t\t\tarray( '%s', '%s', '%s', '%s' )
\t\t\t\t\t);
\t\t\t\t}
\t\t\t}
\t\t}`
    : ''
}
\t}
}
`,
  });

  // 2b. Privacy-First Anti-Spam Protection Suite (Turnstile, hCaptcha, Math Challenge, Time-Trap, Rate Limit, Disposable Email, Keywords, Akismet)
  files.push({
    path: `${slug}/includes/class-ff-antispam.php`,
    language: 'php',
    description: 'Server-side Anti-Spam suite enforcing HMAC-signed Time-Trap, hashed-IP Rate Limiting, Cloudflare Turnstile, hCaptcha, HMAC-signed Built-in Math Challenge, Disposable Email Guard, Keyword/Link Limits, and Akismet.',
    content: `<?php
if ( ! defined( 'ABSPATH' ) ) {
\texit;
}

class FF_AntiSpam {
\tconst TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
\tconst HCAPTCHA_VERIFY_URL  = 'https://api.hcaptcha.com/siteverify';

\tprivate static $disposable_domains = array(
\t\t'mailinator.com',
\t\t'guerrillamail.com',
\t\t'guerrillamail.net',
\t\t'sharklasers.com',
\t\t'10minutemail.com',
\t\t'temp-mail.org',
\t\t'tempmail.com',
\t\t'yopmail.com',
\t\t'throwawaymail.com',
\t\t'trashmail.com',
\t\t'fakeinbox.com',
\t\t'getnada.com',
\t\t'dispostable.com',
\t\t'maildrop.cc',
\t\t'mintemail.com',
\t\t'burnermail.io',
\t\t'moakt.com',
\t);

\tpublic static function init(): void {
\t\tadd_action( 'admin_init', array( __CLASS__, 'register_settings' ) );
\t}

\tpublic static function register_settings(): void {
\t\tregister_setting( '${prefix}_antispam_group', '${prefix}_antispam_settings', array( __CLASS__, 'sanitize_settings' ) );
\t}

\tpublic static function sanitize_settings( array $input ): array {
\t\t$existing          = (array) get_option( '${prefix}_antispam_settings', array() );
\t\t$allowed_providers = array( 'none', 'turnstile', 'hcaptcha', 'math' );
\t\t$provider          = in_array( $input['challenge_provider'] ?? '', $allowed_providers, true ) ? $input['challenge_provider'] : 'none';
\t\t$allowed_ts_modes  = array( 'managed', 'non-interactive', 'invisible' );
\t\t$ts_mode           = in_array( $input['turnstile_mode'] ?? '', $allowed_ts_modes, true ) ? $input['turnstile_mode'] : 'managed';
\t\t$allowed_ts_themes = array( 'auto', 'light', 'dark' );
\t\t$ts_theme          = in_array( $input['turnstile_theme'] ?? '', $allowed_ts_themes, true ) ? $input['turnstile_theme'] : 'auto';
\t\t$new_ts_secret     = isset( $input['turnstile_secret_key'] ) ? sanitize_text_field( (string) $input['turnstile_secret_key'] ) : '';
\t\t$new_hc_secret     = isset( $input['hcaptcha_secret_key'] ) ? sanitize_text_field( (string) $input['hcaptcha_secret_key'] ) : '';

\t\tFF_Cache::invalidate_option( '${prefix}_antispam_settings' );
\t\treturn array(
\t\t\t'challenge_provider'        => $provider,
\t\t\t'turnstile_mode'            => $ts_mode,
\t\t\t'turnstile_theme'           => $ts_theme,
\t\t\t'turnstile_site_key'        => sanitize_text_field( (string) ( $input['turnstile_site_key'] ?? '' ) ),
\t\t\t'turnstile_secret_key'      => '' !== $new_ts_secret ? $new_ts_secret : (string) ( $existing['turnstile_secret_key'] ?? '' ),
\t\t\t'hcaptcha_theme'            => ( $input['hcaptcha_theme'] ?? 'light' ) === 'dark' ? 'dark' : 'light',
\t\t\t'hcaptcha_size'             => ( $input['hcaptcha_size'] ?? 'normal' ) === 'compact' ? 'compact' : 'normal',
\t\t\t'hcaptcha_site_key'         => sanitize_text_field( (string) ( $input['hcaptcha_site_key'] ?? '' ) ),
\t\t\t'hcaptcha_secret_key'       => '' !== $new_hc_secret ? $new_hc_secret : (string) ( $existing['hcaptcha_secret_key'] ?? '' ),
\t\t\t'time_trap_enabled'         => ! empty( $input['time_trap_enabled'] ),
\t\t\t'min_submit_seconds'        => max( 1, min( 60, absint( $input['min_submit_seconds'] ?? 3 ) ) ),
\t\t\t'rate_limit_enabled'        => ! empty( $input['rate_limit_enabled'] ),
\t\t\t'rate_limit_max'            => max( 1, min( 100, absint( $input['rate_limit_max'] ?? 5 ) ) ),
\t\t\t'rate_limit_window_minutes' => max( 1, min( 1440, absint( $input['rate_limit_window_minutes'] ?? 10 ) ) ),
\t\t\t'keyword_blocklist_enabled' => ! empty( $input['keyword_blocklist_enabled'] ),
\t\t\t'blocked_keywords'          => sanitize_textarea_field( (string) ( $input['blocked_keywords'] ?? '' ) ),
\t\t\t'block_disposable_emails'   => ! empty( $input['block_disposable_emails'] ),
\t\t\t'max_links_allowed'         => max( 0, min( 20, absint( $input['max_links_allowed'] ?? 2 ) ) ),
\t\t\t'akismet_enabled'           => ! empty( $input['akismet_enabled'] ),
\t\t);
\t}

\tpublic static function get_settings(): array {
\t\treturn FF_Cache::get_option_cached(
\t\t\t'${prefix}_antispam_settings',
\t\t\tarray(
\t\t\t\t'challenge_provider'        => '${spam.challengeProvider}',
\t\t\t\t'turnstile_mode'            => '${spam.turnstileMode}',
\t\t\t\t'turnstile_theme'           => '${spam.turnstileTheme}',
\t\t\t\t'turnstile_site_key'        => '',
\t\t\t\t'turnstile_secret_key'      => '',
\t\t\t\t'hcaptcha_theme'            => '${spam.hcaptchaTheme}',
\t\t\t\t'hcaptcha_size'             => '${spam.hcaptchaSize}',
\t\t\t\t'hcaptcha_site_key'         => '',
\t\t\t\t'hcaptcha_secret_key'       => '',
\t\t\t\t'time_trap_enabled'         => ${spam.timeTrapEnabled ? 'true' : 'false'},
\t\t\t\t'min_submit_seconds'        => ${spam.minSubmitSeconds},
\t\t\t\t'rate_limit_enabled'        => ${spam.rateLimitEnabled ? 'true' : 'false'},
\t\t\t\t'rate_limit_max'            => ${spam.rateLimitMax},
\t\t\t\t'rate_limit_window_minutes' => ${spam.rateLimitWindowMinutes},
\t\t\t\t'keyword_blocklist_enabled' => ${spam.keywordBlocklistEnabled ? 'true' : 'false'},
\t\t\t\t'blocked_keywords'          => '${phpSingleQuoteEscape(spam.blockedKeywords)}',
\t\t\t\t'block_disposable_emails'   => ${spam.blockDisposableEmails ? 'true' : 'false'},
\t\t\t\t'max_links_allowed'         => ${spam.maxLinksAllowed},
\t\t\t\t'akismet_enabled'           => ${spam.akismetEnabled ? 'true' : 'false'},
\t\t\t)
\t\t);
\t}

\tpublic static function get_turnstile_site_key(): string {
\t\tif ( defined( '${constPrefix}_TURNSTILE_SITE_KEY' ) && ${constPrefix}_TURNSTILE_SITE_KEY ) {
\t\t\treturn (string) ${constPrefix}_TURNSTILE_SITE_KEY;
\t\t}
\t\t$opts = self::get_settings();
\t\treturn (string) ( $opts['turnstile_site_key'] ?? '' );
\t}

\tpublic static function get_turnstile_secret_key(): string {
\t\tif ( defined( '${constPrefix}_TURNSTILE_SECRET_KEY' ) && ${constPrefix}_TURNSTILE_SECRET_KEY ) {
\t\t\treturn (string) ${constPrefix}_TURNSTILE_SECRET_KEY;
\t\t}
\t\t$opts = self::get_settings();
\t\treturn (string) ( $opts['turnstile_secret_key'] ?? '' );
\t}

\tpublic static function get_hcaptcha_site_key(): string {
\t\tif ( defined( '${constPrefix}_HCAPTCHA_SITE_KEY' ) && ${constPrefix}_HCAPTCHA_SITE_KEY ) {
\t\t\treturn (string) ${constPrefix}_HCAPTCHA_SITE_KEY;
\t\t}
\t\t$opts = self::get_settings();
\t\treturn (string) ( $opts['hcaptcha_site_key'] ?? '' );
\t}

\tpublic static function get_hcaptcha_secret_key(): string {
\t\tif ( defined( '${constPrefix}_HCAPTCHA_SECRET_KEY' ) && ${constPrefix}_HCAPTCHA_SECRET_KEY ) {
\t\t\treturn (string) ${constPrefix}_HCAPTCHA_SECRET_KEY;
\t\t}
\t\t$opts = self::get_settings();
\t\treturn (string) ( $opts['hcaptcha_secret_key'] ?? '' );
\t}

\tpublic static function resolve_form_policy( array $schema ): array {
\t\t$global   = self::get_settings();
\t\t$settings = isset( $schema['settings'] ) && is_array( $schema['settings'] ) ? $schema['settings'] : array();
\t\t$override = isset( $settings['antiSpam'] ) && is_array( $settings['antiSpam'] ) ? $settings['antiSpam'] : array();
\t\t$ov_prov  = (string) ( $override['challengeProvider'] ?? 'inherit' );
\t\t$provider = ( '' !== $ov_prov && 'inherit' !== $ov_prov ) ? sanitize_key( $ov_prov ) : $global['challenge_provider'];

\t\treturn array(
\t\t\t'challenge_provider'        => in_array( $provider, array( 'none', 'turnstile', 'hcaptcha', 'math' ), true ) ? $provider : 'none',
\t\t\t'turnstile_mode'            => $global['turnstile_mode'],
\t\t\t'turnstile_theme'           => $global['turnstile_theme'],
\t\t\t'hcaptcha_theme'            => $global['hcaptcha_theme'],
\t\t\t'hcaptcha_size'             => $global['hcaptcha_size'],
\t\t\t'honeypot_enabled'          => ! isset( $settings['honeypotEnabled'] ) || ! empty( $settings['honeypotEnabled'] ),
\t\t\t'time_trap_enabled'         => isset( $override['timeTrapEnabled'] ) ? (bool) $override['timeTrapEnabled'] : ! empty( $global['time_trap_enabled'] ),
\t\t\t'min_submit_seconds'        => (int) $global['min_submit_seconds'],
\t\t\t'rate_limit_enabled'        => isset( $override['rateLimitEnabled'] ) ? (bool) $override['rateLimitEnabled'] : ! empty( $global['rate_limit_enabled'] ),
\t\t\t'rate_limit_max'            => (int) $global['rate_limit_max'],
\t\t\t'rate_limit_window_minutes' => (int) $global['rate_limit_window_minutes'],
\t\t\t'keyword_blocklist_enabled' => isset( $override['keywordBlocklistEnabled'] ) ? (bool) $override['keywordBlocklistEnabled'] : ! empty( $global['keyword_blocklist_enabled'] ),
\t\t\t'blocked_keywords'          => (string) $global['blocked_keywords'],
\t\t\t'block_disposable_emails'   => isset( $override['blockDisposableEmails'] ) ? (bool) $override['blockDisposableEmails'] : ! empty( $global['block_disposable_emails'] ),
\t\t\t'max_links_allowed'         => (int) $global['max_links_allowed'],
\t\t\t'akismet_enabled'           => isset( $override['akismetEnabled'] ) ? (bool) $override['akismetEnabled'] : ! empty( $global['akismet_enabled'] ),
\t\t);
\t}

\tpublic static function create_time_token( int $form_id ): array {
\t\t$ts  = (string) time();
\t\t$sig = hash_hmac( 'sha256', $form_id . '|' . $ts, wp_salt( 'nonce' ) );
\t\treturn array( 'ts' => $ts, 'sig' => $sig );
\t}

\tpublic static function create_math_challenge( int $form_id ): array {
\t\t$a   = wp_rand( 2, 9 );
\t\t$b   = wp_rand( 2, 9 );
\t\t$ans = (string) ( $a + $b );
\t\t$sig = hash_hmac( 'sha256', 'math|' . $form_id . '|' . $ans, wp_salt( 'nonce' ) );
\t\treturn array(
\t\t\t'question' => sprintf( __( 'Spam Check: What is %d + %d?', '${slug}' ), $a, $b ),
\t\t\t'sig'      => $sig,
\t\t);
\t}

\tprivate static function flatten_values( array $values ): array {
\t\t$out = array();
\t\tforeach ( $values as $v ) {
\t\t\tif ( is_array( $v ) ) {
\t\t\t\t$out = array_merge( $out, self::flatten_values( $v ) );
\t\t\t} else {
\t\t\t\t$s = trim( (string) $v );
\t\t\t\tif ( '' !== $s ) {
\t\t\t\t\t$out[] = $s;
\t\t\t\t}
\t\t\t}
\t\t}
\t\treturn $out;
\t}

\tpublic static function verify_submission( int $form_id, array $schema, array $clean_values, array $meta ) {
\t\t$policy = self::resolve_form_policy( $schema );

\t\t// 1. Minimum Fill Time-Trap (HMAC-verified timestamp)
\t\tif ( ! empty( $policy['time_trap_enabled'] ) ) {
\t\t\t$ts  = sanitize_text_field( (string) ( $meta['ts'] ?? '' ) );
\t\t\t$sig = sanitize_text_field( (string) ( $meta['ts_sig'] ?? '' ) );
\t\t\tif ( '' !== $ts && '' !== $sig ) {
\t\t\t\t$expected_sig = hash_hmac( 'sha256', $form_id . '|' . $ts, wp_salt( 'nonce' ) );
\t\t\t\tif ( ! hash_equals( $expected_sig, $sig ) ) {
\t\t\t\t\treturn new WP_Error( 'ff_antispam_timetrap', __( 'Form security timestamp could not be verified. Please reload and try again.', '${slug}' ) );
\t\t\t\t}
\t\t\t\t$elapsed = time() - (int) $ts;
\t\t\t\tif ( $elapsed < (int) $policy['min_submit_seconds'] ) {
\t\t\t\t\treturn new WP_Error( 'ff_antispam_timetrap', __( 'Submission was sent too quickly. Please wait a moment and try again.', '${slug}' ) );
\t\t\t\t}
\t\t\t}
\t\t}

\t\t// 2. Per-IP Rate Limiting via hashed-IP WordPress transient
\t\tif ( ! empty( $policy['rate_limit_enabled'] ) ) {
\t\t\t$ip       = sanitize_text_field( (string) ( $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0' ) );
\t\t\t$ip_hash  = substr( hash( 'sha256', $ip . wp_salt( 'auth' ) ), 0, 20 );
\t\t\t$t_key    = '${prefix}_rl_' . $form_id . '_' . $ip_hash;
\t\t\t$attempts = (int) get_transient( $t_key );
\t\t\tif ( $attempts >= (int) $policy['rate_limit_max'] ) {
\t\t\t\treturn new WP_Error( 'ff_antispam_ratelimit', __( 'Too many submissions from your connection. Please try again later.', '${slug}' ) );
\t\t\t}
\t\t\tset_transient( $t_key, $attempts + 1, max( 60, (int) $policy['rate_limit_window_minutes'] * MINUTE_IN_SECONDS ) );
\t\t}

\t\t// 3. Challenge Provider Verification (Turnstile / hCaptcha / Built-in Math)
\t\tif ( 'turnstile' === $policy['challenge_provider'] ) {
\t\t\t$secret = self::get_turnstile_secret_key();
\t\t\t$token  = sanitize_text_field( (string) ( $meta['turnstile_token'] ?? '' ) );
\t\t\tif ( '' === $secret ) {
\t\t\t\treturn new WP_Error( 'ff_turnstile_unconfigured', __( 'Cloudflare Turnstile secret key is not configured in Anti-Spam Settings.', '${slug}' ) );
\t\t\t}
\t\t\tif ( '' === $token ) {
\t\t\t\treturn new WP_Error( 'ff_turnstile_missing', __( 'Please complete the Cloudflare Turnstile check before submitting.', '${slug}' ) );
\t\t\t}
\t\t\t$resp = wp_remote_post(
\t\t\t\tself::TURNSTILE_VERIFY_URL,
\t\t\t\tarray(
\t\t\t\t\t'timeout' => 10,
\t\t\t\t\t'body'    => array(
\t\t\t\t\t\t'secret'   => $secret,
\t\t\t\t\t\t'response' => $token,
\t\t\t\t\t\t'remoteip' => sanitize_text_field( (string) ( $_SERVER['REMOTE_ADDR'] ?? '' ) ),
\t\t\t\t\t),
\t\t\t\t)
\t\t\t);
\t\t\tif ( is_wp_error( $resp ) ) {
\t\t\t\treturn new WP_Error( 'ff_turnstile_network', __( 'Unable to reach Cloudflare Turnstile verification service.', '${slug}' ) );
\t\t\t}
\t\t\t$body = json_decode( wp_remote_retrieve_body( $resp ), true );
\t\t\tif ( empty( $body['success'] ) ) {
\t\t\t\treturn new WP_Error( 'ff_turnstile_failed', __( 'Cloudflare Turnstile verification failed. Please try again.', '${slug}' ) );
\t\t\t}
\t\t} elseif ( 'hcaptcha' === $policy['challenge_provider'] ) {
\t\t\t$secret = self::get_hcaptcha_secret_key();
\t\t\t$token  = sanitize_text_field( (string) ( $meta['hcaptcha_token'] ?? '' ) );
\t\t\tif ( '' === $secret ) {
\t\t\t\treturn new WP_Error( 'ff_hcaptcha_unconfigured', __( 'hCaptcha secret key is not configured in Anti-Spam Settings.', '${slug}' ) );
\t\t\t}
\t\t\tif ( '' === $token ) {
\t\t\t\treturn new WP_Error( 'ff_hcaptcha_missing', __( 'Please complete the hCaptcha verification before submitting.', '${slug}' ) );
\t\t\t}
\t\t\t$resp = wp_remote_post(
\t\t\t\tself::HCAPTCHA_VERIFY_URL,
\t\t\t\tarray(
\t\t\t\t\t'timeout' => 10,
\t\t\t\t\t'body'    => array(
\t\t\t\t\t\t'secret'   => $secret,
\t\t\t\t\t\t'response' => $token,
\t\t\t\t\t\t'remoteip' => sanitize_text_field( (string) ( $_SERVER['REMOTE_ADDR'] ?? '' ) ),
\t\t\t\t\t),
\t\t\t\t)
\t\t\t);
\t\t\tif ( is_wp_error( $resp ) ) {
\t\t\t\treturn new WP_Error( 'ff_hcaptcha_network', __( 'Unable to reach hCaptcha verification service.', '${slug}' ) );
\t\t\t}
\t\t\t$body = json_decode( wp_remote_retrieve_body( $resp ), true );
\t\t\tif ( empty( $body['success'] ) ) {
\t\t\t\treturn new WP_Error( 'ff_hcaptcha_failed', __( 'hCaptcha verification failed. Please try again.', '${slug}' ) );
\t\t\t}
\t\t} elseif ( 'math' === $policy['challenge_provider'] ) {
\t\t\t$ans = trim( sanitize_text_field( (string) ( $meta['math_answer'] ?? '' ) ) );
\t\t\t$sig = sanitize_text_field( (string) ( $meta['math_sig'] ?? '' ) );
\t\t\t$exp = hash_hmac( 'sha256', 'math|' . $form_id . '|' . $ans, wp_salt( 'nonce' ) );
\t\t\tif ( '' === $ans || '' === $sig || ! hash_equals( $exp, $sig ) ) {
\t\t\t\treturn new WP_Error( 'ff_math_failed', __( 'Incorrect math verification answer. Please try again.', '${slug}' ) );
\t\t\t}
\t\t}

\t\t$strings = self::flatten_values( $clean_values );

\t\t// 4. Disposable Email Domain Blocking
\t\tif ( ! empty( $policy['block_disposable_emails'] ) ) {
\t\t\tforeach ( $strings as $str ) {
\t\t\t\tif ( is_email( $str ) ) {
\t\t\t\t\t$parts  = explode( '@', strtolower( $str ) );
\t\t\t\t\t$domain = $parts[1] ?? '';
\t\t\t\t\tif ( in_array( $domain, self::$disposable_domains, true ) ) {
\t\t\t\t\t\treturn new WP_Error( 'ff_antispam_disposable', __( 'Disposable email addresses are not accepted. Please use a permanent email address.', '${slug}' ) );
\t\t\t\t\t}
\t\t\t\t}
\t\t\t}
\t\t}

\t\t// 5. Keyword Blocklist & Link Count Limit
\t\tif ( ! empty( $policy['keyword_blocklist_enabled'] ) ) {
\t\t\t$combined = strtolower( implode( ' ', $strings ) );
\t\t\t$keywords = array_filter( array_map( 'trim', preg_split( '/[,\\n]+/', strtolower( (string) $policy['blocked_keywords'] ) ) ) );
\t\t\tforeach ( $keywords as $kw ) {
\t\t\t\tif ( '' !== $kw && false !== strpos( $combined, $kw ) ) {
\t\t\t\t\treturn new WP_Error( 'ff_antispam_keyword', __( 'Submission rejected because it contains restricted spam phrases.', '${slug}' ) );
\t\t\t\t}
\t\t\t}
\t\t\tif ( (int) $policy['max_links_allowed'] > 0 ) {
\t\t\t\t$link_count = preg_match_all( '/(?:https?:\\/\\/|www\\.)\\S+/i', $combined );
\t\t\t\tif ( $link_count > (int) $policy['max_links_allowed'] ) {
\t\t\t\t\treturn new WP_Error( 'ff_antispam_links', __( 'Submission contains too many links. Please reduce the number of URLs.', '${slug}' ) );
\t\t\t\t}
\t\t\t}
\t\t}

\t\t// 6. Akismet Native WordPress Integration (when Akismet plugin is active)
\t\tif ( ! empty( $policy['akismet_enabled'] ) && class_exists( 'Akismet' ) && method_exists( 'Akismet', 'http_post' ) ) {
\t\t\t$author_email = '';
\t\t\tforeach ( $strings as $s ) {
\t\t\t\tif ( is_email( $s ) ) {
\t\t\t\t\t$author_email = $s;
\t\t\t\t\tbreak;
\t\t\t\t}
\t\t\t}
\t\t\t$query = build_query(
\t\t\t\tarray(
\t\t\t\t\t'blog'                 => home_url(),
\t\t\t\t\t'user_ip'              => sanitize_text_field( (string) ( $_SERVER['REMOTE_ADDR'] ?? '' ) ),
\t\t\t\t\t'user_agent'           => sanitize_text_field( (string) ( $_SERVER['HTTP_USER_AGENT'] ?? '' ) ),
\t\t\t\t\t'referrer'             => esc_url_raw( wp_get_referer() ?: '' ),
\t\t\t\t\t'comment_type'         => 'contact-form',
\t\t\t\t\t'comment_author_email' => $author_email,
\t\t\t\t\t'comment_content'      => implode( "\\n", $strings ),
\t\t\t\t)
\t\t\t);
\t\t\t$ak_resp = Akismet::http_post( $query, 'comment-check' );
\t\t\tif ( is_array( $ak_resp ) && isset( $ak_resp[1] ) && 'true' === trim( (string) $ak_resp[1] ) ) {
\t\t\t\treturn new WP_Error( 'ff_antispam_akismet', __( 'Submission flagged as spam by Akismet.', '${slug}' ) );
\t\t\t}
\t\t}

\t\treturn array( 'ok' => true );
\t}
}
`,
  });

  // 3. Google reCAPTCHA v2 & v3 Server-Side Verification Module
  files.push({
    path: `${slug}/includes/class-ff-recaptcha.php`,
    language: 'php',
    description: 'Resolves global + per-form Google reCAPTCHA policies, reads wp-admin options or wp-config.php constants, and verifies tokens via Google siteverify.',
    content: `<?php
if ( ! defined( 'ABSPATH' ) ) {
\texit;
}

class FF_Recaptcha {
\tconst VERIFY_URL = 'https://www.google.com/recaptcha/api/siteverify';

\tpublic static function init(): void {
\t\tadd_action( 'admin_init', array( __CLASS__, 'register_settings' ) );
\t}

\tpublic static function register_settings(): void {
\t\tregister_setting( '${prefix}_recaptcha_group', '${prefix}_recaptcha_settings', array( __CLASS__, 'sanitize_settings' ) );
\t}

\tpublic static function sanitize_settings( array $input ): array {
\t\t$existing         = (array) get_option( '${prefix}_recaptcha_settings', array() );
\t\t$allowed_versions = array( 'v2_checkbox', 'v2_invisible', 'v3' );
\t\t$version = in_array( $input['version'] ?? '', $allowed_versions, true ) ? $input['version'] : 'v3';
\t\t$threshold = isset( $input['score_threshold'] ) ? (float) $input['score_threshold'] : 0.5;
\t\t$threshold = max( 0.1, min( 0.9, $threshold ) );
\t\t$new_secret = isset( $input['secret_key'] ) ? sanitize_text_field( (string) $input['secret_key'] ) : '';

\t\tFF_Cache::invalidate_option( '${prefix}_recaptcha_settings' );
\t\treturn array(
\t\t\t'enabled'         => ! empty( $input['enabled'] ),
\t\t\t'version'         => $version,
\t\t\t'score_threshold' => $threshold,
\t\t\t'theme'           => ( $input['theme'] ?? 'light' ) === 'dark' ? 'dark' : 'light',
\t\t\t'size'            => ( $input['size'] ?? 'normal' ) === 'compact' ? 'compact' : 'normal',
\t\t\t'badge_position'  => sanitize_key( $input['badge_position'] ?? 'bottomright' ),
\t\t\t'site_key'        => sanitize_text_field( $input['site_key'] ?? '' ),
\t\t\t'secret_key'      => '' !== $new_secret ? $new_secret : (string) ( $existing['secret_key'] ?? '' ),
\t\t);
\t}

\tpublic static function get_global_settings(): array {
\t\treturn FF_Cache::get_option_cached(
\t\t\t'${prefix}_recaptcha_settings',
\t\t\tarray(
\t\t\t\t'enabled'         => ${rc.enabled ? 'true' : 'false'},
\t\t\t\t'version'         => '${rc.version}',
\t\t\t\t'score_threshold' => ${rc.scoreThreshold.toFixed(1)},
\t\t\t\t'theme'           => '${rc.theme}',
\t\t\t\t'size'            => '${rc.size}',
\t\t\t\t'badge_position'  => '${rc.badgePosition}',
\t\t\t\t'site_key'        => '',
\t\t\t\t'secret_key'      => '',
\t\t\t)
\t\t);
\t}

\tpublic static function get_site_key(): string {
\t\tif ( defined( '${constPrefix}_RECAPTCHA_SITE_KEY' ) && ${constPrefix}_RECAPTCHA_SITE_KEY ) {
\t\t\treturn (string) ${constPrefix}_RECAPTCHA_SITE_KEY;
\t\t}
\t\t$opts = self::get_global_settings();
\t\treturn (string) ( $opts['site_key'] ?? '' );
\t}

\tpublic static function get_secret_key(): string {
\t\tif ( defined( '${constPrefix}_RECAPTCHA_SECRET_KEY' ) && ${constPrefix}_RECAPTCHA_SECRET_KEY ) {
\t\t\treturn (string) ${constPrefix}_RECAPTCHA_SECRET_KEY;
\t\t}
\t\t$opts = self::get_global_settings();
\t\treturn (string) ( $opts['secret_key'] ?? '' );
\t}

\t/**
\t * Resolve effective policy for a given form schema (Global + Per-Form Override).
\t */
\tpublic static function resolve_form_policy( array $schema, int $form_id ): array {
\t\t$global   = self::get_global_settings();
\t\t$override = $schema['settings']['recaptcha'] ?? array();
\t\t$mode     = $override['mode'] ?? 'inherit';
\t\t$action   = sanitize_key( $override['actionName'] ?? 'formaforge_form_' . $form_id );

\t\tif ( 'disabled' === $mode ) {
\t\t\treturn array( 'enabled' => false, 'version' => $global['version'], 'score_threshold' => (float) $global['score_threshold'], 'theme' => $global['theme'], 'size' => $global['size'], 'action' => $action );
\t\t}

\t\tif ( 'custom' === $mode ) {
\t\t\treturn array(
\t\t\t\t'enabled'         => true,
\t\t\t\t'version'         => $override['version'] ?? $global['version'],
\t\t\t\t'score_threshold' => (float) ( $override['scoreThreshold'] ?? $global['score_threshold'] ),
\t\t\t\t'theme'           => $override['theme'] ?? $global['theme'],
\t\t\t\t'size'            => $override['size'] ?? $global['size'],
\t\t\t\t'action'          => $action,
\t\t\t);
\t\t}

\t\tif ( ! empty( $global['enabled'] ) ) {
\t\t\treturn array(
\t\t\t\t'enabled'         => true,
\t\t\t\t'version'         => $global['version'],
\t\t\t\t'score_threshold' => (float) $global['score_threshold'],
\t\t\t\t'theme'           => $global['theme'],
\t\t\t\t'size'            => $global['size'],
\t\t\t\t'action'          => $action,
\t\t\t);
\t\t}

\t\t// Mirror Studio behavior: an explicitly placed reCAPTCHA canvas field activates v2 Checkbox even if global default is off.
\t\tforeach ( (array) ( $schema['fields'] ?? array() ) as $fld ) {
\t\t\tif ( ( $fld['type'] ?? '' ) === 'recaptcha' ) {
\t\t\t\treturn array(
\t\t\t\t\t'enabled'         => true,
\t\t\t\t\t'version'         => 'v2_checkbox',
\t\t\t\t\t'score_threshold' => (float) $global['score_threshold'],
\t\t\t\t\t'theme'           => $global['theme'],
\t\t\t\t\t'size'            => $global['size'],
\t\t\t\t\t'action'          => $action,
\t\t\t\t);
\t\t\t}
\t\t}

\t\treturn array(
\t\t\t'enabled'         => false,
\t\t\t'version'         => $global['version'],
\t\t\t'score_threshold' => (float) $global['score_threshold'],
\t\t\t'theme'           => $global['theme'],
\t\t\t'size'            => $global['size'],
\t\t\t'action'          => $action,
\t\t);
\t}

\t/**
\t * Verify token server-side with Google reCAPTCHA siteverify API.
\t *
\t * @return array{verified:bool,score:?float}|WP_Error
\t */
\tpublic static function verify_token( string $token, array $policy ) {
\t\tif ( empty( $policy['enabled'] ) ) {
\t\t\treturn array( 'verified' => true, 'score' => null );
\t\t}

\t\t$secret = self::get_secret_key();
\t\tif ( '' === $secret ) {
\t\t\treturn new WP_Error( 'ff_recaptcha_unconfigured', __( 'Google reCAPTCHA secret key is not configured in FormaForge Settings.', '${slug}' ) );
\t\t}

\t\tif ( '' === trim( $token ) ) {
\t\t\treturn new WP_Error( 'ff_recaptcha_missing', __( 'Please complete the Google reCAPTCHA verification before submitting.', '${slug}' ) );
\t\t}

\t\t$response = wp_remote_post(
\t\t\tself::VERIFY_URL,
\t\t\tarray(
\t\t\t\t'timeout' => 10,
\t\t\t\t'body'    => array(
\t\t\t\t\t'secret'   => $secret,
\t\t\t\t\t'response' => sanitize_text_field( $token ),
\t\t\t\t\t'remoteip' => sanitize_text_field( $_SERVER['REMOTE_ADDR'] ?? '' ),
\t\t\t\t),
\t\t\t)
\t\t);

\t\tif ( is_wp_error( $response ) ) {
\t\t\treturn new WP_Error( 'ff_recaptcha_network', __( 'Unable to reach Google reCAPTCHA verification service.', '${slug}' ) );
\t\t}

\t\t$body = json_decode( wp_remote_retrieve_body( $response ), true );
\t\tif ( empty( $body['success'] ) ) {
\t\t\treturn new WP_Error( 'ff_recaptcha_failed', __( 'Google reCAPTCHA verification failed. Please try again.', '${slug}' ) );
\t\t}

\t\t$score = isset( $body['score'] ) ? (float) $body['score'] : null;
\t\tif ( 'v3' === $policy['version'] && null !== $score && $score < (float) $policy['score_threshold'] ) {
\t\t\treturn new WP_Error( 'ff_recaptcha_low_score', __( 'Submission blocked by Google reCAPTCHA spam score threshold.', '${slug}' ) );
\t\t}

\t\treturn array( 'verified' => true, 'score' => $score );
\t}
}
`,
  });

  // 3b. Global Mailgun (US/EU REST API v3) & SMTP (TLS/SSL PHPMailer) Mailer Module
  files.push({
    path: `${slug}/includes/class-ff-mailer.php`,
    language: 'php',
    description: 'Global transactional mailer supporting Mailgun REST API v3 (US/EU), PHPMailer SMTP (TLS/SSL), automatic wp_mail() fallback, and persistent SQL mail logs.',
    content: `<?php
if ( ! defined( 'ABSPATH' ) ) {
\texit;
}

class FF_Mailer {
\tprivate static $last_wp_mail_error = '';

\tpublic static function init(): void {
\t\tadd_action( 'admin_init', array( __CLASS__, 'register_settings' ) );
\t\tadd_action( 'wp_mail_failed', array( __CLASS__, 'capture_wp_mail_error' ) );
\t}

\tpublic static function capture_wp_mail_error( $wp_error ): void {
\t\tif ( is_wp_error( $wp_error ) ) {
\t\t\tself::$last_wp_mail_error = $wp_error->get_error_message();
\t\t}
\t}

\tpublic static function register_settings(): void {
\t\tregister_setting( '${prefix}_mailer_group', '${prefix}_mailer_settings', array( __CLASS__, 'sanitize_settings' ) );
\t}

\tpublic static function sanitize_settings( array $input ): array {
\t\t$existing          = (array) get_option( '${prefix}_mailer_settings', array() );
\t\t$allowed_providers = array( 'wp_mail', 'mailgun', 'smtp' );
\t\t$provider = in_array( $input['provider'] ?? '', $allowed_providers, true ) ? $input['provider'] : 'wp_mail';
\t\t$region   = ( $input['mailgun_region'] ?? 'us' ) === 'eu' ? 'eu' : 'us';
\t\t$enc      = in_array( $input['smtp_encryption'] ?? '', array( 'tls', 'ssl', 'none' ), true ) ? $input['smtp_encryption'] : 'tls';
\t\t$port     = absint( $input['smtp_port'] ?? 587 );
\t\tif ( $port < 1 || $port > 65535 ) {
\t\t\t$port = 'ssl' === $enc ? 465 : ( 'none' === $enc ? 25 : 587 );
\t\t}
\t\t$new_mg_key   = isset( $input['mailgun_api_key'] ) ? sanitize_text_field( (string) $input['mailgun_api_key'] ) : '';
\t\t$new_smtp_pwd = isset( $input['smtp_password'] ) ? sanitize_text_field( (string) $input['smtp_password'] ) : '';

\t\tFF_Cache::invalidate_option( '${prefix}_mailer_settings' );
\t\treturn array(
\t\t\t'provider'             => $provider,
\t\t\t'from_name'            => sanitize_text_field( $input['from_name'] ?? get_bloginfo( 'name' ) ),
\t\t\t'from_email'           => sanitize_email( $input['from_email'] ?? get_option( 'admin_email' ) ),
\t\t\t'force_from'           => ! empty( $input['force_from'] ),
\t\t\t'fallback_to_wp_mail'  => ! empty( $input['fallback_to_wp_mail'] ),
\t\t\t'log_emails'           => ! empty( $input['log_emails'] ),
\t\t\t'mailgun_region'       => $region,
\t\t\t'mailgun_domain'       => sanitize_text_field( $input['mailgun_domain'] ?? '' ),
\t\t\t'mailgun_api_key'      => '' !== $new_mg_key ? $new_mg_key : (string) ( $existing['mailgun_api_key'] ?? '' ),
\t\t\t'mailgun_track_clicks' => ! empty( $input['mailgun_track_clicks'] ),
\t\t\t'mailgun_track_opens'  => ! empty( $input['mailgun_track_opens'] ),
\t\t\t'smtp_host'            => sanitize_text_field( $input['smtp_host'] ?? '' ),
\t\t\t'smtp_port'            => $port,
\t\t\t'smtp_encryption'      => $enc,
\t\t\t'smtp_auth'            => ! empty( $input['smtp_auth'] ),
\t\t\t'smtp_username'        => sanitize_text_field( $input['smtp_username'] ?? '' ),
\t\t\t'smtp_password'        => '' !== $new_smtp_pwd ? $new_smtp_pwd : (string) ( $existing['smtp_password'] ?? '' ),
\t\t\t'smtp_auto_tls'        => ! empty( $input['smtp_auto_tls'] ),
\t\t);
\t}

\tpublic static function get_settings(): array {
\t\treturn FF_Cache::get_option_cached(
\t\t\t'${prefix}_mailer_settings',
\t\t\tarray(
\t\t\t\t'provider'             => '${mail.provider}',
\t\t\t\t'from_name'            => '${phpSingleQuoteEscape(mail.fromName)}',
\t\t\t\t'from_email'           => '${phpSingleQuoteEscape(mail.fromEmail)}',
\t\t\t\t'force_from'           => ${mail.forceFrom ? 'true' : 'false'},
\t\t\t\t'fallback_to_wp_mail'  => ${mail.fallbackToWpMail ? 'true' : 'false'},
\t\t\t\t'log_emails'           => ${mail.logEmails ? 'true' : 'false'},
\t\t\t\t'mailgun_region'       => '${mail.mailgun.region}',
\t\t\t\t'mailgun_domain'       => '${phpSingleQuoteEscape(mail.mailgun.domain)}',
\t\t\t\t'mailgun_api_key'      => '',
\t\t\t\t'mailgun_track_clicks' => ${mail.mailgun.trackClicks ? 'true' : 'false'},
\t\t\t\t'mailgun_track_opens'  => ${mail.mailgun.trackOpens ? 'true' : 'false'},
\t\t\t\t'smtp_host'            => '${phpSingleQuoteEscape(mail.smtp.host)}',
\t\t\t\t'smtp_port'            => ${mail.smtp.port},
\t\t\t\t'smtp_encryption'      => '${mail.smtp.encryption}',
\t\t\t\t'smtp_auth'            => ${mail.smtp.auth ? 'true' : 'false'},
\t\t\t\t'smtp_username'        => '${phpSingleQuoteEscape(mail.smtp.username)}',
\t\t\t\t'smtp_password'        => '',
\t\t\t\t'smtp_auto_tls'        => ${mail.smtp.autoTls ? 'true' : 'false'},
\t\t\t)
\t\t);
\t}

\tpublic static function get_mailgun_api_key(): string {
\t\tif ( defined( '${constPrefix}_MAILGUN_API_KEY' ) && ${constPrefix}_MAILGUN_API_KEY ) {
\t\t\treturn (string) ${constPrefix}_MAILGUN_API_KEY;
\t\t}
\t\t$opts = self::get_settings();
\t\treturn (string) ( $opts['mailgun_api_key'] ?? '' );
\t}

\tpublic static function get_smtp_username(): string {
\t\tif ( defined( '${constPrefix}_SMTP_USERNAME' ) && ${constPrefix}_SMTP_USERNAME ) {
\t\t\treturn (string) ${constPrefix}_SMTP_USERNAME;
\t\t}
\t\t$opts = self::get_settings();
\t\treturn (string) ( $opts['smtp_username'] ?? '' );
\t}

\tpublic static function get_smtp_password(): string {
\t\tif ( defined( '${constPrefix}_SMTP_PASSWORD' ) && ${constPrefix}_SMTP_PASSWORD ) {
\t\t\treturn (string) ${constPrefix}_SMTP_PASSWORD;
\t\t}
\t\t$opts = self::get_settings();
\t\treturn (string) ( $opts['smtp_password'] ?? '' );
\t}

\tprivate static function strip_header_crlf( string $value ): string {
\t\treturn trim( (string) preg_replace( '/[\\r\\n]+/', '', $value ) );
\t}

\t/**
\t * Dispatch a notification email using the configured global mailer with optional wp_mail() fallback and SQL logging.
\t */
\tpublic static function send( string $to, string $subject, string $body, array $context = array() ): array {
\t\t$opts     = self::get_settings();
\t\t$provider = $opts['provider'] ?? 'wp_mail';
\t\t$to_clean = sanitize_email( $to );
\t\t$subj     = self::strip_header_crlf( sanitize_text_field( $subject ) );

\t\tif ( ! is_email( $to_clean ) ) {
\t\t\treturn array( 'ok' => false, 'status' => 'failed', 'error' => 'Invalid recipient email address.' );
\t\t}

\t\t$from_name  = ! empty( $opts['force_from'] ) ? $opts['from_name'] : ( $context['from_name'] ?? $opts['from_name'] );
\t\t$from_email = ! empty( $opts['force_from'] ) ? $opts['from_email'] : ( $context['from_email'] ?? $opts['from_email'] );
\t\t$from_name  = self::strip_header_crlf( sanitize_text_field( $from_name ?: get_bloginfo( 'name' ) ) );
\t\t$from_email = sanitize_email( $from_email ?: get_option( 'admin_email' ) );
\t\t$reply_to   = ! empty( $context['reply_to'] ) ? sanitize_email( (string) $context['reply_to'] ) : '';

\t\t$res = array( 'ok' => false, 'message_id' => '', 'error' => '' );
\t\tif ( 'mailgun' === $provider ) {
\t\t\t$res = self::send_via_mailgun( $to_clean, $subj, $body, $from_name, $from_email, $reply_to, $opts );
\t\t} elseif ( 'smtp' === $provider ) {
\t\t\t$res = self::send_via_smtp( $to_clean, $subj, $body, $from_name, $from_email, $reply_to, $opts );
\t\t} else {
\t\t\t$res = self::send_via_wp_mail( $to_clean, $subj, $body, $from_name, $from_email, $reply_to );
\t\t}

\t\t$used_fallback   = false;
\t\t$final_provider  = $provider;
\t\t$final_status    = $res['ok'] ? 'delivered' : 'failed';
\t\t$error_message   = $res['error'] ?? '';

\t\tif ( ! $res['ok'] && 'wp_mail' !== $provider && ! empty( $opts['fallback_to_wp_mail'] ) ) {
\t\t\t$fb = self::send_via_wp_mail( $to_clean, $subj, $body, $from_name, $from_email, $reply_to );
\t\t\tif ( $fb['ok'] ) {
\t\t\t\t$used_fallback  = true;
\t\t\t\t$final_provider = 'wp_mail';
\t\t\t\t$final_status   = 'fallback_delivered';
\t\t\t\t$res['ok']      = true;
\t\t\t\t$error_message  = trim( $error_message . ' Fallback wp_mail() succeeded.' );
\t\t\t} else {
\t\t\t\t$error_message  = trim( $error_message . ' Fallback wp_mail() failed: ' . ( $fb['error'] ?? '' ) );
\t\t\t}
\t\t}

\t\tif ( ! empty( $opts['log_emails'] ) ) {
\t\t\tself::log_delivery(
\t\t\t\tarray(
\t\t\t\t\t'entry_id'           => isset( $context['entry_id'] ) ? absint( $context['entry_id'] ) : null,
\t\t\t\t\t'form_id'            => isset( $context['form_id'] ) ? absint( $context['form_id'] ) : null,
\t\t\t\t\t'provider'           => $final_provider,
\t\t\t\t\t'attempted_provider' => $provider,
\t\t\t\t\t'recipient'          => $to_clean,
\t\t\t\t\t'subject'            => $subj,
\t\t\t\t\t'status'             => $final_status,
\t\t\t\t\t'used_fallback'      => $used_fallback ? 1 : 0,
\t\t\t\t\t'message_id'         => $res['message_id'] ?? '',
\t\t\t\t\t'error_message'      => $error_message,
\t\t\t\t)
\t\t\t);
\t\t}

\t\treturn array(
\t\t\t'ok'            => ! empty( $res['ok'] ),
\t\t\t'provider'      => $final_provider,
\t\t\t'status'        => $final_status,
\t\t\t'used_fallback' => $used_fallback,
\t\t\t'message_id'    => $res['message_id'] ?? '',
\t\t\t'error'         => $error_message,
\t\t);
\t}

\tprivate static function send_via_mailgun( string $to, string $subject, string $body, string $from_name, string $from_email, string $reply_to, array $opts ): array {
\t\t$api_key = self::get_mailgun_api_key();
\t\t$domain  = trim( (string) ( $opts['mailgun_domain'] ?? '' ) );
\t\tif ( '' === $api_key || '' === $domain ) {
\t\t\treturn array( 'ok' => false, 'error' => 'Mailgun API key or sending domain is not configured.' );
\t\t}

\t\t$base = ( $opts['mailgun_region'] ?? 'us' ) === 'eu'
\t\t\t? 'https://api.eu.mailgun.net'
\t\t\t: 'https://api.mailgun.net';
\t\t$endpoint = $base . '/v3/' . rawurlencode( $domain ) . '/messages';

\t\t$payload = array(
\t\t\t'from'              => sprintf( '%s <%s>', $from_name, $from_email ),
\t\t\t'to'                => $to,
\t\t\t'subject'           => $subject,
\t\t\t'text'              => $body,
\t\t\t'o:tracking-clicks' => ! empty( $opts['mailgun_track_clicks'] ) ? 'yes' : 'no',
\t\t\t'o:tracking-opens'  => ! empty( $opts['mailgun_track_opens'] ) ? 'yes' : 'no',
\t\t);
\t\tif ( '' !== $reply_to && is_email( $reply_to ) ) {
\t\t\t$payload['h:Reply-To'] = $reply_to;
\t\t}

\t\t$response = wp_remote_post(
\t\t\t$endpoint,
\t\t\tarray(
\t\t\t\t'timeout' => 12,
\t\t\t\t'headers' => array(
\t\t\t\t\t'Authorization' => 'Basic ' . base64_encode( 'api:' . $api_key ),
\t\t\t\t),
\t\t\t\t'body'    => $payload,
\t\t\t)
\t\t);

\t\tif ( is_wp_error( $response ) ) {
\t\t\treturn array( 'ok' => false, 'error' => $response->get_error_message() );
\t\t}

\t\t$code    = (int) wp_remote_retrieve_response_code( $response );
\t\t$decoded = json_decode( wp_remote_retrieve_body( $response ), true );
\t\tif ( $code >= 200 && $code < 300 ) {
\t\t\treturn array( 'ok' => true, 'message_id' => sanitize_text_field( (string) ( $decoded['id'] ?? '' ) ), 'error' => '' );
\t\t}

\t\treturn array(
\t\t\t'ok'    => false,
\t\t\t'error' => sprintf( 'Mailgun HTTP %d: %s', $code, sanitize_text_field( (string) ( $decoded['message'] ?? 'Request failed' ) ) ),
\t\t);
\t}

\tprivate static function send_via_smtp( string $to, string $subject, string $body, string $from_name, string $from_email, string $reply_to, array $opts ): array {
\t\t$host = trim( (string) ( $opts['smtp_host'] ?? '' ) );
\t\tif ( '' === $host ) {
\t\t\treturn array( 'ok' => false, 'error' => 'SMTP host is not configured.' );
\t\t}

\t\tself::$last_wp_mail_error = '';
\t\t$configure_phpmailer = function ( $phpmailer ) use ( $opts, $host, $from_name, $from_email ) {
\t\t\t$phpmailer->isSMTP();
\t\t\t$phpmailer->Host        = $host;
\t\t\t$phpmailer->Port        = (int) ( $opts['smtp_port'] ?? 587 );
\t\t\t$phpmailer->SMTPAuth    = ! empty( $opts['smtp_auth'] );
\t\t\t$phpmailer->SMTPAutoTLS = ! empty( $opts['smtp_auto_tls'] );
\t\t\t$enc = $opts['smtp_encryption'] ?? 'tls';
\t\t\t$phpmailer->SMTPSecure  = 'none' === $enc ? '' : $enc;
\t\t\tif ( $phpmailer->SMTPAuth ) {
\t\t\t\t$phpmailer->Username = self::get_smtp_username();
\t\t\t\t$phpmailer->Password = self::get_smtp_password();
\t\t\t}
\t\t\t$phpmailer->From     = $from_email;
\t\t\t$phpmailer->FromName = $from_name;
\t\t};

\t\tadd_action( 'phpmailer_init', $configure_phpmailer, 999 );
\t\ttry {
\t\t\t$headers = array( sprintf( 'From: %s <%s>', $from_name, $from_email ) );
\t\t\tif ( '' !== $reply_to && is_email( $reply_to ) ) {
\t\t\t\t$headers[] = 'Reply-To: ' . $reply_to;
\t\t\t}
\t\t\t$sent = wp_mail( $to, $subject, $body, $headers );
\t\t} finally {
\t\t\tremove_action( 'phpmailer_init', $configure_phpmailer, 999 );
\t\t}

\t\treturn $sent
\t\t\t? array( 'ok' => true, 'message_id' => '', 'error' => '' )
\t\t\t: array( 'ok' => false, 'error' => self::$last_wp_mail_error ?: 'SMTP delivery failed.' );
\t}

\tprivate static function send_via_wp_mail( string $to, string $subject, string $body, string $from_name, string $from_email, string $reply_to ): array {
\t\tself::$last_wp_mail_error = '';
\t\t$headers = array( sprintf( 'From: %s <%s>', $from_name, $from_email ) );
\t\tif ( '' !== $reply_to && is_email( $reply_to ) ) {
\t\t\t$headers[] = 'Reply-To: ' . $reply_to;
\t\t}
\t\t$sent = wp_mail( $to, $subject, $body, $headers );
\t\treturn $sent
\t\t\t? array( 'ok' => true, 'message_id' => '', 'error' => '' )
\t\t\t: array( 'ok' => false, 'error' => self::$last_wp_mail_error ?: 'WordPress wp_mail() returned false.' );
\t}

\tprivate static function log_delivery( array $row ): void {
\t\tglobal $wpdb;
\t\t$table = $wpdb->prefix . '${prefix}_mail_logs';
\t\t$wpdb->insert(
\t\t\t$table,
\t\t\tarray(
\t\t\t\t'entry_id'           => $row['entry_id'],
\t\t\t\t'form_id'            => $row['form_id'],
\t\t\t\t'provider'           => sanitize_key( $row['provider'] ),
\t\t\t\t'attempted_provider' => sanitize_key( $row['attempted_provider'] ),
\t\t\t\t'recipient'          => sanitize_email( $row['recipient'] ),
\t\t\t\t'subject'            => sanitize_text_field( substr( $row['subject'], 0, 250 ) ),
\t\t\t\t'status'             => sanitize_key( $row['status'] ),
\t\t\t\t'used_fallback'      => (int) $row['used_fallback'],
\t\t\t\t'message_id'         => sanitize_text_field( substr( $row['message_id'], 0, 250 ) ),
\t\t\t\t'error_message'      => sanitize_textarea_field( $row['error_message'] ),
\t\t\t),
\t\t\tarray( '%d', '%d', '%s', '%s', '%s', '%s', '%s', '%d', '%s', '%s' )
\t\t);
\t}

\tpublic static function get_recent_logs( ?int $entry_id = null, int $limit = 50 ): array {
\t\tglobal $wpdb;
\t\t$table = $wpdb->prefix . '${prefix}_mail_logs';
\t\t$limit = max( 1, min( 200, $limit ) );
\t\tif ( null !== $entry_id && $entry_id > 0 ) {
\t\t\treturn (array) $wpdb->get_results(
\t\t\t\t$wpdb->prepare( "SELECT * FROM {$table} WHERE entry_id = %d ORDER BY id DESC LIMIT %d", $entry_id, $limit ),
\t\t\t\tARRAY_A
\t\t\t);
\t\t}
\t\treturn (array) $wpdb->get_results(
\t\t\t$wpdb->prepare( "SELECT * FROM {$table} ORDER BY id DESC LIMIT %d", $limit ),
\t\t\tARRAY_A
\t\t);
\t}

\tpublic static function clear_logs(): void {
\t\tglobal $wpdb;
\t\t$table = $wpdb->prefix . '${prefix}_mail_logs';
\t\t$wpdb->query( "DELETE FROM {$table}" );
\t}
}
`,
  });

  // 4. Seamless Plugin Importers (Gravity Forms, WPForms, Forminator with CAPTCHA auto-conversion)
  if (config.enableImporters) {
    files.push({
      path: `${slug}/includes/class-ff-importers.php`,
      language: 'php',
      description: 'Server-side PHP migration importer for Gravity Forms, WPForms, and Forminator JSON exports with automatic CAPTCHA field & settings conversion.',
      content: `<?php
if ( ! defined( 'ABSPATH' ) ) {
\texit;
}

class FF_Importers {
\tpublic static function detect_source( array $payload ): string {
\t\tif ( isset( $payload['generator'] ) && 'formaforge' === $payload['generator'] && isset( $payload['forms'] ) ) {
\t\t\treturn 'formaforge';
\t\t}
\t\tif ( isset( $payload['type'] ) && 'form' === $payload['type'] && isset( $payload['data'] ) ) {
\t\t\treturn 'forminator';
\t\t}
\t\tif ( isset( $payload['version'], $payload['0']['fields'] ) ) {
\t\t\treturn 'gravityforms';
\t\t}
\t\t$first = isset( $payload[0] ) && is_array( $payload[0] ) ? $payload[0] : $payload;
\t\tif ( isset( $first['fields'], $first['settings'] ) && ! wp_is_numeric_array( $first['fields'] ) ) {
\t\t\treturn 'wpforms';
\t\t}
\t\tif ( isset( $first['fields'] ) && ( isset( $first['confirmations'] ) || isset( $first['notifications'] ) ) ) {
\t\t\treturn 'gravityforms';
\t\t}
\t\treturn 'unknown';
\t}

\tpublic static function import_json( string $raw_json ): array {
\t\t$decoded = json_decode( $raw_json, true );
\t\tif ( ! is_array( $decoded ) ) {
\t\t\treturn array( 'source' => 'unknown', 'imported' => 0, 'errors' => array( 'Invalid JSON payload.' ) );
\t\t}

\t\t$source = self::detect_source( $decoded );
\t\t$forms  = array();

\t\tswitch ( $source ) {
\t\t\tcase 'formaforge':
\t\t\t\t$forms = is_array( $decoded['forms'] ) ? $decoded['forms'] : array();
\t\t\t\tbreak;
\t\t\tcase 'gravityforms':
\t\t\t\t$forms = self::parse_gravity_forms( $decoded );
\t\t\t\tbreak;
\t\t\tcase 'wpforms':
\t\t\t\t$forms = self::parse_wpforms( $decoded );
\t\t\t\tbreak;
\t\t\tcase 'forminator':
\t\t\t\t$forms = self::parse_forminator( $decoded );
\t\t\t\tbreak;
\t\t\tdefault:
\t\t\t\treturn array( 'source' => 'unknown', 'imported' => 0, 'errors' => array( 'Unrecognized plugin export format.' ) );
\t\t}

\t\tglobal $wpdb;
\t\t$table    = $wpdb->prefix . '${prefix}_forms';
\t\t$imported = 0;

\t\tforeach ( $forms as $form ) {
\t\t\t$inserted = $wpdb->insert(
\t\t\t\t$table,
\t\t\t\tarray(
\t\t\t\t\t'title'       => sanitize_text_field( $form['title'] ),
\t\t\t\t\t'source'      => $source,
\t\t\t\t\t'status'      => 'active',
\t\t\t\t\t'schema_json' => wp_json_encode( $form ),
\t\t\t\t),
\t\t\t\tarray( '%s', '%s', '%s', '%s' )
\t\t\t);
\t\t\tif ( $inserted ) {
\t\t\t\t$imported++;
\t\t\t}
\t\t}

\t\treturn array( 'source' => $source, 'imported' => $imported, 'errors' => array() );
\t}

\tprivate static function normalize_captcha_version( string $raw ): string {
\t\t$lower = strtolower( $raw );
\t\tif ( false !== strpos( $lower, 'v3' ) ) {
\t\t\treturn 'v3';
\t\t}
\t\tif ( false !== strpos( $lower, 'invisible' ) ) {
\t\t\treturn 'v2_invisible';
\t\t}
\t\treturn 'v2_checkbox';
\t}

\tprivate static function parse_gravity_forms( array $payload ): array {
\t\t$out = array();
\t\tforeach ( $payload as $item ) {
\t\t\tif ( ! is_array( $item ) || empty( $item['fields'] ) ) {
\t\t\t\tcontinue;
\t\t\t}
\t\t\t$fields    = array();
\t\t\t$recaptcha = array( 'mode' => 'inherit' );
\t\t\tforeach ( $item['fields'] as $f ) {
\t\t\t\t$raw_type = sanitize_key( $f['type'] ?? 'text' );
\t\t\t\tif ( 'captcha' === $raw_type ) {
\t\t\t\t\t$ver = self::normalize_captcha_version( (string) ( $f['captchaType'] ?? 'recaptcha' ) );
\t\t\t\t\t$recaptcha = array( 'mode' => 'custom', 'version' => $ver, 'theme' => sanitize_key( $f['captchaTheme'] ?? 'light' ) );
\t\t\t\t}
\t\t\t\t$mapped_type = 'captcha' === $raw_type
\t\t\t\t\t? 'recaptcha'
\t\t\t\t\t: ( ( 'list' === $raw_type || 'repeater' === $raw_type )
\t\t\t\t\t\t? 'repeater'
\t\t\t\t\t\t: ( ! empty( $f['enableCalculation'] ) ? 'calculation' : $raw_type ) );
\t\t\t\t$entry = array(
\t\t\t\t\t'id'               => 'gf_' . sanitize_key( (string) ( $f['id'] ?? uniqid() ) ),
\t\t\t\t\t'type'             => $mapped_type,
\t\t\t\t\t'label'            => sanitize_text_field( $f['label'] ?? 'Field' ),
\t\t\t\t\t'required'         => ! empty( $f['isRequired'] ),
\t\t\t\t\t'choices'          => $f['choices'] ?? array(),
\t\t\t\t\t'conditionalLogic' => $f['conditionalLogic'] ?? null,
\t\t\t\t);
\t\t\t\tif ( 'repeater' === $mapped_type ) {
\t\t\t\t\t$subs = array();
\t\t\t\t\tif ( ! empty( $f['fields'] ) && is_array( $f['fields'] ) ) {
\t\t\t\t\t\tforeach ( $f['fields'] as $idx => $sf ) {
\t\t\t\t\t\t\t$st = sanitize_key( $sf['type'] ?? 'text' );
\t\t\t\t\t\t\t$subs[] = array(
\t\t\t\t\t\t\t\t'id'       => 'sub_' . ( $idx + 1 ),
\t\t\t\t\t\t\t\t'label'    => sanitize_text_field( $sf['label'] ?? ( 'Column ' . ( $idx + 1 ) ) ),
\t\t\t\t\t\t\t\t'type'     => in_array( $st, array( 'text', 'email', 'phone', 'number', 'date', 'select' ), true ) ? $st : 'text',
\t\t\t\t\t\t\t\t'required' => ! empty( $sf['isRequired'] ),
\t\t\t\t\t\t\t);
\t\t\t\t\t\t}
\t\t\t\t\t} elseif ( ! empty( $f['enableColumns'] ) && ! empty( $f['choices'] ) && is_array( $f['choices'] ) ) {
\t\t\t\t\t\tforeach ( $f['choices'] as $idx => $col ) {
\t\t\t\t\t\t\t$subs[] = array(
\t\t\t\t\t\t\t\t'id'       => 'col_' . ( $idx + 1 ),
\t\t\t\t\t\t\t\t'label'    => sanitize_text_field( $col['text'] ?? $col['value'] ?? ( 'Column ' . ( $idx + 1 ) ) ),
\t\t\t\t\t\t\t\t'type'     => 'text',
\t\t\t\t\t\t\t\t'required' => false,
\t\t\t\t\t\t\t);
\t\t\t\t\t\t}
\t\t\t\t\t}
\t\t\t\t\tif ( empty( $subs ) ) {
\t\t\t\t\t\t$subs[] = array( 'id' => 'col_1', 'label' => sanitize_text_field( $f['label'] ?? 'Item' ), 'type' => 'text', 'required' => false );
\t\t\t\t\t}
\t\t\t\t\t$entry['repeaterFields']   = $subs;
\t\t\t\t\t$entry['repeaterMinRows']  = 1;
\t\t\t\t\t$entry['repeaterMaxRows']  = max( 1, absint( $f['maxRows'] ?? 10 ) );
\t\t\t\t\t$entry['repeaterAddLabel'] = sanitize_text_field( ! empty( $f['addButtonText'] ) ? (string) $f['addButtonText'] : 'Add Row' );
\t\t\t\t}
\t\t\t\t$fields[] = $entry;
\t\t\t}
\t\t\t$out[] = array(
\t\t\t\t'title'         => sanitize_text_field( $item['title'] ?? 'Imported Gravity Form' ),
\t\t\t\t'source'        => 'gravityforms',
\t\t\t\t'fields'        => $fields,
\t\t\t\t'settings'      => array( 'recaptcha' => $recaptcha ),
\t\t\t\t'confirmations' => array_values( $item['confirmations'] ?? array() ),
\t\t\t\t'notifications' => array_values( $item['notifications'] ?? array() ),
\t\t\t);
\t\t}
\t\treturn $out;
\t}

\tprivate static function parse_wpforms( array $payload ): array {
\t\t$list = wp_is_numeric_array( $payload ) ? $payload : array( $payload );
\t\t$out  = array();
\t\tforeach ( $list as $item ) {
\t\t\t$fields = array();
\t\t\tforeach ( (array) ( $item['fields'] ?? array() ) as $f ) {
\t\t\t\t$ftype = sanitize_key( $f['type'] ?? 'text' );
\t\t\t\t$entry = array(
\t\t\t\t\t'id'               => 'wpf_' . sanitize_key( (string) ( $f['id'] ?? uniqid() ) ),
\t\t\t\t\t'type'             => $ftype,
\t\t\t\t\t'label'            => sanitize_text_field( $f['label'] ?? 'Field' ),
\t\t\t\t\t'required'         => ! empty( $f['required'] ),
\t\t\t\t\t'choices'          => array_values( $f['choices'] ?? array() ),
\t\t\t\t\t'conditionalLogic' => ! empty( $f['conditional_logic'] ) ? $f['conditionals'] : null,
\t\t\t\t);
\t\t\t\tif ( 'repeater' === $ftype ) {
\t\t\t\t\t$entry['repeaterFields']   = array(
\t\t\t\t\t\tarray( 'id' => 'col_1', 'label' => 'Item Name', 'type' => 'text', 'required' => true ),
\t\t\t\t\t\tarray( 'id' => 'col_2', 'label' => 'Details', 'type' => 'text', 'required' => false ),
\t\t\t\t\t);
\t\t\t\t\t$entry['repeaterMinRows']  = max( 1, absint( $f['rows_limit_min'] ?? 1 ) );
\t\t\t\t\t$entry['repeaterMaxRows']  = max( 1, absint( $f['rows_limit_max'] ?? 10 ) );
\t\t\t\t\t$entry['repeaterAddLabel'] = sanitize_text_field( $f['button_add_label'] ?? 'Add Row' );
\t\t\t\t}
\t\t\t\t$fields[] = $entry;
\t\t\t}
\t\t\t$settings  = $item['settings'] ?? array();
\t\t\t$recaptcha = ! empty( $settings['recaptcha'] )
\t\t\t\t? array(
\t\t\t\t\t'mode'           => 'custom',
\t\t\t\t\t'version'        => self::normalize_captcha_version( (string) ( $settings['recaptcha_type'] ?? 'v2_checkbox' ) ),
\t\t\t\t\t'scoreThreshold' => (float) ( $settings['recaptcha_score_threshold'] ?? 0.5 ),
\t\t\t\t)
\t\t\t\t: array( 'mode' => 'inherit' );
\t\t\t$out[] = array(
\t\t\t\t'title'         => sanitize_text_field( $settings['form_title'] ?? 'Imported WPForm' ),
\t\t\t\t'source'        => 'wpforms',
\t\t\t\t'fields'        => $fields,
\t\t\t\t'settings'      => array( 'recaptcha' => $recaptcha ),
\t\t\t\t'confirmations' => array_values( $settings['confirmations'] ?? array() ),
\t\t\t\t'notifications' => array_values( $settings['notifications'] ?? array() ),
\t\t\t);
\t\t}
\t\treturn $out;
\t}

\tprivate static function parse_forminator( array $payload ): array {
\t\t$data      = $payload['data'] ?? array();
\t\t$fields    = array();
\t\t$recaptcha = array( 'mode' => 'inherit' );
\t\t$group_map = array();
\t\tforeach ( (array) ( $data['wrappers'] ?? array() ) as $wrapper ) {
\t\t\t$pg = sanitize_key( (string) ( $wrapper['parent_group'] ?? '' ) );
\t\t\tforeach ( (array) ( $wrapper['fields'] ?? array() ) as $f ) {
\t\t\t\t$child_pg = sanitize_key( (string) ( $f['parent_group'] ?? $pg ) );
\t\t\t\tif ( '' !== $child_pg ) {
\t\t\t\t\t$st = sanitize_key( $f['type'] ?? 'text' );
\t\t\t\t\t$group_map[ $child_pg ][] = array(
\t\t\t\t\t\t'id'       => 'sub_' . sanitize_key( (string) ( $f['element_id'] ?? uniqid() ) ),
\t\t\t\t\t\t'label'    => sanitize_text_field( $f['field_label'] ?? 'Column' ),
\t\t\t\t\t\t'type'     => in_array( $st, array( 'text', 'email', 'phone', 'number', 'date', 'select' ), true ) ? $st : 'text',
\t\t\t\t\t\t'required' => ! empty( $f['required'] ),
\t\t\t\t\t);
\t\t\t\t}
\t\t\t}
\t\t}
\t\tforeach ( (array) ( $data['wrappers'] ?? array() ) as $wrapper ) {
\t\t\t$pg = sanitize_key( (string) ( $wrapper['parent_group'] ?? '' ) );
\t\t\tforeach ( (array) ( $wrapper['fields'] ?? array() ) as $f ) {
\t\t\t\t$child_pg = sanitize_key( (string) ( $f['parent_group'] ?? $pg ) );
\t\t\t\tif ( '' !== $child_pg ) {
\t\t\t\t\tcontinue;
\t\t\t\t}
\t\t\t\t$raw_type = sanitize_key( $f['type'] ?? 'text' );
\t\t\t\tif ( 'captcha' === $raw_type ) {
\t\t\t\t\t$recaptcha = array(
\t\t\t\t\t\t'mode'           => 'custom',
\t\t\t\t\t\t'version'        => self::normalize_captcha_version( (string) ( $f['captcha_type'] ?? 'v2_checkbox' ) ),
\t\t\t\t\t\t'theme'          => sanitize_key( $f['captcha_theme'] ?? 'light' ),
\t\t\t\t\t\t'scoreThreshold' => (float) ( $f['score_threshold'] ?? 0.5 ),
\t\t\t\t\t);
\t\t\t\t}
\t\t\t\t$mapped_type = 'captcha' === $raw_type ? 'recaptcha' : ( 'group' === $raw_type ? 'repeater' : $raw_type );
\t\t\t\t$el_key      = sanitize_key( (string) ( $f['element_id'] ?? uniqid() ) );
\t\t\t\t$entry       = array(
\t\t\t\t\t'id'                 => 'fm_' . $el_key,
\t\t\t\t\t'type'               => $mapped_type,
\t\t\t\t\t'label'              => sanitize_text_field( $f['field_label'] ?? 'Field' ),
\t\t\t\t\t'required'           => ! empty( $f['required'] ),
\t\t\t\t\t'choices'            => $f['options'] ?? array(),
\t\t\t\t\t'calculationFormula' => $f['formula'] ?? null,
\t\t\t\t\t'conditionalLogic'   => $f['conditions'] ?? null,
\t\t\t\t);
\t\t\t\tif ( 'repeater' === $mapped_type ) {
\t\t\t\t\t$subs = $group_map[ $el_key ] ?? array();
\t\t\t\t\tif ( empty( $subs ) ) {
\t\t\t\t\t\t$subs[] = array( 'id' => 'col_1', 'label' => 'Item', 'type' => 'text', 'required' => false );
\t\t\t\t\t}
\t\t\t\t\t$entry['repeaterFields']   = $subs;
\t\t\t\t\t$entry['repeaterMinRows']  = max( 1, absint( $f['min_limit'] ?? 1 ) );
\t\t\t\t\t$entry['repeaterMaxRows']  = max( 1, absint( $f['max_limit'] ?? 10 ) );
\t\t\t\t\t$entry['repeaterAddLabel'] = sanitize_text_field( $f['add_action_text'] ?? 'Add Row' );
\t\t\t\t}
\t\t\t\t$fields[] = $entry;
\t\t\t}
\t\t}
\t\t$settings = $data['settings'] ?? array();
\t\treturn array(
\t\t\tarray(
\t\t\t\t'title'         => sanitize_text_field( $settings['formName'] ?? 'Imported Forminator Form' ),
\t\t\t\t'source'        => 'forminator',
\t\t\t\t'fields'        => $fields,
\t\t\t\t'settings'      => array( 'recaptcha' => $recaptcha ),
\t\t\t\t'confirmations' => $data['behaviors'] ?? array(),
\t\t\t\t'notifications' => $data['notifications'] ?? array(),
\t\t\t),
\t\t);
\t}
}
`,
    });
  }

  // 5. Shortcode & Frontend Renderer (all 26 field types incl. Repeater, multi-page steps, live conditional logic & calculations, reCAPTCHA v2/v3)
  files.push({
    path: `${slug}/includes/class-ff-renderer.php`,
    language: 'php',
    description: 'Registers [formaforge id="..."] shortcode, renders all 26 field types (including dynamic Repeater rows) with multi-page steps, embeds schema for conditional logic & calculations, and conditionally enqueues Google reCAPTCHA v2/v3.',
    content: `<?php
if ( ! defined( 'ABSPATH' ) ) {
\texit;
}

class FF_Renderer {
\tprivate static $preconnect_origins = array();
\tprivate static $instance_seq       = 0;
\tprivate static $localized          = false;

\tpublic static function init(): void {
\t\tadd_shortcode( '${prefix}', array( __CLASS__, 'render_shortcode' ) );
\t\tadd_action( 'init', array( __CLASS__, 'register_assets' ), 5 );
\t\tadd_filter( 'wp_resource_hints', array( __CLASS__, 'filter_resource_hints' ), 10, 2 );
\t}

\tpublic static function filter_resource_hints( array $urls, string $relation_type ): array {
\t\tif ( 'preconnect' === $relation_type && ! empty( self::$preconnect_origins ) ) {
\t\t\tforeach ( array_keys( self::$preconnect_origins ) as $origin ) {
\t\t\t\t$urls[] = array( 'href' => $origin, 'crossorigin' => 'anonymous' );
\t\t\t}
\t\t}
\t\treturn $urls;
\t}

\tpublic static function register_assets(): void {
\t\twp_register_style(
\t\t\t'${slug}-frontend',
\t\t\t${constPrefix}_PLUGIN_URL . 'assets/css/formaforge-frontend.css',
\t\t\tarray(),
\t\t\t${constPrefix}_VERSION
\t\t);
\t\twp_register_script(
\t\t\t'${slug}-frontend',
\t\t\t${constPrefix}_PLUGIN_URL . 'assets/js/formaforge-frontend.js',
\t\t\tarray(),
\t\t\t${constPrefix}_VERSION,
\t\t\tarray(
\t\t\t\t'in_footer' => true,
\t\t\t\t'strategy'  => 'defer',
\t\t\t)
\t\t);
\t}

\tprivate static function is_dark_hex( string $hex ): bool {
\t\t$clean = ltrim( trim( $hex ), '#' );
\t\tif ( 3 === strlen( $clean ) ) {
\t\t\t$clean = $clean[0] . $clean[0] . $clean[1] . $clean[1] . $clean[2] . $clean[2];
\t\t}
\t\tif ( 6 !== strlen( $clean ) || ! ctype_xdigit( $clean ) ) {
\t\t\treturn false;
\t\t}
\t\t$r   = hexdec( substr( $clean, 0, 2 ) );
\t\t$g   = hexdec( substr( $clean, 2, 2 ) );
\t\t$b   = hexdec( substr( $clean, 4, 2 ) );
\t\t$lum = ( 0.299 * $r + 0.587 * $g + 0.114 * $b ) / 255;
\t\treturn $lum < 0.5;
\t}

\tprivate static function resolve_theme( array $settings, array $atts ): array {
\t\t$presets = array(
\t\t\t'classic'   => array(
\t\t\t\t'accent'       => '#2563eb',
\t\t\t\t'surface'      => '#ffffff',
\t\t\t\t'border'       => '#e2e8f0',
\t\t\t\t'radius'       => 8,
\t\t\t\t'pad'          => 24,
\t\t\t\t'input_style'  => 'outlined',
\t\t\t\t'button_style' => 'solid',
\t\t\t),
\t\t\t'card'      => array(
\t\t\t\t'accent'       => '#2563eb',
\t\t\t\t'surface'      => '#ffffff',
\t\t\t\t'border'       => '#dbe2ea',
\t\t\t\t'radius'       => 12,
\t\t\t\t'pad'          => 28,
\t\t\t\t'input_style'  => 'outlined',
\t\t\t\t'button_style' => 'solid',
\t\t\t),
\t\t\t'minimal'   => array(
\t\t\t\t'accent'       => '#0f172a',
\t\t\t\t'surface'      => '#ffffff',
\t\t\t\t'border'       => 'transparent',
\t\t\t\t'radius'       => 2,
\t\t\t\t'pad'          => 16,
\t\t\t\t'input_style'  => 'underline',
\t\t\t\t'button_style' => 'solid',
\t\t\t),
\t\t\t'dark'      => array(
\t\t\t\t'accent'       => '#0284c7',
\t\t\t\t'surface'      => '#0f172a',
\t\t\t\t'border'       => '#1e293b',
\t\t\t\t'radius'       => 8,
\t\t\t\t'pad'          => 28,
\t\t\t\t'input_style'  => 'filled',
\t\t\t\t'button_style' => 'solid',
\t\t\t),
\t\t\t'editorial' => array(
\t\t\t\t'accent'       => '#1c1917',
\t\t\t\t'surface'      => '#fafaf9',
\t\t\t\t'border'       => '#d6d3d1',
\t\t\t\t'radius'       => 4,
\t\t\t\t'pad'          => 28,
\t\t\t\t'input_style'  => 'outlined',
\t\t\t\t'button_style' => 'solid',
\t\t\t),
\t\t\t'bold'      => array(
\t\t\t\t'accent'       => '#4f46e5',
\t\t\t\t'surface'      => '#ffffff',
\t\t\t\t'border'       => '#0f172a',
\t\t\t\t'radius'       => 10,
\t\t\t\t'pad'          => 28,
\t\t\t\t'input_style'  => 'filled',
\t\t\t\t'button_style' => 'solid',
\t\t\t),
\t\t);

\t\t$theme_cfg = isset( $settings['theme'] ) && is_array( $settings['theme'] ) ? $settings['theme'] : array();
\t\t$raw_preset = ! empty( $atts['theme_override'] ) ? sanitize_key( (string) $atts['theme_override'] ) : sanitize_key( (string) ( $theme_cfg['preset'] ?? 'classic' ) );
\t\t$preset_key = isset( $presets[ $raw_preset ] ) ? $raw_preset : 'classic';
\t\t$base       = $presets[ $preset_key ];

\t\t$accent = sanitize_hex_color( (string) ( $atts['accent_override'] ?? '' ) );
\t\tif ( ! $accent ) {
\t\t\t$accent = sanitize_hex_color( (string) ( $theme_cfg['accentColor'] ?? '' ) ) ?: $base['accent'];
\t\t}

\t\t$surface = sanitize_hex_color( (string) ( $atts['surface_override'] ?? '' ) );
\t\tif ( ! $surface ) {
\t\t\t$surface = sanitize_hex_color( (string) ( $theme_cfg['surfaceColor'] ?? '' ) ) ?: $base['surface'];
\t\t}

\t\t$radius = $base['radius'];
\t\tif ( isset( $atts['radius_override'] ) && '' !== (string) $atts['radius_override'] ) {
\t\t\t$radius = min( 24, max( 0, absint( $atts['radius_override'] ) ) );
\t\t} elseif ( isset( $theme_cfg['borderRadius'] ) && is_numeric( $theme_cfg['borderRadius'] ) ) {
\t\t\t$radius = min( 24, max( 0, absint( $theme_cfg['borderRadius'] ) ) );
\t\t}

\t\t$pad = $base['pad'];
\t\tif ( isset( $atts['pad_override'] ) && '' !== (string) $atts['pad_override'] ) {
\t\t\t$pad = min( 48, max( 0, absint( $atts['pad_override'] ) ) );
\t\t}

\t\t$allowed_inputs = array( 'outlined', 'filled', 'underline' );
\t\t$raw_input      = sanitize_key( (string) ( $theme_cfg['inputStyle'] ?? $base['input_style'] ) );
\t\t$input_style    = in_array( $raw_input, $allowed_inputs, true ) ? $raw_input : $base['input_style'];

\t\t$allowed_btns = array( 'solid', 'outline', 'full' );
\t\t$raw_btn      = sanitize_key( (string) ( $theme_cfg['buttonStyle'] ?? $base['button_style'] ) );
\t\t$button_style = in_array( $raw_btn, $allowed_btns, true ) ? $raw_btn : $base['button_style'];

\t\t$allowed_labels = array( 'top', 'left', 'floating_inside', 'floating_notch' );
\t\t$fallback_lbl   = ( 'left' === ( $settings['labelPlacement'] ?? 'top' ) ) ? 'left' : 'top';
\t\t$raw_lbl        = sanitize_key( (string) ( $theme_cfg['labelStyle'] ?? $fallback_lbl ) );
\t\t$label_style    = in_array( $raw_lbl, $allowed_labels, true ) ? $raw_lbl : $fallback_lbl;

\t\t$is_dark      = self::is_dark_hex( $surface );
\t\t$accent_text  = self::is_dark_hex( $accent ) ? '#ffffff' : '#0f172a';
\t\t$text_color   = $is_dark ? '#f8fafc' : '#0f172a';
\t\t$muted_color  = $is_dark ? '#94a3b8' : '#64748b';
\t\t$input_bg     = $is_dark ? '#1e293b' : '#ffffff';
\t\t$input_filled = $is_dark ? '#1e293b' : '#f1f5f9';
\t\t$input_border = $is_dark ? '#475569' : ( 'bold' === $preset_key ? '#0f172a' : '#cbd5e1' );
\t\t$border_color = $is_dark ? '#334155' : $base['border'];

\t\t$css_vars = implode(
\t\t\t';',
\t\t\tarray(
\t\t\t\t'--ff-accent:' . $accent,
\t\t\t\t'--ff-accent-text:' . $accent_text,
\t\t\t\t'--ff-surface:' . $surface,
\t\t\t\t'--ff-text:' . $text_color,
\t\t\t\t'--ff-muted:' . $muted_color,
\t\t\t\t'--ff-border:' . $border_color,
\t\t\t\t'--ff-input-bg:' . $input_bg,
\t\t\t\t'--ff-input-filled:' . $input_filled,
\t\t\t\t'--ff-input-border:' . $input_border,
\t\t\t\t'--ff-notch-bg:' . $surface,
\t\t\t\t'--ff-radius:' . $radius . 'px',
\t\t\t\t'--ff-pad:' . $pad . 'px',
\t\t\t)
\t\t) . ';';

\t\treturn array(
\t\t\t'preset'       => $preset_key,
\t\t\t'input_style'  => $input_style,
\t\t\t'button_style' => $button_style,
\t\t\t'label_style'  => $label_style,
\t\t\t'css_vars'     => $css_vars,
\t\t);
\t}

\tpublic static function render_shortcode( array $atts ): string {
\t\t$atts    = shortcode_atts(
\t\t\tarray(
\t\t\t\t'id'               => 0,
\t\t\t\t'title'            => 'true',
\t\t\t\t'description'      => 'true',
\t\t\t\t'ajax'             => 'true',
\t\t\t\t'theme_override'   => '',
\t\t\t\t'accent_override'  => '',
\t\t\t\t'surface_override' => '',
\t\t\t\t'radius_override'  => '',
\t\t\t\t'pad_override'     => '',
\t\t\t),
\t\t\t$atts,
\t\t\t'${prefix}'
\t\t);
\t\t$form_id = absint( $atts['id'] );
\t\tif ( ! $form_id ) {
\t\t\treturn '<p class="ff-error">' . esc_html__( 'FormaForge: Missing form ID.', '${slug}' ) . '</p>';
\t\t}

\t\t$row = FF_Cache::get_form( $form_id, true );
\t\tif ( ! $row ) {
\t\t\treturn '<p class="ff-error">' . esc_html__( 'FormaForge: Form not found or inactive.', '${slug}' ) . '</p>';
\t\t}

\t\t$schema   = isset( $row['schema'] ) && is_array( $row['schema'] ) ? $row['schema'] : array();
\t\t$settings = $schema['settings'] ?? array();

\t\tif ( ! empty( $settings['requireLogin'] ) && ! is_user_logged_in() ) {
\t\t\treturn '<p class="ff-error">' . esc_html__( 'You must be signed in to submit this form.', '${slug}' ) . '</p>';
\t\t}

\t\t$theme           = self::resolve_theme( is_array( $settings ) ? $settings : array(), $atts );
\t\t$label_style     = $theme['label_style'];
\t\t$is_floating_lbl = ( 'floating_inside' === $label_style || 'floating_notch' === $label_style );
\t\t$label_css_class = str_replace( '_', '-', $label_style );
\t\t$form_classes    = sprintf(
\t\t\t'ff-form ff-theme-%s ff-input-%s ff-btn-%s ff-label-%s',
\t\t\t$theme['preset'],
\t\t\t$theme['input_style'],
\t\t\t$theme['button_style'],
\t\t\t$label_css_class
\t\t);

\t\t$policy          = FF_Recaptcha::resolve_form_policy( $schema, $form_id );
\t\t$site_key        = FF_Recaptcha::get_site_key();
\t\t$antispam        = FF_AntiSpam::resolve_form_policy( $schema );
\t\t$ts_token        = FF_AntiSpam::create_time_token( $form_id );
\t\t$ts_site_key     = FF_AntiSpam::get_turnstile_site_key();
\t\t$hc_site_key     = FF_AntiSpam::get_hcaptcha_site_key();
\t\t$math_challenge  = 'math' === $antispam['challenge_provider'] ? FF_AntiSpam::create_math_challenge( $form_id ) : null;
\t\t$defer_args      = array( 'in_footer' => true, 'strategy' => 'defer' );

\t\tif ( ! empty( $policy['enabled'] ) && '' !== $site_key ) {
\t\t\tself::$preconnect_origins['https://www.google.com'] = true;
\t\t\t$rc_src = 'v3' === $policy['version']
\t\t\t\t? add_query_arg( 'render', rawurlencode( $site_key ), 'https://www.google.com/recaptcha/api.js' )
\t\t\t\t: 'https://www.google.com/recaptcha/api.js';
\t\t\twp_enqueue_script( 'google-recaptcha', $rc_src, array(), null, $defer_args );
\t\t}

\t\tif ( 'turnstile' === $antispam['challenge_provider'] && '' !== $ts_site_key ) {
\t\t\tself::$preconnect_origins['https://challenges.cloudflare.com'] = true;
\t\t\twp_enqueue_script( 'cloudflare-turnstile', 'https://challenges.cloudflare.com/turnstile/v0/api.js', array(), null, $defer_args );
\t\t}
\t\tif ( 'hcaptcha' === $antispam['challenge_provider'] && '' !== $hc_site_key ) {
\t\t\tself::$preconnect_origins['https://js.hcaptcha.com'] = true;
\t\t\twp_enqueue_script( 'hcaptcha-api', 'https://js.hcaptcha.com/1/api.js', array(), null, $defer_args );
\t\t}

\t\twp_enqueue_style( '${slug}-frontend' );
\t\twp_enqueue_script( '${slug}-frontend' );
\t\tif ( ! self::$localized ) {
\t\t\tself::$localized = true;
\t\t\twp_localize_script(
\t\t\t\t'${slug}-frontend',
\t\t\t\t'FormaForgeRuntime',
\t\t\t\tarray(
\t\t\t\t\t'ajaxUrl'           => admin_url( 'admin-ajax.php' ),
\t\t\t\t\t'restUrl'           => esc_url_raw( rest_url( '${slug}/v1/submit' ) ),
\t\t\t\t\t'nonce'             => wp_create_nonce( '${prefix}_submit' ),
\t\t\t\t\t'recaptchaKey'      => $site_key,
\t\t\t\t\t'recaptchaPolicy'   => $policy,
\t\t\t\t\t'challengeProvider' => $antispam['challenge_provider'],
\t\t\t\t)
\t\t\t);
\t\t}

\t\tself::$instance_seq++;
\t\t$instance_num = self::$instance_seq;
\t\t$dom_prefix   = 'ff_' . $form_id . '_' . $instance_num . '_';

\t\t$fields = (array) ( $schema['fields'] ?? array() );
\t\t$pages  = array( array( 'fields' => array(), 'next' => 'Next Step', 'prev' => 'Previous' ) );
\t\tforeach ( $fields as $f ) {
\t\t\tif ( ( $f['type'] ?? '' ) === 'page_break' ) {
\t\t\t\t$pages[ count( $pages ) - 1 ]['next'] = sanitize_text_field( $f['nextButtonText'] ?? 'Next Step' );
\t\t\t\t$pages[] = array( 'fields' => array(), 'next' => 'Next Step', 'prev' => sanitize_text_field( $f['prevButtonText'] ?? 'Previous' ) );
\t\t\t} else {
\t\t\t\t$pages[ count( $pages ) - 1 ]['fields'][] = $f;
\t\t\t}
\t\t}
\t\t$page_count      = count( $pages );
\t\t$rendered_widget = false;
\t\t$client_schema   = wp_json_encode( array( 'fields' => $fields ) );

\t\t$is_editor_preview = defined( 'REST_REQUEST' ) && REST_REQUEST;

\t\tob_start();
\t\t?>
\t\t<form class="<?php echo esc_attr( $form_classes ); ?>" style="<?php echo esc_attr( $theme['css_vars'] ); ?>" data-form-id="<?php echo esc_attr( (string) $form_id ); ?>" data-ff-instance="<?php echo esc_attr( (string) $instance_num ); ?>" data-ajax="<?php echo esc_attr( $atts['ajax'] ); ?>" data-ff-schema="<?php echo esc_attr( (string) $client_schema ); ?>" data-recaptcha-version="<?php echo esc_attr( ! empty( $policy['enabled'] ) ? $policy['version'] : 'none' ); ?>" data-recaptcha-action="<?php echo esc_attr( $policy['action'] ); ?>" method="post" novalidate>
\t\t\t<?php wp_nonce_field( '${prefix}_submit', '_ff_nonce' ); ?>
\t\t\t<input type="hidden" name="form_id" value="<?php echo esc_attr( (string) $form_id ); ?>" />
\t\t\t<input type="hidden" name="_ff_ts" value="<?php echo esc_attr( $ts_token['ts'] ); ?>" />
\t\t\t<input type="hidden" name="_ff_ts_sig" value="<?php echo esc_attr( $ts_token['sig'] ); ?>" />
\t\t\t<input type="hidden" name="g-recaptcha-response" value="" class="ff-recaptcha-token" />
${
  config.enableHoneypot
    ? `\t\t\t<div class="ff-hp" aria-hidden="true"><label>Leave blank<input type="text" name="_ff_hp_email" tabindex="-1" autocomplete="off" /></label></div>`
    : ''
}
\t\t\t<?php if ( 'true' === $atts['title'] ) : ?>
\t\t\t\t<h3 class="ff-form-title"><?php echo esc_html( $row['title'] ); ?></h3>
\t\t\t<?php endif; ?>
\t\t\t<?php if ( 'true' === $atts['description'] && ! empty( $schema['description'] ) ) : ?>
\t\t\t\t<p class="ff-form-desc"><?php echo esc_html( $schema['description'] ); ?></p>
\t\t\t<?php endif; ?>
\t\t\t<?php if ( $page_count > 1 && ( $settings['progressIndicator'] ?? 'steps' ) !== 'none' ) : ?>
\t\t\t\t<div class="ff-progress-wrap">
\t\t\t\t\t<div class="ff-progress-label">Step 1 of <?php echo esc_html( (string) $page_count ); ?></div>
\t\t\t\t\t<div class="ff-progress-track"><div class="ff-progress-fill" style="width:<?php echo esc_attr( (string) round( 100 / $page_count ) ); ?>%"></div></div>
\t\t\t\t</div>
\t\t\t<?php endif; ?>
\t\t\t<?php foreach ( $pages as $p_idx => $page ) :
\t\t\t\t$is_last = ( $p_idx === $page_count - 1 );
\t\t\t?>
\t\t\t<div class="ff-page" data-page="<?php echo esc_attr( (string) $p_idx ); ?>">
\t\t\t<div class="ff-fields-grid">
\t\t\t<?php foreach ( $page['fields'] as $field ) :
\t\t\t\t$fid   = esc_attr( $field['id'] ?? '' );
\t\t\t\t$label = esc_html( $field['label'] ?? '' );
\t\t\t\t$type  = sanitize_key( $field['type'] ?? 'text' );
\t\t\t\t$width = sanitize_key( $field['width'] ?? 'full' );
\t\t\t\t$req   = ! empty( $field['required'] ) ? 'required aria-required="true"' : '';
\t\t\t\t$ph    = esc_attr( $field['placeholder'] ?? '' );
\t\t\t\t$def   = esc_attr( $field['defaultValue'] ?? '' );
\t\t\t\tif ( 'hidden' === $type ) : ?>
\t\t\t\t\t<input type="hidden" name="fields[<?php echo $fid; ?>]" value="<?php echo $def; ?>" />
\t\t\t\t<?php continue; endif;
\t\t\t\tif ( 'section' === $type ) : ?>
\t\t\t\t\t<div class="ff-field ff-width-full ff-section-head" data-field-id="<?php echo $fid; ?>">
\t\t\t\t\t\t<h4><?php echo $label; ?></h4>
\t\t\t\t\t\t<?php if ( ! empty( $field['description'] ) ) : ?><p class="ff-field-desc"><?php echo esc_html( $field['description'] ); ?></p><?php endif; ?>
\t\t\t\t\t</div>
\t\t\t\t<?php continue; endif;
\t\t\t\tif ( 'html' === $type ) : ?>
\t\t\t\t\t<div class="ff-field ff-width-full ff-html-block" data-field-id="<?php echo $fid; ?>"><?php echo wp_kses_post( $field['htmlContent'] ?? $label ); ?></div>
\t\t\t\t<?php continue; endif;
\t\t\t\tif ( 'recaptcha' === $type ) :
\t\t\t\t\tif ( $is_editor_preview && ! empty( $policy['enabled'] ) ) :
\t\t\t\t\t\t$rendered_widget = true;
\t\t\t\t\t\t?>
\t\t\t\t\t\t<div class="ff-field ff-width-full" data-field-id="<?php echo $fid; ?>">
\t\t\t\t\t\t\t<div class="ff-recaptcha-editor-notice"><?php echo esc_html( 'Google reCAPTCHA (' . $policy['version'] . ') will verify visitors on the live page.' ); ?></div>
\t\t\t\t\t\t</div>
\t\t\t\t\t\t<?php
\t\t\t\t\telseif ( ! empty( $policy['enabled'] ) && 'v2_checkbox' === $policy['version'] && '' !== $site_key ) :
\t\t\t\t\t\t$rendered_widget = true;
\t\t\t\t\t\t?>
\t\t\t\t\t\t<div class="ff-field ff-width-full" data-field-id="<?php echo $fid; ?>">
\t\t\t\t\t\t\t<div class="g-recaptcha" data-sitekey="<?php echo esc_attr( $site_key ); ?>" data-theme="<?php echo esc_attr( $field['recaptchaTheme'] ?? $policy['theme'] ); ?>" data-size="<?php echo esc_attr( $field['recaptchaSize'] ?? $policy['size'] ); ?>"></div>
\t\t\t\t\t\t</div>
\t\t\t\t\t\t<?php
\t\t\t\t\tendif;
\t\t\t\t\tcontinue;
\t\t\t\tendif;
\t\t\t\tif ( 'calculation' === $type ) : ?>
\t\t\t\t\t<div class="ff-field ff-width-<?php echo esc_attr( $width ); ?> ff-calc-box" data-field-id="<?php echo $fid; ?>">
\t\t\t\t\t\t<span class="ff-field-legend"><?php echo $label; ?></span>
\t\t\t\t\t\t<div class="ff-calc-value" data-ff-calc-display="<?php echo $fid; ?>"><?php echo esc_html( ( $field['currencyPrefix'] ?? '$' ) . '0.00' ); ?></div>
\t\t\t\t\t\t<input type="hidden" name="fields[<?php echo $fid; ?>]" value="0.00" />
\t\t\t\t\t</div>
\t\t\t\t<?php continue; endif;
\t\t\t\t?>
\t\t\t\t<div class="ff-field ff-width-<?php echo esc_attr( $width ); ?>" data-field-id="<?php echo $fid; ?>">
\t\t\t\t\t<?php if ( 'consent' === $type ) : ?>
\t\t\t\t\t\t<label class="ff-choice-item"><input id="<?php echo esc_attr( $dom_prefix . $fid ); ?>" type="checkbox" name="fields[<?php echo $fid; ?>]" value="true" <?php echo $req; ?> /><span><?php echo esc_html( $field['consentText'] ?? $label ); ?></span></label>
\t\t\t\t\t<?php elseif ( 'radio' === $type || 'checkbox' === $type ) : ?>
\t\t\t\t\t\t<span class="ff-field-legend"><?php echo $label; ?><?php echo ! empty( $field['required'] ) ? ' <span aria-hidden="true">*</span>' : ''; ?></span>
\t\t\t\t\t\t<div class="ff-choice-list">
\t\t\t\t\t\t<?php foreach ( (array) ( $field['choices'] ?? array() ) as $c_i => $choice ) : ?>
\t\t\t\t\t\t\t<label class="ff-choice-item"><input type="<?php echo esc_attr( $type ); ?>" name="fields[<?php echo $fid; ?>]<?php echo 'checkbox' === $type ? '[]' : ''; ?>" value="<?php echo esc_attr( $choice['value'] ?? '' ); ?>" <?php echo ( 'radio' === $type && 0 === $c_i ) ? $req : ''; ?> /><span><?php echo esc_html( $choice['label'] ?? '' ); ?></span></label>
\t\t\t\t\t\t<?php endforeach; ?>
\t\t\t\t\t\t</div>
\t\t\t\t\t<?php elseif ( 'rating' === $type ) : ?>
\t\t\t\t\t\t<span class="ff-field-legend"><?php echo $label; ?></span>
\t\t\t\t\t\t<div class="ff-rating-row">
\t\t\t\t\t\t<?php for ( $r = 1; $r <= 5; $r++ ) : ?>
\t\t\t\t\t\t\t<label class="ff-rating-item"><input type="radio" name="fields[<?php echo $fid; ?>]" value="<?php echo $r; ?>" <?php echo ( 1 === $r ) ? $req : ''; ?> /><span><?php echo $r; ?> ★</span></label>
\t\t\t\t\t\t<?php endfor; ?>
\t\t\t\t\t\t</div>
\t\t\t\t\t<?php elseif ( 'repeater' === $type ) :
\t\t\t\t\t\t$sub_fields = ! empty( $field['repeaterFields'] ) && is_array( $field['repeaterFields'] )
\t\t\t\t\t\t\t? $field['repeaterFields']
\t\t\t\t\t\t\t: array( array( 'id' => 'col_1', 'label' => 'Item', 'type' => 'text', 'required' => false ) );
\t\t\t\t\t\t$min_rows   = max( 1, absint( $field['repeaterMinRows'] ?? 1 ) );
\t\t\t\t\t\t$max_rows   = max( $min_rows, absint( $field['repeaterMaxRows'] ?? 10 ) );
\t\t\t\t\t\t$add_label  = sanitize_text_field( $field['repeaterAddLabel'] ?? 'Add Row' );
\t\t\t\t\t?>
\t\t\t\t\t\t<span class="ff-field-legend"><?php echo $label; ?><?php echo ! empty( $field['required'] ) ? ' <span aria-hidden="true">*</span>' : ''; ?></span>
\t\t\t\t\t\t<div class="ff-repeater" data-field-id="<?php echo $fid; ?>" data-min-rows="<?php echo esc_attr( (string) $min_rows ); ?>" data-max-rows="<?php echo esc_attr( (string) $max_rows ); ?>">
\t\t\t\t\t\t\t<div class="ff-repeater-rows">
\t\t\t\t\t\t\t<?php for ( $row_i = 0; $row_i < $min_rows; $row_i++ ) : ?>
\t\t\t\t\t\t\t\t<div class="ff-repeater-row">
\t\t\t\t\t\t\t\t\t<div class="ff-repeater-row-head">
\t\t\t\t\t\t\t\t\t\t<span class="ff-repeater-row-num">Row <?php echo (int) ( $row_i + 1 ); ?></span>
\t\t\t\t\t\t\t\t\t\t<button type="button" class="ff-repeater-remove" <?php echo $min_rows >= 1 ? 'disabled' : ''; ?>><?php esc_html_e( 'Remove', '${slug}' ); ?></button>
\t\t\t\t\t\t\t\t\t</div>
\t\t\t\t\t\t\t\t\t<div class="ff-repeater-grid">
\t\t\t\t\t\t\t\t\t<?php foreach ( $sub_fields as $sf ) :
\t\t\t\t\t\t\t\t\t\t$sid   = esc_attr( sanitize_key( $sf['id'] ?? 'col' ) );
\t\t\t\t\t\t\t\t\t\t$slbl  = esc_html( $sf['label'] ?? 'Column' );
\t\t\t\t\t\t\t\t\t\t$stype = sanitize_key( $sf['type'] ?? 'text' );
\t\t\t\t\t\t\t\t\t\t$sreq  = ! empty( $sf['required'] ) ? 'required aria-required="true"' : '';
\t\t\t\t\t\t\t\t\t\t$sph   = esc_attr( $sf['placeholder'] ?? '' );
\t\t\t\t\t\t\t\t\t\t$sdom  = esc_attr( $dom_prefix . $fid . '_' . $row_i . '_' . $sid );
\t\t\t\t\t\t\t\t\t?>
\t\t\t\t\t\t\t\t\t\t<div class="ff-repeater-sub">
\t\t\t\t\t\t\t\t\t\t\t<label for="<?php echo $sdom; ?>"><?php echo $slbl; ?><?php echo ! empty( $sf['required'] ) ? ' *' : ''; ?></label>
\t\t\t\t\t\t\t\t\t\t\t<?php if ( 'select' === $stype ) : ?>
\t\t\t\t\t\t\t\t\t\t\t\t<select id="<?php echo $sdom; ?>" name="fields[<?php echo $fid; ?>][<?php echo $row_i; ?>][<?php echo $sid; ?>]" data-sub-id="<?php echo $sid; ?>" <?php echo $sreq; ?>>
\t\t\t\t\t\t\t\t\t\t\t\t\t<option value=""><?php esc_html_e( 'Select...', '${slug}' ); ?></option>
\t\t\t\t\t\t\t\t\t\t\t\t\t<?php foreach ( (array) ( $sf['choices'] ?? array() ) as $opt ) : ?>
\t\t\t\t\t\t\t\t\t\t\t\t\t\t<option value="<?php echo esc_attr( (string) $opt ); ?>"><?php echo esc_html( (string) $opt ); ?></option>
\t\t\t\t\t\t\t\t\t\t\t\t\t<?php endforeach; ?>
\t\t\t\t\t\t\t\t\t\t\t\t</select>
\t\t\t\t\t\t\t\t\t\t\t<?php else :
\t\t\t\t\t\t\t\t\t\t\t\t$sub_html = 'email' === $stype ? 'email' : ( 'phone' === $stype ? 'tel' : ( 'number' === $stype ? 'number' : ( 'date' === $stype ? 'date' : 'text' ) ) );
\t\t\t\t\t\t\t\t\t\t\t?>
\t\t\t\t\t\t\t\t\t\t\t\t<input id="<?php echo $sdom; ?>" type="<?php echo esc_attr( $sub_html ); ?>" name="fields[<?php echo $fid; ?>][<?php echo $row_i; ?>][<?php echo $sid; ?>]" data-sub-id="<?php echo $sid; ?>" placeholder="<?php echo $sph; ?>" <?php echo $sreq; ?> />
\t\t\t\t\t\t\t\t\t\t\t<?php endif; ?>
\t\t\t\t\t\t\t\t\t\t</div>
\t\t\t\t\t\t\t\t\t<?php endforeach; ?>
\t\t\t\t\t\t\t\t\t</div>
\t\t\t\t\t\t\t\t</div>
\t\t\t\t\t\t\t<?php endfor; ?>
\t\t\t\t\t\t\t</div>
\t\t\t\t\t\t\t<template class="ff-repeater-tpl">
\t\t\t\t\t\t\t\t<div class="ff-repeater-row">
\t\t\t\t\t\t\t\t\t<div class="ff-repeater-row-head">
\t\t\t\t\t\t\t\t\t\t<span class="ff-repeater-row-num">Row</span>
\t\t\t\t\t\t\t\t\t\t<button type="button" class="ff-repeater-remove"><?php esc_html_e( 'Remove', '${slug}' ); ?></button>
\t\t\t\t\t\t\t\t\t</div>
\t\t\t\t\t\t\t\t\t<div class="ff-repeater-grid">
\t\t\t\t\t\t\t\t\t<?php foreach ( $sub_fields as $sf ) :
\t\t\t\t\t\t\t\t\t\t$sid   = esc_attr( sanitize_key( $sf['id'] ?? 'col' ) );
\t\t\t\t\t\t\t\t\t\t$slbl  = esc_html( $sf['label'] ?? 'Column' );
\t\t\t\t\t\t\t\t\t\t$stype = sanitize_key( $sf['type'] ?? 'text' );
\t\t\t\t\t\t\t\t\t\t$sreq  = ! empty( $sf['required'] ) ? 'required aria-required="true"' : '';
\t\t\t\t\t\t\t\t\t\t$sph   = esc_attr( $sf['placeholder'] ?? '' );
\t\t\t\t\t\t\t\t\t\t$tdom  = esc_attr( $dom_prefix . $fid . '___INDEX___' . $sid );
\t\t\t\t\t\t\t\t\t?>
\t\t\t\t\t\t\t\t\t\t<div class="ff-repeater-sub">
\t\t\t\t\t\t\t\t\t\t\t<label for="<?php echo $tdom; ?>"><?php echo $slbl; ?><?php echo ! empty( $sf['required'] ) ? ' *' : ''; ?></label>
\t\t\t\t\t\t\t\t\t\t\t<?php if ( 'select' === $stype ) : ?>
\t\t\t\t\t\t\t\t\t\t\t\t<select id="<?php echo $tdom; ?>" name="fields[<?php echo $fid; ?>][__INDEX__][<?php echo $sid; ?>]" data-sub-id="<?php echo $sid; ?>" <?php echo $sreq; ?>>
\t\t\t\t\t\t\t\t\t\t\t\t\t<option value=""><?php esc_html_e( 'Select...', '${slug}' ); ?></option>
\t\t\t\t\t\t\t\t\t\t\t\t\t<?php foreach ( (array) ( $sf['choices'] ?? array() ) as $opt ) : ?>
\t\t\t\t\t\t\t\t\t\t\t\t\t\t<option value="<?php echo esc_attr( (string) $opt ); ?>"><?php echo esc_html( (string) $opt ); ?></option>
\t\t\t\t\t\t\t\t\t\t\t\t\t<?php endforeach; ?>
\t\t\t\t\t\t\t\t\t\t\t\t</select>
\t\t\t\t\t\t\t\t\t\t\t<?php else :
\t\t\t\t\t\t\t\t\t\t\t\t$sub_html = 'email' === $stype ? 'email' : ( 'phone' === $stype ? 'tel' : ( 'number' === $stype ? 'number' : ( 'date' === $stype ? 'date' : 'text' ) ) );
\t\t\t\t\t\t\t\t\t\t\t?>
\t\t\t\t\t\t\t\t\t\t\t\t<input id="<?php echo $tdom; ?>" type="<?php echo esc_attr( $sub_html ); ?>" name="fields[<?php echo $fid; ?>][__INDEX__][<?php echo $sid; ?>]" data-sub-id="<?php echo $sid; ?>" placeholder="<?php echo $sph; ?>" <?php echo $sreq; ?> />
\t\t\t\t\t\t\t\t\t\t\t<?php endif; ?>
\t\t\t\t\t\t\t\t\t\t</div>
\t\t\t\t\t\t\t\t\t<?php endforeach; ?>
\t\t\t\t\t\t\t\t\t</div>
\t\t\t\t\t\t\t\t</div>
\t\t\t\t\t\t\t</template>
\t\t\t\t\t\t\t<div class="ff-repeater-footer">
\t\t\t\t\t\t\t\t<button type="button" class="ff-repeater-add">+ <?php echo esc_html( $add_label ); ?></button>
\t\t\t\t\t\t\t\t<span class="ff-repeater-count"><?php echo esc_html( $min_rows . ' / ' . $max_rows . ' rows' ); ?></span>
\t\t\t\t\t\t\t</div>
\t\t\t\t\t\t</div>
\t\t\t\t\t<?php else :
\t\t\t\t\t\t$float_types   = array( 'text', 'textarea', 'email', 'phone', 'number', 'website', 'date', 'time', 'select', 'name', 'address', 'quantity' );
\t\t\t\t\t\t$use_floating  = $is_floating_lbl && in_array( $type, $float_types, true );
\t\t\t\t\t\t$always_float  = in_array( $type, array( 'date', 'time', 'select' ), true );
\t\t\t\t\t\t$effective_ph  = $use_floating ? ' ' : $ph;
\t\t\t\t\t\t$fdom          = esc_attr( $dom_prefix . $fid );
\t\t\t\t\t?>
\t\t\t\t\t\t<?php if ( $use_floating ) : ?>
\t\t\t\t\t\t\t<div class="ff-float-wrap<?php echo $always_float ? ' ff-float-always' : ''; ?>">
\t\t\t\t\t\t\t\t<?php if ( 'textarea' === $type || 'address' === $type ) : ?>
\t\t\t\t\t\t\t\t\t<textarea id="<?php echo $fdom; ?>" name="fields[<?php echo $fid; ?>]" placeholder=" " <?php echo $req; ?>><?php echo esc_textarea( $field['defaultValue'] ?? '' ); ?></textarea>
\t\t\t\t\t\t\t\t<?php elseif ( 'select' === $type ) : ?>
\t\t\t\t\t\t\t\t\t<select id="<?php echo $fdom; ?>" name="fields[<?php echo $fid; ?>]" <?php echo $req; ?>>
\t\t\t\t\t\t\t\t\t\t<option value=""><?php esc_html_e( 'Select an option', '${slug}' ); ?></option>
\t\t\t\t\t\t\t\t\t\t<?php foreach ( (array) ( $field['choices'] ?? array() ) as $choice ) : ?>
\t\t\t\t\t\t\t\t\t\t\t<option value="<?php echo esc_attr( $choice['value'] ?? '' ); ?>"><?php echo esc_html( $choice['label'] ?? '' ); ?></option>
\t\t\t\t\t\t\t\t\t\t<?php endforeach; ?>
\t\t\t\t\t\t\t\t\t</select>
\t\t\t\t\t\t\t\t<?php else :
\t\t\t\t\t\t\t\t\t$html_type = 'text';
\t\t\t\t\t\t\t\t\tif ( 'email' === $type ) { $html_type = 'email'; }
\t\t\t\t\t\t\t\t\telseif ( 'phone' === $type ) { $html_type = 'tel'; }
\t\t\t\t\t\t\t\t\telseif ( 'website' === $type ) { $html_type = 'url'; }
\t\t\t\t\t\t\t\t\telseif ( 'date' === $type ) { $html_type = 'date'; }
\t\t\t\t\t\t\t\t\telseif ( 'time' === $type ) { $html_type = 'time'; }
\t\t\t\t\t\t\t\t\telseif ( 'number' === $type || 'quantity' === $type ) { $html_type = 'number'; }
\t\t\t\t\t\t\t\t?>
\t\t\t\t\t\t\t\t\t<input id="<?php echo $fdom; ?>" type="<?php echo esc_attr( $html_type ); ?>" name="fields[<?php echo $fid; ?>]" value="<?php echo $def; ?>" placeholder=" " <?php echo $req; ?> />
\t\t\t\t\t\t\t\t<?php endif; ?>
\t\t\t\t\t\t\t\t<label class="ff-float-label" for="<?php echo $fdom; ?>"><?php echo $label; ?><?php echo ! empty( $field['required'] ) ? ' <span aria-hidden="true">*</span>' : ''; ?></label>
\t\t\t\t\t\t\t</div>
\t\t\t\t\t\t<?php else : ?>
\t\t\t\t\t\t\t<label for="<?php echo $fdom; ?>"><?php echo $label; ?><?php echo ! empty( $field['required'] ) ? ' <span aria-hidden="true">*</span>' : ''; ?></label>
\t\t\t\t\t\t\t<?php if ( 'textarea' === $type || 'address' === $type ) : ?>
\t\t\t\t\t\t\t\t<textarea id="<?php echo $fdom; ?>" name="fields[<?php echo $fid; ?>]" placeholder="<?php echo $effective_ph; ?>" <?php echo $req; ?>><?php echo esc_textarea( $field['defaultValue'] ?? '' ); ?></textarea>
\t\t\t\t\t\t\t<?php elseif ( 'select' === $type || 'multiselect' === $type ) : ?>
\t\t\t\t\t\t\t\t<select id="<?php echo $fdom; ?>" name="fields[<?php echo $fid; ?>]<?php echo 'multiselect' === $type ? '[]' : ''; ?>" <?php echo 'multiselect' === $type ? 'multiple' : ''; ?> <?php echo $req; ?>>
\t\t\t\t\t\t\t\t\t<?php if ( 'select' === $type ) : ?><option value=""><?php esc_html_e( 'Select an option', '${slug}' ); ?></option><?php endif; ?>
\t\t\t\t\t\t\t\t\t<?php foreach ( (array) ( $field['choices'] ?? array() ) as $choice ) : ?>
\t\t\t\t\t\t\t\t\t\t<option value="<?php echo esc_attr( $choice['value'] ?? '' ); ?>"><?php echo esc_html( $choice['label'] ?? '' ); ?></option>
\t\t\t\t\t\t\t\t\t<?php endforeach; ?>
\t\t\t\t\t\t\t\t</select>
\t\t\t\t\t\t\t<?php else :
\t\t\t\t\t\t\t\t$html_type = 'text';
\t\t\t\t\t\t\t\tif ( 'email' === $type ) { $html_type = 'email'; }
\t\t\t\t\t\t\t\telseif ( 'phone' === $type ) { $html_type = 'tel'; }
\t\t\t\t\t\t\t\telseif ( 'website' === $type ) { $html_type = 'url'; }
\t\t\t\t\t\t\t\telseif ( 'date' === $type ) { $html_type = 'date'; }
\t\t\t\t\t\t\t\telseif ( 'time' === $type ) { $html_type = 'time'; }
\t\t\t\t\t\t\t\telseif ( 'file' === $type ) { $html_type = 'file'; }
\t\t\t\t\t\t\t\telseif ( 'number' === $type || 'quantity' === $type ) { $html_type = 'number'; }
\t\t\t\t\t\t\t?>
\t\t\t\t\t\t\t\t<input id="<?php echo $fdom; ?>" type="<?php echo esc_attr( $html_type ); ?>" name="fields[<?php echo $fid; ?>]" value="<?php echo 'file' === $html_type ? '' : $def; ?>" placeholder="<?php echo $effective_ph; ?>" <?php echo $req; ?> />
\t\t\t\t\t\t\t<?php endif; ?>
\t\t\t\t\t\t<?php endif; ?>
\t\t\t\t\t<?php endif; ?>
\t\t\t\t\t<?php if ( ! empty( $field['description'] ) ) : ?><p class="ff-field-desc"><?php echo esc_html( $field['description'] ); ?></p><?php endif; ?>
\t\t\t\t</div>
\t\t\t<?php endforeach; ?>
\t\t\t<?php if ( $is_last && 'turnstile' === $antispam['challenge_provider'] ) : ?>
\t\t\t\t<div class="ff-field ff-width-full">
\t\t\t\t\t<?php if ( $is_editor_preview || '' === $ts_site_key ) : ?>
\t\t\t\t\t\t<div class="ff-recaptcha-editor-notice"><?php esc_html_e( 'Cloudflare Turnstile verification will appear here on the live page.', '${slug}' ); ?></div>
\t\t\t\t\t<?php else : ?>
\t\t\t\t\t\t<div class="cf-turnstile" data-sitekey="<?php echo esc_attr( $ts_site_key ); ?>" data-theme="<?php echo esc_attr( $antispam['turnstile_theme'] ); ?>"></div>
\t\t\t\t\t<?php endif; ?>
\t\t\t\t</div>
\t\t\t<?php endif; ?>
\t\t\t<?php if ( $is_last && 'hcaptcha' === $antispam['challenge_provider'] ) : ?>
\t\t\t\t<div class="ff-field ff-width-full">
\t\t\t\t\t<?php if ( $is_editor_preview || '' === $hc_site_key ) : ?>
\t\t\t\t\t\t<div class="ff-recaptcha-editor-notice"><?php esc_html_e( 'hCaptcha verification will appear here on the live page.', '${slug}' ); ?></div>
\t\t\t\t\t<?php else : ?>
\t\t\t\t\t\t<div class="h-captcha" data-sitekey="<?php echo esc_attr( $hc_site_key ); ?>" data-theme="<?php echo esc_attr( $antispam['hcaptcha_theme'] ); ?>" data-size="<?php echo esc_attr( $antispam['hcaptcha_size'] ); ?>"></div>
\t\t\t\t\t<?php endif; ?>
\t\t\t\t</div>
\t\t\t<?php endif; ?>
\t\t\t<?php if ( $is_last && 'math' === $antispam['challenge_provider'] && is_array( $math_challenge ) ) : ?>
\t\t\t\t<div class="ff-field ff-width-full ff-math-challenge">
\t\t\t\t\t<label for="ff_math_<?php echo esc_attr( (string) $form_id ); ?>"><?php echo esc_html( $math_challenge['question'] ); ?> <span aria-hidden="true">*</span></label>
\t\t\t\t\t<input id="ff_math_<?php echo esc_attr( (string) $form_id ); ?>" type="text" inputmode="numeric" name="_ff_math_answer" required aria-required="true" placeholder="<?php esc_attr_e( 'Enter numeric answer', '${slug}' ); ?>" />
\t\t\t\t\t<input type="hidden" name="_ff_math_sig" value="<?php echo esc_attr( $math_challenge['sig'] ); ?>" />
\t\t\t\t</div>
\t\t\t<?php endif; ?>
\t\t\t<?php if ( $is_last && ! $rendered_widget && ! empty( $policy['enabled'] ) && 'v2_checkbox' === $policy['version'] && '' !== $site_key ) : ?>
\t\t\t\t<div class="ff-field ff-width-full">
\t\t\t\t\t<div class="g-recaptcha" data-sitekey="<?php echo esc_attr( $site_key ); ?>" data-theme="<?php echo esc_attr( $policy['theme'] ); ?>" data-size="<?php echo esc_attr( $policy['size'] ); ?>"></div>
\t\t\t\t</div>
\t\t\t<?php endif; ?>
\t\t\t</div>
\t\t\t<div class="ff-page-actions">
\t\t\t\t<?php if ( $p_idx > 0 ) : ?>
\t\t\t\t\t<button type="button" class="ff-page-prev"><?php echo esc_html( $page['prev'] ); ?></button>
\t\t\t\t<?php else : ?><span></span><?php endif; ?>
\t\t\t\t<?php if ( ! $is_last ) : ?>
\t\t\t\t\t<button type="button" class="ff-page-next"><?php echo esc_html( $page['next'] ); ?></button>
\t\t\t\t<?php else : ?>
\t\t\t\t\t<button type="submit" class="ff-submit-btn"><?php echo esc_html( $settings['submitButtonText'] ?? 'Submit' ); ?></button>
\t\t\t\t<?php endif; ?>
\t\t\t</div>
\t\t\t</div>
\t\t\t<?php endforeach; ?>
\t\t\t<div class="ff-status" role="status" aria-live="polite"></div>
\t\t</form>
\t\t<?php
\t\treturn (string) ob_get_clean();
\t}
}
`,
  });

  // 6. Submissions Handler (Validation, Honeypot, Google reCAPTCHA siteverify, Merge Tags, DB Entry, Mailgun/SMTP, Webhooks)
  files.push({
    path: `${slug}/includes/class-ff-submissions.php`,
    language: 'php',
    description: 'Verifies CSRF nonce, honeypot, and Google reCAPTCHA v2/v3 tokens server-side, resolves merge tags, saves entries, dispatches Mailgun/SMTP notifications, and triggers validated webhooks.',
    content: `<?php
if ( ! defined( 'ABSPATH' ) ) {
\texit;
}

class FF_Submissions {
\tpublic static function init(): void {
\t\tadd_action( 'wp_ajax_${prefix}_submit', array( __CLASS__, 'handle_ajax' ) );
\t\tadd_action( 'wp_ajax_nopriv_${prefix}_submit', array( __CLASS__, 'handle_ajax' ) );
\t}

\tpublic static function handle_ajax(): void {
\t\tcheck_ajax_referer( '${prefix}_submit', '_ff_nonce' );

\t\tif ( ! empty( $_POST['_ff_hp_email'] ) ) {
\t\t\twp_send_json_success( array( 'message' => __( 'Thank you for your submission.', '${slug}' ) ) );
\t\t}

\t\t$form_id = absint( $_POST['form_id'] ?? 0 );
\t\t$raw     = isset( $_POST['fields'] ) && is_array( $_POST['fields'] ) ? wp_unslash( $_POST['fields'] ) : array();
\t\t$token   = sanitize_text_field( wp_unslash( $_POST['g-recaptcha-response'] ?? '' ) );
\t\t$meta    = array(
\t\t\t'ts'              => sanitize_text_field( wp_unslash( $_POST['_ff_ts'] ?? '' ) ),
\t\t\t'ts_sig'          => sanitize_text_field( wp_unslash( $_POST['_ff_ts_sig'] ?? '' ) ),
\t\t\t'turnstile_token' => sanitize_text_field( wp_unslash( $_POST['cf-turnstile-response'] ?? '' ) ),
\t\t\t'hcaptcha_token'  => sanitize_text_field( wp_unslash( $_POST['h-captcha-response'] ?? '' ) ),
\t\t\t'math_answer'     => sanitize_text_field( wp_unslash( $_POST['_ff_math_answer'] ?? '' ) ),
\t\t\t'math_sig'        => sanitize_text_field( wp_unslash( $_POST['_ff_math_sig'] ?? '' ) ),
\t\t);
\t\t$result  = self::process_submission( $form_id, $raw, $token, $meta );

\t\tif ( is_wp_error( $result ) ) {
\t\t\twp_send_json_error( array( 'message' => $result->get_error_message() ), 400 );
\t\t}

\t\twp_send_json_success( $result );
\t}

\tprivate static function sanitize_field_value( $value ) {
\t\tif ( ! is_array( $value ) ) {
\t\t\treturn sanitize_textarea_field( (string) $value );
\t\t}
\t\t$first = reset( $value );
\t\tif ( is_array( $first ) ) {
\t\t\t$rows = array();
\t\t\tforeach ( $value as $row ) {
\t\t\t\tif ( ! is_array( $row ) ) {
\t\t\t\t\tcontinue;
\t\t\t\t}
\t\t\t\t$clean_row = array();
\t\t\t\tforeach ( $row as $sub_k => $sub_v ) {
\t\t\t\t\t$clean_row[ sanitize_key( (string) $sub_k ) ] = sanitize_text_field( (string) $sub_v );
\t\t\t\t}
\t\t\t\t$rows[] = $clean_row;
\t\t\t}
\t\t\treturn $rows;
\t\t}
\t\treturn array_map( 'sanitize_text_field', $value );
\t}

\tprivate static function format_field_value( $value ): string {
\t\tif ( ! is_array( $value ) ) {
\t\t\treturn (string) $value;
\t\t}
\t\t$first = reset( $value );
\t\tif ( is_array( $first ) ) {
\t\t\t$parts = array();
\t\t\tforeach ( $value as $idx => $row ) {
\t\t\t\tif ( ! is_array( $row ) ) {
\t\t\t\t\tcontinue;
\t\t\t\t}
\t\t\t\t$pairs = array();
\t\t\t\tforeach ( $row as $ck => $cv ) {
\t\t\t\t\tif ( '' !== trim( (string) $cv ) ) {
\t\t\t\t\t\t$pairs[] = $ck . ': ' . $cv;
\t\t\t\t\t}
\t\t\t\t}
\t\t\t\tif ( ! empty( $pairs ) ) {
\t\t\t\t\t$parts[] = 'Row ' . ( $idx + 1 ) . ': ' . implode( ', ', $pairs );
\t\t\t\t}
\t\t\t}
\t\t\treturn implode( ' | ', $parts );
\t\t}
\t\treturn implode( ', ', $value );
\t}

\tprivate static function resolve_merge_tags( string $template, array $schema, int $form_id, array $clean ): string {
\t\t$all_lines = array();
\t\tforeach ( $clean as $k => $v ) {
\t\t\t$val         = self::format_field_value( $v );
\t\t\t$all_lines[] = $k . ': ' . $val;
\t\t}
\t\t$map = array(
\t\t\t'{form_title}'  => sanitize_text_field( $schema['title'] ?? ( 'Form #' . $form_id ) ),
\t\t\t'{form_id}'     => (string) $form_id,
\t\t\t'{admin_email}' => (string) get_option( 'admin_email' ),
\t\t\t'{date_mdy}'    => gmdate( 'n/j/Y' ),
\t\t\t'{all_fields}'  => implode( "\\n", $all_lines ),
\t\t);
\t\t$out = strtr( $template, $map );
\t\treturn (string) preg_replace_callback(
\t\t\t'/\\{(?:field:)?([a-zA-Z0-9_\\-]+)\\}/',
\t\t\tfunction ( $m ) use ( $clean ) {
\t\t\t\t$k = sanitize_key( $m[1] );
\t\t\t\tif ( ! isset( $clean[ $k ] ) ) {
\t\t\t\t\treturn '';
\t\t\t\t}
\t\t\t\treturn self::format_field_value( $clean[ $k ] );
\t\t\t},
\t\t\t$out
\t\t);
\t}

\tpublic static function process_submission( int $form_id, array $raw_values, string $recaptcha_token = '', array $antispam_meta = array() ) {
\t\tglobal $wpdb;
\t\t$forms_table   = $wpdb->prefix . '${prefix}_forms';
\t\t$entries_table = $wpdb->prefix . '${prefix}_entries';

\t\t$row = FF_Cache::get_form( $form_id, false );
\t\tif ( ! $row ) {
\t\t\treturn new WP_Error( 'ff_not_found', __( 'Form not found.', '${slug}' ) );
\t\t}

\t\tif ( ( $row['status'] ?? 'active' ) !== 'active' ) {
\t\t\treturn new WP_Error( 'ff_inactive', __( 'This form is not currently accepting submissions.', '${slug}' ) );
\t\t}

\t\t$schema   = isset( $row['schema'] ) && is_array( $row['schema'] ) ? $row['schema'] : array();
\t\t$settings = $schema['settings'] ?? array();

\t\tif ( ! empty( $settings['requireLogin'] ) && ! is_user_logged_in() ) {
\t\t\treturn new WP_Error( 'ff_login_required', __( 'You must be logged in to submit this form.', '${slug}' ) );
\t\t}

\t\tif ( ! empty( $settings['limitEntries'] ) && ! empty( $settings['maxEntries'] ) ) {
\t\t\t$existing_count = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$entries_table} WHERE form_id = %d", $form_id ) );
\t\t\tif ( $existing_count >= absint( $settings['maxEntries'] ) ) {
\t\t\t\treturn new WP_Error( 'ff_entry_limit', __( 'This form has reached its maximum number of entries.', '${slug}' ) );
\t\t\t}
\t\t}

\t\t$clean = array();
\t\tforeach ( $raw_values as $k => $v ) {
\t\t\t$key = sanitize_key( (string) $k );
\t\t\t$clean[ $key ] = self::sanitize_field_value( $v );
\t\t}

\t\t$spam_check = FF_AntiSpam::verify_submission( $form_id, $schema, $clean, $antispam_meta );
\t\tif ( is_wp_error( $spam_check ) ) {
\t\t\treturn $spam_check;
\t\t}

\t\t$policy        = FF_Recaptcha::resolve_form_policy( $schema, $form_id );
\t\t$captcha_check = FF_Recaptcha::verify_token( $recaptcha_token, $policy );
\t\tif ( is_wp_error( $captcha_check ) ) {
\t\t\treturn $captcha_check;
\t\t}

\t\t$calculated_total = null;
\t\tforeach ( (array) ( $schema['fields'] ?? array() ) as $fld ) {
\t\t\tif ( ( $fld['type'] ?? '' ) === 'calculation' && isset( $clean[ sanitize_key( $fld['id'] ?? '' ) ] ) ) {
\t\t\t\t$calculated_total = (float) $clean[ sanitize_key( $fld['id'] ) ];
\t\t\t}
\t\t}

\t\t$insert_data    = array(
\t\t\t'form_id'    => $form_id,
\t\t\t'status'     => 'unread',
\t\t\t'is_starred' => 0,
\t\t\t'entry_json' => wp_json_encode( $clean ),
\t\t\t'source_url' => esc_url_raw( wp_get_referer() ?: home_url() ),
\t\t\t'user_agent' => sanitize_text_field( substr( $_SERVER['HTTP_USER_AGENT'] ?? '', 0, 250 ) ),
\t\t);
\t\t$insert_formats = array( '%d', '%s', '%d', '%s', '%s', '%s' );
\t\tif ( null !== $calculated_total ) {
\t\t\t$insert_data['calculated_total'] = $calculated_total;
\t\t\t$insert_formats[]                = '%f';
\t\t}
\t\tif ( null !== $captcha_check['score'] ) {
\t\t\t$insert_data['captcha_score'] = (float) $captcha_check['score'];
\t\t\t$insert_formats[]             = '%f';
\t\t}

\t\t$wpdb->insert( $entries_table, $insert_data, $insert_formats );

\t\t$entry_id = (int) $wpdb->insert_id;

\t\tforeach ( (array) ( $schema['notifications'] ?? array() ) as $notif ) {
\t\t\tif ( empty( $notif['active'] ) ) {
\t\t\t\tcontinue;
\t\t\t}
\t\t\t$to       = sanitize_email( self::resolve_merge_tags( (string) ( $notif['to'] ?? '{admin_email}' ), $schema, $form_id, $clean ) );
\t\t\t$subject  = sanitize_text_field( self::resolve_merge_tags( (string) ( $notif['subject'] ?? 'New Form Submission' ), $schema, $form_id, $clean ) );
\t\t\t$body     = self::resolve_merge_tags( (string) ( $notif['message'] ?? '{all_fields}' ), $schema, $form_id, $clean );
\t\t\t$reply_to = ! empty( $notif['replyTo'] ) ? sanitize_email( self::resolve_merge_tags( (string) $notif['replyTo'], $schema, $form_id, $clean ) ) : '';
\t\t\tif ( is_email( $to ) ) {
\t\t\t\tFF_Mailer::send(
\t\t\t\t\t$to,
\t\t\t\t\t$subject,
\t\t\t\t\t$body,
\t\t\t\t\tarray(
\t\t\t\t\t\t'form_id'    => $form_id,
\t\t\t\t\t\t'entry_id'   => $entry_id,
\t\t\t\t\t\t'from_name'  => $notif['fromName'] ?? '',
\t\t\t\t\t\t'from_email' => $notif['fromEmail'] ?? '',
\t\t\t\t\t\t'reply_to'   => $reply_to,
\t\t\t\t\t)
\t\t\t\t);
\t\t\t}
\t\t}

\t\tforeach ( (array) ( $schema['webhooks'] ?? array() ) as $hook ) {
\t\t\tif ( empty( $hook['active'] ) || empty( $hook['url'] ) ) {
\t\t\t\tcontinue;
\t\t\t}
\t\t\t$hook_url = esc_url_raw( (string) $hook['url'], array( 'http', 'https' ) );
\t\t\tif ( '' === $hook_url ) {
\t\t\t\tcontinue;
\t\t\t}
\t\t\twp_safe_remote_post(
\t\t\t\t$hook_url,
\t\t\t\tarray(
\t\t\t\t\t'method'  => ( ( $hook['method'] ?? 'POST' ) === 'PUT' ) ? 'PUT' : 'POST',
\t\t\t\t\t'timeout' => 10,
\t\t\t\t\t'headers' => array( 'Content-Type' => 'application/json' ),
\t\t\t\t\t'body'    => wp_json_encode( array( 'form_id' => $form_id, 'entry_id' => $entry_id, 'captcha_score' => $captcha_check['score'], 'values' => $clean ) ),
\t\t\t\t)
\t\t\t);
\t\t}

\t\t$default_conf = $schema['confirmations'][0] ?? array();
\t\t$conf_message = self::resolve_merge_tags( (string) ( $default_conf['message'] ?? __( 'Thank you for your submission.', '${slug}' ) ), $schema, $form_id, $clean );
\t\t$redirect_url = ( ( $default_conf['type'] ?? 'message' ) === 'redirect' && ! empty( $default_conf['redirectUrl'] ) )
\t\t\t? esc_url_raw( (string) $default_conf['redirectUrl'], array( 'http', 'https' ) )
\t\t\t: '';

\t\treturn array(
\t\t\t'entry_id'      => $entry_id,
\t\t\t'captcha_score' => $captcha_check['score'],
\t\t\t'message'       => wp_kses_post( $conf_message ),
\t\t\t'redirect_url'  => $redirect_url,
\t\t);
\t}
}
`,
  });

  // 7. Full Authenticated WordPress REST API (Powers Native wp-admin SPA + Gutenberg Block + Public Submissions)
  files.push({
    path: `${slug}/includes/class-ff-rest-api.php`,
    language: 'php',
    description: 'Registers authenticated WordPress REST API CRUD routes (/forms, /entries, /import, /export, /settings, /mail-logs) for wp-admin and Gutenberg Block.',
    content: `<?php
if ( ! defined( 'ABSPATH' ) ) {
\texit;
}

class FF_Rest_Api {
\tpublic static function init(): void {
\t\tadd_action( 'rest_api_init', array( __CLASS__, 'register_routes' ) );
\t}

\tpublic static function can_manage(): bool {
\t\treturn current_user_can( 'manage_options' );
\t}

\tpublic static function can_edit_posts(): bool {
\t\treturn current_user_can( 'edit_posts' );
\t}

\tpublic static function can_update_plugins(): bool {
\t\treturn current_user_can( 'update_plugins' );
\t}

\tpublic static function register_routes(): void {
\t\t$ns = '${slug}/v1';

\t\tregister_rest_route( $ns, '/forms/picker', array(
\t\t\t'methods'             => 'GET',
\t\t\t'callback'            => array( __CLASS__, 'list_forms_for_picker' ),
\t\t\t'permission_callback' => array( __CLASS__, 'can_edit_posts' ),
\t\t) );

\t\tregister_rest_route( $ns, '/forms', array(
\t\t\tarray( 'methods' => 'GET',  'callback' => array( __CLASS__, 'list_forms' ),  'permission_callback' => array( __CLASS__, 'can_manage' ) ),
\t\t\tarray( 'methods' => 'POST', 'callback' => array( __CLASS__, 'create_form' ), 'permission_callback' => array( __CLASS__, 'can_manage' ) ),
\t\t) );

\t\tregister_rest_route( $ns, '/forms/(?P<id>\\d+)', array(
\t\t\tarray( 'methods' => 'GET',    'callback' => array( __CLASS__, 'get_form' ),    'permission_callback' => array( __CLASS__, 'can_manage' ) ),
\t\t\tarray( 'methods' => 'PUT',    'callback' => array( __CLASS__, 'update_form' ), 'permission_callback' => array( __CLASS__, 'can_manage' ) ),
\t\t\tarray( 'methods' => 'DELETE', 'callback' => array( __CLASS__, 'delete_form' ), 'permission_callback' => array( __CLASS__, 'can_manage' ) ),
\t\t) );

\t\tregister_rest_route( $ns, '/forms/(?P<id>\\d+)/duplicate', array(
\t\t\t'methods' => 'POST', 'callback' => array( __CLASS__, 'duplicate_form' ), 'permission_callback' => array( __CLASS__, 'can_manage' ),
\t\t) );

\t\tregister_rest_route( $ns, '/entries', array(
\t\t\t'methods' => 'GET', 'callback' => array( __CLASS__, 'list_entries' ), 'permission_callback' => array( __CLASS__, 'can_manage' ),
\t\t) );

\t\tregister_rest_route( $ns, '/entries/(?P<id>\\d+)', array(
\t\t\tarray( 'methods' => 'PATCH',  'callback' => array( __CLASS__, 'update_entry' ), 'permission_callback' => array( __CLASS__, 'can_manage' ) ),
\t\t\tarray( 'methods' => 'DELETE', 'callback' => array( __CLASS__, 'delete_entry' ), 'permission_callback' => array( __CLASS__, 'can_manage' ) ),
\t\t) );

\t\tregister_rest_route( $ns, '/entries/export', array(
\t\t\t'methods' => 'GET', 'callback' => array( __CLASS__, 'export_entries_csv' ), 'permission_callback' => array( __CLASS__, 'can_manage' ),
\t\t) );

\t\tregister_rest_route( $ns, '/import', array(
\t\t\t'methods' => 'POST', 'callback' => array( __CLASS__, 'import_forms' ), 'permission_callback' => array( __CLASS__, 'can_manage' ),
\t\t) );

\t\tregister_rest_route( $ns, '/export', array(
\t\t\t'methods' => 'GET', 'callback' => array( __CLASS__, 'export_forms' ), 'permission_callback' => array( __CLASS__, 'can_manage' ),
\t\t) );

\t\tregister_rest_route( $ns, '/settings/antispam', array(
\t\t\tarray( 'methods' => 'GET',  'callback' => array( __CLASS__, 'get_antispam_settings' ),  'permission_callback' => array( __CLASS__, 'can_manage' ) ),
\t\t\tarray( 'methods' => 'POST', 'callback' => array( __CLASS__, 'save_antispam_settings' ), 'permission_callback' => array( __CLASS__, 'can_manage' ) ),
\t\t) );

\t\tregister_rest_route( $ns, '/settings/recaptcha', array(
\t\t\tarray( 'methods' => 'GET',  'callback' => array( __CLASS__, 'get_recaptcha_settings' ),  'permission_callback' => array( __CLASS__, 'can_manage' ) ),
\t\t\tarray( 'methods' => 'POST', 'callback' => array( __CLASS__, 'save_recaptcha_settings' ), 'permission_callback' => array( __CLASS__, 'can_manage' ) ),
\t\t) );

\t\tregister_rest_route( $ns, '/settings/mailer', array(
\t\t\tarray( 'methods' => 'GET',  'callback' => array( __CLASS__, 'get_mailer_settings' ),  'permission_callback' => array( __CLASS__, 'can_manage' ) ),
\t\t\tarray( 'methods' => 'POST', 'callback' => array( __CLASS__, 'save_mailer_settings' ), 'permission_callback' => array( __CLASS__, 'can_manage' ) ),
\t\t) );

\t\tregister_rest_route( $ns, '/settings/mailer/test', array(
\t\t\t'methods' => 'POST', 'callback' => array( __CLASS__, 'send_test_email' ), 'permission_callback' => array( __CLASS__, 'can_manage' ),
\t\t) );

\t\tregister_rest_route( $ns, '/settings/updater', array(
\t\t\tarray( 'methods' => 'GET',  'callback' => array( __CLASS__, 'get_updater_settings' ),  'permission_callback' => array( __CLASS__, 'can_manage' ) ),
\t\t\tarray( 'methods' => 'POST', 'callback' => array( __CLASS__, 'save_updater_settings' ), 'permission_callback' => array( __CLASS__, 'can_manage' ) ),
\t\t) );

\t\tregister_rest_route( $ns, '/updater/check', array(
\t\t\t'methods' => 'POST', 'callback' => array( __CLASS__, 'check_plugin_updates' ), 'permission_callback' => array( __CLASS__, 'can_update_plugins' ),
\t\t) );

\t\tregister_rest_route( $ns, '/mail-logs', array(
\t\t\tarray( 'methods' => 'GET',    'callback' => array( __CLASS__, 'list_mail_logs' ),  'permission_callback' => array( __CLASS__, 'can_manage' ) ),
\t\t\tarray( 'methods' => 'DELETE', 'callback' => array( __CLASS__, 'clear_mail_logs' ), 'permission_callback' => array( __CLASS__, 'can_manage' ) ),
\t\t) );
${
  config.enableRestApi
    ? `
\t\tregister_rest_route( $ns, '/submit', array(
\t\t\t'methods' => 'POST', 'callback' => array( __CLASS__, 'submit_form' ), 'permission_callback' => '__return_true',
\t\t) );`
    : ''
}
\t}

\tpublic static function list_forms_for_picker(): WP_REST_Response {
\t\tglobal $wpdb;
\t\t$forms_table = $wpdb->prefix . '${prefix}_forms';
\t\t$rows        = $wpdb->get_results(
\t\t\t$wpdb->prepare(
\t\t\t\t"SELECT id, title, status FROM {$forms_table} WHERE status = %s ORDER BY id DESC",
\t\t\t\t'active'
\t\t\t),
\t\t\tARRAY_A
\t\t);
\t\t$out         = array();
\t\tforeach ( (array) $rows as $r ) {
\t\t\t$out[] = array(
\t\t\t\t'id'     => (int) $r['id'],
\t\t\t\t'title'  => (string) $r['title'],
\t\t\t\t'status' => (string) $r['status'],
\t\t\t);
\t\t}
\t\treturn new WP_REST_Response( $out, 200 );
\t}

\tpublic static function list_forms(): WP_REST_Response {
\t\tglobal $wpdb;
\t\t$forms_table   = $wpdb->prefix . '${prefix}_forms';
\t\t$entries_table = $wpdb->prefix . '${prefix}_entries';
\t\t$rows          = $wpdb->get_results( "SELECT id, title, source, status, schema_json, updated_at FROM {$forms_table} ORDER BY id DESC", ARRAY_A );
\t\t$counts_raw    = $wpdb->get_results( "SELECT form_id, COUNT(*) AS cnt FROM {$entries_table} GROUP BY form_id", ARRAY_A );
\t\t$counts        = array();
\t\tforeach ( (array) $counts_raw as $c ) {
\t\t\t$counts[ (int) $c['form_id'] ] = (int) $c['cnt'];
\t\t}
\t\t$out = array();
\t\tforeach ( (array) $rows as $r ) {
\t\t\t$schema = json_decode( $r['schema_json'], true );
\t\t\t$out[]  = array(
\t\t\t\t'id'          => (int) $r['id'],
\t\t\t\t'title'       => $r['title'],
\t\t\t\t'source'      => $r['source'],
\t\t\t\t'status'      => $r['status'],
\t\t\t\t'field_count' => is_array( $schema['fields'] ?? null ) ? count( $schema['fields'] ) : 0,
\t\t\t\t'entry_count' => $counts[ (int) $r['id'] ] ?? 0,
\t\t\t\t'updated_at'  => $r['updated_at'],
\t\t\t);
\t\t}
\t\treturn new WP_REST_Response( $out, 200 );
\t}

\tpublic static function get_form( WP_REST_Request $request ): WP_REST_Response {
\t\tglobal $wpdb;
\t\t$table = $wpdb->prefix . '${prefix}_forms';
\t\t$id    = absint( $request['id'] );
\t\t$row   = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$table} WHERE id = %d", $id ), ARRAY_A );
\t\tif ( ! $row ) {
\t\t\treturn new WP_REST_Response( array( 'message' => 'Form not found.' ), 404 );
\t\t}
\t\treturn new WP_REST_Response( array(
\t\t\t'id'     => (int) $row['id'],
\t\t\t'title'  => $row['title'],
\t\t\t'source' => $row['source'],
\t\t\t'status' => $row['status'],
\t\t\t'schema' => json_decode( $row['schema_json'], true ),
\t\t), 200 );
\t}

\tpublic static function create_form( WP_REST_Request $request ): WP_REST_Response {
\t\tglobal $wpdb;
\t\t$table  = $wpdb->prefix . '${prefix}_forms';
\t\t$title  = sanitize_text_field( (string) $request->get_param( 'title' ) ?: 'Untitled Form' );
\t\t$status = ( $request->get_param( 'status' ) === 'draft' ) ? 'draft' : 'active';
\t\t$source = sanitize_key( (string) $request->get_param( 'source' ) ?: 'native' );
\t\t$schema = $request->get_param( 'schema' );
\t\t$schema = is_array( $schema ) ? $schema : array( 'title' => $title, 'fields' => array() );
\t\t$wpdb->insert(
\t\t\t$table,
\t\t\tarray( 'title' => $title, 'source' => $source, 'status' => $status, 'schema_json' => wp_json_encode( $schema ) ),
\t\t\tarray( '%s', '%s', '%s', '%s' )
\t\t);
\t\treturn new WP_REST_Response( array( 'id' => (int) $wpdb->insert_id, 'title' => $title, 'status' => $status ), 201 );
\t}

\tpublic static function update_form( WP_REST_Request $request ): WP_REST_Response {
\t\tglobal $wpdb;
\t\t$table  = $wpdb->prefix . '${prefix}_forms';
\t\t$id     = absint( $request['id'] );
\t\t$title  = sanitize_text_field( (string) $request->get_param( 'title' ) ?: 'Untitled Form' );
\t\t$status = ( $request->get_param( 'status' ) === 'draft' ) ? 'draft' : 'active';
\t\t$schema = $request->get_param( 'schema' );
\t\tif ( ! is_array( $schema ) ) {
\t\t\treturn new WP_REST_Response( array( 'message' => 'Invalid form schema.' ), 400 );
\t\t}
\t\t$wpdb->update(
\t\t\t$table,
\t\t\tarray( 'title' => $title, 'status' => $status, 'schema_json' => wp_json_encode( $schema ) ),
\t\t\tarray( 'id' => $id ),
\t\t\tarray( '%s', '%s', '%s' ),
\t\t\tarray( '%d' )
\t\t);
\t\tFF_Cache::invalidate_form( $id );
\t\treturn new WP_REST_Response( array( 'id' => $id, 'title' => $title, 'status' => $status ), 200 );
\t}

\tpublic static function delete_form( WP_REST_Request $request ): WP_REST_Response {
\t\tglobal $wpdb;
\t\t$table = $wpdb->prefix . '${prefix}_forms';
\t\t$id    = absint( $request['id'] );
\t\t$wpdb->delete( $table, array( 'id' => $id ), array( '%d' ) );
\t\tFF_Cache::invalidate_form( $id );
\t\treturn new WP_REST_Response( array( 'deleted' => true ), 200 );
\t}

\tpublic static function duplicate_form( WP_REST_Request $request ): WP_REST_Response {
\t\tglobal $wpdb;
\t\t$table = $wpdb->prefix . '${prefix}_forms';
\t\t$row   = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$table} WHERE id = %d", absint( $request['id'] ) ), ARRAY_A );
\t\tif ( ! $row ) {
\t\t\treturn new WP_REST_Response( array( 'message' => 'Form not found.' ), 404 );
\t\t}
\t\t$copy_title = $row['title'] . ' (Copy)';
\t\t$wpdb->insert(
\t\t\t$table,
\t\t\tarray( 'title' => $copy_title, 'source' => $row['source'], 'status' => 'draft', 'schema_json' => $row['schema_json'] ),
\t\t\tarray( '%s', '%s', '%s', '%s' )
\t\t);
\t\tFF_Cache::invalidate_form( (int) $wpdb->insert_id );
\t\treturn new WP_REST_Response( array( 'id' => (int) $wpdb->insert_id, 'title' => $copy_title ), 201 );
\t}

\tpublic static function list_entries( WP_REST_Request $request ): WP_REST_Response {
\t\tglobal $wpdb;
\t\t$entries_table = $wpdb->prefix . '${prefix}_entries';
\t\t$forms_table   = $wpdb->prefix . '${prefix}_forms';
\t\t$form_id       = absint( $request->get_param( 'form_id' ) );
\t\t$status        = sanitize_key( (string) $request->get_param( 'status' ) );

\t\t$where  = array( '1=1' );
\t\t$params = array();
\t\tif ( $form_id > 0 ) {
\t\t\t$where[]  = 'e.form_id = %d';
\t\t\t$params[] = $form_id;
\t\t}
\t\tif ( 'starred' === $status ) {
\t\t\t$where[] = 'e.is_starred = 1';
\t\t} elseif ( in_array( $status, array( 'unread', 'read', 'spam' ), true ) ) {
\t\t\t$where[]  = 'e.status = %s';
\t\t\t$params[] = $status;
\t\t}
\t\t$sql = "SELECT e.*, f.title AS form_title FROM {$entries_table} e LEFT JOIN {$forms_table} f ON f.id = e.form_id WHERE " . implode( ' AND ', $where ) . ' ORDER BY e.id DESC LIMIT 200';
\t\t$rows = ! empty( $params ) ? $wpdb->get_results( $wpdb->prepare( $sql, $params ), ARRAY_A ) : $wpdb->get_results( $sql, ARRAY_A );
\t\t$out  = array();
\t\tforeach ( (array) $rows as $r ) {
\t\t\t$out[] = array(
\t\t\t\t'id'            => (int) $r['id'],
\t\t\t\t'form_id'       => (int) $r['form_id'],
\t\t\t\t'form_title'    => $r['form_title'] ?: ( 'Form #' . $r['form_id'] ),
\t\t\t\t'status'        => $r['status'],
\t\t\t\t'starred'       => ! empty( $r['is_starred'] ),
\t\t\t\t'total'         => $r['calculated_total'],
\t\t\t\t'captcha_score' => $r['captcha_score'],
\t\t\t\t'values'        => json_decode( $r['entry_json'], true ) ?: array(),
\t\t\t\t'created_at'    => $r['created_at'],
\t\t\t);
\t\t}
\t\treturn new WP_REST_Response( $out, 200 );
\t}

\tpublic static function update_entry( WP_REST_Request $request ): WP_REST_Response {
\t\tglobal $wpdb;
\t\t$table  = $wpdb->prefix . '${prefix}_entries';
\t\t$id     = absint( $request['id'] );
\t\t$data   = array();
\t\t$format = array();
\t\tif ( null !== $request->get_param( 'status' ) ) {
\t\t\t$st = sanitize_key( (string) $request->get_param( 'status' ) );
\t\t\tif ( in_array( $st, array( 'unread', 'read', 'spam' ), true ) ) {
\t\t\t\t$data['status'] = $st;
\t\t\t\t$format[]       = '%s';
\t\t\t}
\t\t}
\t\tif ( null !== $request->get_param( 'starred' ) ) {
\t\t\t$data['is_starred'] = ! empty( $request->get_param( 'starred' ) ) ? 1 : 0;
\t\t\t$format[]           = '%d';
\t\t}
\t\tif ( ! empty( $data ) ) {
\t\t\t$wpdb->update( $table, $data, array( 'id' => $id ), $format, array( '%d' ) );
\t\t}
\t\treturn new WP_REST_Response( array( 'updated' => true ), 200 );
\t}

\tpublic static function delete_entry( WP_REST_Request $request ): WP_REST_Response {
\t\tglobal $wpdb;
\t\t$table = $wpdb->prefix . '${prefix}_entries';
\t\t$wpdb->delete( $table, array( 'id' => absint( $request['id'] ) ), array( '%d' ) );
\t\treturn new WP_REST_Response( array( 'deleted' => true ), 200 );
\t}

\tprivate static function csv_cell( string $v ): string {
\t\tif ( '' !== $v && in_array( $v[0], array( '=', '+', '-', '@', "\\t", "\\r" ), true ) ) {
\t\t\t$v = "'" . $v;
\t\t}
\t\treturn '"' . str_replace( '"', '""', $v ) . '"';
\t}

\tpublic static function export_entries_csv( WP_REST_Request $request ): WP_REST_Response {
\t\t$list  = self::list_entries( $request )->get_data();
\t\t$lines = array( '"Entry ID","Form","Status","reCAPTCHA Score","Submitted At","Values JSON"' );
\t\tforeach ( (array) $list as $e ) {
\t\t\t$lines[] = implode( ',', array(
\t\t\t\tself::csv_cell( (string) $e['id'] ),
\t\t\t\tself::csv_cell( (string) $e['form_title'] ),
\t\t\t\tself::csv_cell( (string) $e['status'] ),
\t\t\t\tself::csv_cell( (string) ( $e['captcha_score'] ?? '' ) ),
\t\t\t\tself::csv_cell( (string) $e['created_at'] ),
\t\t\t\tself::csv_cell( (string) wp_json_encode( $e['values'] ) ),
\t\t\t) );
\t\t}
\t\treturn new WP_REST_Response( array( 'filename' => '${slug}-entries-' . gmdate( 'Ymd' ) . '.csv', 'csv' => implode( "\\n", $lines ) ), 200 );
\t}

\tpublic static function import_forms( WP_REST_Request $request ): WP_REST_Response {
\t\tif ( ! class_exists( 'FF_Importers' ) ) {
\t\t\treturn new WP_REST_Response( array( 'message' => 'Importers module is disabled in this plugin build.' ), 400 );
\t\t}
\t\t$raw = (string) $request->get_param( 'json' );
\t\t$res = FF_Importers::import_json( $raw );
\t\tif ( ! empty( $res['errors'] ) ) {
\t\t\treturn new WP_REST_Response( array( 'message' => implode( ' ', $res['errors'] ) ), 400 );
\t\t}
\t\treturn new WP_REST_Response( $res, 200 );
\t}

\tpublic static function export_forms( WP_REST_Request $request ): WP_REST_Response {
\t\tglobal $wpdb;
\t\t$table   = $wpdb->prefix . '${prefix}_forms';
\t\t$form_id = absint( $request->get_param( 'form_id' ) );
\t\t$rows    = $form_id > 0
\t\t\t? $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$table} WHERE id = %d", $form_id ), ARRAY_A )
\t\t\t: $wpdb->get_results( "SELECT * FROM {$table} ORDER BY id DESC", ARRAY_A );
\t\t$forms = array();
\t\tforeach ( (array) $rows as $r ) {
\t\t\t$decoded         = json_decode( $r['schema_json'], true ) ?: array();
\t\t\t$decoded['title'] = $r['title'];
\t\t\t$forms[]         = $decoded;
\t\t}
\t\treturn new WP_REST_Response( array( 'generator' => 'formaforge', 'formaforgeVersion' => ${constPrefix}_VERSION, 'exportedAt' => gmdate( 'c' ), 'forms' => $forms ), 200 );
\t}

\tpublic static function get_antispam_settings(): WP_REST_Response {
\t\t$opts = FF_AntiSpam::get_settings();
\t\treturn new WP_REST_Response( array(
\t\t\t'challenge_provider'        => $opts['challenge_provider'],
\t\t\t'turnstile_mode'            => $opts['turnstile_mode'],
\t\t\t'turnstile_theme'           => $opts['turnstile_theme'],
\t\t\t'turnstile_site_key'        => FF_AntiSpam::get_turnstile_site_key(),
\t\t\t'has_turnstile_secret'      => '' !== FF_AntiSpam::get_turnstile_secret_key(),
\t\t\t'turnstile_const'           => defined( '${constPrefix}_TURNSTILE_SITE_KEY' ) && defined( '${constPrefix}_TURNSTILE_SECRET_KEY' ),
\t\t\t'hcaptcha_theme'            => $opts['hcaptcha_theme'],
\t\t\t'hcaptcha_size'             => $opts['hcaptcha_size'],
\t\t\t'hcaptcha_site_key'         => FF_AntiSpam::get_hcaptcha_site_key(),
\t\t\t'has_hcaptcha_secret'       => '' !== FF_AntiSpam::get_hcaptcha_secret_key(),
\t\t\t'hcaptcha_const'            => defined( '${constPrefix}_HCAPTCHA_SITE_KEY' ) && defined( '${constPrefix}_HCAPTCHA_SECRET_KEY' ),
\t\t\t'time_trap_enabled'         => ! empty( $opts['time_trap_enabled'] ),
\t\t\t'min_submit_seconds'        => (int) $opts['min_submit_seconds'],
\t\t\t'rate_limit_enabled'        => ! empty( $opts['rate_limit_enabled'] ),
\t\t\t'rate_limit_max'            => (int) $opts['rate_limit_max'],
\t\t\t'rate_limit_window_minutes' => (int) $opts['rate_limit_window_minutes'],
\t\t\t'keyword_blocklist_enabled' => ! empty( $opts['keyword_blocklist_enabled'] ),
\t\t\t'blocked_keywords'          => (string) $opts['blocked_keywords'],
\t\t\t'block_disposable_emails'   => ! empty( $opts['block_disposable_emails'] ),
\t\t\t'max_links_allowed'         => (int) $opts['max_links_allowed'],
\t\t\t'akismet_enabled'           => ! empty( $opts['akismet_enabled'] ),
\t\t\t'akismet_active'            => class_exists( 'Akismet' ),
\t\t), 200 );
\t}

\tpublic static function save_antispam_settings( WP_REST_Request $request ): WP_REST_Response {
\t\t$clean = FF_AntiSpam::sanitize_settings( (array) $request->get_json_params() );
\t\tupdate_option( '${prefix}_antispam_settings', $clean );
\t\tFF_Cache::invalidate_option( '${prefix}_antispam_settings' );
\t\treturn self::get_antispam_settings();
\t}

\tpublic static function get_recaptcha_settings(): WP_REST_Response {
\t\t$opts = FF_Recaptcha::get_global_settings();
\t\treturn new WP_REST_Response( array(
\t\t\t'enabled'         => ! empty( $opts['enabled'] ),
\t\t\t'version'         => $opts['version'],
\t\t\t'score_threshold' => (float) $opts['score_threshold'],
\t\t\t'theme'           => $opts['theme'],
\t\t\t'size'            => $opts['size'],
\t\t\t'badge_position'  => $opts['badge_position'],
\t\t\t'site_key'        => FF_Recaptcha::get_site_key(),
\t\t\t'has_secret'      => '' !== FF_Recaptcha::get_secret_key(),
\t\t\t'using_constants' => defined( '${constPrefix}_RECAPTCHA_SITE_KEY' ) && defined( '${constPrefix}_RECAPTCHA_SECRET_KEY' ),
\t\t), 200 );
\t}

\tpublic static function save_recaptcha_settings( WP_REST_Request $request ): WP_REST_Response {
\t\t$clean = FF_Recaptcha::sanitize_settings( (array) $request->get_json_params() );
\t\tupdate_option( '${prefix}_recaptcha_settings', $clean );
\t\tFF_Cache::invalidate_option( '${prefix}_recaptcha_settings' );
\t\treturn self::get_recaptcha_settings();
\t}

\tpublic static function get_mailer_settings(): WP_REST_Response {
\t\t$opts = FF_Mailer::get_settings();
\t\treturn new WP_REST_Response( array(
\t\t\t'provider'             => $opts['provider'],
\t\t\t'from_name'            => $opts['from_name'],
\t\t\t'from_email'           => $opts['from_email'],
\t\t\t'force_from'           => ! empty( $opts['force_from'] ),
\t\t\t'fallback_to_wp_mail'  => ! empty( $opts['fallback_to_wp_mail'] ),
\t\t\t'log_emails'           => ! empty( $opts['log_emails'] ),
\t\t\t'mailgun_region'       => $opts['mailgun_region'],
\t\t\t'mailgun_domain'       => $opts['mailgun_domain'],
\t\t\t'has_mailgun_key'      => '' !== FF_Mailer::get_mailgun_api_key(),
\t\t\t'mailgun_const'        => defined( '${constPrefix}_MAILGUN_API_KEY' ),
\t\t\t'mailgun_track_clicks' => ! empty( $opts['mailgun_track_clicks'] ),
\t\t\t'mailgun_track_opens'  => ! empty( $opts['mailgun_track_opens'] ),
\t\t\t'smtp_host'            => $opts['smtp_host'],
\t\t\t'smtp_port'            => (int) $opts['smtp_port'],
\t\t\t'smtp_encryption'      => $opts['smtp_encryption'],
\t\t\t'smtp_auth'            => ! empty( $opts['smtp_auth'] ),
\t\t\t'smtp_username'        => FF_Mailer::get_smtp_username(),
\t\t\t'has_smtp_password'    => '' !== FF_Mailer::get_smtp_password(),
\t\t\t'smtp_const'           => defined( '${constPrefix}_SMTP_PASSWORD' ),
\t\t\t'smtp_auto_tls'        => ! empty( $opts['smtp_auto_tls'] ),
\t\t), 200 );
\t}

\tpublic static function save_mailer_settings( WP_REST_Request $request ): WP_REST_Response {
\t\t$clean = FF_Mailer::sanitize_settings( (array) $request->get_json_params() );
\t\tupdate_option( '${prefix}_mailer_settings', $clean );
\t\tFF_Cache::invalidate_option( '${prefix}_mailer_settings' );
\t\treturn self::get_mailer_settings();
\t}

\tpublic static function send_test_email( WP_REST_Request $request ): WP_REST_Response {
\t\t$to  = sanitize_email( (string) $request->get_param( 'to' ) ?: get_option( 'admin_email' ) );
\t\t$res = FF_Mailer::send( $to, '${phpSingleQuoteEscape(config.pluginName)} Test Email', 'Your Mailgun / SMTP configuration is active and delivering notifications.' );
\t\treturn new WP_REST_Response( $res, $res['ok'] ? 200 : 400 );
\t}

\tpublic static function list_mail_logs( WP_REST_Request $request ): WP_REST_Response {
\t\t$entry_id = $request->get_param( 'entry_id' ) ? absint( $request->get_param( 'entry_id' ) ) : null;
\t\treturn new WP_REST_Response( FF_Mailer::get_recent_logs( $entry_id ), 200 );
\t}

\tpublic static function clear_mail_logs(): WP_REST_Response {
\t\tFF_Mailer::clear_logs();
\t\treturn new WP_REST_Response( array( 'cleared' => true ), 200 );
\t}

\tpublic static function get_updater_settings(): WP_REST_Response {
\t\treturn new WP_REST_Response( FF_Updater::get_status(), 200 );
\t}

\tpublic static function save_updater_settings( WP_REST_Request $request ): WP_REST_Response {
\t\t$params       = (array) $request->get_json_params();
\t\t$manifest_raw = isset( $params['manifest_url'] ) ? trim( (string) $params['manifest_url'] ) : '';
\t\t$normalized   = '' === $manifest_raw ? '' : FF_Updater::normalize_drive_url( $manifest_raw );
\t\tif ( '' !== $manifest_raw && '' === $normalized ) {
\t\t\treturn new WP_REST_Response(
\t\t\t\tarray( 'message' => __( 'Enter a valid Google Drive file link (HTTPS on drive.google.com, drive.usercontent.google.com, or docs.google.com). Folder links are not supported.', '${slug}' ) ),
\t\t\t\t400
\t\t\t);
\t\t}

\t\t$repo_raw        = isset( $params['github_repo'] ) ? trim( (string) $params['github_repo'] ) : '';
\t\t$normalized_repo = '' === $repo_raw ? '' : FF_Updater::normalize_github_repo( $repo_raw );
\t\tif ( '' !== $repo_raw && '' === $normalized_repo ) {
\t\t\treturn new WP_REST_Response(
\t\t\t\tarray( 'message' => __( 'Enter a valid GitHub repository (owner/repo or https://github.com/owner/repo).', '${slug}' ) ),
\t\t\t\t400
\t\t\t);
\t\t}

\t\t$asset_raw   = isset( $params['github_asset_name'] ) ? trim( (string) $params['github_asset_name'] ) : '';
\t\t$clean_asset = '' === $asset_raw ? '' : FF_Updater::sanitize_github_asset_name( $asset_raw );
\t\tif ( '' !== $asset_raw && '' === $clean_asset ) {
\t\t\treturn new WP_REST_Response(
\t\t\t\tarray( 'message' => __( 'GitHub asset filename must end with .zip and contain only letters, numbers, dots, hyphens, or underscores.', '${slug}' ) ),
\t\t\t\t400
\t\t\t);
\t\t}

\t\t$params['manifest_url']      = $normalized;
\t\t$params['github_repo']       = $normalized_repo;
\t\t$params['github_asset_name'] = $clean_asset;
\t\t$clean                       = FF_Updater::sanitize_settings( $params );
\t\tupdate_option( '${prefix}_updater_settings', $clean );
\t\tFF_Cache::invalidate_option( '${prefix}_updater_settings' );
\t\tdelete_site_transient( FF_Updater::TRANSIENT_KEY );
\t\t$status                     = FF_Updater::get_status();
\t\t$status['converted']        = ( '' !== $normalized && $normalized !== $manifest_raw );
\t\t$status['github_converted'] = ( '' !== $normalized_repo && $normalized_repo !== $repo_raw );
\t\treturn new WP_REST_Response( $status, 200 );
\t}

\tpublic static function check_plugin_updates(): WP_REST_Response {
\t\t$status = FF_Updater::force_check();
\t\treturn new WP_REST_Response( $status, 200 );
\t}

\tpublic static function submit_form( WP_REST_Request $request ): WP_REST_Response {
\t\tif ( ! empty( $request->get_param( '_ff_hp_email' ) ) ) {
\t\t\treturn new WP_REST_Response( array( 'message' => __( 'Thank you for your submission.', '${slug}' ) ), 200 );
\t\t}
\t\t$form_id = absint( $request->get_param( 'form_id' ) );
\t\t$fields  = (array) $request->get_param( 'fields' );
\t\t$token   = sanitize_text_field( (string) $request->get_param( 'recaptcha_token' ) );
\t\t$meta    = array(
\t\t\t'ts'              => sanitize_text_field( (string) $request->get_param( '_ff_ts' ) ),
\t\t\t'ts_sig'          => sanitize_text_field( (string) $request->get_param( '_ff_ts_sig' ) ),
\t\t\t'turnstile_token' => sanitize_text_field( (string) $request->get_param( 'cf-turnstile-response' ) ),
\t\t\t'hcaptcha_token'  => sanitize_text_field( (string) $request->get_param( 'h-captcha-response' ) ),
\t\t\t'math_answer'     => sanitize_text_field( (string) $request->get_param( '_ff_math_answer' ) ),
\t\t\t'math_sig'        => sanitize_text_field( (string) $request->get_param( '_ff_math_sig' ) ),
\t\t);
\t\t$res     = FF_Submissions::process_submission( $form_id, $fields, $token, $meta );
\t\tif ( is_wp_error( $res ) ) {
\t\t\t$status = 'ff_login_required' === $res->get_error_code() ? 401 : ( 'ff_inactive' === $res->get_error_code() ? 403 : 400 );
\t\t\treturn new WP_REST_Response( array( 'error' => $res->get_error_message() ), $status );
\t\t}
\t\treturn new WP_REST_Response( $res, 201 );
\t}
}
`,
  });

  // 8. Complete 7-Screen Native WP-Admin Suite (Forms, Form Builder, Entries, Import/Export, Anti-Spam, Mail & SMTP, Updates)
  files.push({
    path: `${slug}/includes/class-ff-admin.php`,
    language: 'php',
    description: 'Registers all 7 native wp-admin menus (Forms, Form Builder, Entries, Import/Export, Anti-Spam, Mail & SMTP, Updates) and mounts the zero-build interactive admin application.',
    content: `<?php
if ( ! defined( 'ABSPATH' ) ) {
\texit;
}

class FF_Admin {
\tprivate static $page_routes = array(
\t\t'${slug}'               => 'forms',
\t\t'${slug}-builder'       => 'builder',
\t\t'${slug}-entries'       => 'entries',
\t\t'${slug}-import-export' => 'import-export',
\t\t'${slug}-recaptcha'     => 'recaptcha',
\t\t'${slug}-mailer'        => 'mailer',
\t\t'${slug}-updates'       => 'updates',
\t);

\tpublic static function init(): void {
\t\tadd_action( 'admin_menu', array( __CLASS__, 'register_menu' ) );
\t\tadd_action( 'admin_enqueue_scripts', array( __CLASS__, 'enqueue_admin_assets' ) );
\t}

\tpublic static function register_menu(): void {
\t\tadd_menu_page( '${phpSingleQuoteEscape(config.pluginName)}', '${phpSingleQuoteEscape(config.pluginName)}', 'manage_options', '${slug}', array( __CLASS__, 'render_app' ), 'dashicons-feedback', 26 );
\t\tadd_submenu_page( '${slug}', __( 'Forms Library', '${slug}' ), __( 'All Forms', '${slug}' ), 'manage_options', '${slug}', array( __CLASS__, 'render_app' ) );
\t\tadd_submenu_page( '${slug}', __( 'Form Builder', '${slug}' ), __( 'Form Builder', '${slug}' ), 'manage_options', '${slug}-builder', array( __CLASS__, 'render_app' ) );
\t\tadd_submenu_page( '${slug}', __( 'Entries Ledger', '${slug}' ), __( 'Entries', '${slug}' ), 'manage_options', '${slug}-entries', array( __CLASS__, 'render_app' ) );
\t\tadd_submenu_page( '${slug}', __( 'Import & Export', '${slug}' ), __( 'Import / Export', '${slug}' ), 'manage_options', '${slug}-import-export', array( __CLASS__, 'render_app' ) );
\t\tadd_submenu_page( '${slug}', __( 'Anti-Spam & CAPTCHA Settings', '${slug}' ), __( 'Anti-Spam', '${slug}' ), 'manage_options', '${slug}-recaptcha', array( __CLASS__, 'render_app' ) );
\t\tadd_submenu_page( '${slug}', __( 'Mailgun & SMTP Settings', '${slug}' ), __( 'Mail & SMTP', '${slug}' ), 'manage_options', '${slug}-mailer', array( __CLASS__, 'render_app' ) );
\t\tadd_submenu_page( '${slug}', __( 'Plugin Updates (Google Drive & GitHub Releases)', '${slug}' ), __( 'Updates', '${slug}' ), 'manage_options', '${slug}-updates', array( __CLASS__, 'render_app' ) );
\t}

\tpublic static function enqueue_admin_assets(): void {
\t\t$page = isset( $_GET['page'] ) ? sanitize_key( wp_unslash( $_GET['page'] ) ) : '';
\t\tif ( ! isset( self::$page_routes[ $page ] ) ) {
\t\t\treturn;
\t\t}
\t\twp_enqueue_style( '${slug}-admin', ${constPrefix}_PLUGIN_URL . 'assets/css/formaforge-admin.css', array(), ${constPrefix}_VERSION );
\t\twp_enqueue_script( '${slug}-admin', ${constPrefix}_PLUGIN_URL . 'assets/js/formaforge-admin.js', array(), ${constPrefix}_VERSION, true );
\t\twp_localize_script(
\t\t\t'${slug}-admin',
\t\t\t'FormaForgeAdminConfig',
\t\t\tarray(
\t\t\t\t'restUrl'          => esc_url_raw( rest_url( '${slug}/v1' ) ),
\t\t\t\t'nonce'            => wp_create_nonce( 'wp_rest' ),
\t\t\t\t'pluginName'       => '${phpSingleQuoteEscape(config.pluginName)}',
\t\t\t\t'pluginVersion'    => ${constPrefix}_VERSION,
\t\t\t\t'initialRoute'     => self::$page_routes[ $page ],
\t\t\t\t'initialFormId'    => isset( $_GET['form_id'] ) ? absint( $_GET['form_id'] ) : 0,
\t\t\t\t'adminEmail'       => (string) get_option( 'admin_email' ),
\t\t\t\t'pluginsUrl'       => esc_url_raw( admin_url( 'plugins.php' ) ),
\t\t\t\t'canUpdatePlugins' => current_user_can( 'update_plugins' ),
\t\t\t)
\t\t);
\t}

\tpublic static function render_app(): void {
\t\tif ( ! current_user_can( 'manage_options' ) ) {
\t\t\treturn;
\t\t}
\t\techo '<div class="wrap"><div id="formaforge-wp-admin-root"><p>' . esc_html__( 'Loading FormaForge Admin...', '${slug}' ) . '</p></div></div>';
\t}
}
`,
  });

  // 8b. Native WordPress 6.8 Dual-Source Auto-Updater (Google Drive & GitHub Releases with Primary + Automatic Fallback)
  files.push({
    path: `${slug}/includes/class-ff-updater.php`,
    language: 'php',
    description: 'Native WordPress 6.8 plugin auto-updater supporting Google Drive manifests and GitHub Releases (public + optional private repo token) with primary source selection, automatic secondary failover, SHA-256 verification, and plugin directory normalization.',
    content: `<?php
if ( ! defined( 'ABSPATH' ) ) {
\texit;
}

class FF_Updater {
\tconst OPTION_KEY    = '${prefix}_updater_settings';
\tconst TRANSIENT_KEY = '${prefix}_remote_update_manifest';
\tconst CACHE_TTL     = 21600; // 6 hours.

\tpublic static function init(): void {
\t\tadd_filter( 'pre_set_site_transient_update_plugins', array( __CLASS__, 'inject_update' ) );
\t\tadd_filter( 'plugins_api', array( __CLASS__, 'plugin_info' ), 10, 3 );
\t\tadd_filter( 'upgrader_pre_download', array( __CLASS__, 'verify_downloaded_package' ), 10, 3 );
\t\tadd_filter( 'upgrader_source_selection', array( __CLASS__, 'normalize_source_dir' ), 10, 4 );
\t\tadd_filter( 'plugin_action_links_' . ${constPrefix}_PLUGIN_BASENAME, array( __CLASS__, 'add_plugin_action_links' ) );
\t\tadd_action( 'admin_init', array( __CLASS__, 'handle_manual_check_action' ) );
\t}

\tpublic static function default_source(): string {
\t\treturn '${updateSource}';
\t}

\tpublic static function default_manifest_url(): string {
\t\treturn self::normalize_drive_url( '${phpSingleQuoteEscape(upd.manifestUrl || '')}' );
\t}

\tpublic static function default_github_repo(): string {
\t\treturn self::normalize_github_repo( '${phpSingleQuoteEscape(safeGithubRepo)}' );
\t}

\tpublic static function is_allowed_drive_url( string $url ): bool {
\t\t$parts = wp_parse_url( trim( $url ) );
\t\tif ( ! is_array( $parts ) || empty( $parts['scheme'] ) || empty( $parts['host'] ) ) {
\t\t\treturn false;
\t\t}
\t\tif ( 'https' !== strtolower( (string) $parts['scheme'] ) ) {
\t\t\treturn false;
\t\t}
\t\t$host = strtolower( (string) $parts['host'] );
\t\treturn in_array( $host, array( 'drive.google.com', 'drive.usercontent.google.com', 'docs.google.com' ), true );
\t}

\tpublic static function is_allowed_github_url( string $url ): bool {
\t\t$parts = wp_parse_url( trim( $url ) );
\t\tif ( ! is_array( $parts ) || empty( $parts['scheme'] ) || empty( $parts['host'] ) ) {
\t\t\treturn false;
\t\t}
\t\tif ( 'https' !== strtolower( (string) $parts['scheme'] ) ) {
\t\t\treturn false;
\t\t}
\t\t$host = strtolower( (string) $parts['host'] );
\t\treturn in_array(
\t\t\t$host,
\t\t\tarray(
\t\t\t\t'api.github.com',
\t\t\t\t'github.com',
\t\t\t\t'objects.githubusercontent.com',
\t\t\t\t'release-assets.githubusercontent.com',
\t\t\t\t'codeload.github.com',
\t\t\t),
\t\t\ttrue
\t\t);
\t}

\tpublic static function normalize_drive_url( string $url ): string {
\t\t$trimmed = trim( $url );
\t\tif ( '' === $trimmed || ! self::is_allowed_drive_url( $trimmed ) ) {
\t\t\treturn '';
\t\t}
\t\t$parts = wp_parse_url( $trimmed );
\t\tif ( ! is_array( $parts ) ) {
\t\t\treturn '';
\t\t}
\t\t$path = isset( $parts['path'] ) ? (string) $parts['path'] : '';
\t\tif ( '' !== $path && preg_match( '#/folders(?:/|$)#i', $path ) ) {
\t\t\treturn '';
\t\t}
\t\t$file_id = '';
\t\tif ( '' !== $path && preg_match( '#/(?:file/)?d/([A-Za-z0-9_-]{10,128})(?:/|$)#', $path, $matches ) ) {
\t\t\t$file_id = (string) $matches[1];
\t\t} elseif ( ! empty( $parts['query'] ) ) {
\t\t\t$query = array();
\t\t\tparse_str( (string) $parts['query'], $query );
\t\t\tif ( ! empty( $query['id'] ) && is_string( $query['id'] ) && preg_match( '/^[A-Za-z0-9_-]{10,128}$/', $query['id'] ) ) {
\t\t\t\t$file_id = $query['id'];
\t\t\t}
\t\t}
\t\tif ( '' === $file_id ) {
\t\t\treturn '';
\t\t}
\t\treturn 'https://drive.google.com/uc?export=download&id=' . rawurlencode( $file_id );
\t}

\tpublic static function normalize_github_repo( string $raw ): string {
\t\t$trimmed = trim( $raw );
\t\tif ( '' === $trimmed ) {
\t\t\treturn '';
\t\t}
\t\t$candidate = $trimmed;
\t\tif ( preg_match( '#^git@github\\.com:([^/]+)/([^/]+?)(?:\\.git)?$#i', $candidate, $m ) ) {
\t\t\t$candidate = $m[1] . '/' . $m[2];
\t\t} elseif ( preg_match( '#^https?://#i', $candidate ) ) {
\t\t\t$parts = wp_parse_url( $candidate );
\t\t\tif ( ! is_array( $parts ) || empty( $parts['scheme'] ) || empty( $parts['host'] ) ) {
\t\t\t\treturn '';
\t\t\t}
\t\t\tif ( 'https' !== strtolower( (string) $parts['scheme'] ) ) {
\t\t\t\treturn '';
\t\t\t}
\t\t\t$host = strtolower( (string) $parts['host'] );
\t\t\t$segs = array_values( array_filter( explode( '/', trim( (string) ( $parts['path'] ?? '' ), '/' ) ), 'strlen' ) );
\t\t\tif ( 'api.github.com' === $host ) {
\t\t\t\tif ( count( $segs ) < 3 || 'repos' !== $segs[0] ) {
\t\t\t\t\treturn '';
\t\t\t\t}
\t\t\t\t$candidate = $segs[1] . '/' . $segs[2];
\t\t\t} elseif ( 'github.com' === $host || 'www.github.com' === $host ) {
\t\t\t\tif ( count( $segs ) < 2 ) {
\t\t\t\t\treturn '';
\t\t\t\t}
\t\t\t\t$candidate = $segs[0] . '/' . $segs[1];
\t\t\t} else {
\t\t\t\treturn '';
\t\t\t}
\t\t} else {
\t\t\t$candidate = trim( $candidate, '/' );
\t\t}
\t\t$candidate = preg_replace( '/\\.git$/i', '', $candidate );
\t\t$pieces    = array_values( array_filter( explode( '/', (string) $candidate ), 'strlen' ) );
\t\tif ( 2 !== count( $pieces ) ) {
\t\t\treturn '';
\t\t}
\t\t$owner = $pieces[0];
\t\t$repo  = $pieces[1];
\t\tif ( '.' === $repo || '..' === $repo ) {
\t\t\treturn '';
\t\t}
\t\tif ( ! preg_match( '/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/', $owner ) ) {
\t\t\treturn '';
\t\t}
\t\tif ( ! preg_match( '/^[A-Za-z0-9._-]{1,100}$/', $repo ) ) {
\t\t\treturn '';
\t\t}
\t\treturn $owner . '/' . $repo;
\t}

\tpublic static function sanitize_github_asset_name( string $raw ): string {
\t\t$trimmed = trim( $raw );
\t\tif ( '' === $trimmed || false !== strpos( $trimmed, '..' ) ) {
\t\t\treturn '';
\t\t}
\t\tif ( ! preg_match( '/^[A-Za-z0-9._-]{1,120}\\.zip$/i', $trimmed ) ) {
\t\t\treturn '';
\t\t}
\t\treturn $trimmed;
\t}

\tpublic static function get_github_token(): string {
\t\tif ( defined( '${constPrefix}_GITHUB_TOKEN' ) && is_string( constant( '${constPrefix}_GITHUB_TOKEN' ) ) ) {
\t\t\treturn trim( (string) constant( '${constPrefix}_GITHUB_TOKEN' ) );
\t\t}
\t\t$saved = FF_Cache::get_option_cached( self::OPTION_KEY, array() );
\t\treturn is_array( $saved ) && ! empty( $saved['github_token'] ) ? trim( (string) $saved['github_token'] ) : '';
\t}

\tpublic static function get_settings(): array {
\t\t$bundled_manifest = self::default_manifest_url();
\t\t$bundled_repo     = self::default_github_repo();
\t\t$defaults         = array(
\t\t\t'enabled'                    => ${upd.enabled ? 'true' : 'false'},
\t\t\t'source'                     => self::default_source(),
\t\t\t'fallback_to_secondary'      => ${upd.fallbackToSecondary !== false ? 'true' : 'false'},
\t\t\t'manifest_url'               => $bundled_manifest,
\t\t\t'github_repo'                => $bundled_repo,
\t\t\t'github_asset_name'          => self::sanitize_github_asset_name( '${phpSingleQuoteEscape(upd.githubAssetName || '')}' ),
\t\t\t'github_include_prereleases' => ${upd.githubIncludePrereleases ? 'true' : 'false'},
\t\t\t'github_token'               => '',
\t\t\t'verify_sha256'              => ${upd.verifySha256 ? 'true' : 'false'},
\t\t);
\t\t$saved = FF_Cache::get_option_cached( self::OPTION_KEY, array() );
\t\t$opts  = wp_parse_args( is_array( $saved ) ? $saved : array(), $defaults );

\t\t$opts['source']                = 'github' === (string) $opts['source'] ? 'github' : 'google_drive';
\t\t$opts['fallback_to_secondary'] = ! empty( $opts['fallback_to_secondary'] );
\t\t$opts['manifest_url']          = self::normalize_drive_url( (string) $opts['manifest_url'] );
\t\tif ( '' === $opts['manifest_url'] && '' !== $bundled_manifest ) {
\t\t\t$opts['manifest_url'] = $bundled_manifest;
\t\t}
\t\t$opts['github_repo'] = self::normalize_github_repo( (string) $opts['github_repo'] );
\t\tif ( '' === $opts['github_repo'] && '' !== $bundled_repo ) {
\t\t\t$opts['github_repo'] = $bundled_repo;
\t\t}
\t\t$opts['github_asset_name']          = self::sanitize_github_asset_name( (string) $opts['github_asset_name'] );
\t\t$opts['github_include_prereleases'] = ! empty( $opts['github_include_prereleases'] );

\t\tif ( defined( '${constPrefix}_UPDATE_SOURCE' ) && is_string( constant( '${constPrefix}_UPDATE_SOURCE' ) ) ) {
\t\t\t$const_src      = strtolower( trim( (string) constant( '${constPrefix}_UPDATE_SOURCE' ) ) );
\t\t\t$opts['source'] = 'github' === $const_src ? 'github' : 'google_drive';
\t\t}
\t\tif ( defined( '${constPrefix}_UPDATE_MANIFEST_URL' ) && is_string( constant( '${constPrefix}_UPDATE_MANIFEST_URL' ) ) ) {
\t\t\t$const_raw            = trim( (string) constant( '${constPrefix}_UPDATE_MANIFEST_URL' ) );
\t\t\t$const_norm           = self::normalize_drive_url( $const_raw );
\t\t\t$opts['manifest_url'] = '' !== $const_norm ? $const_norm : $const_raw;
\t\t}
\t\tif ( defined( '${constPrefix}_GITHUB_REPO' ) && is_string( constant( '${constPrefix}_GITHUB_REPO' ) ) ) {
\t\t\t$const_repo_raw      = trim( (string) constant( '${constPrefix}_GITHUB_REPO' ) );
\t\t\t$const_repo_norm     = self::normalize_github_repo( $const_repo_raw );
\t\t\t$opts['github_repo'] = '' !== $const_repo_norm ? $const_repo_norm : $const_repo_raw;
\t\t}
\t\treturn $opts;
\t}

\tpublic static function sanitize_settings( array $input ): array {
\t\t$saved   = FF_Cache::get_option_cached( self::OPTION_KEY, array() );
\t\t$current = self::get_settings();
\t\t$source  = isset( $input['source'] ) && 'github' === (string) $input['source'] ? 'github' : 'google_drive';
\t\t$url_raw = isset( $input['manifest_url'] ) ? trim( (string) $input['manifest_url'] ) : (string) $current['manifest_url'];
\t\t$repo_in = isset( $input['github_repo'] ) ? trim( (string) $input['github_repo'] ) : (string) $current['github_repo'];
\t\t$ast_in  = isset( $input['github_asset_name'] ) ? trim( (string) $input['github_asset_name'] ) : (string) $current['github_asset_name'];

\t\t$existing_token = is_array( $saved ) && ! empty( $saved['github_token'] ) ? trim( (string) $saved['github_token'] ) : '';
\t\t$next_token     = $existing_token;
\t\tif ( ! empty( $input['clear_github_token'] ) ) {
\t\t\t$next_token = '';
\t\t} elseif ( isset( $input['github_token'] ) && is_string( $input['github_token'] ) && '' !== trim( $input['github_token'] ) ) {
\t\t\t$next_token = sanitize_text_field( trim( $input['github_token'] ) );
\t\t}

\t\treturn array(
\t\t\t'enabled'                    => ! empty( $input['enabled'] ),
\t\t\t'source'                     => $source,
\t\t\t'fallback_to_secondary'      => ! empty( $input['fallback_to_secondary'] ),
\t\t\t'manifest_url'               => '' === $url_raw ? '' : self::normalize_drive_url( $url_raw ),
\t\t\t'github_repo'                => '' === $repo_in ? '' : self::normalize_github_repo( $repo_in ),
\t\t\t'github_asset_name'          => '' === $ast_in ? '' : self::sanitize_github_asset_name( $ast_in ),
\t\t\t'github_include_prereleases' => ! empty( $input['github_include_prereleases'] ),
\t\t\t'github_token'               => $next_token,
\t\t\t'verify_sha256'              => ! empty( $input['verify_sha256'] ),
\t\t);
\t}

\tprivate static function is_source_configured( string $source, array $opts ): bool {
\t\tif ( 'github' === $source ) {
\t\t\treturn '' !== trim( (string) ( $opts['github_repo'] ?? '' ) );
\t\t}
\t\treturn '' !== trim( (string) ( $opts['manifest_url'] ?? '' ) );
\t}

\tprivate static function fetch_google_drive_manifest( array $opts ): array {
\t\t$manifest_url = (string) ( $opts['manifest_url'] ?? '' );
\t\t$normalized   = self::normalize_drive_url( $manifest_url );
\t\tif ( '' !== $normalized ) {
\t\t\t$manifest_url = $normalized;
\t\t}
\t\tif ( ! self::is_allowed_drive_url( $manifest_url ) ) {
\t\t\treturn array(
\t\t\t\t'source'     => 'google_drive',
\t\t\t\t'error'      => __( 'Google Drive manifest URL is not on an allowed Google Drive HTTPS host.', '${slug}' ),
\t\t\t\t'checked_at' => gmdate( 'c' ),
\t\t\t);
\t\t}

\t\t$response = wp_safe_remote_get(
\t\t\t$manifest_url,
\t\t\tarray(
\t\t\t\t'timeout'     => 15,
\t\t\t\t'redirection' => 5,
\t\t\t\t'headers'     => array(
\t\t\t\t\t'Accept' => 'application/json',
\t\t\t\t),
\t\t\t)
\t\t);

\t\tif ( is_wp_error( $response ) ) {
\t\t\treturn array(
\t\t\t\t'source'     => 'google_drive',
\t\t\t\t'error'      => $response->get_error_message(),
\t\t\t\t'checked_at' => gmdate( 'c' ),
\t\t\t);
\t\t}

\t\t$code = (int) wp_remote_retrieve_response_code( $response );
\t\t$body = (string) wp_remote_retrieve_body( $response );
\t\t$data = json_decode( $body, true );

\t\tif ( 200 !== $code || ! is_array( $data ) || empty( $data['version'] ) || empty( $data['download_url'] ) ) {
\t\t\treturn array(
\t\t\t\t'source'     => 'google_drive',
\t\t\t\t'error'      => sprintf( __( 'Invalid Google Drive manifest response (HTTP %d). Ensure the manifest file is shared via read-only link.', '${slug}' ), $code ),
\t\t\t\t'checked_at' => gmdate( 'c' ),
\t\t\t);
\t\t}

\t\t$download_url = esc_url_raw( (string) $data['download_url'] );
\t\tif ( ! self::is_allowed_drive_url( $download_url ) ) {
\t\t\treturn array(
\t\t\t\t'source'     => 'google_drive',
\t\t\t\t'error'      => __( 'Manifest download_url must be a valid Google Drive HTTPS URL.', '${slug}' ),
\t\t\t\t'checked_at' => gmdate( 'c' ),
\t\t\t);
\t\t}

\t\t$sha256_raw = strtolower( trim( (string) ( $data['sha256'] ?? '' ) ) );
\t\t$sha256     = preg_match( '/^[a-f0-9]{64}$/', $sha256_raw ) ? $sha256_raw : '';

\t\t$raw_changelog = '';
\t\tif ( ! empty( $data['changelog'] ) && is_string( $data['changelog'] ) ) {
\t\t\t$raw_changelog = $data['changelog'];
\t\t} elseif ( ! empty( $data['sections']['changelog'] ) && is_string( $data['sections']['changelog'] ) ) {
\t\t\t$raw_changelog = wp_strip_all_tags( $data['sections']['changelog'] );
\t\t}

\t\treturn array(
\t\t\t'source'       => 'google_drive',
\t\t\t'name'         => sanitize_text_field( (string) ( $data['name'] ?? '${phpSingleQuoteEscape(config.pluginName)}' ) ),
\t\t\t'slug'         => '${slug}',
\t\t\t'version'      => sanitize_text_field( (string) $data['version'] ),
\t\t\t'download_url' => $download_url,
\t\t\t'sha256'       => $sha256,
\t\t\t'requires'     => sanitize_text_field( (string) ( $data['requires'] ?? '6.4' ) ),
\t\t\t'tested'       => sanitize_text_field( (string) ( $data['tested'] ?? '${config.testedUpTo}' ) ),
\t\t\t'requires_php' => sanitize_text_field( (string) ( $data['requires_php'] ?? '${config.requiresPhp}' ) ),
\t\t\t'last_updated' => sanitize_text_field( (string) ( $data['last_updated'] ?? gmdate( 'c' ) ) ),
\t\t\t'homepage'     => esc_url_raw( (string) ( $data['homepage'] ?? 'https://formaforge.dev' ) ),
\t\t\t'release_url'  => esc_url_raw( (string) ( $data['homepage'] ?? $manifest_url ) ),
\t\t\t'changelog'    => sanitize_textarea_field( $raw_changelog ),
\t\t\t'checked_at'   => gmdate( 'c' ),
\t\t);
\t}

\tprivate static function fetch_github_manifest( array $opts ): array {
\t\t$repo = self::normalize_github_repo( (string) ( $opts['github_repo'] ?? '' ) );
\t\tif ( '' === $repo ) {
\t\t\treturn array(
\t\t\t\t'source'     => 'github',
\t\t\t\t'error'      => __( 'GitHub repository is not configured or invalid. Use owner/repo format.', '${slug}' ),
\t\t\t\t'checked_at' => gmdate( 'c' ),
\t\t\t);
\t\t}

\t\t$include_pre = ! empty( $opts['github_include_prereleases'] );
\t\t$endpoint    = $include_pre
\t\t\t? 'https://api.github.com/repos/' . $repo . '/releases?per_page=10'
\t\t\t: 'https://api.github.com/repos/' . $repo . '/releases/latest';

\t\t$headers = array(
\t\t\t'Accept'               => 'application/vnd.github+json',
\t\t\t'X-GitHub-Api-Version' => '2022-11-28',
\t\t\t'User-Agent'           => 'FormaForge-WordPress-Updater/' . ${constPrefix}_VERSION,
\t\t);
\t\t$token   = self::get_github_token();
\t\tif ( '' !== $token ) {
\t\t\t$headers['Authorization'] = 'Bearer ' . $token;
\t\t}

\t\t$response = wp_safe_remote_get(
\t\t\t$endpoint,
\t\t\tarray(
\t\t\t\t'timeout'     => 15,
\t\t\t\t'redirection' => 5,
\t\t\t\t'headers'     => $headers,
\t\t\t)
\t\t);

\t\tif ( is_wp_error( $response ) ) {
\t\t\treturn array(
\t\t\t\t'source'     => 'github',
\t\t\t\t'error'      => $response->get_error_message(),
\t\t\t\t'checked_at' => gmdate( 'c' ),
\t\t\t);
\t\t}

\t\t$code = (int) wp_remote_retrieve_response_code( $response );
\t\t$body = (string) wp_remote_retrieve_body( $response );
\t\t$data = json_decode( $body, true );

\t\tif ( 200 !== $code || ! is_array( $data ) ) {
\t\t\t$msg = ( is_array( $data ) && ! empty( $data['message'] ) ) ? sanitize_text_field( (string) $data['message'] ) : '';
\t\t\tif ( 404 === $code ) {
\t\t\t\t$err_text = __( 'GitHub repository or release not found (HTTP 404). Verify owner/repo, publish a release, or configure a GitHub token for private repositories.', '${slug}' );
\t\t\t} elseif ( 401 === $code || 403 === $code ) {
\t\t\t\t$err_text = sprintf( __( 'GitHub API authorization or rate limit error (HTTP %d)%s.', '${slug}' ), $code, '' !== $msg ? ': ' . $msg : '' );
\t\t\t} else {
\t\t\t\t$err_text = sprintf( __( 'Invalid GitHub Releases API response (HTTP %d)%s.', '${slug}' ), $code, '' !== $msg ? ': ' . $msg : '' );
\t\t\t}
\t\t\treturn array(
\t\t\t\t'source'     => 'github',
\t\t\t\t'error'      => $err_text,
\t\t\t\t'checked_at' => gmdate( 'c' ),
\t\t\t);
\t\t}

\t\t$release = null;
\t\tif ( $include_pre ) {
\t\t\tforeach ( $data as $candidate ) {
\t\t\t\tif ( is_array( $candidate ) && empty( $candidate['draft'] ) && ! empty( $candidate['tag_name'] ) ) {
\t\t\t\t\t$release = $candidate;
\t\t\t\t\tbreak;
\t\t\t\t}
\t\t\t}
\t\t} elseif ( empty( $data['draft'] ) && ! empty( $data['tag_name'] ) ) {
\t\t\t$release = $data;
\t\t}

\t\tif ( ! is_array( $release ) ) {
\t\t\treturn array(
\t\t\t\t'source'     => 'github',
\t\t\t\t'error'      => __( 'No published GitHub Releases found for this repository.', '${slug}' ),
\t\t\t\t'checked_at' => gmdate( 'c' ),
\t\t\t);
\t\t}

\t\t$tag     = trim( (string) $release['tag_name'] );
\t\t$version = sanitize_text_field( ltrim( $tag, 'vV' ) );
\t\tif ( '' === $version ) {
\t\t\treturn array(
\t\t\t\t'source'     => 'github',
\t\t\t\t'error'      => __( 'Latest GitHub Release tag_name could not be parsed as a plugin version.', '${slug}' ),
\t\t\t\t'checked_at' => gmdate( 'c' ),
\t\t\t);
\t\t}

\t\t$assets    = isset( $release['assets'] ) && is_array( $release['assets'] ) ? $release['assets'] : array();
\t\t$preferred = strtolower( trim( (string) ( $opts['github_asset_name'] ?? '' ) ) );
\t\t$matched   = null;

\t\tif ( '' !== $preferred ) {
\t\t\tforeach ( $assets as $asset ) {
\t\t\t\tif ( is_array( $asset ) && strtolower( trim( (string) ( $asset['name'] ?? '' ) ) ) === $preferred ) {
\t\t\t\t\t$matched = $asset;
\t\t\t\t\tbreak;
\t\t\t\t}
\t\t\t}
\t\t}
\t\tif ( ! is_array( $matched ) ) {
\t\t\tforeach ( $assets as $asset ) {
\t\t\t\tif ( is_array( $asset ) && strtolower( trim( (string) ( $asset['name'] ?? '' ) ) ) === '${slug}.zip' ) {
\t\t\t\t\t$matched = $asset;
\t\t\t\t\tbreak;
\t\t\t\t}
\t\t\t}
\t\t}
\t\tif ( ! is_array( $matched ) ) {
\t\t\tforeach ( $assets as $asset ) {
\t\t\t\t$aname = strtolower( trim( (string) ( $asset['name'] ?? '' ) ) );
\t\t\t\tif ( is_array( $asset ) && 0 === strpos( $aname, '${slug}-' ) && '.zip' === substr( $aname, -4 ) ) {
\t\t\t\t\t$matched = $asset;
\t\t\t\t\tbreak;
\t\t\t\t}
\t\t\t}
\t\t}
\t\tif ( ! is_array( $matched ) ) {
\t\t\tforeach ( $assets as $asset ) {
\t\t\t\t$aname = strtolower( trim( (string) ( $asset['name'] ?? '' ) ) );
\t\t\t\tif ( is_array( $asset ) && '.zip' === substr( $aname, -4 ) ) {
\t\t\t\t\t$matched = $asset;
\t\t\t\t\tbreak;
\t\t\t\t}
\t\t\t}
\t\t}

\t\t$download_url = '';
\t\t$use_api_dl   = false;
\t\tif ( is_array( $matched ) ) {
\t\t\tif ( '' !== $token && ! empty( $matched['url'] ) ) {
\t\t\t\t$download_url = esc_url_raw( (string) $matched['url'] );
\t\t\t\t$use_api_dl   = true;
\t\t\t} elseif ( ! empty( $matched['browser_download_url'] ) ) {
\t\t\t\t$download_url = esc_url_raw( (string) $matched['browser_download_url'] );
\t\t\t}
\t\t} elseif ( ! empty( $release['zipball_url'] ) ) {
\t\t\t$download_url = esc_url_raw( (string) $release['zipball_url'] );
\t\t\t$use_api_dl   = ( '' !== $token );
\t\t}

\t\tif ( '' === $download_url || ! self::is_allowed_github_url( $download_url ) ) {
\t\t\treturn array(
\t\t\t\t'source'     => 'github',
\t\t\t\t'error'      => __( 'Latest GitHub Release does not contain a valid ZIP download URL on an allowed GitHub HTTPS host.', '${slug}' ),
\t\t\t\t'checked_at' => gmdate( 'c' ),
\t\t\t);
\t\t}

\t\t$sha256 = '';
\t\tif ( is_array( $matched ) && ! empty( $matched['digest'] ) && is_string( $matched['digest'] ) ) {
\t\t\tif ( preg_match( '/^sha256:([a-f0-9]{64})$/i', trim( $matched['digest'] ), $dm ) ) {
\t\t\t\t$sha256 = strtolower( $dm[1] );
\t\t\t}
\t\t}
\t\t$release_body = isset( $release['body'] ) && is_string( $release['body'] ) ? $release['body'] : '';
\t\tif ( '' === $sha256 && '' !== $release_body ) {
\t\t\tif ( preg_match( '/SHA-?256\\s*[:=]\\s*\`?([a-f0-9]{64})\`?/i', $release_body, $bm ) ) {
\t\t\t\t$sha256 = strtolower( $bm[1] );
\t\t\t}
\t\t}

\t\t$html_url = ! empty( $release['html_url'] ) ? esc_url_raw( (string) $release['html_url'] ) : 'https://github.com/' . $repo . '/releases';
\t\treturn array(
\t\t\t'source'         => 'github',
\t\t\t'name'           => '${phpSingleQuoteEscape(config.pluginName)}',
\t\t\t'slug'           => '${slug}',
\t\t\t'version'        => $version,
\t\t\t'download_url'   => $download_url,
\t\t\t'use_api_dl'     => $use_api_dl,
\t\t\t'sha256'         => $sha256,
\t\t\t'requires'       => '6.4',
\t\t\t'tested'         => '${config.testedUpTo}',
\t\t\t'requires_php'   => '${config.requiresPhp}',
\t\t\t'last_updated'   => sanitize_text_field( (string) ( $release['published_at'] ?? $release['created_at'] ?? gmdate( 'c' ) ) ),
\t\t\t'homepage'       => 'https://github.com/' . $repo,
\t\t\t'release_url'    => $html_url,
\t\t\t'changelog'      => sanitize_textarea_field( wp_strip_all_tags( $release_body ) ),
\t\t\t'checked_at'     => gmdate( 'c' ),
\t\t);
\t}

\tprivate static function fetch_by_source( string $source, array $opts ): array {
\t\tif ( 'github' === $source ) {
\t\t\treturn self::fetch_github_manifest( $opts );
\t\t}
\t\treturn self::fetch_google_drive_manifest( $opts );
\t}

\tpublic static function fetch_remote_manifest( bool $force = false ): ?array {
\t\t$opts = self::get_settings();
\t\tif ( empty( $opts['enabled'] ) ) {
\t\t\treturn null;
\t\t}

\t\t$primary         = 'github' === $opts['source'] ? 'github' : 'google_drive';
\t\t$secondary       = 'github' === $primary ? 'google_drive' : 'github';
\t\t$primary_ready   = self::is_source_configured( $primary, $opts );
\t\t$secondary_ready = ! empty( $opts['fallback_to_secondary'] ) && self::is_source_configured( $secondary, $opts );

\t\tif ( ! $primary_ready && ! $secondary_ready ) {
\t\t\treturn null;
\t\t}

\t\tif ( ! $force ) {
\t\t\t$cached = get_site_transient( self::TRANSIENT_KEY );
\t\t\tif ( is_array( $cached ) ) {
\t\t\t\treturn $cached;
\t\t\t}
\t\t}

\t\t$primary_error = '';
\t\tif ( $primary_ready ) {
\t\t\t$primary_res = self::fetch_by_source( $primary, $opts );
\t\t\tif ( empty( $primary_res['error'] ) ) {
\t\t\t\t$primary_res['primary_source'] = $primary;
\t\t\t\t$primary_res['used_fallback']  = false;
\t\t\t\t$primary_res['primary_error']  = '';
\t\t\t\tset_site_transient( self::TRANSIENT_KEY, $primary_res, self::CACHE_TTL );
\t\t\t\treturn $primary_res;
\t\t\t}
\t\t\t$primary_error = (string) $primary_res['error'];
\t\t} else {
\t\t\t$primary_error = 'github' === $primary
\t\t\t\t? __( 'Primary GitHub repository is not configured.', '${slug}' )
\t\t\t\t: __( 'Primary Google Drive manifest URL is not configured.', '${slug}' );
\t\t}

\t\tif ( $secondary_ready ) {
\t\t\t$fallback_res = self::fetch_by_source( $secondary, $opts );
\t\t\tif ( empty( $fallback_res['error'] ) ) {
\t\t\t\t$fallback_res['primary_source'] = $primary;
\t\t\t\t$fallback_res['used_fallback']  = true;
\t\t\t\t$fallback_res['primary_error']  = $primary_error;
\t\t\t\tset_site_transient( self::TRANSIENT_KEY, $fallback_res, self::CACHE_TTL );
\t\t\t\treturn $fallback_res;
\t\t\t}
\t\t\t$combined_err = array(
\t\t\t\t'source'         => $primary,
\t\t\t\t'primary_source' => $primary,
\t\t\t\t'used_fallback'  => false,
\t\t\t\t'primary_error'  => $primary_error,
\t\t\t\t'error'          => sprintf(
\t\t\t\t\t__( 'Primary source (%1$s) failed: %2$s Fallback source (%3$s) also failed: %4$s', '${slug}' ),
\t\t\t\t\t'github' === $primary ? 'GitHub Releases' : 'Google Drive',
\t\t\t\t\t$primary_error,
\t\t\t\t\t'github' === $secondary ? 'GitHub Releases' : 'Google Drive',
\t\t\t\t\t(string) $fallback_res['error']
\t\t\t\t),
\t\t\t\t'checked_at'     => gmdate( 'c' ),
\t\t\t);
\t\t\tset_site_transient( self::TRANSIENT_KEY, $combined_err, 900 );
\t\t\treturn $combined_err;
\t\t}

\t\t$err = array(
\t\t\t'source'         => $primary,
\t\t\t'primary_source' => $primary,
\t\t\t'used_fallback'  => false,
\t\t\t'primary_error'  => $primary_error,
\t\t\t'error'          => $primary_error,
\t\t\t'checked_at'     => gmdate( 'c' ),
\t\t);
\t\tset_site_transient( self::TRANSIENT_KEY, $err, 900 );
\t\treturn $err;
\t}

\tpublic static function inject_update( $transient ) {
\t\tif ( ! is_object( $transient ) || empty( $transient->checked ) ) {
\t\t\treturn $transient;
\t\t}

\t\t$manifest = self::fetch_remote_manifest( false );
\t\tif ( ! is_array( $manifest ) || ! empty( $manifest['error'] ) || empty( $manifest['version'] ) ) {
\t\t\treturn $transient;
\t\t}

\t\t$active_source = (string) ( $manifest['source'] ?? 'google_drive' );
\t\t$item          = (object) array(
\t\t\t'id'           => 'github' === $active_source ? ( $manifest['homepage'] ?: 'https://github.com/${slug}-updates' ) : 'https://drive.google.com/${slug}-updates',
\t\t\t'slug'         => '${slug}',
\t\t\t'plugin'       => ${constPrefix}_PLUGIN_BASENAME,
\t\t\t'new_version'  => $manifest['version'],
\t\t\t'url'          => $manifest['release_url'] ?? $manifest['homepage'],
\t\t\t'package'      => $manifest['download_url'],
\t\t\t'tested'       => $manifest['tested'],
\t\t\t'requires'     => $manifest['requires'],
\t\t\t'requires_php' => $manifest['requires_php'],
\t\t);

\t\tif ( version_compare( $manifest['version'], ${constPrefix}_VERSION, '>' ) ) {
\t\t\t$transient->response[ ${constPrefix}_PLUGIN_BASENAME ] = $item;
\t\t\tunset( $transient->no_update[ ${constPrefix}_PLUGIN_BASENAME ] );
\t\t} else {
\t\t\t// Populate no_update so WordPress natively enables the "Enable auto-updates" toggle on Plugins page.
\t\t\t$transient->no_update[ ${constPrefix}_PLUGIN_BASENAME ] = $item;
\t\t\tunset( $transient->response[ ${constPrefix}_PLUGIN_BASENAME ] );
\t\t}

\t\treturn $transient;
\t}

\tpublic static function plugin_info( $result, $action, $args ) {
\t\tif ( 'plugin_information' !== $action || ! is_object( $args ) || empty( $args->slug ) || '${slug}' !== $args->slug ) {
\t\t\treturn $result;
\t\t}

\t\t$manifest = self::fetch_remote_manifest( false );
\t\tif ( ! is_array( $manifest ) || ! empty( $manifest['error'] ) ) {
\t\t\treturn $result;
\t\t}

\t\t$source_label   = 'github' === (string) ( $manifest['source'] ?? '' ) ? 'GitHub Releases' : 'Google Drive';
\t\t$changelog_html = ! empty( $manifest['changelog'] )
\t\t\t? nl2br( esc_html( $manifest['changelog'] ) )
\t\t\t: sprintf( esc_html__( 'Release published from FormaForge Studio via %s.', '${slug}' ), esc_html( $source_label ) );

\t\treturn (object) array(
\t\t\t'name'          => $manifest['name'],
\t\t\t'slug'          => '${slug}',
\t\t\t'version'       => $manifest['version'],
\t\t\t'author'        => '${phpSingleQuoteEscape(config.authorName)}',
\t\t\t'homepage'      => $manifest['homepage'],
\t\t\t'requires'      => $manifest['requires'],
\t\t\t'tested'        => $manifest['tested'],
\t\t\t'requires_php'  => $manifest['requires_php'],
\t\t\t'last_updated'  => $manifest['last_updated'],
\t\t\t'download_link' => $manifest['download_url'],
\t\t\t'sections'      => array(
\t\t\t\t'description' => sprintf( esc_html__( '${phpSingleQuoteEscape(config.pluginName)} package delivered via %s with SHA-256 verification.', '${slug}' ), esc_html( $source_label ) ),
\t\t\t\t'changelog'   => '<h4>' . esc_html( $manifest['version'] ) . '</h4><p>' . $changelog_html . '</p>',
\t\t\t),
\t\t);
\t}

\tprivate static function download_github_package( string $package, bool $use_api_dl ) {
\t\tif ( ! self::is_allowed_github_url( $package ) ) {
\t\t\treturn new WP_Error( 'ff_invalid_package_host', __( 'Blocked plugin update download from non-GitHub host.', '${slug}' ) );
\t\t}

\t\t$token = self::get_github_token();
\t\tif ( ! $use_api_dl || '' === $token ) {
\t\t\treturn download_url( $package, 300 );
\t\t}

\t\t// Two-step redirect download so Authorization header is sent ONLY to api.github.com and never forwarded to CDN hosts.
\t\t$probe = wp_safe_remote_get(
\t\t\t$package,
\t\t\tarray(
\t\t\t\t'timeout'     => 30,
\t\t\t\t'redirection' => 0,
\t\t\t\t'headers'     => array(
\t\t\t\t\t'Authorization'        => 'Bearer ' . $token,
\t\t\t\t\t'Accept'               => 'application/octet-stream',
\t\t\t\t\t'X-GitHub-Api-Version' => '2022-11-28',
\t\t\t\t\t'User-Agent'           => 'FormaForge-WordPress-Updater/' . ${constPrefix}_VERSION,
\t\t\t\t),
\t\t\t)
\t\t);

\t\tif ( is_wp_error( $probe ) ) {
\t\t\treturn $probe;
\t\t}

\t\t$code = (int) wp_remote_retrieve_response_code( $probe );
\t\tif ( in_array( $code, array( 301, 302, 303, 307, 308 ), true ) ) {
\t\t\t$location = trim( (string) wp_remote_retrieve_header( $probe, 'location' ) );
\t\t\tif ( '' === $location || ! self::is_allowed_github_url( $location ) ) {
\t\t\t\treturn new WP_Error( 'ff_invalid_redirect_host', __( 'Blocked GitHub download redirect to untrusted host.', '${slug}' ) );
\t\t\t}
\t\t\treturn download_url( $location, 300 );
\t\t}

\t\tif ( 200 === $code ) {
\t\t\t$tmp_file = wp_tempnam( '${slug}-update.zip' );
\t\t\tif ( ! $tmp_file ) {
\t\t\t\treturn new WP_Error( 'ff_temp_file_failed', __( 'Could not create temporary download file.', '${slug}' ) );
\t\t\t}
\t\t\t$written = file_put_contents( $tmp_file, wp_remote_retrieve_body( $probe ) );
\t\t\tif ( false === $written ) {
\t\t\t\twp_delete_file( $tmp_file );
\t\t\t\treturn new WP_Error( 'ff_temp_write_failed', __( 'Could not write downloaded GitHub asset to temporary file.', '${slug}' ) );
\t\t\t}
\t\t\treturn $tmp_file;
\t\t}

\t\treturn new WP_Error( 'ff_github_download_failed', sprintf( __( 'GitHub Release asset download failed (HTTP %d).', '${slug}' ), $code ) );
\t}

\tpublic static function verify_downloaded_package( $reply, $package, $upgrader ) {
\t\tif ( false !== $reply || ! is_string( $package ) || '' === $package ) {
\t\t\treturn $reply;
\t\t}

\t\t$manifest = self::fetch_remote_manifest( false );
\t\tif ( ! is_array( $manifest ) || empty( $manifest['download_url'] ) || $package !== $manifest['download_url'] ) {
\t\t\treturn $reply;
\t\t}

\t\t$active_source = (string) ( $manifest['source'] ?? 'google_drive' );
\t\tif ( 'github' === $active_source ) {
\t\t\t$tmp_file = self::download_github_package( $package, ! empty( $manifest['use_api_dl'] ) );
\t\t} else {
\t\t\tif ( ! self::is_allowed_drive_url( $package ) ) {
\t\t\t\treturn new WP_Error( 'ff_invalid_package_host', __( 'Blocked plugin update download from non-Google Drive host.', '${slug}' ) );
\t\t\t}
\t\t\t$tmp_file = download_url( $package, 300 );
\t\t}

\t\tif ( is_wp_error( $tmp_file ) ) {
\t\t\treturn $tmp_file;
\t\t}

\t\t$opts = self::get_settings();
\t\tif ( ! empty( $opts['verify_sha256'] ) ) {
\t\t\t$expected = (string) ( $manifest['sha256'] ?? '' );
\t\t\tif ( '' === $expected ) {
\t\t\t\twp_delete_file( $tmp_file );
\t\t\t\treturn new WP_Error( 'ff_missing_sha256', __( 'SHA-256 verification is enabled, but the release does not include a valid SHA-256 checksum.', '${slug}' ) );
\t\t\t}
\t\t\t$actual = hash_file( 'sha256', $tmp_file );
\t\t\tif ( ! is_string( $actual ) || ! hash_equals( strtolower( $expected ), strtolower( $actual ) ) ) {
\t\t\t\twp_delete_file( $tmp_file );
\t\t\t\treturn new WP_Error( 'ff_sha256_mismatch', __( 'Plugin update aborted: downloaded ZIP failed SHA-256 integrity verification.', '${slug}' ) );
\t\t\t}
\t\t}

\t\treturn $tmp_file;
\t}

\tpublic static function normalize_source_dir( $source, $remote_source, $upgrader, $hook_extra ) {
\t\tif ( is_wp_error( $source ) || empty( $hook_extra['plugin'] ) || ${constPrefix}_PLUGIN_BASENAME !== $hook_extra['plugin'] ) {
\t\t\treturn $source;
\t\t}

\t\tglobal $wp_filesystem;
\t\tif ( ! $wp_filesystem ) {
\t\t\treturn $source;
\t\t}

\t\t$desired = trailingslashit( $remote_source ) . '${slug}/';
\t\tif ( trailingslashit( $source ) === $desired ) {
\t\t\treturn $source;
\t\t}

\t\tif ( $wp_filesystem->move( $source, $desired, true ) ) {
\t\t\treturn $desired;
\t\t}

\t\treturn new WP_Error( 'ff_rename_failed', __( 'Could not normalize plugin directory name during upgrade.', '${slug}' ) );
\t}

\tpublic static function add_plugin_action_links( array $links ): array {
\t\tif ( current_user_can( 'update_plugins' ) ) {
\t\t\t$url   = wp_nonce_url( admin_url( 'plugins.php?ff_check_updates=1' ), '${prefix}_check_updates' );
\t\t\t$links[] = '<a href="' . esc_url( $url ) . '">' . esc_html__( 'Check for updates', '${slug}' ) . '</a>';
\t\t}
\t\treturn $links;
\t}

\tpublic static function handle_manual_check_action(): void {
\t\tif ( empty( $_GET['ff_check_updates'] ) || ! current_user_can( 'update_plugins' ) ) {
\t\t\treturn;
\t\t}
\t\tcheck_admin_referer( '${prefix}_check_updates' );
\t\tself::force_check();
\t\twp_safe_redirect( admin_url( 'plugins.php' ) );
\t\texit;
\t}

\tpublic static function force_check(): array {
\t\tdelete_site_transient( self::TRANSIENT_KEY );
\t\tdelete_site_transient( 'update_plugins' );
\t\t$manifest = self::fetch_remote_manifest( true );
\t\tif ( function_exists( 'wp_update_plugins' ) ) {
\t\t\twp_update_plugins();
\t\t}
\t\treturn self::format_status( $manifest );
\t}

\tpublic static function get_status(): array {
\t\t$cached = get_site_transient( self::TRANSIENT_KEY );
\t\treturn self::format_status( is_array( $cached ) ? $cached : null );
\t}

\tprivate static function format_status( ?array $manifest ): array {
\t\t$opts             = self::get_settings();
\t\t$bundled_manifest = self::default_manifest_url();
\t\t$bundled_repo     = self::default_github_repo();
\t\t$remote_version   = ( is_array( $manifest ) && ! empty( $manifest['version'] ) ) ? (string) $manifest['version'] : '';
\t\t$has_update       = '' !== $remote_version && version_compare( $remote_version, ${constPrefix}_VERSION, '>' );
\t\t$active_source    = ( is_array( $manifest ) && ! empty( $manifest['source'] ) ) ? (string) $manifest['source'] : (string) $opts['source'];

\t\treturn array(
\t\t\t'enabled'                    => ! empty( $opts['enabled'] ),
\t\t\t'source'                     => (string) $opts['source'],
\t\t\t'active_source'              => $active_source,
\t\t\t'fallback_to_secondary'      => ! empty( $opts['fallback_to_secondary'] ),
\t\t\t'used_fallback'              => is_array( $manifest ) && ! empty( $manifest['used_fallback'] ),
\t\t\t'primary_error'              => ( is_array( $manifest ) && ! empty( $manifest['primary_error'] ) ) ? (string) $manifest['primary_error'] : '',
\t\t\t'manifest_url'               => (string) $opts['manifest_url'],
\t\t\t'bundled_manifest_url'       => $bundled_manifest,
\t\t\t'auto_filled_default'        => ( '' !== $bundled_manifest && (string) $opts['manifest_url'] === $bundled_manifest ),
\t\t\t'github_repo'                => (string) $opts['github_repo'],
\t\t\t'bundled_github_repo'        => $bundled_repo,
\t\t\t'github_asset_name'          => (string) $opts['github_asset_name'],
\t\t\t'github_include_prereleases' => ! empty( $opts['github_include_prereleases'] ),
\t\t\t'has_github_token'           => '' !== self::get_github_token(),
\t\t\t'github_token_const'         => defined( '${constPrefix}_GITHUB_TOKEN' ),
\t\t\t'verify_sha256'              => ! empty( $opts['verify_sha256'] ),
\t\t\t'using_constant'             => defined( '${constPrefix}_UPDATE_MANIFEST_URL' ),
\t\t\t'using_source_constant'      => defined( '${constPrefix}_UPDATE_SOURCE' ),
\t\t\t'using_repo_constant'        => defined( '${constPrefix}_GITHUB_REPO' ),
\t\t\t'current_version'            => ${constPrefix}_VERSION,
\t\t\t'remote_version'             => $remote_version,
\t\t\t'update_available'           => $has_update,
\t\t\t'release_url'                => ( is_array( $manifest ) && ! empty( $manifest['release_url'] ) ) ? (string) $manifest['release_url'] : '',
\t\t\t'checked_at'                 => ( is_array( $manifest ) && ! empty( $manifest['checked_at'] ) ) ? (string) $manifest['checked_at'] : '',
\t\t\t'last_updated'               => ( is_array( $manifest ) && ! empty( $manifest['last_updated'] ) ) ? (string) $manifest['last_updated'] : '',
\t\t\t'sha256'                     => ( is_array( $manifest ) && ! empty( $manifest['sha256'] ) ) ? (string) $manifest['sha256'] : '',
\t\t\t'changelog'                  => ( is_array( $manifest ) && ! empty( $manifest['changelog'] ) ) ? (string) $manifest['changelog'] : '',
\t\t\t'error'                      => ( is_array( $manifest ) && ! empty( $manifest['error'] ) ) ? (string) $manifest['error'] : '',
\t\t);
\t}
}
`,
  });

  // 9. Zero-Build Interactive WP-Admin SPA Assets (JS + CSS)
  files.push({
    path: `${slug}/assets/js/formaforge-admin.js`,
    language: 'js',
    description: 'Zero-build interactive WordPress Admin SPA exposing Forms Library, 26-field Visual Form Builder (including Repeater rows), 6 Preset Form Themes & Floating Labels, Logic/Calc/Workflow Editors, Entries Ledger, Importers, reCAPTCHA & Mailgun/SMTP settings.',
    content: generateWpAdminAppJs(
      slug,
      prefix,
      constPrefix,
      config.pluginName,
      config.pluginVersion
    ),
  });

  files.push({
    path: `${slug}/assets/css/formaforge-admin.css`,
    language: 'css',
    description: 'Native WordPress Admin styling for the FormaForge interactive builder, entries ledger, importer, and settings screens.',
    content: generateWpAdminAppCss(),
  });

  // 10. Gutenberg Block Metadata, Dependency Manifest, Live ServerSideRender Editor & Server Render Callback
  if (config.enableGutenbergBlock) {
    files.push({
      path: `${slug}/blocks/form-block/block.json`,
      language: 'json',
      description: 'WordPress 6.8 Block API v3 metadata registering editorScript, editorStyle, frontend style, alignment/color/spacing supports, and dynamic render.php.',
      content: JSON.stringify(
        {
          $schema: 'https://schemas.wp.org/trunk/block.json',
          apiVersion: 3,
          name: `${slug}/form`,
          version: config.pluginVersion,
          title: `${config.pluginName} Form`,
          category: 'widgets',
          icon: 'feedback',
          keywords: ['form', 'contact', 'repeater', 'survey', slug],
          description:
            'Embed a FormaForge form with live ServerSideRender preview, custom styling, Repeater rows, conditional logic, calculations, and Google reCAPTCHA.',
          editorScript: 'file:./editor.js',
          editorStyle: 'file:./editor.css',
          style: `${slug}-frontend`,
          render: 'file:./render.php',
          attributes: {
            formId: { type: 'number', default: 0 },
            showTitle: { type: 'boolean', default: true },
            showDescription: { type: 'boolean', default: true },
            themeStyle: { type: 'string', default: 'inherit' },
            accentColor: { type: 'string', default: '' },
            surfaceColor: { type: 'string', default: '' },
            borderRadius: { type: 'number', default: -1 },
            containerPadding: { type: 'number', default: -1 },
            ajaxSubmit: { type: 'boolean', default: true },
          },
          supports: {
            html: false,
            align: ['wide', 'full'],
            anchor: true,
            customClassName: true,
            reusable: true,
            spacing: {
              margin: true,
              padding: true,
            },
            color: {
              background: true,
              text: true,
            },
          },
          example: {
            attributes: {
              formId: 0,
              showTitle: true,
              showDescription: true,
              themeStyle: 'inherit',
            },
          },
          textdomain: slug,
        },
        null,
        2
      ),
    });

    files.push({
      path: `${slug}/blocks/form-block/editor.asset.php`,
      language: 'php',
      description: 'Official WordPress Block API v3 script dependency manifest guaranteeing wp-blocks, wp-block-editor, wp-components, wp-api-fetch, and wp-server-side-render load in order.',
      content: generateWpBlockEditorAssetPhp(config.pluginVersion),
    });

    files.push({
      path: `${slug}/blocks/form-block/editor.js`,
      language: 'js',
      description: 'Zero-build Gutenberg Block Editor script with live ServerSideRender preview, BlockControls toolbar, Form & Display settings, and Appearance/Layout style controls.',
      content: generateWpBlockEditorJs(slug, config.pluginName),
    });

    files.push({
      path: `${slug}/blocks/form-block/editor.css`,
      language: 'css',
      description: 'Gutenberg Block Editor preview chrome and non-interactive canvas shield styles.',
      content: generateWpBlockEditorCss(),
    });

    files.push({
      path: `${slug}/blocks/form-block/render.php`,
      language: 'php',
      description: 'Server-side Block API v3 render callback using get_block_wrapper_attributes() and sanitized CSS custom properties.',
      content: generateWpBlockRenderPhp(prefix),
    });
  }

  // 11. Minified Frontend JS & CSS (Multi-page pagination, rAF-batched conditional logic, safe math calculations, AJAX & Anti-Spam/reCAPTCHA)
  files.push({
    path: `${slug}/assets/js/formaforge-frontend.js`,
    language: 'js',
    description: 'Minified zero-dependency frontend runtime (loaded conditionally with WordPress defer strategy) featuring cached DOM lookups, rAF-batched conditional logic, safe math calculations, repeaters, and AJAX submissions.',
    content: minifyJs(generateWpFrontendJs(prefix)),
  });

  files.push({
    path: `${slug}/assets/css/formaforge-frontend.css`,
    language: 'css',
    description: 'Minified WCAG 2.2 AA responsive CSS grid & 6 preset themes loaded conditionally only on pages rendering a form.',
    content: minifyCss(generateWpFrontendCss()),
  });

  // 12. Bundled Workspace Forms JSON
  if (config.includeWorkspaceForms) {
    files.push({
      path: `${slug}/data/bundled-forms.json`,
      language: 'json',
      description: `Pre-bundled JSON containing all ${forms.length} forms from your FormaForge Studio workspace for instant activation.`,
      content: JSON.stringify(
        {
          generator: 'formaforge',
          formaforgeVersion: config.pluginVersion,
          exportedAt: new Date().toISOString(),
          globalAntiSpam: config.antiSpam,
          globalRecaptcha: config.recaptcha,
          globalMailer: config.mailer,
          globalUpdater: {
            enabled: upd.enabled,
            source: updateSource,
            fallbackToSecondary: upd.fallbackToSecondary !== false,
            verifySha256: upd.verifySha256,
            hasManifestUrl: Boolean(upd.manifestUrl),
            hasGithubRepo: Boolean(safeGithubRepo),
          },
          forms,
        },
        null,
        2
      ),
    });
  }

  // 13. WordPress readme.txt
  files.push({
    path: `${slug}/readme.txt`,
    language: 'txt',
    description: 'Standard WordPress.org plugin readme with installation steps, Google Drive & GitHub Releases auto-updater setup, performance/caching architecture, native wp-admin editors overview, Gutenberg block, Repeater field, Anti-Spam Suite & Mailgun/SMTP setup, compatibility, and changelog.',
    content: `=== ${config.pluginName} ===
Contributors: ${config.authorName.toLowerCase().replace(/\s+/g, '')}
Tags: forms, form builder, auto-updates, google drive, github releases, performance, gutenberg block, repeater field, anti-spam, turnstile, hcaptcha, akismet, google recaptcha, mailgun, smtp, gravity forms importer, wpforms importer, forminator importer
Requires at least: 6.4
Tested up to: ${config.testedUpTo}
Requires PHP: ${config.requiresPhp}
Stable tag: ${config.pluginVersion}
License: GPLv2 or later

Complete standalone WordPress form builder with native Google Drive & GitHub Releases auto-updates (with automatic failover), a live Block API v3 Gutenberg block, all visual wp-admin editors, 26 field types (including dynamic Repeater rows), multi-page forms, conditional logic, live calculations, entries ledger, privacy-first Anti-Spam Suite (Turnstile, hCaptcha, Math Challenge, Time-Trap, Rate Limiting, Disposable Email & Keyword Filters, Akismet, optional reCAPTCHA v2/v3), global Mailgun & SMTP delivery, webhooks, and native Gravity Forms, WPForms & Forminator importers.

== Installation ==

1. Upload \`${slug}-${config.pluginVersion}.zip\` (or stable \`${slug}.zip\`) via WordPress Admin -> Plugins -> Add New -> Upload Plugin.
2. Activate the plugin. All bundled forms and indexed custom database tables (forms, entries, mail logs) are automatically provisioned.
3. Manage everything directly inside **WordPress Admin -> ${config.pluginName}**: All Forms, Form Builder, Entries, Import / Export, Anti-Spam, Mail & SMTP, and Updates.
4. Configure Cloudflare Turnstile, hCaptcha, Built-in Math Challenge, Time-Trap, Rate Limiting, Disposable Email Guard, Keyword/Link Filter, Akismet, or optional Google reCAPTCHA in **${config.pluginName} -> Anti-Spam** (or via \`${constPrefix}_TURNSTILE_SITE_KEY\` / \`${constPrefix}_HCAPTCHA_SITE_KEY\` / \`${constPrefix}_RECAPTCHA_SITE_KEY\` constants in \`wp-config.php\`).
5. Configure Mailgun (US/EU REST API v3) or Custom SMTP (TLS/SSL) in **${config.pluginName} -> Mail & SMTP** or via \`${constPrefix}_MAILGUN_API_KEY\` / \`${constPrefix}_SMTP_PASSWORD\` in \`wp-config.php\`.
6. Manage Google Drive and GitHub Releases updates (including primary source selection, automatic secondary failover, and optional private GitHub repo tokens) in **${config.pluginName} -> Updates** (or lock via \`${constPrefix}_UPDATE_SOURCE\`, \`${constPrefix}_UPDATE_MANIFEST_URL\`, \`${constPrefix}_GITHUB_REPO\`, and \`${constPrefix}_GITHUB_TOKEN\` in \`wp-config.php\`), and toggle WordPress's native **Enable auto-updates** directly on **WordPress Admin -> Plugins**.
7. Embed any form using the **${config.pluginName} Form** Gutenberg Block (with live ServerSideRender preview and styling controls) or via \`[${prefix} id="1"]\`.

== Changelog ==

= ${config.pluginVersion} =
* Added **GitHub Releases** as a native WordPress plugin update source alongside **Google Drive** in \`FF_Updater\` (\`includes/class-ff-updater.php\`), \`FF_Rest_Api\`, and **${config.pluginName} -> Updates**.
* Added **Primary Source + Automatic Fallback** failover: choose Google Drive or GitHub Releases as your primary feed and automatically fall back to the secondary configured source if the primary check fails.
* Added support for both public and private GitHub repositories (via masked wp-admin token storage or \`${constPrefix}_GITHUB_TOKEN\` in \`wp-config.php\`), with strict HTTPS GitHub host allowlisting and two-step redirect downloads so Bearer tokens are never sent to CDN hosts.
* Added native SHA-256 verification for GitHub Releases (reading GitHub's \`asset.digest\` or release-body \`SHA-256:\` footer), optional pre-release opt-in, custom ZIP asset filename matching, and \`wp-config.php\` constants (\`${constPrefix}_UPDATE_SOURCE\`, \`${constPrefix}_GITHUB_REPO\`, \`${constPrefix}_GITHUB_TOKEN\`).

= 1.13.4 =
* Hardened Gutenberg Block API v3 & theme compatibility across FSE block themes (Twenty Twenty-Four, Twenty Twenty-Five, Ollie, Frost), Master themes (Astra, Kadence, GeneratePress, Blocksy), Classic/WooCommerce themes (OceanWP, Storefront, Avada), and Page Builders (Elementor, Divi, Bricks).
* Registered frontend assets at \`init\` priority 5 (before block registration) so iframed Block Editor & Full Site Editor templates always load form CSS, added native \`customClassName\`, \`anchor\`, \`margin\`, \`padding\`, \`reusable\` (Synced Patterns), and Block Inserter \`example\` metadata, switched \`ServerSideRender\` to \`POST\` with graceful error/empty fallback cards, added attribute type coercion in \`rest_pre_dispatch\`, and added a least-privilege \`/wp-json/${slug}/v1/forms/picker\` (\`edit_posts\`) route so Editors and Authors can insert forms without 403 errors.
* Upgraded frontend CSS with scoped theme-reset isolation (protecting inputs, selects, textareas, checkboxes, radios, labels, headings, and buttons against aggressive theme resets), flex/grid \`min-width: 0\` and \`alignwide\`/\`alignfull\` wrapper safety, and CSS container queries (\`container-type: inline-size\`) that stack columns cleanly inside narrow sidebars, columns, and modals.
* Added unique per-instance DOM field IDs for Synced Patterns and multi-form pages, single-emission \`FormaForgeRuntime\` localization, \`window.FormaForge.init()\`, and a lightweight \`MutationObserver\` so forms mounted dynamically inside Elementor/Divi/Kadence popups, tabs, accordions, and off-canvas drawers initialize automatically.

= 1.13.3 =
* Fixed a WordPress Block Editor \`ServerSideRender\` compatibility error (\`Invalid attribute: bcConditionId is not a valid property of Object\`) when third-party block extension plugins (such as BlockCraft or conditional visibility plugins) inject client-only attributes onto all blocks. Added a scoped \`rest_pre_dispatch\` allowlist guard for \`/wp/v2/block-renderer/${slug}/form\` that strips unregistered attributes before REST schema validation while preserving third-party block attributes on the editor and frontend, and enabled \`skipBlockSupportAttributes\` on the editor preview.

= 1.13.2 =
* Standardized Google Drive Update Manifest URL normalization across \`FF_Updater::normalize_drive_url()\`, wp-admin Updates JS, and FormaForge Studio on the canonical \`https://drive.google.com/uc?export=download&id=<ID>\` format with strict 10–128 character Drive file ID validation (while preserving \`&confirm=t\` on package ZIP downloads).
* Paired the plugin's embedded \`FF_Updater\` configuration with Studio's upgraded Auto-Managed Embedded WordPress Plugin Updater workflow: automatic updater activation when picking a Drive folder containing a manifest or confirming **Initialize Manifest Link Now**, plus a collapsible **Manual Override** disclosure.

= 1.13.1 =
* Added automatic Google Drive share-link normalization (\`FF_Updater::normalize_drive_url\`) across **${config.pluginName} -> Updates**, the \`/wp-json/${slug}/v1/settings/updater\` REST endpoint, and \`${constPrefix}_UPDATE_MANIFEST_URL\` constants so pasted \`drive.google.com/file/d/.../view\` or \`open?id=...\` links convert automatically to direct-download HTTPS manifest feeds while rejecting folder or non-Drive URLs.
* Upgraded \`FF_Updater::get_settings()\` to automatically backfill empty saved \`manifest_url\` options with the newly bundled release manifest URL when upgrading via ZIP upload, while preserving explicit admin overrides and \`wp-config.php\` constants.
* Added a one-click **Restore Bundled URL** control inside **${config.pluginName} -> Updates** to match FormaForge Studio's Auto-Managed vs. Manual Override manifest workflow.

= 1.13.0 =
* Added \`FF_Updater\` (\`includes/class-ff-updater.php\`) and the WordPress 6.8 \`Update URI\` header so installed WordPress sites check your Google Drive release manifest, show native update notices and "View details" changelogs on **Plugins -> Installed Plugins**, and support WordPress's built-in **Enable auto-updates** toggle via \`no_update\` registration.
* Added mandatory HTTPS Google Drive host allowlist checks, \`upgrader_pre_download\` SHA-256 checksum verification (\`hash_file\` + \`hash_equals\`), and \`upgrader_source_selection\` plugin folder normalization so upgrades apply cleanly in place without deactivating the plugin.
* Added the **${config.pluginName} -> Updates** wp-admin screen, authenticated \`/wp-json/${slug}/v1/settings/updater\` and \`/wp-json/${slug}/v1/updater/check\` REST endpoints, a Plugins page "Check for updates" action link, and \`${constPrefix}_UPDATE_MANIFEST_URL\` \`wp-config.php\` constant support.
* Initialized \`FF_Updater\` exclusively in \`is_admin()\`, \`wp_doing_cron()\`, and \`REST_REQUEST\` contexts so public frontend pages remain zero-overhead.

= 1.12.0 =
* Added \`FF_Cache\` WordPress Object Cache layer (\`wp_cache_get\` / \`wp_cache_set\` / \`wp_cache_delete\`) for decoded form schemas and plugin settings with automatic invalidation on form/settings mutations.
* Added composite MySQL indexes across \`forms\`, \`entries\`, and \`mail_logs\` tables (\`status_updated\`, \`form_status_created\`, \`starred_created\`, \`entry_sent\`, \`form_status_sent\`) to accelerate high-volume queries.
* Upgraded conditional frontend script and CAPTCHA loading (\`formaforge-frontend.js\`, Turnstile, hCaptcha, Google reCAPTCHA) to WordPress 6.3+ \`strategy: 'defer'\` footer loading with conditional \`wp_resource_hints\` preconnects.
* Shipped deterministic minified frontend CSS & JS assets plus \`requestAnimationFrame\`-batched conditional logic, cached DOM field references, and passive delegated listeners.

= 1.11.0 =
* Disabled Global Google reCAPTCHA Defaults (v2 & v3) by default so forms stay privacy-friendly out of the box without requiring external Google scripts.
* Added the complete \`FF_AntiSpam\` protection suite across WordPress Admin, frontend rendering, and server-side submission checks: Cloudflare Turnstile, hCaptcha, zero-dependency HMAC-signed Built-in Math Challenge, HMAC-signed Minimum Fill Time-Trap, hashed-IP WordPress transient Rate Limiting, Disposable Email Domain Blocking, Keyword & Link Limit Filtering, and native Akismet integration.
* Added per-form Anti-Spam override controls inside the wp-admin Form Builder (Form Settings -> Anti-Spam) and authenticated \`/wp-json/${slug}/v1/settings/antispam\` REST endpoints with masked secret keys and \`wp-config.php\` constant support.

= 1.10.1 =
* Hardened server-side submission security in \`FF_Submissions\` and \`FF_Rest_Api\`: enforced active form status, \`requireLogin\` authorization, REST honeypot validation, and proper SQL \`NULL\` preservation for optional total/reCAPTCHA score columns.
* Aligned all 6 Preset Form Themes (Classic, Card, Minimal, Dark, Editorial, Bold) and 3-character hex luminance checks in \`FF_Renderer::resolve_theme()\` to match FormaForge Studio 1:1.
* Added \`starts_with\` conditional logic parity across the wp-admin builder and frontend JS runtime, aligned placed reCAPTCHA field activation, resolved a PHP 8 array key warning in the Gravity Forms repeater importer, and escaped interpolated PHP single-quoted literals.
* Improved mobile and tablet responsiveness across wp-admin screens and frontend form layouts (touch-friendly controls, full-width mobile filter toolbars, responsive repeater grids, and horizontal table scroll safety).

= 1.10.0 =
* Added a 6-theme Form Preset library (Classic, Card, Minimal, Dark, Editorial, Bold) with per-form visual overrides (Accent Color, Surface Background, Corner Radius, Input Style, and Button Style) synced across shortcodes, the Gutenberg Block, and the native wp-admin Form Builder.
* Added animated Floating Inside (filled field with inner-top label and accent bottom bar) and Floating on Border (outlined field with surface-matched top-border cutout notch) field label styles alongside Above Field and Left of Field placements.
* Upgraded the Gutenberg Form Block to default to "Inherit Form Theme" while allowing per-block overrides across all 6 presets.
* Tested compatibility with WordPress ${config.testedUpTo} and PHP ${config.requiresPhp}+.

= 1.9.0 =
* Upgraded the WordPress 6.8 Block API v3 Gutenberg block (\`${slug}/form\`) with live \`ServerSideRender\` form preview, official \`editor.asset.php\` script dependency manifest, dedicated \`editor.css\` preview shield, \`BlockControls\` quick-switch and "Edit Form in wp-admin" toolbar links, and full Appearance & Layout controls via \`get_block_wrapper_attributes()\`.
* Added REST editor-context handling in \`FF_Renderer\` so Google reCAPTCHA displays a clean preview notice inside the Gutenberg Block Editor while running live verification on the public frontend.

= 1.8.0 =
* Added full Repeater field support across the wp-admin Visual Form Builder (customizable columns/sub-fields, input types, min/max rows, and Add Row button text), WordPress frontend shortcode renderer and JS runtime (dynamic Add/Remove rows, row-count calculations, conditional logic), recursive PHP submission sanitization and merge tags, structured Entries Ledger table display, and auto-conversion when importing Gravity Forms List/Repeater, WPForms Repeater, and Forminator Field Groups.

= 1.7.0 =
* Added complete zero-build interactive WordPress Admin suite directly inside wp-admin: Forms Library, 3-column Visual Form Builder, Entries Ledger with CSV export and per-entry Email Delivery Logs, Import / Export, Global reCAPTCHA Settings, and Global Mailgun & SMTP Settings.
* Added full authenticated WordPress REST API CRUD routes (/wp-json/${slug}/v1/*) protected by manage_options and WordPress REST nonces.

= 1.6.0 =
* Added global Mailgun REST API v3 (US & EU regions) and Custom SMTP (STARTTLS/SSL PHPMailer) transactional email delivery with automatic wp_mail() fallback and SQL delivery logging.
* Added Google reCAPTCHA v2 Checkbox, v2 Invisible, and v3 Score-based verification with global defaults and per-form overrides.
`,
  });

  return files;
}

export async function buildPluginZipBlob(
  config: PluginBundleConfig,
  forms: WordPressForm[]
): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const files = generateWordPressPluginFiles(config, forms);
  for (const file of files) {
    zip.file(file.path, file.content);
  }
  return zip.generateAsync({ type: 'blob' });
}
