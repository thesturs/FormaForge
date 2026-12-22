import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  LayoutGrid,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import type {
  FormEntry,
  GlobalMailerConfig,
  GlobalRecaptchaConfig,
  MailCredentialMode,
  MailProvider,
  MailgunRegion,
  PluginBundleConfig,
  RecaptchaBadgePosition,
  RecaptchaCredentialMode,
  RecaptchaSize,
  RecaptchaTheme,
  RecaptchaVersion,
  SmtpEncryption,
  WordPressForm,
} from '../types/forms';
import { getDefaultSmtpPort, getMailgunEndpoint } from '../utils/logicEngine';
import {
  buildPluginZipBlob,
  generateWordPressPluginFiles,
} from '../utils/wpPluginGenerator';
import { triggerFileDownload } from '../utils/storage';
import { WpAdminPreview, WpParityMatrix } from './WpAdminPreview';

interface PluginPackageViewProps {
  config: PluginBundleConfig;
  forms: WordPressForm[];
  entries: FormEntry[];
  onUpdateConfig: (next: PluginBundleConfig) => void;
}

export function PluginPackageView({
  config,
  forms,
  entries,
  onUpdateConfig,
}: PluginPackageViewProps) {
  const files = useMemo(
    () => generateWordPressPluginFiles(config, forms),
    [config, forms]
  );
  const [bundleTab, setBundleTab] = useState<'preview' | 'parity' | 'source'>(
    'preview'
  );
  const [selectedPath, setSelectedPath] = useState<string>(
    files[0]?.path ?? 'formaforge/formaforge.php'
  );
  const [downloading, setDownloading] = useState(false);
  const [downloadedNotice, setDownloadedNotice] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [copiedMailSnippet, setCopiedMailSnippet] = useState(false);

  const activeFile =
    files.find((f) => f.path === selectedPath) ?? files[0];

  const updateRecaptcha = (patch: Partial<GlobalRecaptchaConfig>) => {
    onUpdateConfig({
      ...config,
      recaptcha: {
        ...config.recaptcha,
        ...patch,
      },
    });
  };

  const updateMailer = (patch: Partial<GlobalMailerConfig>) => {
    onUpdateConfig({
      ...config,
      mailer: {
        ...config.mailer,
        ...patch,
      },
    });
  };

  const updateMailgun = (patch: Partial<GlobalMailerConfig['mailgun']>) => {
    updateMailer({
      mailgun: {
        ...config.mailer.mailgun,
        ...patch,
      },
    });
  };

  const updateSmtp = (patch: Partial<GlobalMailerConfig['smtp']>) => {
    updateMailer({
      smtp: {
        ...config.mailer.smtp,
        ...patch,
      },
    });
  };

  const constPrefix = (
    config.pluginSlug.replace(/[^a-z0-9-]/gi, '-').replace(/-/g, '_').toUpperCase() ||
    'FORMAFORGE'
  );
  const wpConfigSnippet = `define( '${constPrefix}_RECAPTCHA_SITE_KEY', '6Le_your_google_site_key' );\ndefine( '${constPrefix}_RECAPTCHA_SECRET_KEY', '6Le_your_google_secret_key' );`;

  const wpMailConfigSnippet =
    config.mailer.provider === 'mailgun'
      ? `define( '${constPrefix}_MAILGUN_API_KEY', 'key-your-mailgun-private-api-key' );`
      : `define( '${constPrefix}_SMTP_USERNAME', '${config.mailer.smtp.username || 'smtp-user@example.com'}' );\ndefine( '${constPrefix}_SMTP_PASSWORD', 'your-smtp-app-password' );`;

  const handleCopySnippet = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(wpConfigSnippet).catch(() => {});
    }
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 1800);
  };

  const handleCopyMailSnippet = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(wpMailConfigSnippet).catch(() => {});
    }
    setCopiedMailSnippet(true);
    setTimeout(() => setCopiedMailSnippet(false), 1800);
  };

  const handleDownloadZip = async () => {
    setDownloading(true);
    try {
      const blob = await buildPluginZipBlob(config, forms);
      const safeSlug = config.pluginSlug.replace(/[^a-z0-9-]/gi, '-').toLowerCase() || 'formaforge';
      triggerFileDownload(
        blob,
        `${safeSlug}-${config.pluginVersion}.zip`,
        'application/zip'
      );
      setDownloadedNotice(true);
      setTimeout(() => setDownloadedNotice(false), 3000);
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyFile = () => {
    if (!activeFile) return;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(activeFile.content).catch(() => {});
    }
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  return (
    <div className="space-y-6">
      {/* Packager Header & Primary Download Action */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Installable WordPress Plugin Packager
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Generates a complete, zero-build WordPress {config.testedUpTo} plugin ZIP containing the full interactive wp-admin Form Builder, all 21 field types, Entries Ledger, Gravity Forms/WPForms/Forminator importers, reCAPTCHA &amp; Mailgun/SMTP settings, Gutenberg Block API v3, and authenticated REST API.
            </p>
            <p className="mt-2 text-xs text-slate-500 tabular-nums">
              Plugin v{config.pluginVersion} · Tested up to WordPress {config.testedUpTo} · Requires PHP {config.requiresPhp}+ · {files.length} generated files
            </p>
          </div>

          <div className="flex flex-col items-start gap-1.5 lg:items-end shrink-0">
            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={downloading}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>
                {downloading
                  ? 'Packaging Plugin ZIP...'
                  : `Download Plugin (.zip)`}
              </span>
            </button>
            {downloadedNotice && (
              <span role="status" className="text-xs font-medium text-emerald-700">
                Archive generated and download started.
              </span>
            )}
          </div>
        </div>

        {/* Configuration Controls */}
        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 md:grid-cols-3">
          <div>
            <label htmlFor="pkg-name" className="block text-xs font-medium text-slate-700">
              Plugin Name
            </label>
            <input
              id="pkg-name"
              type="text"
              value={config.pluginName}
              onChange={(e) => onUpdateConfig({ ...config, pluginName: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="pkg-slug" className="block text-xs font-medium text-slate-700">
              Plugin Folder &amp; Shortcode Slug
            </label>
            <input
              id="pkg-slug"
              type="text"
              value={config.pluginSlug}
              onChange={(e) => onUpdateConfig({ ...config, pluginSlug: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm"
            />
          </div>
          <div>
            <label htmlFor="pkg-version" className="block text-xs font-medium text-slate-700">
              Plugin Version (WP {config.testedUpTo})
            </label>
            <input
              id="pkg-version"
              type="text"
              value={config.pluginVersion}
              onChange={(e) => onUpdateConfig({ ...config, pluginVersion: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-slate-100 pt-4 text-sm text-slate-700">
          <label className="flex min-h-[36px] items-center gap-2">
            <input
              type="checkbox"
              checked={config.includeWorkspaceForms}
              onChange={(e) =>
                onUpdateConfig({ ...config, includeWorkspaceForms: e.target.checked })
              }
            />
            <span>Bundle {forms.length} Studio forms on activation</span>
          </label>
          <label className="flex min-h-[36px] items-center gap-2">
            <input
              type="checkbox"
              checked={config.enableImporters}
              onChange={(e) =>
                onUpdateConfig({ ...config, enableImporters: e.target.checked })
              }
            />
            <span>Include GF / WPForms / Forminator PHP Importers</span>
          </label>
          <label className="flex min-h-[36px] items-center gap-2">
            <input
              type="checkbox"
              checked={config.enableGutenbergBlock}
              onChange={(e) =>
                onUpdateConfig({ ...config, enableGutenbergBlock: e.target.checked })
              }
            />
            <span>Gutenberg Block (API v3)</span>
          </label>
          <label className="flex min-h-[36px] items-center gap-2">
            <input
              type="checkbox"
              checked={config.enableRestApi}
              onChange={(e) =>
                onUpdateConfig({ ...config, enableRestApi: e.target.checked })
              }
            />
            <span>WordPress REST API Endpoints</span>
          </label>
        </div>

        {/* Global Google reCAPTCHA Settings */}
        <div className="mt-5 border-t border-slate-200 pt-5 space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" aria-hidden="true" />
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Global Google reCAPTCHA Defaults (v2 &amp; v3)
                </h3>
                <p className="text-xs text-slate-500">
                  Inherited by all forms unless overridden in Form Settings &rarr; reCAPTCHA. Live Google keys are entered securely inside WordPress wp-admin or wp-config.php after installation.
                </p>
              </div>
            </div>
            <label className="flex min-h-[36px] items-center gap-2 text-sm font-medium text-slate-800 whitespace-nowrap shrink-0">
              <input
                type="checkbox"
                checked={config.recaptcha.enabled}
                onChange={(e) => updateRecaptcha({ enabled: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              <span>Enable Global Protection</span>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="pkg-recaptcha-version" className="block text-xs font-medium text-slate-700">
                Default reCAPTCHA Version
              </label>
              <select
                id="pkg-recaptcha-version"
                value={config.recaptcha.version}
                onChange={(e) =>
                  updateRecaptcha({ version: e.target.value as RecaptchaVersion })
                }
                className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="v3">reCAPTCHA v3 (Score-based)</option>
                <option value="v2_checkbox">reCAPTCHA v2 (Checkbox)</option>
                <option value="v2_invisible">reCAPTCHA v2 (Invisible Badge)</option>
              </select>
            </div>

            {config.recaptcha.version === 'v3' ? (
              <div>
                <label htmlFor="pkg-recaptcha-threshold" className="block text-xs font-medium text-slate-700 tabular-nums">
                  v3 Minimum Score ({config.recaptcha.scoreThreshold.toFixed(1)})
                </label>
                <input
                  id="pkg-recaptcha-threshold"
                  type="range"
                  min="0.1"
                  max="0.9"
                  step="0.1"
                  value={config.recaptcha.scoreThreshold}
                  onChange={(e) =>
                    updateRecaptcha({ scoreThreshold: Number(e.target.value) })
                  }
                  className="mt-2.5 w-full accent-blue-600"
                />
                <div className="mt-0.5 flex justify-between text-[11px] text-slate-400 tabular-nums">
                  <span>0.1 Lenient</span>
                  <span>0.5 Balanced</span>
                  <span>0.9 Strict</span>
                </div>
              </div>
            ) : (
              <div>
                <label htmlFor="pkg-recaptcha-theme" className="block text-xs font-medium text-slate-700">
                  Widget Theme
                </label>
                <select
                  id="pkg-recaptcha-theme"
                  value={config.recaptcha.theme}
                  onChange={(e) =>
                    updateRecaptcha({ theme: e.target.value as RecaptchaTheme })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </div>
            )}

            {config.recaptcha.version === 'v2_checkbox' ? (
              <div>
                <label htmlFor="pkg-recaptcha-size" className="block text-xs font-medium text-slate-700">
                  Checkbox Widget Size
                </label>
                <select
                  id="pkg-recaptcha-size"
                  value={config.recaptcha.size}
                  onChange={(e) =>
                    updateRecaptcha({ size: e.target.value as RecaptchaSize })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="normal">Normal</option>
                  <option value="compact">Compact</option>
                </select>
              </div>
            ) : (
              <div>
                <label htmlFor="pkg-recaptcha-badge" className="block text-xs font-medium text-slate-700">
                  Badge Position
                </label>
                <select
                  id="pkg-recaptcha-badge"
                  value={config.recaptcha.badgePosition}
                  onChange={(e) =>
                    updateRecaptcha({
                      badgePosition: e.target.value as RecaptchaBadgePosition,
                    })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="bottomright">Bottom Right</option>
                  <option value="bottomleft">Bottom Left</option>
                  <option value="inline">Inline</option>
                </select>
              </div>
            )}

            <div>
              <label htmlFor="pkg-recaptcha-creds" className="block text-xs font-medium text-slate-700">
                WordPress Key Provisioning
              </label>
              <select
                id="pkg-recaptcha-creds"
                value={config.recaptcha.credentialMode}
                onChange={(e) =>
                  updateRecaptcha({
                    credentialMode: e.target.value as RecaptchaCredentialMode,
                  })
                }
                className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="wp_admin">wp-admin Settings Page</option>
                <option value="wp_config">wp-config.php Constants</option>
              </select>
            </div>
          </div>

          {config.recaptcha.credentialMode === 'wp_config' && (
            <div className="rounded-lg border border-slate-200 bg-slate-900 p-4 text-slate-100">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-300">
                  Add to your WordPress <code className="font-mono text-white">wp-config.php</code> before deploying
                </span>
                <button
                  type="button"
                  onClick={handleCopySnippet}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap"
                >
                  {copiedSnippet ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Constants</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="mt-2 overflow-x-auto font-mono text-xs leading-relaxed text-emerald-300">
                <code>{wpConfigSnippet}</code>
              </pre>
            </div>
          )}
        </div>

        {/* Global Mailgun & SMTP Email Delivery Settings */}
        <div className="mt-5 border-t border-slate-200 pt-5 space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Mail className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" aria-hidden="true" />
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Global Email Delivery (Mailgun &amp; SMTP)
                </h3>
                <p className="text-xs text-slate-500">
                  Applies globally to all form notifications. Live Mailgun API keys and SMTP passwords are entered inside WordPress wp-admin or wp-config.php after plugin activation.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="pkg-mail-provider" className="block text-xs font-medium text-slate-700">
                Active Mail Transport
              </label>
              <select
                id="pkg-mail-provider"
                value={config.mailer.provider}
                onChange={(e) =>
                  updateMailer({ provider: e.target.value as MailProvider })
                }
                className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="mailgun">Mailgun REST API v3</option>
                <option value="smtp">Custom SMTP (PHPMailer)</option>
                <option value="wp_mail">WordPress Default wp_mail()</option>
              </select>
            </div>

            <div>
              <label htmlFor="pkg-mail-from-name" className="block text-xs font-medium text-slate-700">
                Default From Name
              </label>
              <input
                id="pkg-mail-from-name"
                type="text"
                value={config.mailer.fromName}
                onChange={(e) => updateMailer({ fromName: e.target.value })}
                className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="pkg-mail-from-email" className="block text-xs font-medium text-slate-700">
                Default From Email
              </label>
              <input
                id="pkg-mail-from-email"
                type="email"
                value={config.mailer.fromEmail}
                onChange={(e) => updateMailer({ fromEmail: e.target.value })}
                className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="pkg-mail-creds" className="block text-xs font-medium text-slate-700">
                WordPress Secret Provisioning
              </label>
              <select
                id="pkg-mail-creds"
                value={config.mailer.credentialMode}
                onChange={(e) =>
                  updateMailer({
                    credentialMode: e.target.value as MailCredentialMode,
                  })
                }
                className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="wp_admin">wp-admin Settings Page</option>
                <option value="wp_config">wp-config.php Constants</option>
              </select>
            </div>
          </div>

          {config.mailer.provider === 'mailgun' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label htmlFor="pkg-mg-region" className="block text-xs font-medium text-slate-700">
                  Mailgun API Region
                </label>
                <select
                  id="pkg-mg-region"
                  value={config.mailer.mailgun.region}
                  onChange={(e) =>
                    updateMailgun({ region: e.target.value as MailgunRegion })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="us">US Region (api.mailgun.net)</option>
                  <option value="eu">EU Region (api.eu.mailgun.net)</option>
                </select>
              </div>
              <div>
                <label htmlFor="pkg-mg-domain" className="block text-xs font-medium text-slate-700">
                  Verified Sending Domain
                </label>
                <input
                  id="pkg-mg-domain"
                  type="text"
                  value={config.mailer.mailgun.domain}
                  onChange={(e) => updateMailgun({ domain: e.target.value })}
                  placeholder="mg.example.com"
                  className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900"
                />
              </div>
              <div className="flex flex-col justify-end">
                <span className="text-xs font-medium text-slate-500">REST Endpoint</span>
                <code className="mt-1 truncate rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs text-slate-700">
                  {getMailgunEndpoint(
                    config.mailer.mailgun.region,
                    config.mailer.mailgun.domain
                  )}
                </code>
              </div>
            </div>
          )}

          {config.mailer.provider === 'smtp' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <div>
                <label htmlFor="pkg-smtp-host" className="block text-xs font-medium text-slate-700">
                  SMTP Host
                </label>
                <input
                  id="pkg-smtp-host"
                  type="text"
                  value={config.mailer.smtp.host}
                  onChange={(e) => updateSmtp({ host: e.target.value })}
                  placeholder="smtp.example.com"
                  className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="pkg-smtp-enc" className="block text-xs font-medium text-slate-700">
                  Encryption
                </label>
                <select
                  id="pkg-smtp-enc"
                  value={config.mailer.smtp.encryption}
                  onChange={(e) => {
                    const enc = e.target.value as SmtpEncryption;
                    updateSmtp({
                      encryption: enc,
                      port: getDefaultSmtpPort(enc),
                    });
                  }}
                  className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="tls">STARTTLS (Port 587)</option>
                  <option value="ssl">SSL / Implicit TLS (Port 465)</option>
                  <option value="none">None (Port 25)</option>
                </select>
              </div>
              <div>
                <label htmlFor="pkg-smtp-port" className="block text-xs font-medium text-slate-700">
                  SMTP Port
                </label>
                <input
                  id="pkg-smtp-port"
                  type="number"
                  min={1}
                  max={65535}
                  value={config.mailer.smtp.port}
                  onChange={(e) =>
                    updateSmtp({ port: Number(e.target.value) || 587 })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="pkg-smtp-user" className="block text-xs font-medium text-slate-700">
                  SMTP Username
                </label>
                <input
                  id="pkg-smtp-user"
                  type="text"
                  value={config.mailer.smtp.username}
                  onChange={(e) => updateSmtp({ username: e.target.value })}
                  placeholder="postmaster@example.com"
                  className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-700">
            <label className="flex min-h-[36px] items-center gap-2">
              <input
                type="checkbox"
                checked={config.mailer.forceFrom}
                onChange={(e) => updateMailer({ forceFrom: e.target.checked })}
              />
              <span>Force Global From Name &amp; Email</span>
            </label>
            <label className="flex min-h-[36px] items-center gap-2">
              <input
                type="checkbox"
                checked={config.mailer.fallbackToWpMail}
                onChange={(e) =>
                  updateMailer({ fallbackToWpMail: e.target.checked })
                }
              />
              <span>Automatic Fallback to wp_mail() on Error</span>
            </label>
            <label className="flex min-h-[36px] items-center gap-2">
              <input
                type="checkbox"
                checked={config.mailer.logEmails}
                onChange={(e) => updateMailer({ logEmails: e.target.checked })}
              />
              <span>Store Outgoing Email Delivery Logs</span>
            </label>
            {config.mailer.provider === 'mailgun' && (
              <>
                <label className="flex min-h-[36px] items-center gap-2">
                  <input
                    type="checkbox"
                    checked={config.mailer.mailgun.trackOpens}
                    onChange={(e) =>
                      updateMailgun({ trackOpens: e.target.checked })
                    }
                  />
                  <span>Mailgun Open Tracking</span>
                </label>
                <label className="flex min-h-[36px] items-center gap-2">
                  <input
                    type="checkbox"
                    checked={config.mailer.mailgun.trackClicks}
                    onChange={(e) =>
                      updateMailgun({ trackClicks: e.target.checked })
                    }
                  />
                  <span>Mailgun Click Tracking</span>
                </label>
              </>
            )}
            {config.mailer.provider === 'smtp' && (
              <>
                <label className="flex min-h-[36px] items-center gap-2">
                  <input
                    type="checkbox"
                    checked={config.mailer.smtp.auth}
                    onChange={(e) => updateSmtp({ auth: e.target.checked })}
                  />
                  <span>SMTP Authentication</span>
                </label>
                <label className="flex min-h-[36px] items-center gap-2">
                  <input
                    type="checkbox"
                    checked={config.mailer.smtp.autoTls}
                    onChange={(e) => updateSmtp({ autoTls: e.target.checked })}
                  />
                  <span>Auto-TLS</span>
                </label>
              </>
            )}
          </div>

          {config.mailer.credentialMode === 'wp_config' &&
            config.mailer.provider !== 'wp_mail' && (
              <div className="rounded-lg border border-slate-200 bg-slate-900 p-4 text-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-300">
                    Add to your WordPress <code className="font-mono text-white">wp-config.php</code> for{' '}
                    {config.mailer.provider === 'mailgun' ? 'Mailgun REST API' : 'SMTP Authentication'}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyMailSnippet}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap"
                  >
                    {copiedMailSnippet ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Constants</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="mt-2 overflow-x-auto font-mono text-xs leading-relaxed text-emerald-300">
                  <code>{wpMailConfigSnippet}</code>
                </pre>
              </div>
            )}
        </div>
      </section>

      {/* WordPress Admin Preview, Parity Check & Plugin Source Switcher */}
      <div className="space-y-4">
        <div
          role="tablist"
          aria-label="WordPress plugin inspection views"
          className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={bundleTab === 'preview'}
            onClick={() => setBundleTab('preview')}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              bundleTab === 'preview'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            <span>WP-Admin Live Preview</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={bundleTab === 'parity'}
            onClick={() => setBundleTab('parity')}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              bundleTab === 'parity'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Studio vs. WP Parity Check</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={bundleTab === 'source'}
            onClick={() => setBundleTab('source')}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
              bundleTab === 'source'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Plugin Source Code ({files.length} files)</span>
          </button>
        </div>

        {bundleTab === 'preview' && (
          <WpAdminPreview config={config} forms={forms} entries={entries} />
        )}

        {bundleTab === 'parity' && <WpParityMatrix config={config} />}

        {bundleTab === 'source' && (
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="rounded-lg border border-slate-200 bg-white p-4 lg:col-span-4">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Generated Plugin Architecture
              </h3>
              <ul className="mt-3 space-y-1">
                {files.map((file) => {
                  const isSelected = activeFile?.path === file.path;
                  return (
                    <li key={file.path}>
                      <button
                        type="button"
                        onClick={() => setSelectedPath(file.path)}
                        className={`flex min-h-[38px] w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-mono text-xs transition-colors ${
                          isSelected
                            ? 'bg-blue-50 font-semibold text-blue-700'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <FileCode2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{file.path}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {activeFile && (
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-900 text-slate-100 lg:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
                  <div>
                    <p className="font-mono text-xs font-semibold text-white">
                      {activeFile.path}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {activeFile.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyFile}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Source</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="max-h-[480px] overflow-auto p-4 font-mono text-xs leading-relaxed text-slate-200">
                  <code>{activeFile.content}</code>
                </pre>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
