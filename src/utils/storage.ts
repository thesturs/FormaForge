import type { FormEntry, PluginBundleConfig, WordPressForm } from '../types/forms';
import { DEFAULT_PLUGIN_CONFIG, SEED_ENTRIES, SEED_FORMS } from './seedData';
import { normalizeStringValue } from './logicEngine';

const FORMS_KEY = 'formaforge_forms_v1';
const ENTRIES_KEY = 'formaforge_entries_v1';
const PLUGIN_CONFIG_KEY = 'formaforge_plugin_config_v1';

export function loadFormsFromStorage(): WordPressForm[] {
  try {
    const raw = window.localStorage.getItem(FORMS_KEY);
    if (!raw) return SEED_FORMS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // Fallback to seed forms
  }
  return SEED_FORMS;
}

export function saveFormsToStorage(forms: WordPressForm[]): void {
  try {
    window.localStorage.setItem(FORMS_KEY, JSON.stringify(forms));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadEntriesFromStorage(): FormEntry[] {
  try {
    const raw = window.localStorage.getItem(ENTRIES_KEY);
    if (!raw) return SEED_ENTRIES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Fallback to seed entries
  }
  return SEED_ENTRIES;
}

export function saveEntriesToStorage(entries: FormEntry[]): void {
  try {
    window.localStorage.setItem(ENTRIES_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPluginConfigFromStorage(): PluginBundleConfig {
  try {
    const raw = window.localStorage.getItem(PLUGIN_CONFIG_KEY);
    if (!raw) return DEFAULT_PLUGIN_CONFIG;
    const parsed = JSON.parse(raw) as Partial<PluginBundleConfig>;
    return {
      ...DEFAULT_PLUGIN_CONFIG,
      ...parsed,
      pluginVersion:
        parsed.pluginVersion === '1.4.0' ||
        parsed.pluginVersion === '1.5.0' ||
        parsed.pluginVersion === '1.6.0' ||
        parsed.pluginVersion === '1.7.0' ||
        parsed.pluginVersion === '1.8.0' ||
        !parsed.pluginVersion
          ? DEFAULT_PLUGIN_CONFIG.pluginVersion
          : parsed.pluginVersion,
      recaptcha: {
        ...DEFAULT_PLUGIN_CONFIG.recaptcha,
        ...(parsed.recaptcha ?? {}),
      },
      mailer: {
        ...DEFAULT_PLUGIN_CONFIG.mailer,
        ...(parsed.mailer ?? {}),
        mailgun: {
          ...DEFAULT_PLUGIN_CONFIG.mailer.mailgun,
          ...(parsed.mailer?.mailgun ?? {}),
        },
        smtp: {
          ...DEFAULT_PLUGIN_CONFIG.mailer.smtp,
          ...(parsed.mailer?.smtp ?? {}),
        },
      },
    };
  } catch {
    return DEFAULT_PLUGIN_CONFIG;
  }
}

export function savePluginConfigToStorage(config: PluginBundleConfig): void {
  try {
    window.localStorage.setItem(PLUGIN_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildEntriesCsv(entries: FormEntry[], form?: WordPressForm): string {
  const fieldIds = form
    ? form.fields
        .filter((f) => !['section', 'page_break', 'html', 'recaptcha'].includes(f.type))
        .map((f) => ({ id: f.id, label: f.label }))
    : Array.from(
        new Set(entries.flatMap((e) => Object.keys(e.values)))
      ).map((id) => ({ id, label: id }));

  const headers = [
    'Entry #',
    'Form',
    'Status',
    'Submitted At',
    'reCAPTCHA',
    'Email Delivery',
    'Total',
    ...fieldIds.map((f) => f.label),
  ];

  const rows = entries.map((entry) => [
    String(entry.entryNumber),
    entry.formTitle,
    entry.status,
    entry.submittedAt,
    entry.captchaResult
      ? `${entry.captchaResult.version}${typeof entry.captchaResult.score === 'number' ? ` (${entry.captchaResult.score.toFixed(1)})` : ' (passed)'}`
      : '—',
    entry.mailLogs && entry.mailLogs.length > 0
      ? entry.mailLogs
          .map((m) => `${m.provider}:${m.status}`)
          .join('; ')
      : '—',
    typeof entry.calculatedTotal === 'number' ? entry.calculatedTotal.toFixed(2) : '',
    ...fieldIds.map((f) => {
      const formField = form?.fields.find((fld) => fld.id === f.id);
      return normalizeStringValue(entry.values[f.id], formField);
    }),
  ]);

  return [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\n');
}

export function triggerFileDownload(
  content: BlobPart,
  filename: string,
  mimeType: string
): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
