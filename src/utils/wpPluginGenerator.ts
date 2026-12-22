import JSZip from 'jszip';
import type {
  GeneratedPluginFile,
  PluginBundleConfig,
  WordPressForm,
} from '../types/forms';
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
require_once ${constPrefix}_PLUGIN_DIR . 'includes/class-ff-rest-api.php';
require_once ${constPrefix}_PLUGIN_DIR . 'includes/class-ff-admin.php';

register_activation_hook( __FILE__, array( 'FF_Activator', 'activate' ) );

add_action( 'plugins_loaded', function () {
\tFF_Recaptcha::init();
\tFF_Mailer::init();
\tFF_Renderer::init();
\tFF_Submissions::init();
\tFF_Admin::init();
\tFF_Rest_Api::init();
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
\t\t$existing         = (array) get_option( '${prefix}_recaptcha_settings', array() );
\t\t$allowed_versions = array( 'v2_checkbox', 'v2_invisible', 'v3' );
\t\t$version = in_array( $input['version'] ?? '', $allowed_versions, true ) ? $input['version'] : 'v3';
\t\t$threshold = isset( $input['score_threshold'] ) ? (float) $input['score_threshold'] : 0.5;
\t\t$threshold = max( 0.1, min( 0.9, $threshold ) );
\t\t$new_secret = isset( $input['secret_key'] ) ? sanitize_text_field( (string) $input['secret_key'] ) : '';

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
\t\t\t\t\t$entry['repeaterAddLabel'] = sanitize_text_field( $f['addIconUrl'] ? 'Add Row' : ( $f['addButtonText'] ?? 'Add Row' ) );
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
\tpublic static function init(): void {
\t\tadd_shortcode( '${prefix}', array( __CLASS__, 'render_shortcode' ) );
\t\tadd_action( 'init', array( __CLASS__, 'register_assets' ) );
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
\t\t$atts    = shortcode_atts( array( 'id' => 0, 'title' => 'true', 'description' => 'true', 'ajax' => 'true' ), $atts, '${prefix}' );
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
\t\t$schema   = is_array( $schema ) ? $schema : array();
\t\t$settings = $schema['settings'] ?? array();

\t\tif ( ! empty( $settings['requireLogin'] ) && ! is_user_logged_in() ) {
\t\t\treturn '<p class="ff-error">' . esc_html__( 'You must be signed in to submit this form.', '${slug}' ) . '</p>';
\t\t}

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
\t\t<form class="ff-form" data-form-id="<?php echo esc_attr( (string) $form_id ); ?>" data-ajax="<?php echo esc_attr( $atts['ajax'] ); ?>" data-ff-schema="<?php echo esc_attr( (string) $client_schema ); ?>" data-recaptcha-version="<?php echo esc_attr( ! empty( $policy['enabled'] ) ? $policy['version'] : 'none' ); ?>" data-recaptcha-action="<?php echo esc_attr( $policy['action'] ); ?>" method="post" novalidate>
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
\t\t\t\t\t\t<label class="ff-choice-item"><input id="ff_<?php echo $fid; ?>" type="checkbox" name="fields[<?php echo $fid; ?>]" value="true" <?php echo $req; ?> /><span><?php echo esc_html( $field['consentText'] ?? $label ); ?></span></label>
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
\t\t\t\t\t\t\t\t\t?>
\t\t\t\t\t\t\t\t\t\t<div class="ff-repeater-sub">
\t\t\t\t\t\t\t\t\t\t\t<label for="ff_<?php echo $fid; ?>_<?php echo $row_i; ?>_<?php echo $sid; ?>"><?php echo $slbl; ?><?php echo ! empty( $sf['required'] ) ? ' *' : ''; ?></label>
\t\t\t\t\t\t\t\t\t\t\t<?php if ( 'select' === $stype ) : ?>
\t\t\t\t\t\t\t\t\t\t\t\t<select id="ff_<?php echo $fid; ?>_<?php echo $row_i; ?>_<?php echo $sid; ?>" name="fields[<?php echo $fid; ?>][<?php echo $row_i; ?>][<?php echo $sid; ?>]" data-sub-id="<?php echo $sid; ?>" <?php echo $sreq; ?>>
\t\t\t\t\t\t\t\t\t\t\t\t\t<option value=""><?php esc_html_e( 'Select...', '${slug}' ); ?></option>
\t\t\t\t\t\t\t\t\t\t\t\t\t<?php foreach ( (array) ( $sf['choices'] ?? array() ) as $opt ) : ?>
\t\t\t\t\t\t\t\t\t\t\t\t\t\t<option value="<?php echo esc_attr( (string) $opt ); ?>"><?php echo esc_html( (string) $opt ); ?></option>
\t\t\t\t\t\t\t\t\t\t\t\t\t<?php endforeach; ?>
\t\t\t\t\t\t\t\t\t\t\t\t</select>
\t\t\t\t\t\t\t\t\t\t\t<?php else :
\t\t\t\t\t\t\t\t\t\t\t\t$sub_html = 'email' === $stype ? 'email' : ( 'phone' === $stype ? 'tel' : ( 'number' === $stype ? 'number' : ( 'date' === $stype ? 'date' : 'text' ) ) );
\t\t\t\t\t\t\t\t\t\t\t?>
\t\t\t\t\t\t\t\t\t\t\t\t<input id="ff_<?php echo $fid; ?>_<?php echo $row_i; ?>_<?php echo $sid; ?>" type="<?php echo esc_attr( $sub_html ); ?>" name="fields[<?php echo $fid; ?>][<?php echo $row_i; ?>][<?php echo $sid; ?>]" data-sub-id="<?php echo $sid; ?>" placeholder="<?php echo $sph; ?>" <?php echo $sreq; ?> />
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
\t\t\t\t\t\t\t\t\t?>
\t\t\t\t\t\t\t\t\t\t<div class="ff-repeater-sub">
\t\t\t\t\t\t\t\t\t\t\t<label for="ff_<?php echo $fid; ?>___INDEX___<?php echo $sid; ?>"><?php echo $slbl; ?><?php echo ! empty( $sf['required'] ) ? ' *' : ''; ?></label>
\t\t\t\t\t\t\t\t\t\t\t<?php if ( 'select' === $stype ) : ?>
\t\t\t\t\t\t\t\t\t\t\t\t<select id="ff_<?php echo $fid; ?>___INDEX___<?php echo $sid; ?>" name="fields[<?php echo $fid; ?>][__INDEX__][<?php echo $sid; ?>]" data-sub-id="<?php echo $sid; ?>" <?php echo $sreq; ?>>
\t\t\t\t\t\t\t\t\t\t\t\t\t<option value=""><?php esc_html_e( 'Select...', '${slug}' ); ?></option>
\t\t\t\t\t\t\t\t\t\t\t\t\t<?php foreach ( (array) ( $sf['choices'] ?? array() ) as $opt ) : ?>
\t\t\t\t\t\t\t\t\t\t\t\t\t\t<option value="<?php echo esc_attr( (string) $opt ); ?>"><?php echo esc_html( (string) $opt ); ?></option>
\t\t\t\t\t\t\t\t\t\t\t\t\t<?php endforeach; ?>
\t\t\t\t\t\t\t\t\t\t\t\t</select>
\t\t\t\t\t\t\t\t\t\t\t<?php else :
\t\t\t\t\t\t\t\t\t\t\t\t$sub_html = 'email' === $stype ? 'email' : ( 'phone' === $stype ? 'tel' : ( 'number' === $stype ? 'number' : ( 'date' === $stype ? 'date' : 'text' ) ) );
\t\t\t\t\t\t\t\t\t\t\t?>
\t\t\t\t\t\t\t\t\t\t\t\t<input id="ff_<?php echo $fid; ?>___INDEX___<?php echo $sid; ?>" type="<?php echo esc_attr( $sub_html ); ?>" name="fields[<?php echo $fid; ?>][__INDEX__][<?php echo $sid; ?>]" data-sub-id="<?php echo $sid; ?>" placeholder="<?php echo $sph; ?>" <?php echo $sreq; ?> />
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
\t\t\t\t\t<?php else : ?>
\t\t\t\t\t\t<label for="ff_<?php echo $fid; ?>"><?php echo $label; ?><?php echo ! empty( $field['required'] ) ? ' <span aria-hidden="true">*</span>' : ''; ?></label>
\t\t\t\t\t\t<?php if ( 'textarea' === $type || 'address' === $type ) : ?>
\t\t\t\t\t\t\t<textarea id="ff_<?php echo $fid; ?>" name="fields[<?php echo $fid; ?>]" placeholder="<?php echo $ph; ?>" <?php echo $req; ?>><?php echo esc_textarea( $field['defaultValue'] ?? '' ); ?></textarea>
\t\t\t\t\t\t<?php elseif ( 'select' === $type || 'multiselect' === $type ) : ?>
\t\t\t\t\t\t\t<select id="ff_<?php echo $fid; ?>" name="fields[<?php echo $fid; ?>]<?php echo 'multiselect' === $type ? '[]' : ''; ?>" <?php echo 'multiselect' === $type ? 'multiple' : ''; ?> <?php echo $req; ?>>
\t\t\t\t\t\t\t\t<?php if ( 'select' === $type ) : ?><option value=""><?php esc_html_e( 'Select an option', '${slug}' ); ?></option><?php endif; ?>
\t\t\t\t\t\t\t\t<?php foreach ( (array) ( $field['choices'] ?? array() ) as $choice ) : ?>
\t\t\t\t\t\t\t\t\t<option value="<?php echo esc_attr( $choice['value'] ?? '' ); ?>"><?php echo esc_html( $choice['label'] ?? '' ); ?></option>
\t\t\t\t\t\t\t\t<?php endforeach; ?>
\t\t\t\t\t\t\t</select>
\t\t\t\t\t\t<?php else :
\t\t\t\t\t\t\t$html_type = 'text';
\t\t\t\t\t\t\tif ( 'email' === $type ) { $html_type = 'email'; }
\t\t\t\t\t\t\telseif ( 'phone' === $type ) { $html_type = 'tel'; }
\t\t\t\t\t\t\telseif ( 'website' === $type ) { $html_type = 'url'; }
\t\t\t\t\t\t\telseif ( 'date' === $type ) { $html_type = 'date'; }
\t\t\t\t\t\t\telseif ( 'time' === $type ) { $html_type = 'time'; }
\t\t\t\t\t\t\telseif ( 'file' === $type ) { $html_type = 'file'; }
\t\t\t\t\t\t\telseif ( 'number' === $type || 'quantity' === $type ) { $html_type = 'number'; }
\t\t\t\t\t\t?>
\t\t\t\t\t\t\t<input id="ff_<?php echo $fid; ?>" type="<?php echo esc_attr( $html_type ); ?>" name="fields[<?php echo $fid; ?>]" value="<?php echo 'file' === $html_type ? '' : $def; ?>" placeholder="<?php echo $ph; ?>" <?php echo $req; ?> />
\t\t\t\t\t\t<?php endif; ?>
\t\t\t\t\t<?php endif; ?>
\t\t\t\t\t<?php if ( ! empty( $field['description'] ) ) : ?><p class="ff-field-desc"><?php echo esc_html( $field['description'] ); ?></p><?php endif; ?>
\t\t\t\t</div>
\t\t\t<?php endforeach; ?>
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
\t\t$result  = self::process_submission( $form_id, $raw, $token );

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

\tpublic static function process_submission( int $form_id, array $raw_values, string $recaptcha_token = '' ) {
\t\tglobal $wpdb;
\t\t$forms_table   = $wpdb->prefix . '${prefix}_forms';
\t\t$entries_table = $wpdb->prefix . '${prefix}_entries';

\t\t$row = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$forms_table} WHERE id = %d", $form_id ), ARRAY_A );
\t\tif ( ! $row ) {
\t\t\treturn new WP_Error( 'ff_not_found', __( 'Form not found.', '${slug}' ) );
\t\t}

\t\t$schema   = json_decode( $row['schema_json'], true );
\t\t$schema   = is_array( $schema ) ? $schema : array();
\t\t$settings = $schema['settings'] ?? array();

\t\tif ( ! empty( $settings['limitEntries'] ) && ! empty( $settings['maxEntries'] ) ) {
\t\t\t$existing_count = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$entries_table} WHERE form_id = %d", $form_id ) );
\t\t\tif ( $existing_count >= absint( $settings['maxEntries'] ) ) {
\t\t\t\treturn new WP_Error( 'ff_entry_limit', __( 'This form has reached its maximum number of entries.', '${slug}' ) );
\t\t\t}
\t\t}

\t\t$policy        = FF_Recaptcha::resolve_form_policy( $schema, $form_id );
\t\t$captcha_check = FF_Recaptcha::verify_token( $recaptcha_token, $policy );
\t\tif ( is_wp_error( $captcha_check ) ) {
\t\t\treturn $captcha_check;
\t\t}

\t\t$clean = array();
\t\tforeach ( $raw_values as $k => $v ) {
\t\t\t$key = sanitize_key( (string) $k );
\t\t\t$clean[ $key ] = self::sanitize_field_value( $v );
\t\t}

\t\t$calculated_total = null;
\t\tforeach ( (array) ( $schema['fields'] ?? array() ) as $fld ) {
\t\t\tif ( ( $fld['type'] ?? '' ) === 'calculation' && isset( $clean[ sanitize_key( $fld['id'] ?? '' ) ] ) ) {
\t\t\t\t$calculated_total = (float) $clean[ sanitize_key( $fld['id'] ) ];
\t\t\t}
\t\t}

\t\t$wpdb->insert(
\t\t\t$entries_table,
\t\t\tarray(
\t\t\t\t'form_id'          => $form_id,
\t\t\t\t'status'           => 'unread',
\t\t\t\t'is_starred'       => 0,
\t\t\t\t'calculated_total' => $calculated_total,
\t\t\t\t'captcha_score'    => $captcha_check['score'],
\t\t\t\t'entry_json'       => wp_json_encode( $clean ),
\t\t\t\t'source_url'       => esc_url_raw( wp_get_referer() ?: home_url() ),
\t\t\t\t'user_agent'       => sanitize_text_field( substr( $_SERVER['HTTP_USER_AGENT'] ?? '', 0, 250 ) ),
\t\t\t),
\t\t\tarray( '%d', '%s', '%d', '%f', '%f', '%s', '%s', '%s' )
\t\t);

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

\tpublic static function register_routes(): void {
\t\t$ns = '${slug}/v1';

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
\t\treturn new WP_REST_Response( array( 'id' => $id, 'title' => $title, 'status' => $status ), 200 );
\t}

\tpublic static function delete_form( WP_REST_Request $request ): WP_REST_Response {
\t\tglobal $wpdb;
\t\t$table = $wpdb->prefix . '${prefix}_forms';
\t\t$wpdb->delete( $table, array( 'id' => absint( $request['id'] ) ), array( '%d' ) );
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
\t\treturn self::get_mailer_settings();
\t}

\tpublic static function send_test_email( WP_REST_Request $request ): WP_REST_Response {
\t\t$to  = sanitize_email( (string) $request->get_param( 'to' ) ?: get_option( 'admin_email' ) );
\t\t$res = FF_Mailer::send( $to, '${config.pluginName} Test Email', 'Your Mailgun / SMTP configuration is active and delivering notifications.' );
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

  // 8. Complete 6-Screen Native WP-Admin Suite (Forms, Form Builder, Entries, Import/Export, reCAPTCHA, Mail & SMTP)
  files.push({
    path: `${slug}/includes/class-ff-admin.php`,
    language: 'php',
    description: 'Registers all 6 native wp-admin menus (Forms, Form Builder, Entries, Import/Export, reCAPTCHA, Mail & SMTP) and mounts the zero-build interactive admin application.',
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
\t);

\tpublic static function init(): void {
\t\tadd_action( 'admin_menu', array( __CLASS__, 'register_menu' ) );
\t\tadd_action( 'admin_enqueue_scripts', array( __CLASS__, 'enqueue_admin_assets' ) );
\t}

\tpublic static function register_menu(): void {
\t\tadd_menu_page( '${config.pluginName}', '${config.pluginName}', 'manage_options', '${slug}', array( __CLASS__, 'render_app' ), 'dashicons-feedback', 26 );
\t\tadd_submenu_page( '${slug}', __( 'Forms Library', '${slug}' ), __( 'All Forms', '${slug}' ), 'manage_options', '${slug}', array( __CLASS__, 'render_app' ) );
\t\tadd_submenu_page( '${slug}', __( 'Form Builder', '${slug}' ), __( 'Form Builder', '${slug}' ), 'manage_options', '${slug}-builder', array( __CLASS__, 'render_app' ) );
\t\tadd_submenu_page( '${slug}', __( 'Entries Ledger', '${slug}' ), __( 'Entries', '${slug}' ), 'manage_options', '${slug}-entries', array( __CLASS__, 'render_app' ) );
\t\tadd_submenu_page( '${slug}', __( 'Import & Export', '${slug}' ), __( 'Import / Export', '${slug}' ), 'manage_options', '${slug}-import-export', array( __CLASS__, 'render_app' ) );
\t\tadd_submenu_page( '${slug}', __( 'Google reCAPTCHA Settings', '${slug}' ), __( 'reCAPTCHA', '${slug}' ), 'manage_options', '${slug}-recaptcha', array( __CLASS__, 'render_app' ) );
\t\tadd_submenu_page( '${slug}', __( 'Mailgun & SMTP Settings', '${slug}' ), __( 'Mail & SMTP', '${slug}' ), 'manage_options', '${slug}-mailer', array( __CLASS__, 'render_app' ) );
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
\t\t\t\t'restUrl'       => esc_url_raw( rest_url( '${slug}/v1' ) ),
\t\t\t\t'nonce'         => wp_create_nonce( 'wp_rest' ),
\t\t\t\t'pluginName'    => '${config.pluginName}',
\t\t\t\t'pluginVersion' => ${constPrefix}_VERSION,
\t\t\t\t'initialRoute'  => self::$page_routes[ $page ],
\t\t\t\t'initialFormId' => isset( $_GET['form_id'] ) ? absint( $_GET['form_id'] ) : 0,
\t\t\t\t'adminEmail'    => (string) get_option( 'admin_email' ),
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

  // 9. Zero-Build Interactive WP-Admin SPA Assets (JS + CSS)
  files.push({
    path: `${slug}/assets/js/formaforge-admin.js`,
    language: 'js',
    description: 'Zero-build interactive WordPress Admin SPA exposing Forms Library, 21-field Visual Form Builder, Logic/Calc/Workflow Editors, Entries Ledger, Importers, reCAPTCHA & Mailgun/SMTP settings.',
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
            themeStyle: { type: 'string', default: 'default' },
            accentColor: { type: 'string', default: '#2563eb' },
            surfaceColor: { type: 'string', default: '' },
            borderRadius: { type: 'number', default: 8 },
            containerPadding: { type: 'number', default: 24 },
            ajaxSubmit: { type: 'boolean', default: true },
          },
          supports: {
            html: false,
            align: ['wide', 'full'],
            anchor: true,
            spacing: {
              margin: true,
              padding: true,
            },
            color: {
              background: true,
              text: true,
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

  // 11. Frontend JS & CSS (Multi-page pagination, conditional logic, safe math calculations, AJAX & reCAPTCHA)
  files.push({
    path: `${slug}/assets/js/formaforge-frontend.js`,
    language: 'js',
    description: 'Zero-dependency frontend runtime powering multi-page steps, conditional logic, live safe math calculations, AJAX submissions, and Google reCAPTCHA v2/v3.',
    content: generateWpFrontendJs(prefix),
  });

  files.push({
    path: `${slug}/assets/css/formaforge-frontend.css`,
    language: 'css',
    description: 'WCAG 2.2 AA compliant responsive CSS grid styling with block theme CSS variables for all 26 rendered WordPress form field types (including Repeater rows) and multi-page progress bars.',
    content: generateWpFrontendCss(),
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
    description: 'Standard WordPress.org plugin readme with installation steps, native wp-admin editors overview, Gutenberg block, Repeater field, reCAPTCHA & Mailgun/SMTP setup, compatibility, and changelog.',
    content: `=== ${config.pluginName} ===
Contributors: ${config.authorName.toLowerCase().replace(/\s+/g, '')}
Tags: forms, form builder, gutenberg block, repeater field, google recaptcha, mailgun, smtp, gravity forms importer, wpforms importer, forminator importer
Requires at least: 6.4
Tested up to: ${config.testedUpTo}
Requires PHP: ${config.requiresPhp}
Stable tag: ${config.pluginVersion}
License: GPLv2 or later

Complete standalone WordPress form builder with a live Block API v3 Gutenberg block, all visual wp-admin editors, 26 field types (including dynamic Repeater rows), multi-page forms, conditional logic, live calculations, entries ledger, Google reCAPTCHA v2/v3, global Mailgun & SMTP delivery, webhooks, and native Gravity Forms, WPForms & Forminator importers.

== Installation ==

1. Upload \`${slug}-${config.pluginVersion}.zip\` via WordPress Admin -> Plugins -> Add New -> Upload Plugin.
2. Activate the plugin. All bundled forms and custom database tables (forms, entries, mail logs) are automatically provisioned.
3. Manage everything directly inside **WordPress Admin -> ${config.pluginName}**: All Forms, Form Builder, Entries, Import / Export, reCAPTCHA, and Mail & SMTP.
4. Configure Google reCAPTCHA keys in **${config.pluginName} -> reCAPTCHA** or via \`${constPrefix}_RECAPTCHA_SITE_KEY\` / \`${constPrefix}_RECAPTCHA_SECRET_KEY\` in \`wp-config.php\`.
5. Configure Mailgun (US/EU REST API v3) or Custom SMTP (TLS/SSL) in **${config.pluginName} -> Mail & SMTP** or via \`${constPrefix}_MAILGUN_API_KEY\` / \`${constPrefix}_SMTP_PASSWORD\` in \`wp-config.php\`.
6. Embed any form using the **${config.pluginName} Form** Gutenberg Block (with live ServerSideRender preview and styling controls) or via \`[${prefix} id="1"]\`.

== Changelog ==

= ${config.pluginVersion} =
* Upgraded the WordPress 6.8 Block API v3 Gutenberg block (\`${slug}/form\`) with live \`ServerSideRender\` form preview, official \`editor.asset.php\` script dependency manifest, dedicated \`editor.css\` preview shield, \`BlockControls\` quick-switch and "Edit Form in wp-admin" toolbar links, and full Appearance & Layout controls (Default / Card / Minimal presets, Accent & Surface color palettes, Corner Radius, Container Padding, plus core alignment, anchor, color, and spacing supports via \`get_block_wrapper_attributes()\`).
* Added REST editor-context handling in \`FF_Renderer\` so Google reCAPTCHA displays a clean preview notice inside the Gutenberg Block Editor while running live verification on the public frontend.
* Tested compatibility with WordPress ${config.testedUpTo} and PHP ${config.requiresPhp}+.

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
  const zip = new JSZip();
  const files = generateWordPressPluginFiles(config, forms);
  for (const file of files) {
    zip.file(file.path, file.content);
  }
  return zip.generateAsync({ type: 'blob' });
}
