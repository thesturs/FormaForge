import type { FormEntry, PluginBundleConfig, WordPressForm } from '../types/forms';
import { DEFAULT_PLUGIN_CONFIG, SEED_ENTRIES, SEED_FORMS } from './seedData';
import { normalizeStringValue } from './logicEngine';

const FORMS_KEY = 'formaforge_forms_v1';
const ENTRIES_KEY = 'formaforge_entries_v1';
const PLUGIN_CONFIG_KEY = 'formaforge_plugin_config_v1';

const pendingWrites = new Map<string, { value: unknown; timer: ReturnType<typeof setTimeout> }>();
let flushListenerAttached = false;

function writeNow(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function flushPendingStorageWrites(): void {
  for (const [key, entry] of pendingWrites.entries()) {
    clearTimeout(entry.timer);
    writeNow(key, entry.value);
  }
  pendingWrites.clear();
}

function scheduleStorageWrite(key: string, value: unknown, delayMs = 280): void {
  if (typeof window === 'undefined') return;
  if (!flushListenerAttached) {
    flushListenerAttached = true;
    window.addEventListener('pagehide', flushPendingStorageWrites);
    window.addEventListener('beforeunload', flushPendingStorageWrites);
  }
  const existing = pendingWrites.get(key);
  if (existing) {
    clearTimeout(existing.timer);
  }
  const timer = setTimeout(() => {
    pendingWrites.delete(key);
    writeNow(key, value);
  }, delayMs);
  pendingWrites.set(key, { value, timer });
}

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
  scheduleStorageWrite(FORMS_KEY, forms);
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
  scheduleStorageWrite(ENTRIES_KEY, entries);
}

export function loadPluginConfigFromStorage(): PluginBundleConfig {
  try {
    const raw = window.localStorage.getItem(PLUGIN_CONFIG_KEY);
    if (!raw) return DEFAULT_PLUGIN_CONFIG;
    const parsed = JSON.parse(raw) as Partial<PluginBundleConfig>;
    const isLegacyPreAntiSpam = !parsed.antiSpam;
    return {
      ...DEFAULT_PLUGIN_CONFIG,
      ...parsed,
      pluginVersion:
        parsed.pluginVersion === '1.4.0' ||
        parsed.pluginVersion === '1.5.0' ||
        parsed.pluginVersion === '1.6.0' ||
        parsed.pluginVersion === '1.7.0' ||
        parsed.pluginVersion === '1.8.0' ||
        parsed.pluginVersion === '1.9.0' ||
        parsed.pluginVersion === '1.10.0' ||
        parsed.pluginVersion === '1.10.1' ||
        parsed.pluginVersion === '1.11.0' ||
        parsed.pluginVersion === '1.12.0' ||
        parsed.pluginVersion === '1.13.0' ||
        parsed.pluginVersion === '1.13.1' ||
        parsed.pluginVersion === '1.13.2' ||
        !parsed.pluginVersion
          ? DEFAULT_PLUGIN_CONFIG.pluginVersion
          : parsed.pluginVersion,
      recaptcha: {
        ...DEFAULT_PLUGIN_CONFIG.recaptcha,
        ...(parsed.recaptcha ?? {}),
        ...(isLegacyPreAntiSpam ? { enabled: false } : {}),
      },
      antiSpam: {
        ...DEFAULT_PLUGIN_CONFIG.antiSpam,
        ...(parsed.antiSpam ?? {}),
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
      updater: {
        ...DEFAULT_PLUGIN_CONFIG.updater,
        ...(parsed.updater ?? {}),
      },
    };
  } catch {
    return DEFAULT_PLUGIN_CONFIG;
  }
}

export function savePluginConfigToStorage(config: PluginBundleConfig): void {
  scheduleStorageWrite(PLUGIN_CONFIG_KEY, config);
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

  const fieldsById = form ? new Map(form.fields.map((fld) => [fld.id, fld])) : null;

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
      const formField = fieldsById?.get(f.id);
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
