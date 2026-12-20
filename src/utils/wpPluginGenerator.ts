import JSZip from 'jszip';
import type {
  GeneratedPluginFile,
  PluginBundleConfig,
  WordPressForm,
} from '../types/forms';

function sanitizeSlug(slug: string): string {
  const cleaned = slug
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'formaforge';
}

export function generateWordPressPluginFiles(
  config: PluginBundleConfig,
  forms: WordPressForm[]
): GeneratedPluginFile[] {
  const slug = sanitizeSlug(config.pluginSlug);
  const prefix = slug.replace(/-/g, '_');
  const constPrefix = prefix.toUpperCase();
  const rc = config.recaptcha;
  const mail = config.mailer;

  const files: GeneratedPluginFile[] = [];

  // 1. Main Plugin Bootstrap File
  files.push({
    path: `${slug}/${slug}.php`,
    language: 'php',
    description: 'Main WordPress plugin header, hooks, activation lifecycle, and module loader (Google reCAPTCHA v2/v3 + Mailgun & SMTP mailer).',
    content: `<?php
/**
 * Plugin Name:       ${config.pluginName}
 * Plugin URI:        https://formaforge.dev
 * Description:       Complete WordPress form builder with multi-page forms, conditional logic, live calculations, Google reCAPTCHA v2/v3, Mailgun & SMTP delivery, entries ledger, webhooks, and seamless Gravity Forms, WPForms & Forminator importers.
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
define( '${constPrefix}_PLUGIN_DIR', plugin_dir_path( __FILE__ ) );
define( '${constPrefix}_PLUGIN_URL', plugin_dir_url( __FILE__ ) );

require_once ${constPrefix}_PLUGIN_DIR . 'includes/class-ff-activator.php';
require_once ${constPrefix}_PLUGIN_DIR . 'includes/class-ff-recaptcha.php';
require_once ${constPrefix}_PLUGIN_DIR . 'includes/class-ff-mailer.php';
require_once ${constPrefix}_PLUGIN_DIR . 'includes/class-ff-renderer.php';
require_once ${constPrefix}_PLUGIN_DIR . 'includes/class-ff-submissions.php';
${config.enableImporters ? `require_once ${constPrefix}_PLUGIN_DIR . 'includes/class-ff-importers.php';` : ''}
${config.enableRestApi ? `require_once ${constPrefix}_PLUGIN_DIR . 'includes/class-ff-rest-api.php';` : ''}
require_once ${constPrefix}_PLUGIN_DIR . 'includes/class-ff-admin.php';

register_activation_hook( __FILE__, array( 'FF_Activator', 'activate' ) );

add_action( 'plugins_loaded', function () {
\tFF_Recaptcha::init();
\tFF_Mailer::init();
\tFF_Renderer::init();
\tFF_Submissions::init();
\tFF_Admin::init();
${config.enableRestApi ? "\tFF_Rest_Api::init();" : ''}
${config.enableGutenbergBlock ? "\tadd_action( 'init', function() { register_block_type( " + constPrefix + "_PLUGIN_DIR . 'blocks/form-block' ); } );" : ''}
} );
`,
  });

  // 2. Database Activator & Schema
  files.push({
    path: `${slug}/includes/class-ff-activator.php`,
    language: 'php',
    description: 'Creates custom wpdb tables for forms & entries, seeds global reCAPTCHA defaults, and installs bundled Studio forms.',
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
\t\t\tKEY status (status)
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
\t\t\tKEY status (status)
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
\t\t\tKEY status (status)
\t\t) {$charset};";

\t\tdbDelta( $sql_forms );
\t\tdbDelta( $sql_entries );
\t\tdbDelta( $sql_mail_logs );

\t\tupdate_option( '${prefix}_db_version', ${constPrefix}_VERSION );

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
\t\t\t\t\t'from_name'            => '${mail.fromName.replace(/'/g, "\\'")}',
\t\t\t\t\t'from_email'           => '${mail.fromEmail.replace(/'/g, "\\'")}',
\t\t\t\t\t'force_from'           => ${mail.forceFrom ? 'true' : 'false'},
\t\t\t\t\t'fallback_to_wp_mail'  => ${mail.fallbackToWpMail ? 'true' : 'false'},
\t\t\t\t\t'log_emails'           => ${mail.logEmails ? 'true' : 'false'},
\t\t\t\t\t'mailgun_region'       => '${mail.mailgun.region}',
\t\t\t\t\t'mailgun_domain'       => '${mail.mailgun.domain.replace(/'/g, "\\'")}',
\t\t\t\t\t'mailgun_api_key'      => '',
\t\t\t\t\t'mailgun_track_clicks' => ${mail.mailgun.trackClicks ? 'true' : 'false'},
\t\t\t\t\t'mailgun_track_opens'  => ${mail.mailgun.trackOpens ? 'true' : 'false'},
\t\t\t\t\t'smtp_host'            => '${mail.smtp.host.replace(/'/g, "\\'")}',
\t\t\t\t\t'smtp_port'            => ${mail.smtp.port},
\t\t\t\t\t'smtp_encryption'      => '${mail.smtp.encryption}',
\t\t\t\t\t'smtp_auth'            => ${mail.smtp.auth ? 'true' : 'false'},
\t\t\t\t\t'smtp_username'        => '${mail.smtp.username.replace(/'/g, "\\'")}',
\t\t\t\t\t'smtp_password'        => '',
\t\t\t\t\t'smtp_auto_tls'        => ${mail.smtp.autoTls ? 'true' : 'false'},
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
\t\t$allowed_versions = array( 'v2_checkbox', 'v2_invisible', 'v3' );
\t\t$version = in_array( $input['version'] ?? '', $allowed_versions, true ) ? $input['version'] : 'v3';
\t\t$threshold = isset( $input['score_threshold'] ) ? (float) $input['score_threshold'] : 0.5;
\t\t$threshold = max( 0.1, min( 0.9, $threshold ) );

\t\treturn array(
\t\t\t'enabled'         => ! empty( $input['enabled'] ),
\t\t\t'version'         => $version,
\t\t\t'score_threshold' => $threshold,
\t\t\t'theme'           => ( $input['theme'] ?? 'light' ) === 'dark' ? 'dark' : 'light',
\t\t\t'size'            => ( $input['size'] ?? 'normal' ) === 'compact' ? 'compact' : 'normal',
\t\t\t'badge_position'  => sanitize_key( $input['badge_position'] ?? 'bottomright' ),
\t\t\t'site_key'        => sanitize_text_field( $input['site_key'] ?? '' ),
\t\t\t'secret_key'      => sanitize_text_field( $input['secret_key'] ?? '' ),
\t\t);
\t}

\tpublic static function get_global_settings(): array {
\t\t$saved = (array) get_option( '${prefix}_recaptcha_settings', array() );
\t\treturn wp_parse_args(
\t\t\t$saved,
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

\t\treturn array(
\t\t\t'enabled'         => ! empty( $global['enabled'] ),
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
\t\t$allowed_providers = array( 'wp_mail', 'mailgun', 'smtp' );
\t\t$provider = in_array( $input['provider'] ?? '', $allowed_providers, true ) ? $input['provider'] : 'wp_mail';
\t\t$region   = ( $input['mailgun_region'] ?? 'us' ) === 'eu' ? 'eu' : 'us';
\t\t$enc      = in_array( $input['smtp_encryption'] ?? '', array( 'tls', 'ssl', 'none' ), true ) ? $input['smtp_encryption'] : 'tls';
\t\t$port     = absint( $input['smtp_port'] ?? 587 );
\t\tif ( $port < 1 || $port > 65535 ) {
\t\t\t$port = 'ssl' === $enc ? 465 : ( 'none' === $enc ? 25 : 587 );
\t\t}

\t\treturn array(
\t\t\t'provider'             => $provider,
\t\t\t'from_name'            => sanitize_text_field( $input['from_name'] ?? get_bloginfo( 'name' ) ),
\t\t\t'from_email'           => sanitize_email( $input['from_email'] ?? get_option( 'admin_email' ) ),
\t\t\t'force_from'           => ! empty( $input['force_from'] ),
\t\t\t'fallback_to_wp_mail'  => ! empty( $input['fallback_to_wp_mail'] ),
\t\t\t'log_emails'           => ! empty( $input['log_emails'] ),
\t\t\t'mailgun_region'       => $region,
\t\t\t'mailgun_domain'       => sanitize_text_field( $input['mailgun_domain'] ?? '' ),
\t\t\t'mailgun_api_key'      => sanitize_text_field( $input['mailgun_api_key'] ?? '' ),
\t\t\t'mailgun_track_clicks' => ! empty( $input['mailgun_track_clicks'] ),
\t\t\t'mailgun_track_opens'  => ! empty( $input['mailgun_track_opens'] ),
\t\t\t'smtp_host'            => sanitize_text_field( $input['smtp_host'] ?? '' ),
\t\t\t'smtp_port'            => $port,
\t\t\t'smtp_encryption'      => $enc,
\t\t\t'smtp_auth'            => ! empty( $input['smtp_auth'] ),
\t\t\t'smtp_username'        => sanitize_text_field( $input['smtp_username'] ?? '' ),
\t\t\t'smtp_password'        => sanitize_text_field( $input['smtp_password'] ?? '' ),
\t\t\t'smtp_auto_tls'        => ! empty( $input['smtp_auto_tls'] ),
\t\t);
\t}

\tpublic static function get_settings(): array {
\t\t$saved = (array) get_option( '${prefix}_mailer_settings', array() );
\t\treturn wp_parse_args(
\t\t\t$saved,
\t\t\tarray(
\t\t\t\t'provider'             => '${mail.provider}',
\t\t\t\t'from_name'            => '${mail.fromName.replace(/'/g, "\\'")}',
\t\t\t\t'from_email'           => '${mail.fromEmail.replace(/'/g, "\\'")}',
\t\t\t\t'force_from'           => ${mail.forceFrom ? 'true' : 'false'},
\t\t\t\t'fallback_to_wp_mail'  => ${mail.fallbackToWpMail ? 'true' : 'false'},
\t\t\t\t'log_emails'           => ${mail.logEmails ? 'true' : 'false'},
\t\t\t\t'mailgun_region'       => '${mail.mailgun.region}',
\t\t\t\t'mailgun_domain'       => '${mail.mailgun.domain.replace(/'/g, "\\'")}',
\t\t\t\t'mailgun_api_key'      => '',
\t\t\t\t'mailgun_track_clicks' => ${mail.mailgun.trackClicks ? 'true' : 'false'},
\t\t\t\t'mailgun_track_opens'  => ${mail.mailgun.trackOpens ? 'true' : 'false'},
\t\t\t\t'smtp_host'            => '${mail.smtp.host.replace(/'/g, "\\'")}',
\t\t\t\t'smtp_port'            => ${mail.smtp.port},
\t\t\t\t'smtp_encryption'      => '${mail.smtp.encryption}',
\t\t\t\t'smtp_auth'            => ${mail.smtp.auth ? 'true' : 'false'},
\t\t\t\t'smtp_username'        => '${mail.smtp.username.replace(/'/g, "\\'")}',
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
\t\t\t\t$fields[] = array(
\t\t\t\t\t'id'               => 'gf_' . sanitize_key( (string) ( $f['id'] ?? uniqid() ) ),
\t\t\t\t\t'type'             => 'captcha' === $raw_type ? 'recaptcha' : ( ! empty( $f['enableCalculation'] ) ? 'calculation' : $raw_type ),
\t\t\t\t\t'label'            => sanitize_text_field( $f['label'] ?? 'Field' ),
\t\t\t\t\t'required'         => ! empty( $f['isRequired'] ),
\t\t\t\t\t'choices'          => $f['choices'] ?? array(),
\t\t\t\t\t'conditionalLogic' => $f['conditionalLogic'] ?? null,
\t\t\t\t);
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
\t\t\t\t$fields[] = array(
\t\t\t\t\t'id'               => 'wpf_' . sanitize_key( (string) ( $f['id'] ?? uniqid() ) ),
\t\t\t\t\t'type'             => sanitize_key( $f['type'] ?? 'text' ),
\t\t\t\t\t'label'            => sanitize_text_field( $f['label'] ?? 'Field' ),
\t\t\t\t\t'required'         => ! empty( $f['required'] ),
\t\t\t\t\t'choices'          => array_values( $f['choices'] ?? array() ),
\t\t\t\t\t'conditionalLogic' => ! empty( $f['conditional_logic'] ) ? $f['conditionals'] : null,
\t\t\t\t);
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
\t\tforeach ( (array) ( $data['wrappers'] ?? array() ) as $wrapper ) {
\t\t\tforeach ( (array) ( $wrapper['fields'] ?? array() ) as $f ) {
\t\t\t\t$raw_type = sanitize_key( $f['type'] ?? 'text' );
\t\t\t\tif ( 'captcha' === $raw_type ) {
\t\t\t\t\t$recaptcha = array(
\t\t\t\t\t\t'mode'           => 'custom',
\t\t\t\t\t\t'version'        => self::normalize_captcha_version( (string) ( $f['captcha_type'] ?? 'v2_checkbox' ) ),
\t\t\t\t\t\t'theme'          => sanitize_key( $f['captcha_theme'] ?? 'light' ),
\t\t\t\t\t\t'scoreThreshold' => (float) ( $f['score_threshold'] ?? 0.5 ),
\t\t\t\t\t);
\t\t\t\t}
\t\t\t\t$fields[] = array(
\t\t\t\t\t'id'                 => 'fm_' . sanitize_key( (string) ( $f['element_id'] ?? uniqid() ) ),
\t\t\t\t\t'type'               => 'captcha' === $raw_type ? 'recaptcha' : $raw_type,
\t\t\t\t\t'label'              => sanitize_text_field( $f['field_label'] ?? 'Field' ),
\t\t\t\t\t'required'           => ! empty( $f['required'] ),
\t\t\t\t\t'choices'            => $f['options'] ?? array(),
\t\t\t\t\t'calculationFormula' => $f['formula'] ?? null,
\t\t\t\t\t'conditionalLogic'   => $f['conditions'] ?? null,
\t\t\t\t);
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

  // 5. Shortcode & Frontend Renderer (with conditional Google reCAPTCHA api.js loading)
  files.push({
    path: `${slug}/includes/class-ff-renderer.php`,
    language: 'php',
    description: 'Registers [formaforge id="..."] shortcode, conditionally enqueues Google reCAPTCHA v2/v3 script, and renders semantic form HTML.',
    content: `<?php
if ( ! defined( 'ABSPATH' ) ) {
\texit;
}

class FF_Renderer {
\tpublic static function init(): void {
\t\tadd_shortcode( '${prefix}', array( __CLASS__, 'render_shortcode' ) );
\t\tadd_action( 'wp_enqueue_scripts', array( __CLASS__, 'register_assets' ) );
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
\t\t\ttrue
\t\t);
\t}

\tpublic static function render_shortcode( array $atts ): string {
\t\t$atts    = shortcode_atts( array( 'id' => 0, 'title' => 'true' ), $atts, '${prefix}' );
\t\t$form_id = absint( $atts['id'] );
\t\tif ( ! $form_id ) {
\t\t\treturn '<p class="ff-error">' . esc_html__( 'FormaForge: Missing form ID.', '${slug}' ) . '</p>';
\t\t}

\t\tglobal $wpdb;
\t\t$table = $wpdb->prefix . '${prefix}_forms';
\t\t$row   = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$table} WHERE id = %d AND status = 'active'", $form_id ), ARRAY_A );
\t\tif ( ! $row ) {
\t\t\treturn '<p class="ff-error">' . esc_html__( 'FormaForge: Form not found or inactive.', '${slug}' ) . '</p>';
\t\t}

\t\t$schema   = json_decode( $row['schema_json'], true );
\t\t$policy   = FF_Recaptcha::resolve_form_policy( $schema, $form_id );
\t\t$site_key = FF_Recaptcha::get_site_key();

\t\tif ( ! empty( $policy['enabled'] ) && '' !== $site_key ) {
\t\t\t$rc_src = 'v3' === $policy['version']
\t\t\t\t? add_query_arg( 'render', rawurlencode( $site_key ), 'https://www.google.com/recaptcha/api.js' )
\t\t\t\t: 'https://www.google.com/recaptcha/api.js';
\t\t\twp_enqueue_script( 'google-recaptcha', $rc_src, array(), null, true );
\t\t}

\t\twp_enqueue_style( '${slug}-frontend' );
\t\twp_enqueue_script( '${slug}-frontend' );
\t\twp_localize_script(
\t\t\t'${slug}-frontend',
\t\t\t'FormaForgeRuntime',
\t\t\tarray(
\t\t\t\t'ajaxUrl'         => admin_url( 'admin-ajax.php' ),
\t\t\t\t'restUrl'         => esc_url_raw( rest_url( '${slug}/v1/submit' ) ),
\t\t\t\t'nonce'           => wp_create_nonce( '${prefix}_submit' ),
\t\t\t\t'recaptchaKey'    => $site_key,
\t\t\t\t'recaptchaPolicy' => $policy,
\t\t\t)
\t\t);

\t\t$rendered_widget = false;
\t\tob_start();
\t\t?>
\t\t<form class="ff-form" data-form-id="<?php echo esc_attr( (string) $form_id ); ?>" data-recaptcha-version="<?php echo esc_attr( ! empty( $policy['enabled'] ) ? $policy['version'] : 'none' ); ?>" data-recaptcha-action="<?php echo esc_attr( $policy['action'] ); ?>" method="post" novalidate>
\t\t\t<?php wp_nonce_field( '${prefix}_submit', '_ff_nonce' ); ?>
\t\t\t<input type="hidden" name="form_id" value="<?php echo esc_attr( (string) $form_id ); ?>" />
\t\t\t<input type="hidden" name="g-recaptcha-response" value="" class="ff-recaptcha-token" />
${
  config.enableHoneypot
    ? `\t\t\t<div class="ff-hp" aria-hidden="true"><label>Leave blank<input type="text" name="_ff_hp_email" tabindex="-1" autocomplete="off" /></label></div>`
    : ''
}
\t\t\t<?php if ( 'true' === $atts['title'] ) : ?>
\t\t\t\t<h3 class="ff-form-title"><?php echo esc_html( $row['title'] ); ?></h3>
\t\t\t<?php endif; ?>
\t\t\t<div class="ff-fields-grid">
\t\t\t<?php foreach ( (array) ( $schema['fields'] ?? array() ) as $field ) :
\t\t\t\t$fid   = esc_attr( $field['id'] ?? '' );
\t\t\t\t$label = esc_html( $field['label'] ?? '' );
\t\t\t\t$type  = sanitize_key( $field['type'] ?? 'text' );
\t\t\t\t$req   = ! empty( $field['required'] ) ? 'required aria-required="true"' : '';
\t\t\t\tif ( 'recaptcha' === $type ) :
\t\t\t\t\tif ( ! empty( $policy['enabled'] ) && 'v2_checkbox' === $policy['version'] && '' !== $site_key ) :
\t\t\t\t\t\t$rendered_widget = true;
\t\t\t\t\t\t?>
\t\t\t\t\t\t<div class="ff-field ff-width-full">
\t\t\t\t\t\t\t<div class="g-recaptcha" data-sitekey="<?php echo esc_attr( $site_key ); ?>" data-theme="<?php echo esc_attr( $policy['theme'] ); ?>" data-size="<?php echo esc_attr( $policy['size'] ); ?>"></div>
\t\t\t\t\t\t</div>
\t\t\t\t\t\t<?php
\t\t\t\t\tendif;
\t\t\t\t\tcontinue;
\t\t\t\tendif;
\t\t\t\t?>
\t\t\t\t<div class="ff-field ff-width-<?php echo esc_attr( $field['width'] ?? 'full' ); ?>" data-field-id="<?php echo $fid; ?>">
\t\t\t\t\t<label for="ff_<?php echo $fid; ?>"><?php echo $label; ?><?php echo ! empty( $field['required'] ) ? ' <span aria-hidden="true">*</span>' : ''; ?></label>
\t\t\t\t\t<?php if ( 'textarea' === $type ) : ?>
\t\t\t\t\t\t<textarea id="ff_<?php echo $fid; ?>" name="fields[<?php echo $fid; ?>]" <?php echo $req; ?>></textarea>
\t\t\t\t\t<?php elseif ( 'select' === $type ) : ?>
\t\t\t\t\t\t<select id="ff_<?php echo $fid; ?>" name="fields[<?php echo $fid; ?>]" <?php echo $req; ?>>
\t\t\t\t\t\t\t<option value=""><?php esc_html_e( 'Select an option', '${slug}' ); ?></option>
\t\t\t\t\t\t\t<?php foreach ( (array) ( $field['choices'] ?? array() ) as $choice ) : ?>
\t\t\t\t\t\t\t\t<option value="<?php echo esc_attr( $choice['value'] ?? '' ); ?>"><?php echo esc_html( $choice['label'] ?? '' ); ?></option>
\t\t\t\t\t\t\t<?php endforeach; ?>
\t\t\t\t\t\t</select>
\t\t\t\t\t<?php else : ?>
\t\t\t\t\t\t<input id="ff_<?php echo $fid; ?>" type="<?php echo in_array( $type, array( 'email', 'number', 'date', 'url' ), true ) ? esc_attr( $type ) : 'text'; ?>" name="fields[<?php echo $fid; ?>]" <?php echo $req; ?> />
\t\t\t\t\t<?php endif; ?>
\t\t\t\t</div>
\t\t\t<?php endforeach; ?>
\t\t\t<?php if ( ! $rendered_widget && ! empty( $policy['enabled'] ) && 'v2_checkbox' === $policy['version'] && '' !== $site_key ) : ?>
\t\t\t\t<div class="ff-field ff-width-full">
\t\t\t\t\t<div class="g-recaptcha" data-sitekey="<?php echo esc_attr( $site_key ); ?>" data-theme="<?php echo esc_attr( $policy['theme'] ); ?>" data-size="<?php echo esc_attr( $policy['size'] ); ?>"></div>
\t\t\t\t</div>
\t\t\t<?php endif; ?>
\t\t\t</div>
\t\t\t<button type="submit" class="ff-submit-btn"><?php echo esc_html( $schema['settings']['submitButtonText'] ?? 'Submit' ); ?></button>
\t\t\t<div class="ff-status" role="status" aria-live="polite"></div>
\t\t</form>
\t\t<?php
\t\treturn (string) ob_get_clean();
\t}
}
`,
  });

  // 6. Submissions Handler (Validation, Honeypot, Google reCAPTCHA siteverify, DB Entry, wp_mail, Webhooks)
  files.push({
    path: `${slug}/includes/class-ff-submissions.php`,
    language: 'php',
    description: 'Verifies CSRF nonce, honeypot, and Google reCAPTCHA v2/v3 tokens server-side before logging entries and dispatching notifications/webhooks.',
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
\t\t$result  = self::process_submission( $form_id, $raw, $token );

\t\tif ( is_wp_error( $result ) ) {
\t\t\twp_send_json_error( array( 'message' => $result->get_error_message() ), 400 );
\t\t}

\t\twp_send_json_success( $result );
\t}

\tpublic static function process_submission( int $form_id, array $raw_values, string $recaptcha_token = '' ) {
\t\tglobal $wpdb;
\t\t$forms_table   = $wpdb->prefix . '${prefix}_forms';
\t\t$entries_table = $wpdb->prefix . '${prefix}_entries';

\t\t$row = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$forms_table} WHERE id = %d", $form_id ), ARRAY_A );
\t\tif ( ! $row ) {
\t\t\treturn new WP_Error( 'ff_not_found', __( 'Form not found.', '${slug}' ) );
\t\t}

\t\t$schema = json_decode( $row['schema_json'], true );
\t\t$policy = FF_Recaptcha::resolve_form_policy( $schema, $form_id );

\t\t$captcha_check = FF_Recaptcha::verify_token( $recaptcha_token, $policy );
\t\tif ( is_wp_error( $captcha_check ) ) {
\t\t\treturn $captcha_check;
\t\t}

\t\t$clean = array();
\t\tforeach ( $raw_values as $k => $v ) {
\t\t\t$key = sanitize_key( (string) $k );
\t\t\t$clean[ $key ] = is_array( $v ) ? array_map( 'sanitize_text_field', $v ) : sanitize_textarea_field( (string) $v );
\t\t}

\t\t$wpdb->insert(
\t\t\t$entries_table,
\t\t\tarray(
\t\t\t\t'form_id'       => $form_id,
\t\t\t\t'status'        => 'unread',
\t\t\t\t'captcha_score' => $captcha_check['score'],
\t\t\t\t'entry_json'    => wp_json_encode( $clean ),
\t\t\t\t'source_url'    => esc_url_raw( wp_get_referer() ?: home_url() ),
\t\t\t\t'user_agent'    => sanitize_text_field( substr( $_SERVER['HTTP_USER_AGENT'] ?? '', 0, 250 ) ),
\t\t\t),
\t\t\tarray( '%d', '%s', '%f', '%s', '%s', '%s' )
\t\t);

\t\t$entry_id = (int) $wpdb->insert_id;

\t\tforeach ( (array) ( $schema['notifications'] ?? array() ) as $notif ) {
\t\t\tif ( empty( $notif['active'] ) ) {
\t\t\t\tcontinue;
\t\t\t}
\t\t\t$to      = str_replace( '{admin_email}', get_option( 'admin_email' ), $notif['to'] ?? '' );
\t\t\t$subject = sanitize_text_field( $notif['subject'] ?? 'New Form Submission' );
\t\t\t$body    = wp_json_encode( $clean, JSON_PRETTY_PRINT );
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
\t\t\t\t\t\t'reply_to'   => $notif['replyTo'] ?? '',
\t\t\t\t\t)
\t\t\t\t);
\t\t\t}
\t\t}

\t\tforeach ( (array) ( $schema['webhooks'] ?? array() ) as $hook ) {
\t\t\tif ( empty( $hook['active'] ) || empty( $hook['url'] ) ) {
\t\t\t\tcontinue;
\t\t\t}
\t\t\twp_remote_post(
\t\t\t\tesc_url_raw( $hook['url'] ),
\t\t\t\tarray(
\t\t\t\t\t'timeout' => 10,
\t\t\t\t\t'headers' => array( 'Content-Type' => 'application/json' ),
\t\t\t\t\t'body'    => wp_json_encode( array( 'form_id' => $form_id, 'entry_id' => $entry_id, 'captcha_score' => $captcha_check['score'], 'values' => $clean ) ),
\t\t\t\t)
\t\t\t);
\t\t}

\t\t$confirmation = $schema['confirmations'][0]['message'] ?? __( 'Thank you for your submission.', '${slug}' );
\t\treturn array(
\t\t\t'entry_id'      => $entry_id,
\t\t\t'captcha_score' => $captcha_check['score'],
\t\t\t'message'       => wp_kses_post( $confirmation ),
\t\t);
\t}
}
`,
  });

  // 7. REST API Endpoints
  if (config.enableRestApi) {
    files.push({
      path: `${slug}/includes/class-ff-rest-api.php`,
      language: 'php',
      description: 'Registers WordPress REST API endpoints under /wp-json/formaforge/v1 with reCAPTCHA token support.',
      content: `<?php
if ( ! defined( 'ABSPATH' ) ) {
\texit;
}

class FF_Rest_Api {
\tpublic static function init(): void {
\t\tadd_action( 'rest_api_init', array( __CLASS__, 'register_routes' ) );
\t}

\tpublic static function register_routes(): void {
\t\tregister_rest_route(
\t\t\t'${slug}/v1',
\t\t\t'/forms',
\t\t\tarray(
\t\t\t\t'methods'             => 'GET',
\t\t\t\t'callback'            => array( __CLASS__, 'list_forms' ),
\t\t\t\t'permission_callback' => function () {
\t\t\t\t\treturn current_user_can( 'manage_options' );
\t\t\t\t},
\t\t\t)
\t\t);

\t\tregister_rest_route(
\t\t\t'${slug}/v1',
\t\t\t'/submit',
\t\t\tarray(
\t\t\t\t'methods'             => 'POST',
\t\t\t\t'callback'            => array( __CLASS__, 'submit_form' ),
\t\t\t\t'permission_callback' => '__return_true',
\t\t\t)
\t\t);
\t}

\tpublic static function list_forms(): WP_REST_Response {
\t\tglobal $wpdb;
\t\t$table = $wpdb->prefix . '${prefix}_forms';
\t\t$rows  = $wpdb->get_results( "SELECT id, title, source, status, updated_at FROM {$table} ORDER BY id DESC", ARRAY_A );
\t\treturn new WP_REST_Response( $rows, 200 );
\t}

\tpublic static function submit_form( WP_REST_Request $request ): WP_REST_Response {
\t\t$form_id = absint( $request->get_param( 'form_id' ) );
\t\t$fields  = (array) $request->get_param( 'fields' );
\t\t$token   = sanitize_text_field( (string) $request->get_param( 'recaptcha_token' ) );
\t\t$res     = FF_Submissions::process_submission( $form_id, $fields, $token );
\t\tif ( is_wp_error( $res ) ) {
\t\t\treturn new WP_REST_Response( array( 'error' => $res->get_error_message() ), 400 );
\t\t}
\t\treturn new WP_REST_Response( $res, 201 );
\t}
}
`,
    });
  }

  // 8. WP-Admin Menu, Google reCAPTCHA Settings & Mailgun/SMTP Delivery Subpages
  files.push({
    path: `${slug}/includes/class-ff-admin.php`,
    language: 'php',
    description: 'Adds FormaForge wp-admin dashboard, Google reCAPTCHA Settings screen, and Mailgun & SMTP Settings + Delivery Log screen.',
    content: `<?php
if ( ! defined( 'ABSPATH' ) ) {
\texit;
}

class FF_Admin {
\tpublic static function init(): void {
\t\tadd_action( 'admin_menu', array( __CLASS__, 'register_menu' ) );
\t}

\tpublic static function register_menu(): void {
\t\tadd_menu_page(
\t\t\t'${config.pluginName}',
\t\t\t'${config.pluginName}',
\t\t\t'manage_options',
\t\t\t'${slug}',
\t\t\tarray( __CLASS__, 'render_dashboard' ),
\t\t\t'dashicons-feedback',
\t\t\t26
\t\t);

\t\tadd_submenu_page(
\t\t\t'${slug}',
\t\t\t__( 'Google reCAPTCHA Settings', '${slug}' ),
\t\t\t__( 'reCAPTCHA', '${slug}' ),
\t\t\t'manage_options',
\t\t\t'${slug}-recaptcha',
\t\t\tarray( __CLASS__, 'render_recaptcha_settings' )
\t\t);

\t\tadd_submenu_page(
\t\t\t'${slug}',
\t\t\t__( 'Mailgun & SMTP Settings', '${slug}' ),
\t\t\t__( 'Mail & SMTP', '${slug}' ),
\t\t\t'manage_options',
\t\t\t'${slug}-mailer',
\t\t\tarray( __CLASS__, 'render_mailer_settings' )
\t\t);
\t}

\tpublic static function render_dashboard(): void {
\t\tif ( ! current_user_can( 'manage_options' ) ) {
\t\t\treturn;
\t\t}
\t\tglobal $wpdb;
\t\t$table = $wpdb->prefix . '${prefix}_forms';
\t\t$forms = $wpdb->get_results( "SELECT id, title, source, status, updated_at FROM {$table} ORDER BY id DESC", ARRAY_A );
\t\t?>
\t\t<div class="wrap">
\t\t\t<h1><?php echo esc_html( '${config.pluginName} v${config.pluginVersion}' ); ?></h1>
\t\t\t<p><?php esc_html_e( 'Embed any form using its shortcode or the FormaForge Gutenberg Block.', '${slug}' ); ?></p>
\t\t\t<table class="widefat striped">
\t\t\t\t<thead>
\t\t\t\t\t<tr>
\t\t\t\t\t\t<th>ID</th><th>Form Title</th><th>Source</th><th>Shortcode</th><th>Status</th>
\t\t\t\t\t</tr>
\t\t\t\t</thead>
\t\t\t\t<tbody>
\t\t\t\t<?php foreach ( $forms as $f ) : ?>
\t\t\t\t\t<tr>
\t\t\t\t\t\t<td><?php echo esc_html( $f['id'] ); ?></td>
\t\t\t\t\t\t<td><strong><?php echo esc_html( $f['title'] ); ?></strong></td>
\t\t\t\t\t\t<td><?php echo esc_html( $f['source'] ); ?></td>
\t\t\t\t\t\t<td><code>[${prefix} id="<?php echo esc_attr( $f['id'] ); ?>"]</code></td>
\t\t\t\t\t\t<td><?php echo esc_html( $f['status'] ); ?></td>
\t\t\t\t\t</tr>
\t\t\t\t<?php endforeach; ?>
\t\t\t\t</tbody>
\t\t\t</table>
\t\t</div>
\t\t<?php
\t}

\tpublic static function render_recaptcha_settings(): void {
\t\tif ( ! current_user_can( 'manage_options' ) ) {
\t\t\treturn;
\t\t}
\t\t$opts = FF_Recaptcha::get_global_settings();
\t\t$using_constants = defined( '${constPrefix}_RECAPTCHA_SITE_KEY' ) && defined( '${constPrefix}_RECAPTCHA_SECRET_KEY' );
\t\t?>
\t\t<div class="wrap">
\t\t\t<h1><?php esc_html_e( 'Google reCAPTCHA Global Settings', '${slug}' ); ?></h1>
\t\t\t<?php if ( $using_constants ) : ?>
\t\t\t\t<div class="notice notice-info"><p><?php esc_html_e( 'Credentials are managed via wp-config.php constants.', '${slug}' ); ?></p></div>
\t\t\t<?php endif; ?>
\t\t\t<form method="post" action="options.php">
\t\t\t\t<?php settings_fields( '${prefix}_recaptcha_group' ); ?>
\t\t\t\t<table class="form-table" role="presentation">
\t\t\t\t\t<tr>
\t\t\t\t\t\t<th scope="row"><?php esc_html_e( 'Enable Global reCAPTCHA', '${slug}' ); ?></th>
\t\t\t\t\t\t<td><input type="checkbox" name="${prefix}_recaptcha_settings[enabled]" value="1" <?php checked( ! empty( $opts['enabled'] ) ); ?> /></td>
\t\t\t\t\t</tr>
\t\t\t\t\t<tr>
\t\t\t\t\t\t<th scope="row"><?php esc_html_e( 'Default Mode', '${slug}' ); ?></th>
\t\t\t\t\t\t<td>
\t\t\t\t\t\t\t<select name="${prefix}_recaptcha_settings[version]">
\t\t\t\t\t\t\t\t<option value="v3" <?php selected( $opts['version'], 'v3' ); ?>>reCAPTCHA v3 (Score-based)</option>
\t\t\t\t\t\t\t\t<option value="v2_checkbox" <?php selected( $opts['version'], 'v2_checkbox' ); ?>>reCAPTCHA v2 Checkbox</option>
\t\t\t\t\t\t\t\t<option value="v2_invisible" <?php selected( $opts['version'], 'v2_invisible' ); ?>>reCAPTCHA v2 Invisible</option>
\t\t\t\t\t\t\t</select>
\t\t\t\t\t\t</td>
\t\t\t\t\t</tr>
\t\t\t\t\t<tr>
\t\t\t\t\t\t<th scope="row"><?php esc_html_e( 'Site Key', '${slug}' ); ?></th>
\t\t\t\t\t\t<td><input type="text" class="regular-text" name="${prefix}_recaptcha_settings[site_key]" value="<?php echo esc_attr( $opts['site_key'] ); ?>" <?php disabled( $using_constants ); ?> /></td>
\t\t\t\t\t</tr>
\t\t\t\t\t<tr>
\t\t\t\t\t\t<th scope="row"><?php esc_html_e( 'Secret Key', '${slug}' ); ?></th>
\t\t\t\t\t\t<td><input type="password" class="regular-text" name="${prefix}_recaptcha_settings[secret_key]" value="<?php echo esc_attr( $opts['secret_key'] ); ?>" <?php disabled( $using_constants ); ?> /></td>
\t\t\t\t\t</tr>
\t\t\t\t\t<tr>
\t\t\t\t\t\t<th scope="row"><?php esc_html_e( 'v3 Score Threshold (0.1 - 0.9)', '${slug}' ); ?></th>
\t\t\t\t\t\t<td><input type="number" step="0.1" min="0.1" max="0.9" name="${prefix}_recaptcha_settings[score_threshold]" value="<?php echo esc_attr( (string) $opts['score_threshold'] ); ?>" /></td>
\t\t\t\t\t</tr>
\t\t\t\t</table>
\t\t\t\t<?php submit_button(); ?>
\t\t\t</form>
\t\t</div>
\t\t<?php
\t}

\tpublic static function render_mailer_settings(): void {
\t\tif ( ! current_user_can( 'manage_options' ) ) {
\t\t\treturn;
\t\t}

\t\t$test_notice = '';
\t\tif ( isset( $_POST['${prefix}_send_test_email'] ) && check_admin_referer( '${prefix}_test_email_action' ) ) {
\t\t\t$test_to = sanitize_email( wp_unslash( $_POST['test_recipient'] ?? get_option( 'admin_email' ) ) );
\t\t\t$sent    = FF_Mailer::send( $test_to, 'FormaForge Test Email', 'Your FormaForge Mailgun / SMTP configuration is active and delivering notifications.' );
\t\t\t$test_notice = $sent['ok']
\t\t\t\t? sprintf( 'Test email sent to %s via %s (%s).', $test_to, $sent['provider'], $sent['status'] )
\t\t\t\t: sprintf( 'Test email failed: %s', $sent['error'] );
\t\t}

\t\t$opts = FF_Mailer::get_settings();
\t\t$mg_const   = defined( '${constPrefix}_MAILGUN_API_KEY' );
\t\t$smtp_const = defined( '${constPrefix}_SMTP_PASSWORD' );
\t\tglobal $wpdb;
\t\t$log_table = $wpdb->prefix . '${prefix}_mail_logs';
\t\t$logs      = $wpdb->get_results( "SELECT id, provider, recipient, subject, status, used_fallback, error_message, sent_at FROM {$log_table} ORDER BY id DESC LIMIT 25", ARRAY_A );
\t\t?>
\t\t<div class="wrap">
\t\t\t<h1><?php esc_html_e( 'Global Mailgun & SMTP Delivery', '${slug}' ); ?></h1>
\t\t\t<?php if ( '' !== $test_notice ) : ?>
\t\t\t\t<div class="notice notice-info"><p><?php echo esc_html( $test_notice ); ?></p></div>
\t\t\t<?php endif; ?>
\t\t\t<form method="post" action="options.php">
\t\t\t\t<?php settings_fields( '${prefix}_mailer_group' ); ?>
\t\t\t\t<table class="form-table" role="presentation">
\t\t\t\t\t<tr>
\t\t\t\t\t\t<th scope="row"><?php esc_html_e( 'Active Mail Provider', '${slug}' ); ?></th>
\t\t\t\t\t\t<td>
\t\t\t\t\t\t\t<select name="${prefix}_mailer_settings[provider]">
\t\t\t\t\t\t\t\t<option value="mailgun" <?php selected( $opts['provider'], 'mailgun' ); ?>>Mailgun REST API v3</option>
\t\t\t\t\t\t\t\t<option value="smtp" <?php selected( $opts['provider'], 'smtp' ); ?>>Custom SMTP (PHPMailer)</option>
\t\t\t\t\t\t\t\t<option value="wp_mail" <?php selected( $opts['provider'], 'wp_mail' ); ?>>WordPress Default wp_mail()</option>
\t\t\t\t\t\t\t</select>
\t\t\t\t\t\t</td>
\t\t\t\t\t</tr>
\t\t\t\t\t<tr>
\t\t\t\t\t\t<th scope="row"><?php esc_html_e( 'From Name / From Email', '${slug}' ); ?></th>
\t\t\t\t\t\t<td>
\t\t\t\t\t\t\t<input type="text" class="regular-text" name="${prefix}_mailer_settings[from_name]" value="<?php echo esc_attr( $opts['from_name'] ); ?>" placeholder="From Name" />
\t\t\t\t\t\t\t<input type="email" class="regular-text" name="${prefix}_mailer_settings[from_email]" value="<?php echo esc_attr( $opts['from_email'] ); ?>" placeholder="notifications@example.com" />
\t\t\t\t\t\t</td>
\t\t\t\t\t</tr>
\t\t\t\t\t<tr>
\t\t\t\t\t\t<th scope="row"><?php esc_html_e( 'Mailgun Region & Domain', '${slug}' ); ?></th>
\t\t\t\t\t\t<td>
\t\t\t\t\t\t\t<select name="${prefix}_mailer_settings[mailgun_region]">
\t\t\t\t\t\t\t\t<option value="us" <?php selected( $opts['mailgun_region'], 'us' ); ?>>US (api.mailgun.net)</option>
\t\t\t\t\t\t\t\t<option value="eu" <?php selected( $opts['mailgun_region'], 'eu' ); ?>>EU (api.eu.mailgun.net)</option>
\t\t\t\t\t\t\t</select>
\t\t\t\t\t\t\t<input type="text" class="regular-text" name="${prefix}_mailer_settings[mailgun_domain]" value="<?php echo esc_attr( $opts['mailgun_domain'] ); ?>" placeholder="mg.example.com" />
\t\t\t\t\t\t</td>
\t\t\t\t\t</tr>
\t\t\t\t\t<tr>
\t\t\t\t\t\t<th scope="row"><?php esc_html_e( 'Mailgun Private API Key', '${slug}' ); ?></th>
\t\t\t\t\t\t<td><input type="password" class="regular-text" name="${prefix}_mailer_settings[mailgun_api_key]" value="<?php echo esc_attr( $opts['mailgun_api_key'] ); ?>" <?php disabled( $mg_const ); ?> /></td>
\t\t\t\t\t</tr>
\t\t\t\t\t<tr>
\t\t\t\t\t\t<th scope="row"><?php esc_html_e( 'SMTP Host, Port & Encryption', '${slug}' ); ?></th>
\t\t\t\t\t\t<td>
\t\t\t\t\t\t\t<input type="text" class="regular-text" name="${prefix}_mailer_settings[smtp_host]" value="<?php echo esc_attr( $opts['smtp_host'] ); ?>" placeholder="smtp.example.com" />
\t\t\t\t\t\t\t<input type="number" class="small-text" name="${prefix}_mailer_settings[smtp_port]" value="<?php echo esc_attr( (string) $opts['smtp_port'] ); ?>" />
\t\t\t\t\t\t\t<select name="${prefix}_mailer_settings[smtp_encryption]">
\t\t\t\t\t\t\t\t<option value="tls" <?php selected( $opts['smtp_encryption'], 'tls' ); ?>>STARTTLS (587)</option>
\t\t\t\t\t\t\t\t<option value="ssl" <?php selected( $opts['smtp_encryption'], 'ssl' ); ?>>SSL/TLS (465)</option>
\t\t\t\t\t\t\t\t<option value="none" <?php selected( $opts['smtp_encryption'], 'none' ); ?>>None (25)</option>
\t\t\t\t\t\t\t</select>
\t\t\t\t\t\t</td>
\t\t\t\t\t</tr>
\t\t\t\t\t<tr>
\t\t\t\t\t\t<th scope="row"><?php esc_html_e( 'SMTP Username & Password', '${slug}' ); ?></th>
\t\t\t\t\t\t<td>
\t\t\t\t\t\t\t<input type="text" class="regular-text" name="${prefix}_mailer_settings[smtp_username]" value="<?php echo esc_attr( $opts['smtp_username'] ); ?>" />
\t\t\t\t\t\t\t<input type="password" class="regular-text" name="${prefix}_mailer_settings[smtp_password]" value="<?php echo esc_attr( $opts['smtp_password'] ); ?>" <?php disabled( $smtp_const ); ?> />
\t\t\t\t\t\t</td>
\t\t\t\t\t</tr>
\t\t\t\t\t<tr>
\t\t\t\t\t\t<th scope="row"><?php esc_html_e( 'Reliability & Logging', '${slug}' ); ?></th>
\t\t\t\t\t\t<td>
\t\t\t\t\t\t\t<label><input type="checkbox" name="${prefix}_mailer_settings[fallback_to_wp_mail]" value="1" <?php checked( ! empty( $opts['fallback_to_wp_mail'] ) ); ?> /> <?php esc_html_e( 'Automatic fallback to wp_mail() on error', '${slug}' ); ?></label><br/>
\t\t\t\t\t\t\t<label><input type="checkbox" name="${prefix}_mailer_settings[log_emails]" value="1" <?php checked( ! empty( $opts['log_emails'] ) ); ?> /> <?php esc_html_e( 'Log all outgoing form notifications', '${slug}' ); ?></label>
\t\t\t\t\t\t</td>
\t\t\t\t\t</tr>
\t\t\t\t</table>
\t\t\t\t<?php submit_button(); ?>
\t\t\t</form>

\t\t\t<hr />
\t\t\t<h2><?php esc_html_e( 'Send Test Email', '${slug}' ); ?></h2>
\t\t\t<form method="post">
\t\t\t\t<?php wp_nonce_field( '${prefix}_test_email_action' ); ?>
\t\t\t\t<input type="email" name="test_recipient" class="regular-text" value="<?php echo esc_attr( get_option( 'admin_email' ) ); ?>" required />
\t\t\t\t<button type="submit" name="${prefix}_send_test_email" class="button button-secondary"><?php esc_html_e( 'Send Test Email', '${slug}' ); ?></button>
\t\t\t</form>

\t\t\t<hr />
\t\t\t<h2><?php esc_html_e( 'Recent Email Delivery Log', '${slug}' ); ?></h2>
\t\t\t<table class="widefat striped">
\t\t\t\t<thead><tr><th>Sent At</th><th>Provider</th><th>Recipient</th><th>Subject</th><th>Status</th><th>Details</th></tr></thead>
\t\t\t\t<tbody>
\t\t\t\t<?php foreach ( (array) $logs as $log ) : ?>
\t\t\t\t\t<tr>
\t\t\t\t\t\t<td><?php echo esc_html( $log['sent_at'] ); ?></td>
\t\t\t\t\t\t<td><?php echo esc_html( $log['provider'] ); ?></td>
\t\t\t\t\t\t<td><?php echo esc_html( $log['recipient'] ); ?></td>
\t\t\t\t\t\t<td><?php echo esc_html( $log['subject'] ); ?></td>
\t\t\t\t\t\t<td><?php echo esc_html( $log['status'] ); ?></td>
\t\t\t\t\t\t<td><?php echo esc_html( $log['error_message'] ?: 'OK' ); ?></td>
\t\t\t\t\t</tr>
\t\t\t\t<?php endforeach; ?>
\t\t\t\t</tbody>
\t\t\t</table>
\t\t</div>
\t\t<?php
\t}
}
`,
  });

  // 9. Gutenberg Block Metadata
  if (config.enableGutenbergBlock) {
    files.push({
      path: `${slug}/blocks/form-block/block.json`,
      language: 'json',
      description: 'WordPress 6.8 Block API v3 metadata for embedding FormaForge forms in the Block Editor.',
      content: JSON.stringify(
        {
          $schema: 'https://schemas.wp.org/trunk/block.json',
          apiVersion: 3,
          name: `${slug}/form`,
          version: config.pluginVersion,
          title: `${config.pluginName} Form`,
          category: 'widgets',
          icon: 'feedback',
          description: 'Embed a FormaForge form with conditional logic, live calculations, and Google reCAPTCHA protection.',
          attributes: {
            formId: { type: 'number', default: 1 },
            showTitle: { type: 'boolean', default: true },
          },
          supports: { html: false },
          textdomain: slug,
        },
        null,
        2
      ),
    });
  }

  // 10. Frontend JS (AJAX Submission + Google reCAPTCHA v2 & v3 token execution)
  files.push({
    path: `${slug}/assets/js/formaforge-frontend.js`,
    language: 'js',
    description: 'Zero-dependency vanilla JS runtime handling AJAX submissions and Google reCAPTCHA v2/v3 token injection.',
    content: `(function () {
  'use strict';

  function postForm(form, statusEl, submitBtn) {
    var data = new FormData(form);
    data.append('action', '${prefix}_submit');

    fetch(window.FormaForgeRuntime.ajaxUrl, {
      method: 'POST',
      credentials: 'same-origin',
      body: data,
    })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (statusEl) {
          statusEl.textContent = res.data && res.data.message ? res.data.message : 'Submitted.';
          statusEl.className = 'ff-status ' + (res.success ? 'ff-success' : 'ff-error');
        }
        if (res.success) {
          form.reset();
          if (window.grecaptcha && typeof window.grecaptcha.reset === 'function') {
            try { window.grecaptcha.reset(); } catch (e) {}
          }
        }
      })
      .catch(function () {
        if (statusEl) {
          statusEl.textContent = 'Network error. Please try again.';
          statusEl.className = 'ff-status ff-error';
        }
      })
      .finally(function () {
        if (submitBtn) submitBtn.disabled = false;
      });
  }

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('form.ff-form').forEach(function (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        var statusEl = form.querySelector('.ff-status');
        var submitBtn = form.querySelector('.ff-submit-btn');
        var rcVersion = form.getAttribute('data-recaptcha-version') || 'none';
        var rcAction = form.getAttribute('data-recaptcha-action') || 'submit';
        if (submitBtn) submitBtn.disabled = true;

        if (rcVersion === 'v3' && window.grecaptcha && window.FormaForgeRuntime.recaptchaKey) {
          window.grecaptcha.ready(function () {
            window.grecaptcha
              .execute(window.FormaForgeRuntime.recaptchaKey, { action: rcAction })
              .then(function (token) {
                var hidden = form.querySelector('.ff-recaptcha-token');
                if (hidden) hidden.value = token;
                postForm(form, statusEl, submitBtn);
              });
          });
          return;
        }

        postForm(form, statusEl, submitBtn);
      });
    });
  });
})();
`,
  });

  // 11. Frontend CSS
  files.push({
    path: `${slug}/assets/css/formaforge-frontend.css`,
    language: 'css',
    description: 'WCAG AA compliant responsive CSS grid styling for rendered WordPress forms.',
    content: `.ff-form { max-width: 720px; margin: 1.5rem 0; font-family: inherit; }
.ff-fields-grid { display: grid; grid-template-columns: repeat(12, 1fr); gap: 1rem; }
.ff-field { grid-column: span 12; display: flex; flex-direction: column; gap: 0.375rem; }
.ff-width-half { grid-column: span 6; }
.ff-width-third { grid-column: span 4; }
.ff-field input, .ff-field select, .ff-field textarea { padding: 0.625rem 0.75rem; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 0.9375rem; }
.ff-submit-btn { margin-top: 1.25rem; padding: 0.75rem 1.5rem; background: #2563eb; color: #fff; border: 0; border-radius: 6px; font-weight: 600; cursor: pointer; }
.ff-hp { position: absolute; left: -9999px; opacity: 0; height: 0; overflow: hidden; }
.ff-status { margin-top: 0.75rem; font-size: 0.875rem; }
.ff-success { color: #15803d; }
.ff-error { color: #b91c1c; }
@media (max-width: 640px) { .ff-width-half, .ff-width-third { grid-column: span 12; } }
`,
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
          globalRecaptcha: config.recaptcha,
          globalMailer: config.mailer,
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
    description: 'Standard WordPress.org plugin readme with installation steps, reCAPTCHA & Mailgun/SMTP setup, compatibility, and changelog.',
    content: `=== ${config.pluginName} ===
Contributors: ${config.authorName.toLowerCase().replace(/\s+/g, '')}
Tags: forms, google recaptcha, mailgun, smtp, gravity forms importer, wpforms importer, forminator importer, conditional logic
Requires at least: 6.4
Tested up to: ${config.testedUpTo}
Requires PHP: ${config.requiresPhp}
Stable tag: ${config.pluginVersion}
License: GPLv2 or later

Complete WordPress form builder with multi-page forms, conditional logic, calculations, Google reCAPTCHA v2/v3, global Mailgun & SMTP delivery, webhooks, and seamless migration from Gravity Forms, WPForms, and Forminator.

== Installation ==

1. Upload \`${slug}-${config.pluginVersion}.zip\` via WordPress Admin -> Plugins -> Add New -> Upload Plugin.
2. Activate the plugin. All bundled forms and custom database tables (forms, entries, mail logs) are automatically provisioned.
3. Configure Google reCAPTCHA keys in **FormaForge -> reCAPTCHA** or via \`${constPrefix}_RECAPTCHA_SITE_KEY\` / \`${constPrefix}_RECAPTCHA_SECRET_KEY\` in \`wp-config.php\`.
4. Configure Mailgun (US/EU REST API v3) or Custom SMTP (TLS/SSL) in **FormaForge -> Mail & SMTP** or via \`${constPrefix}_MAILGUN_API_KEY\` / \`${constPrefix}_SMTP_PASSWORD\` in \`wp-config.php\`.
5. Embed any form with the shortcode \`[${prefix} id="1"]\` or the FormaForge Form Gutenberg block.

== Changelog ==

= ${config.pluginVersion} =
* Added global Mailgun REST API v3 (US & EU regions) and Custom SMTP (STARTTLS/SSL PHPMailer) transactional email delivery (FF_Mailer).
* Added automatic wp_mail() fallback on primary transport failure and persistent SQL delivery logging (wp_${prefix}_mail_logs) with wp-admin test email tool.
* Added complete Google reCAPTCHA v2 Checkbox, v2 Invisible, and v3 Score-based verification with global defaults, per-form overrides, and automatic CAPTCHA migration.
* Tested compatibility with WordPress ${config.testedUpTo} and PHP ${config.requiresPhp}+.

= 1.4.0 =
* Initial release with multi-page builder, conditional logic, calculations, and Gravity Forms / WPForms / Forminator JSON importers.
`,
  });

  return files;
}

export async function buildPluginZipBlob(
  config: PluginBundleConfig,
  forms: WordPressForm[]
): Promise<Blob> {
  const zip = new JSZip();
  const files = generateWordPressPluginFiles(config, forms);
  for (const file of files) {
    zip.file(file.path, file.content);
  }
  return zip.generateAsync({ type: 'blob' });
}
