import { useEffect, useState } from 'react';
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

type DocTab = 'install' | 'updates' | 'recaptcha' | 'mailer' | 'migration' | 'logic' | 'api';

export function HelpModal({ open, onClose }: HelpModalProps) {
  const [tab, setTab] = useState<DocTab>('install');

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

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
              ['updates', 'Releases & Auto-Updates'],
              ['recaptcha', 'Anti-Spam & CAPTCHA'],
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
                  Open the <strong>WP Plugin Bundle</strong> tab, preview the native WordPress screens in <strong>WP-Admin Live Preview</strong>, review your plugin slug, global <strong>Anti-Spam &amp; Challenge</strong> guards (with optional Google reCAPTCHA disabled by default), and global Mailgun/SMTP delivery settings, then click <strong>Download Plugin (.zip)</strong>.
                </li>
                <li>
                  In your WordPress dashboard, navigate to <strong>Plugins &rarr; Add New &rarr; Upload Plugin</strong> and upload <code className="font-mono text-xs">formaforge-{WP_PLUGIN_VERSION}.zip</code>.
                </li>
                <li>
                  Activate the plugin. On activation, <code className="font-mono text-xs">FF_Activator::activate()</code> provisions the custom <code className="font-mono text-xs">wp_formaforge_forms</code>, <code className="font-mono text-xs">wp_formaforge_entries</code>, and <code className="font-mono text-xs">wp_formaforge_mail_logs</code> tables with composite SQL indexes (<code className="font-mono text-xs">status_updated</code>, <code className="font-mono text-xs">form_status_created</code>, <code className="font-mono text-xs">starred_created</code>, <code className="font-mono text-xs">entry_sent</code>, <code className="font-mono text-xs">form_status_sent</code>), seeds your default anti-spam and mailer configuration, and imports your bundled Studio forms automatically.
                </li>
                <li>
                  Manage everything natively inside <strong>wp-admin</strong> with zero build step across all 7 plugin menus: <strong>All Forms</strong>, <strong>Form Builder</strong> (all 26 field types including dynamic <strong>Repeater</strong> rows, <strong>6 Preset Form Themes</strong>, <strong>Floating Inside &amp; Floating on Border</strong> field labels, conditional logic, formulas, confirmations, notifications, and webhooks), <strong>Entries</strong> (moderation, structured repeater tables, CSV export, and per-entry mail logs), <strong>Import / Export</strong>, <strong>Anti-Spam</strong>, <strong>Mail &amp; SMTP</strong>, and <strong>Updates</strong>.
                </li>
                <li>
                  Customize each form&apos;s appearance in <strong>Form Builder &rarr; Theme</strong> (or audition live in the <strong>Live Simulator</strong>) with 6 preset themes (<em>Classic</em>, <em>Card</em>, <em>Minimal</em>, <em>Dark</em>, <em>Editorial</em>, <em>Bold</em>), Accent &amp; Surface color overrides, Corner Radius, Input &amp; Button styles, and 4 Field Label styles (<em>Above Field</em>, <em>Left of Field</em>, <em>Floating Inside</em>, and <em>Floating on Border</em>).
                </li>
                <li>
                  Embed forms in the WordPress Block Editor or Site Editor with the Block API v3 <strong>FormaForge Form</strong> Gutenberg block—defaulting to <strong>Inherit Form Theme</strong> with live <code className="font-mono text-xs">ServerSideRender</code> preview (<code className="font-mono text-xs">POST</code> transport + graceful fallback card), native WordPress <strong>Margin</strong>, <strong>Padding</strong>, <strong>HTML Anchor</strong>, <strong>Additional CSS Class(es)</strong>, and <strong>Wide/Full</strong> alignment controls, plus optional per-block overrides across all 6 presets—or use <code className="font-mono text-xs">[formaforge id=&quot;1&quot;]</code>. Preview block layouts and copy serialized markup inside <strong>WP-Admin Live Preview &rarr; Gutenberg Block</strong>.
                </li>
                <li>
                  <strong>Universal Theme &amp; Page Builder Compatibility (v{WP_PLUGIN_VERSION})</strong>: Assets register at <code className="font-mono text-xs">init</code> priority <code className="font-mono text-xs">5</code> before block registration so Block Themes (TT4, TT5, Ollie, Frost) load styles cleanly inside the iframed Site Editor. Scoped CSS isolation, explicit checkbox/radio shields, CSS container queries (<code className="font-mono text-xs">@container ff-form</code>), and <code className="font-mono text-xs">.ff-block-wrap</code> flex/grid guards protect layouts inside Master themes (Astra, Kadence, GeneratePress, Blocksy), Classic/WooCommerce themes (OceanWP, Storefront, Avada), and narrow sidebars. Unique per-instance DOM IDs prevent collisions in Synced Patterns and multi-form pages, while an automatic <code className="font-mono text-xs">MutationObserver</code> (and <code className="font-mono text-xs">window.FormaForge.init()</code>) initializes forms injected into Elementor, Divi, Bricks, or Kadence popups, tabs, and off-canvas drawers.
                </li>
                <li>
                  <strong>Built-In Speed &amp; Caching</strong>: Frontend CSS &amp; JavaScript are automatically minified and enqueued only on pages that render a form using WordPress 6.3+ <code className="font-mono text-xs">strategy =&gt; &apos;defer&apos;</code>, external CAPTCHA scripts and <code className="font-mono text-xs">preconnect</code> hints load strictly on demand, <code className="font-mono text-xs">FF_Updater</code> loads only inside admin/cron/REST contexts, and <code className="font-mono text-xs">FF_Cache</code> caches decoded form schemas and plugin settings via <code className="font-mono text-xs">wp_cache_*</code> with automatic invalidation on save.
                </li>
              </ol>
            </>
          )}

          {tab === 'updates' && (
            <>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Google Drive &amp; GitHub Releases Auto-Updates
              </h3>
              <p>
                FormaForge v{WP_PLUGIN_VERSION} pairs dual-channel release management in Studio (<strong>Google Drive</strong> and <strong>GitHub Releases</strong>) with a native WordPress {WP_TESTED_UP_TO} updater (<code className="font-mono text-xs">includes/class-ff-updater.php</code>) so every site running your plugin receives SHA-256 verified updates directly in <strong>WordPress Admin &rarr; Plugins</strong>.
              </p>
              <ol className="list-decimal space-y-2 pl-5">
                <li>
                  <strong>Primary Source &amp; Automatic Failover</strong>: Open <strong>Releases &amp; Updates</strong> in FormaForge Studio (or <strong>WP Admin &rarr; FormaForge &rarr; Updates</strong>) to choose either <strong>Google Drive</strong> or <strong>GitHub Releases</strong> as your primary update source. Keep <strong>Automatic Fallback to Secondary Source</strong> enabled so WordPress automatically checks your secondary configured channel if the primary source is temporarily unreachable or rate-limited.
                </li>
                <li>
                  <strong>GitHub Releases (Public &amp; Private Repositories)</strong>: Switch to the <strong>GitHub Releases</strong> tab, enter your <code className="font-mono text-xs">owner/repo</code> (or paste a GitHub repository URL for automatic normalization), and optionally specify a ZIP asset filename or opt into pre-releases. Public repositories require zero tokens. For private repositories, enter a fine-grained Personal Access Token in browser memory inside Studio (never stored in browser storage or exported in plugin ZIPs) and store a read-only token in WordPress via <strong>WP Admin &rarr; FormaForge &rarr; Updates</strong> or <code className="font-mono text-xs">FORMAFORGE_GITHUB_TOKEN</code> in <code className="font-mono text-xs">wp-config.php</code>.
                </li>
                <li>
                  <strong>Inspect, Bundle, or Publish to GitHub</strong>: Click <strong>Check Releases</strong> to inspect live tags, ZIP assets, and SHA-256 digests directly from GitHub. Use <strong>Download Release Bundle (.zip)</strong> to generate a ready-to-upload ZIP plus copyable release notes with an embedded <code className="font-mono text-xs">SHA-256</code> footer, or click <strong>Publish to GitHub Releases</strong> (behind an explicit confirmation modal) to create/update the release tag and upload assets directly from Studio.
                </li>
                <li>
                  <strong>Google Drive Releases &amp; Auto-Archiving</strong>: On the <strong>Google Drive</strong> tab, sign in with Google (session-only memory token), browse or create a destination folder, and publish. Studio computes a SHA-256 digest, updates <code className="font-mono text-xs">formaforge.zip</code> and <code className="font-mono text-xs">formaforge-update-manifest.json</code> in place, optionally saves <code className="font-mono text-xs">formaforge-v&#123;version&#125;.zip</code>, and automatically moves older versioned plugin ZIPs into an <code className="font-mono text-xs">Archived</code> subfolder.
                </li>
                <li>
                  <strong>Security &amp; Server Constants</strong>: WordPress strictly allowlists HTTPS Google Drive and GitHub hosts, validates SHA-256 checksums before extracting any update, and downloads private GitHub release assets via a two-step redirect check so bearer tokens are sent only to <code className="font-mono text-xs">api.github.com</code> and never forwarded to storage CDN redirects. You can lock settings per server in <code className="font-mono text-xs">wp-config.php</code> using <code className="font-mono text-xs">FORMAFORGE_UPDATE_SOURCE</code>, <code className="font-mono text-xs">FORMAFORGE_UPDATE_MANIFEST_URL</code>, <code className="font-mono text-xs">FORMAFORGE_GITHUB_REPO</code>, and <code className="font-mono text-xs">FORMAFORGE_GITHUB_TOKEN</code>.
                </li>
              </ol>
            </>
          )}

          {tab === 'recaptcha' && (
            <>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Anti-Spam Protection Suite &amp; Optional CAPTCHA Providers
              </h3>
              <p>
                FormaForge v{WP_PLUGIN_VERSION} ships with privacy-first, zero-API-key spam protection active out of the box, while <strong>Global Google reCAPTCHA Defaults (v2 &amp; v3) are disabled by default</strong>. Configure global policies under <strong>WP Plugin Bundle</strong> (or <em>WordPress Admin &rarr; FormaForge &rarr; Anti-Spam</em>) and override any guard per form in <strong>Form Builder &rarr; Form Settings &rarr; Anti-Spam</strong>.
              </p>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  <strong>Automated Zero-Key Guards</strong>: Includes a <strong>Hidden Honeypot Field</strong>, HMAC-signed <strong>Minimum Fill Time-Trap</strong> (default 3s via <code className="font-mono text-xs">_ff_ts</code> / <code className="font-mono text-xs">_ff_ts_sig</code>), hashed-IP <strong>Per-IP Rate Limiting</strong> (WordPress transients), <strong>Disposable Email Guard</strong> (blocks temporary inbox domains such as <code className="font-mono text-xs">mailinator.com</code>), <strong>Keyword Blocklist &amp; Max Links Filter</strong>, and native <strong>Akismet</strong> integration when the Akismet plugin is active.
                </li>
                <li>
                  <strong>Alternative Challenge Providers</strong>: Choose <strong>None</strong>, <strong>Cloudflare Turnstile</strong> (Managed, Non-Interactive, or Invisible), <strong>hCaptcha</strong> (Light/Dark, Normal/Compact), or the zero-dependency <strong>Built-in Math Challenge</strong> (verified server-side with HMAC-signed tokens—no external scripts or API keys required).
                </li>
                <li>
                  <strong>Optional Google reCAPTCHA (Disabled by Default)</strong>: Opt in globally under <strong>Global Google reCAPTCHA Defaults (v2 &amp; v3)</strong> or enable per form via <strong>Form Settings &rarr; Anti-Spam</strong> or by placing a <strong>reCAPTCHA</strong> field on the canvas. Supports v2 Checkbox, v2 Invisible, and v3 score thresholds (<code className="font-mono text-xs">0.1</code>&ndash;<code className="font-mono text-xs">0.9</code>).
                </li>
                <li>
                  <strong>WordPress Key Provisioning (<code className="font-mono text-xs">wp-config.php</code>)</strong>: Store keys inside <em>wp-admin &rarr; FormaForge &rarr; Anti-Spam</em> or lock them via server constants: <code className="font-mono text-xs">FORMAFORGE_TURNSTILE_SITE_KEY</code> / <code className="font-mono text-xs">FORMAFORGE_TURNSTILE_SECRET_KEY</code>, <code className="font-mono text-xs">FORMAFORGE_HCAPTCHA_SITE_KEY</code> / <code className="font-mono text-xs">FORMAFORGE_HCAPTCHA_SECRET_KEY</code>, and <code className="font-mono text-xs">FORMAFORGE_RECAPTCHA_SITE_KEY</code> / <code className="font-mono text-xs">FORMAFORGE_RECAPTCHA_SECRET_KEY</code>.
                </li>
                <li>
                  <strong>Server-Side Enforcement</strong>: Every submission is validated by <code className="font-mono text-xs">FF_AntiSpam::verify_submission()</code> and (when enabled) <code className="font-mono text-xs">FF_Recaptcha::verify_token()</code> before any entry is stored or notification is sent.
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
                  <strong>Shortcode, Themes &amp; Gutenberg Block API v3</strong>: Embed via <code className="font-mono text-xs">[formaforge id=&quot;1&quot; title=&quot;true&quot; description=&quot;true&quot; ajax=&quot;true&quot;]</code> or insert the <strong>FormaForge Form</strong> Gutenberg block (<code className="font-mono text-xs">blocks/form-block/block.json</code>, <code className="font-mono text-xs">editor.asset.php</code>, <code className="font-mono text-xs">editor.js</code>, <code className="font-mono text-xs">editor.css</code>, and <code className="font-mono text-xs">render.php</code>). Both shortcodes and the Gutenberg block resolve each form&apos;s saved preset theme, floating label style (<code className="font-mono text-xs">floating_inside</code> / <code className="font-mono text-xs">floating_notch</code>), unique per-instance field IDs, and sanitized CSS custom properties (<code className="font-mono text-xs">--ff-accent</code>, <code className="font-mono text-xs">--ff-surface</code>, <code className="font-mono text-xs">--ff-notch-bg</code>) via <code className="font-mono text-xs">FF_Renderer::resolve_theme()</code> and <code className="font-mono text-xs">get_block_wrapper_attributes()</code>. A <code className="font-mono text-xs">rest_pre_dispatch</code> guard strips unknown third-party extension attributes (such as Block Visibility or Kadence condition IDs) and coerces allowed attributes before <code className="font-mono text-xs">ServerSideRender</code> validation.
                </li>
                <li>
                  <strong>Block Picker (Authors &amp; Editors)</strong>: <code className="font-mono text-xs">GET /wp-json/formaforge/v1/forms/picker</code> (<code className="font-mono text-xs">edit_posts</code> capability) returns only active forms&apos; <code className="font-mono text-xs">id</code>, <code className="font-mono text-xs">title</code>, and <code className="font-mono text-xs">status</code> so Authors and Editors can select forms in Gutenberg without admin privileges.
                </li>
                <li>
                  <strong>Forms CRUD (Admin)</strong>: <code className="font-mono text-xs">GET/POST /wp-json/formaforge/v1/forms</code>, <code className="font-mono text-xs">GET/PUT/DELETE /forms/&#123;id&#125;</code>, and <code className="font-mono text-xs">POST /forms/&#123;id&#125;/duplicate</code>.
                </li>
                <li>
                  <strong>Entries &amp; CSV Export (Admin)</strong>: <code className="font-mono text-xs">GET /entries</code>, <code className="font-mono text-xs">PATCH/DELETE /entries/&#123;id&#125;</code>, and <code className="font-mono text-xs">GET /entries/export</code> (with spreadsheet formula-prefix neutralization).
                </li>
                <li>
                  <strong>Migration, Settings &amp; Updates (Admin)</strong>: <code className="font-mono text-xs">POST /import</code>, <code className="font-mono text-xs">GET /export</code>, <code className="font-mono text-xs">GET/POST /settings/antispam</code>, <code className="font-mono text-xs">GET/POST /settings/recaptcha</code>, <code className="font-mono text-xs">GET/POST /settings/mailer</code>, <code className="font-mono text-xs">POST /settings/mailer/test</code>, <code className="font-mono text-xs">GET/POST /settings/updater</code>, <code className="font-mono text-xs">POST /updater/check</code>, and <code className="font-mono text-xs">GET/DELETE /mail-logs</code>.
                </li>
                <li>
                  <strong>Public Submission &amp; Dynamic Mounts</strong>: <code className="font-mono text-xs">POST /wp-json/formaforge/v1/submit</code> (and <code className="font-mono text-xs">wp_ajax_ff_submit_form</code>). Call <code className="font-mono text-xs">window.FormaForge.init(container)</code> after custom AJAX renders if needed (modals, tabs, and popups also initialize automatically via <code className="font-mono text-xs">MutationObserver</code>).
                </li>
                <li>
                  <strong>Performance &amp; Caching Architecture</strong>: Studio uses route-level code splitting with hover prefetching, debounced <code className="font-mono text-xs">localStorage</code> writes, paginated Entries rendering (<code className="font-mono text-xs">25 / 50 / 100</code> per page), and on-demand ZIP/source generation. The WordPress plugin pairs <code className="font-mono text-xs">FF_Cache</code> (<code className="font-mono text-xs">wp_cache_get</code> / <code className="font-mono text-xs">wp_cache_set</code> / <code className="font-mono text-xs">wp_cache_delete</code>) and composite SQL indexes with minified, deferred frontend scripts and <code className="font-mono text-xs">requestAnimationFrame</code>-batched logic evaluation.
                </li>
                <li>
                  <strong>Security &amp; Compliance</strong>: Admin REST endpoints enforce <code className="font-mono text-xs">manage_options</code> and <code className="font-mono text-xs">X-WP-Nonce</code> verification (while <code className="font-mono text-xs">/forms/picker</code> is read-only and scoped strictly to <code className="font-mono text-xs">edit_posts</code> with minimal metadata), public AJAX and REST submissions enforce active form status, login-required checks, HMAC-signed Time-Trap &amp; Math tokens, hashed-IP transient rate limits, Turnstile/hCaptcha/Akismet/content checks via <code className="font-mono text-xs">FF_AntiSpam</code>, and optional Google reCAPTCHA verification server-side, SQL queries use <code className="font-mono text-xs">$wpdb-&gt;prepare()</code>, outgoing webhooks enforce <code className="font-mono text-xs">http</code>/<code className="font-mono text-xs">https</code> via <code className="font-mono text-xs">wp_safe_remote_post()</code>, the wp-admin SPA uses safe DOM bindings (no raw HTML injection), and live secrets are masked on read.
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
