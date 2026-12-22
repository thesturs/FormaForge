import { useState } from 'react';
import { X } from 'lucide-react';
import {
  APP_VERSION,
  WP_PLUGIN_VERSION,
  WP_REQUIRES_PHP,
  WP_TESTED_UP_TO,
} from '../utils/seedData';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

type DocTab = 'install' | 'recaptcha' | 'mailer' | 'migration' | 'logic' | 'api';

export function HelpModal({ open, onClose }: HelpModalProps) {
  const [tab, setTab] = useState<DocTab>('install');

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
    >
      <button
        type="button"
        aria-label="Close documentation overlay"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/60"
      />
      <div className="relative z-10 flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="help-modal-title" className="font-display text-lg font-bold text-slate-900">
              FormaForge Portal &amp; WordPress Reference
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              Studio v{APP_VERSION} · WordPress Plugin v{WP_PLUGIN_VERSION} · Tested up to WP {WP_TESTED_UP_TO} · PHP {WP_REQUIRES_PHP}+
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close documentation dialog"
            className="flex h-10 w-10 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Documentation sections"
          className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-slate-50 px-6 py-2"
        >
          {(
            [
              ['install', 'WP Installation'],
              ['recaptcha', 'Google reCAPTCHA'],
              ['mailer', 'Mailgun & SMTP'],
              ['migration', 'Plugin Migration'],
              ['logic', 'Logic & Formulas'],
              ['api', 'Shortcodes & REST'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                tab === id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 text-sm leading-relaxed text-slate-700 space-y-4">
          {tab === 'install' && (
            <>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Installing FormaForge on WordPress {WP_TESTED_UP_TO}
              </h3>
              <ol className="list-decimal space-y-2 pl-5">
                <li>
                  Open the <strong>WP Plugin Bundle</strong> tab, preview the native WordPress screens in <strong>WP-Admin Live Preview</strong>, review your plugin slug, global Google reCAPTCHA defaults, and global Mailgun/SMTP delivery settings, then click <strong>Download Plugin (.zip)</strong>.
                </li>
                <li>
                  In your WordPress dashboard, navigate to <strong>Plugins &rarr; Add New &rarr; Upload Plugin</strong> and upload <code className="font-mono text-xs">formaforge-{WP_PLUGIN_VERSION}.zip</code>.
                </li>
                <li>
                  Activate the plugin. On activation, <code className="font-mono text-xs">FF_Activator::activate()</code> provisions the custom <code className="font-mono text-xs">wp_formaforge_forms</code>, <code className="font-mono text-xs">wp_formaforge_entries</code>, and <code className="font-mono text-xs">wp_formaforge_mail_logs</code> tables, seeds your default anti-spam and mailer configuration, and imports your bundled Studio forms automatically.
                </li>
                <li>
                  Manage everything natively inside <strong>wp-admin</strong> with zero build step across all 6 plugin menus: <strong>All Forms</strong>, <strong>Form Builder</strong> (all 26 field types including dynamic <strong>Repeater</strong> rows, conditional logic, formulas, confirmations, notifications, and webhooks), <strong>Entries</strong> (moderation, structured repeater tables, CSV export, and per-entry mail logs), <strong>Import / Export</strong>, <strong>reCAPTCHA</strong>, and <strong>Mail &amp; SMTP</strong>.
                </li>
                <li>
                  Embed forms in the WordPress Block Editor with the upgraded Block API v3 <strong>FormaForge Form</strong> Gutenberg block—featuring live <code className="font-mono text-xs">ServerSideRender</code> preview, 3 theme presets (<em>Default</em>, <em>Card Surface</em>, <em>Minimal Borderless</em>), Accent &amp; Surface color palettes, Corner Radius &amp; Padding sliders, and Wide/Full alignment—or use <code className="font-mono text-xs">[formaforge id=&quot;1&quot;]</code>. Preview block layouts and copy serialized markup directly inside <strong>WP-Admin Live Preview &rarr; Gutenberg Block</strong>.
                </li>
              </ol>
            </>
          )}

          {tab === 'recaptcha' && (
            <>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Google reCAPTCHA v2 &amp; v3 Anti-Spam Protection
              </h3>
              <p>
                FormaForge v{WP_PLUGIN_VERSION} supports both <strong>Google reCAPTCHA v2</strong> (Checkbox and Invisible Badge) and <strong>Google reCAPTCHA v3</strong> (Score-based verification) using a global default with per-form overrides.
              </p>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  <strong>Global Defaults</strong>: Configure the default version, v3 minimum score threshold (<code className="font-mono text-xs">0.1</code>&ndash;<code className="font-mono text-xs">0.9</code>), widget theme, and key provisioning strategy under <strong>WP Plugin Bundle</strong>.
                </li>
                <li>
                  <strong>Per-Form Overrides</strong>: Open any form in the <strong>Form Builder</strong>, select <strong>Form Settings &rarr; reCAPTCHA</strong> to inherit the global policy, set a custom version/threshold, or disable reCAPTCHA on that form. You can also place a dedicated <strong>reCAPTCHA</strong> field from the palette to position a v2 Checkbox anywhere on the canvas.
                </li>
                <li>
                  <strong>WordPress Key Provisioning</strong>: Enter your live Google Site Key and Secret Key inside <em>WordPress Admin &rarr; FormaForge &rarr; reCAPTCHA</em>, or lock them at the server level in <code className="font-mono text-xs">wp-config.php</code> using <code className="font-mono text-xs">FORMAFORGE_RECAPTCHA_SITE_KEY</code> and <code className="font-mono text-xs">FORMAFORGE_RECAPTCHA_SECRET_KEY</code>.
                </li>
                <li>
                  <strong>Server-Side Verification</strong>: Every submission is verified against <code className="font-mono text-xs">https://www.google.com/recaptcha/api/siteverify</code> via <code className="font-mono text-xs">FF_Recaptcha::verify_token()</code> before writing to the database.
                </li>
              </ul>
            </>
          )}

          {tab === 'mailer' && (
            <>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Global Mailgun API &amp; Custom SMTP Delivery
              </h3>
              <p>
                FormaForge v{WP_PLUGIN_VERSION} routes all form notification emails globally through your chosen transport—<strong>Mailgun REST API v3</strong>, <strong>Custom SMTP</strong>, or native WordPress <code className="font-mono text-xs">wp_mail()</code>—with automatic fallback and persistent SQL delivery logging.
              </p>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  <strong>Mailgun REST API (US &amp; EU)</strong>: Sends directly via HTTPS to <code className="font-mono text-xs">https://api.mailgun.net/v3/&#123;domain&#125;/messages</code> (US) or <code className="font-mono text-xs">https://api.eu.mailgun.net/v3/&#123;domain&#125;/messages</code> (EU) using <code className="font-mono text-xs">wp_remote_post()</code> with optional click and open tracking flags.
                </li>
                <li>
                  <strong>Custom SMTP (PHPMailer)</strong>: Configures WordPress&apos;s bundled PHPMailer instance inside a scoped <code className="font-mono text-xs">phpmailer_init</code> hook supporting STARTTLS (port <code className="font-mono text-xs">587</code>), SSL/TLS (port <code className="font-mono text-xs">465</code>), or None (port <code className="font-mono text-xs">25</code>), SMTP authentication, and Auto-TLS.
                </li>
                <li>
                  <strong>Automatic Fallback &amp; Delivery Log</strong>: When enabled, any Mailgun HTTP error or SMTP failure automatically retries via WordPress <code className="font-mono text-xs">wp_mail()</code> and records transport status, latency, message ID, and error details in <code className="font-mono text-xs">wp_formaforge_mail_logs</code>.
                </li>
                <li>
                  <strong>Credential Security</strong>: Studio never stores live Mailgun API keys or SMTP passwords in browser storage or exported bundles. Provision credentials in <em>WordPress Admin &rarr; FormaForge &rarr; Mail &amp; SMTP</em> or define <code className="font-mono text-xs">FORMAFORGE_MAILGUN_API_KEY</code>, <code className="font-mono text-xs">FORMAFORGE_SMTP_USERNAME</code>, and <code className="font-mono text-xs">FORMAFORGE_SMTP_PASSWORD</code> in <code className="font-mono text-xs">wp-config.php</code>.
                </li>
                <li>
                  <strong>Studio Simulation</strong>: Use the <strong>Simulate Mail Dispatch</strong> selector in the <strong>Live Simulator</strong> to test delivered, automatic fallback, authentication error, and timeout scenarios, then inspect full rendered email previews inside the <strong>Entries Ledger</strong>.
                </li>
              </ul>
            </>
          )}

          {tab === 'migration' && (
            <>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Migrating from Gravity Forms, WPForms, and Forminator
              </h3>
              <p>
                FormaForge automatically detects the source schema when you upload or paste a JSON export in <strong>Import / Export</strong>:
              </p>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  <strong>Gravity Forms</strong>: Export via <em>Forms &rarr; Import/Export &rarr; Export Forms (.json)</em>. Preserves field types, <code className="font-mono text-xs">list</code> and <code className="font-mono text-xs">repeater</code> fields (auto-converted to FormaForge Repeaters), column classes (<code className="font-mono text-xs">gf_left_half</code>), <code className="font-mono text-xs">captcha</code> fields (reCAPTCHA v2 Checkbox/Invisible + theme), <code className="font-mono text-xs">conditionalLogic</code>, calculation formulas, confirmations, and notifications.
                </li>
                <li>
                  <strong>WPForms</strong>: Export via <em>WPForms &rarr; Tools &rarr; Export (.json)</em>. Preserves payment choices, <code className="font-mono text-xs">repeater</code> fields, <code className="font-mono text-xs">conditionals</code>, form-level <code className="font-mono text-xs">settings.recaptcha</code> (v2/v3 + score threshold), GDPR consent fields, smart tags (<code className="font-mono text-xs">{'{field_id="1"}'}</code>), and anti-spam settings.
                </li>
                <li>
                  <strong>Forminator</strong>: Export via <em>Forminator &rarr; Forms &rarr; Gear Icon &rarr; Export</em>. Preserves multi-column wrappers, repeating <code className="font-mono text-xs">group</code> fields and nested <code className="font-mono text-xs">parent_group</code> children, <code className="font-mono text-xs">captcha</code> fields (v2 Checkbox, v2 Invisible, v3 score threshold), calculation fields, conditional <code className="font-mono text-xs">conditions</code>, thank-you behaviors, and email notifications.
                </li>
              </ul>
            </>
          )}

          {tab === 'logic' && (
            <>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Conditional Logic, Calculations &amp; Merge Tags
              </h3>
              <p>
                Select any field in the <strong>Form Builder</strong> and open the <strong>Logic</strong> tab to configure Show/Hide rules using <code className="font-mono text-xs">All</code> or <code className="font-mono text-xs">Any</code> matching across 8 comparison operators.
              </p>
              <p>
                For <strong>Calculated Total</strong> fields, write safe arithmetic expressions referencing field IDs inside braces (referencing a <strong>Repeater</strong> field ID automatically evaluates to its number of filled rows), for example:
              </p>
              <pre className="rounded-md bg-slate-900 p-3 font-mono text-xs text-slate-100">
                {'{f_service} + {f_addons} + ({f_hours} * 150) + ({ev_attendees} * 75)'}
              </pre>
              <p>
                Supported confirmation and notification merge tags: <code className="font-mono text-xs">{'{field:id}'}</code> (formats Repeater rows as structured <code className="font-mono text-xs">Row 1: ... | Row 2: ...</code> summaries), <code className="font-mono text-xs">{'{form_title}'}</code>, <code className="font-mono text-xs">{'{form_id}'}</code>, <code className="font-mono text-xs">{'{admin_email}'}</code>, <code className="font-mono text-xs">{'{date_mdy}'}</code>, and <code className="font-mono text-xs">{'{all_fields}'}</code>.
              </p>
            </>
          )}

          {tab === 'api' && (
            <>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Shortcodes, Gutenberg Block, REST CRUD &amp; Security
              </h3>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  <strong>Shortcode &amp; Gutenberg Block API v3</strong>: Embed via <code className="font-mono text-xs">[formaforge id=&quot;1&quot; title=&quot;true&quot; description=&quot;true&quot; ajax=&quot;true&quot;]</code> or insert the <strong>FormaForge Form</strong> Gutenberg block (<code className="font-mono text-xs">blocks/form-block/block.json</code>, <code className="font-mono text-xs">editor.asset.php</code>, <code className="font-mono text-xs">editor.js</code>, <code className="font-mono text-xs">editor.css</code>, and <code className="font-mono text-xs">render.php</code>). The block renders live via <code className="font-mono text-xs">ServerSideRender</code>, exposes theme/color/radius/padding style controls in the Block Inspector, and applies sanitized CSS variables through <code className="font-mono text-xs">get_block_wrapper_attributes()</code>.
                </li>
                <li>
                  <strong>Forms CRUD (Admin)</strong>: <code className="font-mono text-xs">GET/POST /wp-json/formaforge/v1/forms</code>, <code className="font-mono text-xs">GET/PUT/DELETE /forms/&#123;id&#125;</code>, and <code className="font-mono text-xs">POST /forms/&#123;id&#125;/duplicate</code>.
                </li>
                <li>
                  <strong>Entries &amp; CSV Export (Admin)</strong>: <code className="font-mono text-xs">GET /entries</code>, <code className="font-mono text-xs">PATCH/DELETE /entries/&#123;id&#125;</code>, and <code className="font-mono text-xs">GET /entries/export</code> (with spreadsheet formula-prefix neutralization).
                </li>
                <li>
                  <strong>Migration &amp; Settings (Admin)</strong>: <code className="font-mono text-xs">POST /import</code>, <code className="font-mono text-xs">GET /export</code>, <code className="font-mono text-xs">GET/POST /settings/recaptcha</code>, <code className="font-mono text-xs">GET/POST /settings/mailer</code>, <code className="font-mono text-xs">POST /settings/mailer/test</code>, and <code className="font-mono text-xs">GET/DELETE /mail-logs</code>.
                </li>
                <li>
                  <strong>Public Submission</strong>: <code className="font-mono text-xs">POST /wp-json/formaforge/v1/submit</code> (and <code className="font-mono text-xs">wp_ajax_ff_submit_form</code>).
                </li>
                <li>
                  <strong>Security &amp; Compliance</strong>: Every admin REST endpoint enforces <code className="font-mono text-xs">manage_options</code> and <code className="font-mono text-xs">X-WP-Nonce</code> verification, SQL queries use <code className="font-mono text-xs">$wpdb-&gt;prepare()</code>, outgoing webhooks enforce <code className="font-mono text-xs">http</code>/<code className="font-mono text-xs">https</code> via <code className="font-mono text-xs">wp_safe_remote_post()</code>, the wp-admin SPA uses safe DOM bindings (no raw HTML injection), and live secrets are masked on read.
                </li>
              </ul>
            </>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3">
          <span className="text-xs text-slate-500">
            FormaForge Documentation · Audited for Release {APP_VERSION}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] rounded-md bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            Close Guide
          </button>
        </div>
      </div>
    </div>
  );
}
