import { useMemo, useState } from 'react';
import {
  Blocks,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  FileUp,
  Inbox,
  LayoutGrid,
  Mail,
  Monitor,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Tablet,
} from 'lucide-react';
import type {
  FormEntry,
  PluginBundleConfig,
  WordPressForm,
} from '../types/forms';
import {
  formatRepeaterRows,
  getMailgunEndpoint,
  isRepeaterRows,
} from '../utils/logicEngine';

type WpAdminScreen =
  | 'forms'
  | 'builder'
  | 'entries'
  | 'import'
  | 'recaptcha'
  | 'mailer'
  | 'block';

const BLOCK_ACCENT_SWATCHES = [
  { name: 'FormaForge Blue', hex: '#2563eb' },
  { name: 'Slate Ink', hex: '#0f172a' },
  { name: 'Emerald', hex: '#059669' },
  { name: 'Indigo', hex: '#7c3aed' },
  { name: 'Crimson', hex: '#dc2626' },
  { name: 'Amber', hex: '#d97706' },
];

const BLOCK_SURFACE_SWATCHES = [
  { name: 'Pure White', hex: '#ffffff' },
  { name: 'Soft Slate', hex: '#f8fafc' },
  { name: 'Cool Gray', hex: '#f1f5f9' },
  { name: 'Warm Cream', hex: '#fffbeb' },
  { name: 'Mint Tint', hex: '#ecfdf5' },
];

interface WpAdminPreviewProps {
  config: PluginBundleConfig;
  forms: WordPressForm[];
  entries: FormEntry[];
}

const WP_ADMIN_FIELD_TYPES: Array<{ type: string; label: string }> = [
  { type: 'text', label: 'Single Line Text' },
  { type: 'textarea', label: 'Paragraph Text' },
  { type: 'email', label: 'Email' },
  { type: 'phone', label: 'Phone' },
  { type: 'number', label: 'Number' },
  { type: 'website', label: 'Website URL' },
  { type: 'select', label: 'Dropdown' },
  { type: 'multiselect', label: 'Multi-Select' },
  { type: 'radio', label: 'Radio Buttons' },
  { type: 'checkbox', label: 'Checkboxes' },
  { type: 'name', label: 'Full Name' },
  { type: 'address', label: 'Address' },
  { type: 'date', label: 'Date' },
  { type: 'time', label: 'Time' },
  { type: 'file', label: 'File Upload' },
  { type: 'consent', label: 'GDPR Consent' },
  { type: 'product', label: 'Product / Pricing' },
  { type: 'quantity', label: 'Quantity' },
  { type: 'calculation', label: 'Calculated Total' },
  { type: 'rating', label: 'Star Rating' },
  { type: 'repeater', label: 'Repeater' },
  { type: 'recaptcha', label: 'Google reCAPTCHA' },
  { type: 'hidden', label: 'Hidden Field' },
  { type: 'section', label: 'Section Header' },
  { type: 'page_break', label: 'Page Break' },
  { type: 'html', label: 'Custom HTML' },
];

const WP_MENUS: Array<{
  id: WpAdminScreen;
  label: string;
  pageSlugSuffix: string;
  icon: typeof LayoutGrid;
}> = [
  { id: 'forms', label: 'All Forms', pageSlugSuffix: '', icon: ClipboardList },
  {
    id: 'builder',
    label: 'Form Builder',
    pageSlugSuffix: '-builder',
    icon: SlidersHorizontal,
  },
  { id: 'entries', label: 'Entries', pageSlugSuffix: '-entries', icon: Inbox },
  {
    id: 'import',
    label: 'Import / Export',
    pageSlugSuffix: '-import',
    icon: FileUp,
  },
  {
    id: 'recaptcha',
    label: 'reCAPTCHA',
    pageSlugSuffix: '-recaptcha',
    icon: ShieldCheck,
  },
  {
    id: 'mailer',
    label: 'Mail & SMTP',
    pageSlugSuffix: '-mailer',
    icon: Mail,
  },
  {
    id: 'block',
    label: 'Gutenberg Block',
    pageSlugSuffix: '-block',
    icon: Blocks,
  },
];

export function WpAdminPreview({
  config,
  forms,
  entries,
}: WpAdminPreviewProps) {
  const safeSlug =
    config.pluginSlug.replace(/[^a-z0-9-]/gi, '-').toLowerCase() || 'formaforge';
  const [screen, setScreen] = useState<WpAdminScreen>('forms');
  const [selectedFormId, setSelectedFormId] = useState<string>(
    forms[0]?.id ?? ''
  );
  const [selectedFieldId, setSelectedFieldId] = useState<string>(
    forms[0]?.fields[0]?.id ?? ''
  );
  const [inspectorTab, setInspectorTab] = useState<'field' | 'settings'>('field');
  const [settingsSubTab, setSettingsSubTab] = useState<
    'general' | 'recaptcha' | 'confirmations' | 'notifications' | 'webhooks'
  >('general');
  const [selectedEntryId, setSelectedEntryId] = useState<string>(
    entries[0]?.id ?? ''
  );
  const [entryFilterFormId, setEntryFilterFormId] = useState<string>('all');
  const [formSearch, setFormSearch] = useState<string>('');
  const [testEmailTo, setTestEmailTo] = useState<string>(
    config.mailer.fromEmail || 'admin@example.com'
  );
  const [testEmailNotice, setTestEmailNotice] = useState<string | null>(null);

  // Interactive Gutenberg Block API v3 Preview State
  const [blockFormId, setBlockFormId] = useState<string>(forms[0]?.id ?? '');
  const [blockShowTitle, setBlockShowTitle] = useState<boolean>(true);
  const [blockShowDescription, setBlockShowDescription] = useState<boolean>(true);
  const [blockAjax, setBlockAjax] = useState<boolean>(true);
  const [blockTheme, setBlockTheme] = useState<'default' | 'card' | 'minimal'>('default');
  const [blockAccent, setBlockAccent] = useState<string>('#2563eb');
  const [blockSurface, setBlockSurface] = useState<string>('#ffffff');
  const [blockRadius, setBlockRadius] = useState<number>(8);
  const [blockPadding, setBlockPadding] = useState<number>(24);
  const [blockAlign, setBlockAlign] = useState<'default' | 'wide' | 'full'>('default');
  const [blockViewport, setBlockViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [blockCopied, setBlockCopied] = useState<boolean>(false);

  const activeForm =
    forms.find((f) => f.id === selectedFormId) ?? forms[0] ?? null;

  const blockForm =
    forms.find((f) => f.id === blockFormId) ?? forms[0] ?? null;

  const activeField =
    activeForm?.fields.find((f) => f.id === selectedFieldId) ??
    activeForm?.fields[0] ??
    null;

  const filteredForms = useMemo(() => {
    const q = formSearch.trim().toLowerCase();
    if (!q) return forms;
    return forms.filter(
      (f) =>
        f.title.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q) ||
        f.source.toLowerCase().includes(q)
    );
  }, [forms, formSearch]);

  const filteredEntries = useMemo(() => {
    if (entryFilterFormId === 'all') return entries;
    return entries.filter((e) => e.formId === entryFilterFormId);
  }, [entries, entryFilterFormId]);

  const activeEntry =
    filteredEntries.find((e) => e.id === selectedEntryId) ??
    filteredEntries[0] ??
    null;

  const allMailLogs = useMemo(() => {
    return entries
      .flatMap((entry) =>
        (entry.mailLogs ?? []).map((log) => ({
          ...log,
          formTitle: entry.formTitle,
          entryId: entry.id,
        }))
      )
      .slice(0, 12);
  }, [entries]);

  const activeMenu = WP_MENUS.find((m) => m.id === screen) ?? WP_MENUS[0];
  const currentWpUrl =
    screen === 'block'
      ? 'https://yoursite.example/wp-admin/post.php?post=42&action=edit'
      : `https://yoursite.example/wp-admin/admin.php?page=${safeSlug}${activeMenu.pageSlugSuffix}`;

  const blockMarkup = useMemo(() => {
    const attrs: Record<string, string | number | boolean> = {};
    if (blockForm) attrs.formId = blockForm.numericId;
    if (!blockShowTitle) attrs.showTitle = false;
    if (!blockShowDescription) attrs.showDescription = false;
    if (!blockAjax) attrs.ajaxSubmit = false;
    if (blockTheme !== 'default') attrs.themeStyle = blockTheme;
    if (blockAccent !== '#2563eb') attrs.accentColor = blockAccent;
    if (blockSurface !== '#ffffff') attrs.surfaceColor = blockSurface;
    if (blockRadius !== 8) attrs.borderRadius = blockRadius;
    if (blockPadding !== 24) attrs.containerPadding = blockPadding;
    if (blockAlign !== 'default') attrs.align = blockAlign;
    const json = Object.keys(attrs).length > 0 ? ` ${JSON.stringify(attrs)}` : '';
    return `<!-- wp:${safeSlug}/form${json} /-->`;
  }, [
    safeSlug,
    blockForm,
    blockShowTitle,
    blockShowDescription,
    blockAjax,
    blockTheme,
    blockAccent,
    blockSurface,
    blockRadius,
    blockPadding,
    blockAlign,
  ]);

  const handleCopyBlockMarkup = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(blockMarkup).catch(() => {
        // Ignore clipboard errors in restricted frames
      });
    }
    setBlockCopied(true);
    setTimeout(() => setBlockCopied(false), 2000);
  };

  const resetBlockStyles = () => {
    setBlockTheme('default');
    setBlockAccent('#2563eb');
    setBlockSurface('#ffffff');
    setBlockRadius(8);
    setBlockPadding(24);
    setBlockAlign('default');
  };

  const openFormInBuilder = (form: WordPressForm) => {
    setSelectedFormId(form.id);
    setSelectedFieldId(form.fields[0]?.id ?? '');
    setInspectorTab('field');
    setScreen('builder');
  };

  const openFormEntries = (formId: string) => {
    setEntryFilterFormId(formId);
    const matching = entries.find((e) => e.formId === formId);
    if (matching) setSelectedEntryId(matching.id);
    setScreen('entries');
  };

  const handleSimulatedTestMail = () => {
    const target =
      testEmailTo.trim() || config.mailer.fromEmail || 'admin@example.com';
    const via =
      config.mailer.provider === 'mailgun'
        ? `Mailgun (${config.mailer.mailgun.region.toUpperCase()})`
        : config.mailer.provider === 'smtp'
          ? `SMTP (${config.mailer.smtp.host || 'smtp.example.com'}:${config.mailer.smtp.port})`
          : 'WordPress wp_mail()';
    setTestEmailNotice(
      `Preview check: ${config.pluginName} inside wp-admin dispatches a live test message to ${target} via ${via} using POST /wp-json/${safeSlug}/v1/settings/mailer/test.`
    );
  };

  return (
    <section
      aria-label="Interactive WordPress Admin Preview"
      className="overflow-hidden rounded-lg border border-slate-300 bg-[#f0f0f1]"
    >
      {/* Simulated WordPress Admin Top Bar (#1d2327) */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1d2327] px-3 py-2 text-xs text-[#f0f0f1]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-semibold text-white whitespace-nowrap">
            WordPress {config.testedUpTo}
          </span>
          <span className="text-slate-500" aria-hidden="true">
            /
          </span>
          <span className="truncate font-mono text-[11px] text-slate-300">
            {currentWpUrl}
          </span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-300 tabular-nums whitespace-nowrap">
          <span>
            {config.pluginName} v{config.pluginVersion}
          </span>
          <span>Zero-Build SPA</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* WordPress Left Admin Menu Rail (#1d2327) */}
        <nav
          aria-label="WordPress Admin Plugin Menu"
          className="bg-[#1d2327] text-[#f0f0f1] lg:col-span-2 lg:min-h-[560px]"
        >
          <div className="border-b border-[#2c3338] px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {config.pluginName}
          </div>
          <div className="flex overflow-x-auto lg:flex-col">
            {WP_MENUS.map((item) => {
              const Icon = item.icon;
              const isActive = screen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setScreen(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex min-h-[40px] items-center gap-2 px-3 py-2 text-left text-xs font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? 'bg-[#2271b1] text-white'
                      : 'text-[#dcdcde] hover:bg-[#2c3338] hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* WordPress Admin Content Canvas (#f0f0f1) */}
        <div className="p-4 sm:p-5 lg:col-span-10">
          {/* SCREEN 1: ALL FORMS */}
          {screen === 'forms' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#1d2327]">
                    {config.pluginName} &mdash; All Forms
                  </h3>
                  <p className="text-xs text-[#50575e]">
                    Native wp-admin library backed by{' '}
                    <code className="font-mono">/wp-json/{safeSlug}/v1/forms</code>.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="search"
                    value={formSearch}
                    onChange={(e) => setFormSearch(e.target.value)}
                    placeholder="Filter forms..."
                    aria-label="Filter WordPress forms"
                    className="min-h-[36px] rounded border border-[#8c8f94] bg-white px-2.5 py-1 text-xs text-[#1d2327]"
                  />
                  <button
                    type="button"
                    onClick={() => setScreen('builder')}
                    className="min-h-[36px] rounded bg-[#2271b1] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#135e96] whitespace-nowrap"
                  >
                    Open Form Builder
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto rounded border border-[#c3c4c7] bg-white">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#c3c4c7] bg-[#f6f7f7] text-[#1d2327]">
                      <th className="px-3 py-2 font-semibold">Form Title</th>
                      <th className="px-3 py-2 font-semibold">Shortcode</th>
                      <th className="px-3 py-2 font-semibold">Fields</th>
                      <th className="px-3 py-2 font-semibold">reCAPTCHA</th>
                      <th className="px-3 py-2 font-semibold">Entries</th>
                      <th className="px-3 py-2 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#dcdcde]">
                    {filteredForms.map((form) => {
                      const entryCount = entries.filter(
                        (e) => e.formId === form.id
                      ).length;
                      const rcMode = form.settings.recaptcha?.mode ?? 'inherit';
                      const rcLabel =
                        rcMode === 'disabled'
                          ? 'Disabled'
                          : rcMode === 'custom'
                            ? `Custom (${form.settings.recaptcha?.version ?? config.recaptcha.version})`
                            : config.recaptcha.enabled
                              ? `Global (${config.recaptcha.version})`
                              : 'Off (Global)';
                      return (
                        <tr key={form.id} className="hover:bg-[#f6f7f7]">
                          <td className="px-3 py-2.5">
                            <button
                              type="button"
                              onClick={() => openFormInBuilder(form)}
                              className="font-semibold text-[#2271b1] hover:underline text-left"
                            >
                              {form.title}
                            </button>
                            <div className="mt-0.5 text-[11px] text-[#50575e]">
                              Source: {form.source}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-mono text-[11px] text-[#1d2327] whitespace-nowrap">
                            [{safeSlug} id=&quot;{form.numericId}&quot;]
                          </td>
                          <td className="px-3 py-2.5 text-[#1d2327] tabular-nums">
                            {form.fields.length}
                          </td>
                          <td className="px-3 py-2.5 text-[#50575e] whitespace-nowrap">
                            {rcLabel}
                          </td>
                          <td className="px-3 py-2.5 tabular-nums">
                            <button
                              type="button"
                              onClick={() => openFormEntries(form.id)}
                              className="font-medium text-[#2271b1] hover:underline"
                            >
                              {entryCount}
                            </button>
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openFormInBuilder(form)}
                              className="rounded border border-[#2271b1] bg-white px-2.5 py-1 text-[11px] font-medium text-[#2271b1] hover:bg-[#f0f6fc]"
                            >
                              Edit
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SCREEN 2: 3-COLUMN FORM BUILDER */}
          {screen === 'builder' && activeForm && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#c3c4c7] bg-white px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    htmlFor="wp-prev-form-select"
                    className="text-xs font-semibold text-[#1d2327]"
                  >
                    Editing Form:
                  </label>
                  <select
                    id="wp-prev-form-select"
                    value={activeForm.id}
                    onChange={(e) => {
                      const next = forms.find((f) => f.id === e.target.value);
                      if (next) {
                        setSelectedFormId(next.id);
                        setSelectedFieldId(next.fields[0]?.id ?? '');
                      }
                    }}
                    className="min-h-[34px] rounded border border-[#8c8f94] bg-white px-2 py-1 text-xs font-medium text-[#1d2327]"
                  >
                    {forms.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.title} ({f.fields.length} fields)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2 text-xs text-[#50575e] tabular-nums">
                  <span>
                    {WP_ADMIN_FIELD_TYPES.length} field types native in wp-admin
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
                {/* Left: Field Palette */}
                <div className="rounded border border-[#c3c4c7] bg-white p-3 xl:col-span-3">
                  <h4 className="text-xs font-semibold text-[#1d2327]">
                    Add Fields ({WP_ADMIN_FIELD_TYPES.length})
                  </h4>
                  <p className="mt-0.5 text-[11px] text-[#50575e]">
                    All Standard, Advanced &amp; Pricing fields included in WordPress.
                  </p>
                  <div className="mt-2.5 grid grid-cols-2 gap-1.5 max-h-[380px] overflow-y-auto pr-1">
                    {WP_ADMIN_FIELD_TYPES.map((item) => (
                      <div
                        key={item.type}
                        className="rounded border border-[#dcdcde] bg-[#f6f7f7] px-2 py-1.5 text-[11px] font-medium text-[#1d2327] truncate"
                        title={`${item.label} (${item.type})`}
                      >
                        {item.label}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Center: Form Canvas */}
                <div className="rounded border border-[#c3c4c7] bg-white p-3 xl:col-span-5">
                  <div className="flex items-center justify-between border-b border-[#dcdcde] pb-2">
                    <div>
                      <h4 className="text-xs font-semibold text-[#1d2327]">
                        {activeForm.title}
                      </h4>
                      <p className="text-[11px] text-[#50575e]">
                        Click any field to inspect its wp-admin editor controls
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-[#50575e] tabular-nums">
                      {activeForm.fields.length} fields
                    </span>
                  </div>
                  <div className="mt-2.5 space-y-1.5 max-h-[380px] overflow-y-auto pr-1">
                    {activeForm.fields.map((field) => {
                      const isSelected = activeField?.id === field.id;
                      const hasLogic = Boolean(field.conditionalLogic?.enabled);
                      return (
                        <button
                          key={field.id}
                          type="button"
                          onClick={() => {
                            setSelectedFieldId(field.id);
                            setInspectorTab('field');
                          }}
                          className={`flex w-full items-center justify-between rounded border px-2.5 py-2 text-left text-xs transition-colors ${
                            isSelected
                              ? 'border-[#2271b1] bg-[#f0f6fc]'
                              : 'border-[#dcdcde] bg-white hover:bg-[#f6f7f7]'
                          }`}
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-[#1d2327]">
                              {field.label}
                              {field.required ? ' *' : ''}
                            </span>
                            <div className="mt-0.5 flex flex-wrap gap-2 text-[11px] text-[#50575e]">
                              <span className="font-mono">{field.type}</span>
                              <span>Width: {field.width}</span>
                              {hasLogic && (
                                <span className="font-medium text-[#2271b1]">
                                  Logic ({field.conditionalLogic?.rules.length ?? 0})
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="font-mono text-[10px] text-[#646970]">
                            {field.id}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right: Field Inspector & Form Settings */}
                <div className="rounded border border-[#c3c4c7] bg-white p-3 xl:col-span-4">
                  <div className="flex border-b border-[#dcdcde]">
                    <button
                      type="button"
                      onClick={() => setInspectorTab('field')}
                      className={`min-h-[34px] flex-1 border-b-2 px-2 py-1.5 text-xs font-semibold ${
                        inspectorTab === 'field'
                          ? 'border-[#2271b1] text-[#2271b1]'
                          : 'border-transparent text-[#50575e]'
                      }`}
                    >
                      Field Inspector
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectorTab('settings')}
                      className={`min-h-[34px] flex-1 border-b-2 px-2 py-1.5 text-xs font-semibold ${
                        inspectorTab === 'settings'
                          ? 'border-[#2271b1] text-[#2271b1]'
                          : 'border-transparent text-[#50575e]'
                      }`}
                    >
                      Form Settings
                    </button>
                  </div>

                  {inspectorTab === 'field' && activeField && (
                    <div className="mt-3 space-y-2.5 text-xs">
                      <div>
                        <span className="block text-[11px] font-medium text-[#50575e]">
                          Field Label &amp; Type
                        </span>
                        <p className="mt-0.5 font-semibold text-[#1d2327]">
                          {activeField.label}{' '}
                          <span className="font-mono font-normal text-[#50575e]">
                            ({activeField.type})
                          </span>
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-2 border-t border-[#f0f0f1] pt-2">
                        <div>
                          <span className="block text-[11px] text-[#50575e]">Required</span>
                          <span className="font-medium text-[#1d2327]">
                            {activeField.required ? 'Yes' : 'No'}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[11px] text-[#50575e]">Grid Width</span>
                          <span className="font-medium text-[#1d2327]">
                            {activeField.width}
                          </span>
                        </div>
                      </div>
                      {activeField.choices && activeField.choices.length > 0 && (
                        <div className="border-t border-[#f0f0f1] pt-2">
                          <span className="block text-[11px] font-medium text-[#50575e]">
                            Choices &amp; Pricing ({activeField.choices.length})
                          </span>
                          <ul className="mt-1 space-y-1">
                            {activeField.choices.slice(0, 4).map((ch, idx) => (
                              <li
                                key={`${ch.value}-${idx}`}
                                className="flex items-center justify-between text-[11px] text-[#1d2327]"
                              >
                                <span className="truncate">{ch.label}</span>
                                <span className="font-mono text-[#50575e] tabular-nums">
                                  {typeof ch.price === 'number' ? `$${ch.price}` : ch.value}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {activeField.type === 'repeater' && (
                        <div className="border-t border-[#f0f0f1] pt-2">
                          <span className="block text-[11px] font-medium text-[#50575e]">
                            Repeater Columns ({activeField.repeaterFields?.length ?? 0}) · Min {activeField.repeaterMinRows ?? 1} / Max {activeField.repeaterMaxRows ?? 10}
                          </span>
                          <ul className="mt-1 space-y-1">
                            {(activeField.repeaterFields ?? []).map((sf) => (
                              <li
                                key={sf.id}
                                className="flex items-center justify-between text-[11px] text-[#1d2327]"
                              >
                                <span className="truncate">
                                  {sf.label}
                                  {sf.required ? ' *' : ''}
                                </span>
                                <span className="font-mono text-[#50575e]">
                                  {sf.type}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {activeField.calculationFormula && (
                        <div className="border-t border-[#f0f0f1] pt-2">
                          <span className="block text-[11px] font-medium text-[#50575e]">
                            Calculation Formula
                          </span>
                          <code className="mt-1 block rounded bg-[#f6f7f7] p-1.5 font-mono text-[11px] text-[#1d2327]">
                            {activeField.calculationFormula}
                          </code>
                        </div>
                      )}
                      <div className="border-t border-[#f0f0f1] pt-2">
                        <span className="block text-[11px] font-medium text-[#50575e]">
                          Conditional Logic (8 operators in wp-admin)
                        </span>
                        <p className="mt-0.5 text-[11px] text-[#1d2327]">
                          {activeField.conditionalLogic?.enabled
                            ? `${activeField.conditionalLogic.action.toUpperCase()} when ${activeField.conditionalLogic.logicType.toUpperCase()} of ${activeField.conditionalLogic.rules.length} rule(s) match`
                            : 'Always visible (editable in wp-admin Field Inspector)'}
                        </p>
                      </div>
                    </div>
                  )}

                  {inspectorTab === 'settings' && (
                    <div className="mt-3 space-y-2.5 text-xs">
                      <div className="flex flex-wrap gap-1">
                        {(
                          [
                            ['general', 'General'],
                            ['recaptcha', 'reCAPTCHA'],
                            ['confirmations', 'Confirmations'],
                            ['notifications', 'Notifications'],
                            ['webhooks', 'Webhooks'],
                          ] as const
                        ).map(([tabKey, label]) => (
                          <button
                            key={tabKey}
                            type="button"
                            onClick={() => setSettingsSubTab(tabKey)}
                            className={`rounded border px-2 py-1 text-[11px] font-medium ${
                              settingsSubTab === tabKey
                                ? 'border-[#2271b1] bg-[#2271b1] text-white'
                                : 'border-[#c3c4c7] bg-[#f6f7f7] text-[#1d2327]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>

                      {settingsSubTab === 'general' && (
                        <div className="space-y-1.5 text-[11px] text-[#1d2327]">
                          <p>
                            <strong>Submit Button:</strong>{' '}
                            {activeForm.settings.submitButtonText}
                          </p>
                          <p>
                            <strong>Honeypot Spam Guard:</strong>{' '}
                            {activeForm.settings.honeypotEnabled ? 'Enabled' : 'Disabled'}
                          </p>
                          <p>
                            <strong>Save &amp; Continue:</strong>{' '}
                            {activeForm.settings.saveAndContinue ? 'Enabled' : 'Disabled'}
                          </p>
                          <p>
                            <strong>Entry Limit:</strong>{' '}
                            {activeForm.settings.limitEntries
                              ? activeForm.settings.maxEntries
                              : 'Unlimited'}
                          </p>
                        </div>
                      )}

                      {settingsSubTab === 'recaptcha' && (
                        <div className="space-y-1.5 text-[11px] text-[#1d2327]">
                          <p>
                            <strong>Form Policy:</strong>{' '}
                            {activeForm.settings.recaptcha?.mode ?? 'inherit'}
                          </p>
                          <p>
                            <strong>Version:</strong>{' '}
                            {activeForm.settings.recaptcha?.mode === 'custom'
                              ? activeForm.settings.recaptcha.version ?? config.recaptcha.version
                              : config.recaptcha.version}
                          </p>
                          <p>
                            <strong>Action Name:</strong>{' '}
                            <code className="font-mono">
                              {activeForm.settings.recaptcha?.actionName || 'submit_form'}
                            </code>
                          </p>
                        </div>
                      )}

                      {settingsSubTab === 'confirmations' && (
                        <div className="space-y-1.5 text-[11px] text-[#1d2327]">
                          {activeForm.confirmations.map((c) => (
                            <div
                              key={c.id}
                              className="rounded border border-[#dcdcde] bg-[#f6f7f7] p-2"
                            >
                              <div className="font-semibold">
                                {c.name} ({c.type})
                              </div>
                              <p className="mt-0.5 text-[#50575e]">
                                {c.type === 'redirect' ? c.redirectUrl : c.message}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      {settingsSubTab === 'notifications' && (
                        <div className="space-y-1.5 text-[11px] text-[#1d2327]">
                          {activeForm.notifications.map((n) => (
                            <div
                              key={n.id}
                              className="rounded border border-[#dcdcde] bg-[#f6f7f7] p-2"
                            >
                              <div className="font-semibold">
                                {n.name} &mdash; {n.active ? 'Active' : 'Paused'}
                              </div>
                              <p className="mt-0.5 font-mono text-[10px] text-[#50575e]">
                                To: {n.to} · Subject: {n.subject}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      {settingsSubTab === 'webhooks' && (
                        <div className="space-y-1.5 text-[11px] text-[#1d2327]">
                          {activeForm.webhooks.length === 0 ? (
                            <p className="text-[#50575e]">
                              No webhooks attached yet. Add HTTP/HTTPS webhooks inside wp-admin Form Settings.
                            </p>
                          ) : (
                            activeForm.webhooks.map((w) => (
                              <div
                                key={w.id}
                                className="rounded border border-[#dcdcde] bg-[#f6f7f7] p-2"
                              >
                                <div className="font-semibold">
                                  {w.name} ({w.method})
                                </div>
                                <p className="mt-0.5 truncate font-mono text-[10px] text-[#50575e]">
                                  {w.url}
                                </p>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SCREEN 3: ENTRIES LEDGER */}
          {screen === 'entries' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#1d2327]">
                    Entries Ledger &amp; Delivery Audit
                  </h3>
                  <p className="text-xs text-[#50575e]">
                    Manage submissions, star/spam moderation, CSV export, and per-entry email logs in wp-admin.
                  </p>
                </div>
                <select
                  aria-label="Filter WordPress entries by form"
                  value={entryFilterFormId}
                  onChange={(e) => setEntryFilterFormId(e.target.value)}
                  className="min-h-[34px] rounded border border-[#8c8f94] bg-white px-2.5 py-1 text-xs text-[#1d2327]"
                >
                  <option value="all">All Forms ({entries.length})</option>
                  {forms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                <div className="rounded border border-[#c3c4c7] bg-white lg:col-span-5">
                  <div className="border-b border-[#dcdcde] bg-[#f6f7f7] px-3 py-2 text-xs font-semibold text-[#1d2327] tabular-nums">
                    {filteredEntries.length} Recorded Submissions
                  </div>
                  <div className="divide-y divide-[#dcdcde] max-h-[360px] overflow-y-auto">
                    {filteredEntries.map((entry) => {
                      const isSel = activeEntry?.id === entry.id;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => setSelectedEntryId(entry.id)}
                          className={`w-full px-3 py-2.5 text-left text-xs transition-colors ${
                            isSel ? 'bg-[#f0f6fc]' : 'hover:bg-[#f6f7f7]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#1d2327] truncate">
                              {entry.formTitle}
                            </span>
                            <span className="font-mono text-[10px] text-[#50575e] tabular-nums">
                              {entry.status}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center justify-between text-[11px] text-[#50575e] tabular-nums">
                            <span>{new Date(entry.submittedAt).toLocaleDateString()}</span>
                            <span>{entry.mailLogs?.length ?? 0} mail log(s)</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded border border-[#c3c4c7] bg-white p-3.5 lg:col-span-7">
                  {activeEntry ? (
                    <div className="space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dcdcde] pb-2">
                        <div>
                          <h4 className="font-semibold text-[#1d2327]">
                            {activeEntry.formTitle}
                          </h4>
                          <p className="text-[11px] text-[#50575e] tabular-nums">
                            Entry #{activeEntry.entryNumber} · Submitted{' '}
                            {new Date(activeEntry.submittedAt).toLocaleString()}
                          </p>
                        </div>
                        {activeEntry.captchaResult && (
                          <span className="font-mono text-[11px] text-[#1d2327] tabular-nums">
                            reCAPTCHA: {activeEntry.captchaResult.version}
                            {typeof activeEntry.captchaResult.score === 'number'
                              ? ` (${activeEntry.captchaResult.score.toFixed(2)})`
                              : ''}
                          </span>
                        )}
                      </div>

                      <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {Object.entries(activeEntry.values).map(([k, v]) => (
                          <div
                            key={k}
                            className={`rounded border border-[#f0f0f1] bg-[#f6f7f7] p-2 ${
                              isRepeaterRows(v) ? 'sm:col-span-2' : ''
                            }`}
                          >
                            <dt className="font-mono text-[10px] text-[#50575e]">{k}</dt>
                            <dd className="mt-0.5 font-medium text-[#1d2327] break-words">
                              {isRepeaterRows(v)
                                ? formatRepeaterRows(v) || '—'
                                : Array.isArray(v)
                                  ? v.join(', ')
                                  : String(v || '—')}
                            </dd>
                          </div>
                        ))}
                      </dl>

                      {activeEntry.mailLogs && activeEntry.mailLogs.length > 0 && (
                        <div className="border-t border-[#dcdcde] pt-2.5">
                          <h5 className="font-semibold text-[#1d2327]">
                            Email Delivery Logs ({activeEntry.mailLogs.length})
                          </h5>
                          <div className="mt-1.5 space-y-1.5">
                            {activeEntry.mailLogs.map((log) => (
                              <div
                                key={log.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#dcdcde] px-2.5 py-1.5 text-[11px]"
                              >
                                <span className="font-medium text-[#1d2327]">
                                  To: {log.to} &mdash; {log.subject}
                                </span>
                                <span className="font-mono text-[#2271b1]">
                                  {log.provider} · {log.status}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-[#50575e]">
                      No entries recorded for this filter.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SCREEN 4: IMPORT / EXPORT */}
          {screen === 'import' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded border border-[#c3c4c7] bg-white p-4 space-y-3">
                <h3 className="font-display text-sm font-semibold text-[#1d2327]">
                  Native Plugin Migration Importer
                </h3>
                <p className="text-xs text-[#50575e]">
                  Inside WordPress Admin, upload or paste JSON exports directly from Gravity Forms, WPForms, Forminator, or FormaForge Studio. Fields, choices, conditional logic, and reCAPTCHA rules auto-convert in PHP via{' '}
                  <code className="font-mono">POST /wp-json/{safeSlug}/v1/import</code>.
                </p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {[
                    'Gravity Forms (.json)',
                    'WPForms (.json)',
                    'Forminator (.json)',
                    'FormaForge Bundle (.json)',
                  ].map((src) => (
                    <div
                      key={src}
                      className="flex items-center gap-1.5 rounded border border-[#dcdcde] bg-[#f6f7f7] px-2.5 py-2 font-medium text-[#1d2327]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      <span>{src}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded border border-[#c3c4c7] bg-white p-4 space-y-3">
                <h3 className="font-display text-sm font-semibold text-[#1d2327]">
                  Portable Form Bundle Export
                </h3>
                <p className="text-xs text-[#50575e]">
                  Export all {forms.length} WordPress forms as a single portable JSON bundle via{' '}
                  <code className="font-mono">GET /wp-json/{safeSlug}/v1/export</code> to migrate between staging and production WordPress sites or back into FormaForge Studio.
                </p>
                <div className="flex items-center gap-2 rounded border border-[#dcdcde] bg-[#f6f7f7] px-3 py-2 text-xs text-[#1d2327]">
                  <Download className="h-4 w-4 text-[#2271b1] shrink-0" />
                  <span>
                    Ready to bundle {forms.length} forms on plugin activation (
                    {config.includeWorkspaceForms ? 'Enabled' : 'Disabled'})
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* SCREEN 5: RECAPTCHA SETTINGS */}
          {screen === 'recaptcha' && (
            <div className="rounded border border-[#c3c4c7] bg-white p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dcdcde] pb-3">
                <div>
                  <h3 className="font-display text-sm font-semibold text-[#1d2327]">
                    Google reCAPTCHA Global Settings (wp-admin)
                  </h3>
                  <p className="text-xs text-[#50575e]">
                    Managed via{' '}
                    <code className="font-mono">
                      POST /wp-json/{safeSlug}/v1/settings/recaptcha
                    </code>{' '}
                    with automatic <code className="font-mono">wp-config.php</code> constant override support.
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-[#2271b1]">
                  {config.recaptcha.enabled ? 'Protection Active' : 'Protection Disabled'}
                </span>
              </div>

              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                <div className="rounded border border-[#dcdcde] bg-[#f6f7f7] p-3">
                  <dt className="text-[#50575e]">Default Version</dt>
                  <dd className="mt-1 font-semibold text-[#1d2327]">
                    {config.recaptcha.version}
                  </dd>
                </div>
                <div className="rounded border border-[#dcdcde] bg-[#f6f7f7] p-3">
                  <dt className="text-[#50575e]">v3 Score Threshold</dt>
                  <dd className="mt-1 font-semibold text-[#1d2327] tabular-nums">
                    {config.recaptcha.scoreThreshold.toFixed(1)}
                  </dd>
                </div>
                <div className="rounded border border-[#dcdcde] bg-[#f6f7f7] p-3">
                  <dt className="text-[#50575e]">Theme / Size / Badge</dt>
                  <dd className="mt-1 font-semibold text-[#1d2327]">
                    {config.recaptcha.theme} · {config.recaptcha.size} ·{' '}
                    {config.recaptcha.badgePosition}
                  </dd>
                </div>
                <div className="rounded border border-[#dcdcde] bg-[#f6f7f7] p-3 sm:col-span-2 lg:col-span-3">
                  <dt className="text-[#50575e]">Credential Storage Policy</dt>
                  <dd className="mt-1 font-medium text-[#1d2327]">
                    {config.recaptcha.credentialMode === 'wp_config'
                      ? 'Locked to wp-config.php constants (Site & Secret key inputs read-only in wp-admin).'
                      : 'Editable directly in wp-admin; secret key is masked on read and never returned to the browser.'}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {/* SCREEN 6: MAIL & SMTP SETTINGS + DELIVERY LOG */}
          {screen === 'mailer' && (
            <div className="space-y-4">
              <div className="rounded border border-[#c3c4c7] bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dcdcde] pb-2.5">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-[#1d2327]">
                      Global Mailgun &amp; SMTP Delivery (wp-admin)
                    </h3>
                    <p className="text-xs text-[#50575e]">
                      Configured via{' '}
                      <code className="font-mono">
                        POST /wp-json/{safeSlug}/v1/settings/mailer
                      </code>
                      .
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#2271b1]">
                    Provider: {config.mailer.provider.toUpperCase()}
                  </span>
                </div>

                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                  <div className="rounded border border-[#dcdcde] bg-[#f6f7f7] p-2.5">
                    <dt className="text-[#50575e]">Global Sender</dt>
                    <dd className="mt-1 font-semibold text-[#1d2327]">
                      {config.mailer.fromName} &lt;{config.mailer.fromEmail}&gt;
                    </dd>
                  </div>
                  <div className="rounded border border-[#dcdcde] bg-[#f6f7f7] p-2.5">
                    <dt className="text-[#50575e]">
                      {config.mailer.provider === 'mailgun'
                        ? 'Mailgun REST Endpoint'
                        : 'SMTP Transport'}
                    </dt>
                    <dd className="mt-1 truncate font-mono text-[11px] font-medium text-[#1d2327]">
                      {config.mailer.provider === 'mailgun'
                        ? getMailgunEndpoint(
                            config.mailer.mailgun.region,
                            config.mailer.mailgun.domain
                          )
                        : config.mailer.provider === 'smtp'
                          ? `${config.mailer.smtp.host}:${config.mailer.smtp.port} (${config.mailer.smtp.encryption.toUpperCase()})`
                          : 'WordPress wp_mail()'}
                    </dd>
                  </div>
                  <div className="rounded border border-[#dcdcde] bg-[#f6f7f7] p-2.5">
                    <dt className="text-[#50575e]">Resilience &amp; Audit</dt>
                    <dd className="mt-1 font-medium text-[#1d2327]">
                      Fallback: {config.mailer.fallbackToWpMail ? 'wp_mail() On' : 'Off'} ·
                      Logs: {config.mailer.logEmails ? 'Enabled' : 'Off'}
                    </dd>
                  </div>
                </dl>

                {/* Test Email Preview Control */}
                <div className="flex flex-wrap items-end gap-2 border-t border-[#dcdcde] pt-3">
                  <div className="min-w-[220px] flex-1">
                    <label
                      htmlFor="wp-prev-test-email"
                      className="block text-[11px] font-medium text-[#50575e]"
                    >
                      Live Test Email Tool (wp-admin)
                    </label>
                    <input
                      id="wp-prev-test-email"
                      type="email"
                      value={testEmailTo}
                      onChange={(e) => setTestEmailTo(e.target.value)}
                      className="mt-1 min-h-[34px] w-full rounded border border-[#8c8f94] bg-white px-2.5 py-1 text-xs text-[#1d2327]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSimulatedTestMail}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded bg-[#2271b1] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#135e96] whitespace-nowrap"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Preview Test Dispatch</span>
                  </button>
                </div>
                {testEmailNotice && (
                  <p
                    role="status"
                    className="rounded border border-[#c3c4c7] bg-[#f0f6fc] px-3 py-2 text-xs text-[#1d2327]"
                  >
                    {testEmailNotice}
                  </p>
                )}
              </div>

              {/* Recent Mail Logs Table */}
              <div className="overflow-x-auto rounded border border-[#c3c4c7] bg-white">
                <div className="border-b border-[#dcdcde] bg-[#f6f7f7] px-3 py-2 text-xs font-semibold text-[#1d2327] tabular-nums">
                  WordPress Delivery Log Table ({allMailLogs.length} recent records)
                </div>
                {allMailLogs.length === 0 ? (
                  <p className="p-3 text-xs text-[#50575e]">
                    No email delivery logs recorded yet. Submit a form in Live Simulator to populate logs.
                  </p>
                ) : (
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#dcdcde] text-[#50575e]">
                        <th className="px-3 py-2 font-medium">Recipient</th>
                        <th className="px-3 py-2 font-medium">Subject</th>
                        <th className="px-3 py-2 font-medium">Provider</th>
                        <th className="px-3 py-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f0f0f1]">
                      {allMailLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="px-3 py-2 font-mono text-[11px] text-[#1d2327]">
                            {log.to}
                          </td>
                          <td className="px-3 py-2 text-[#1d2327]">{log.subject}</td>
                          <td className="px-3 py-2 font-mono text-[11px] text-[#50575e]">
                            {log.provider}
                          </td>
                          <td className="px-3 py-2 font-medium text-[#1d2327]">
                            {log.status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* SCREEN 7: GUTENBERG BLOCK EDITOR (BLOCK API V3) */}
          {screen === 'block' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#1d2327]">
                    Gutenberg Block Editor &mdash; {config.pluginName} Form Block
                  </h3>
                  <p className="text-xs text-[#50575e]">
                    Interactive preview of Block API v3 (<code className="font-mono">{safeSlug}/form</code>) with live{' '}
                    <code className="font-mono">ServerSideRender</code>, style controls, and{' '}
                    <code className="font-mono">get_block_wrapper_attributes()</code>.
                  </p>
                </div>
                {blockForm && (
                  <button
                    type="button"
                    onClick={() => openFormInBuilder(blockForm)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded border border-[#2271b1] bg-white px-3 py-1.5 text-xs font-medium text-[#2271b1] hover:bg-[#f0f6fc] whitespace-nowrap"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit Form in wp-admin</span>
                  </button>
                )}
              </div>

              {!config.enableGutenbergBlock && (
                <div
                  role="note"
                  className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                >
                  The Gutenberg Block module is currently disabled in Bundle Settings. Re-enable &ldquo;WordPress Gutenberg Form Block&rdquo; to include{' '}
                  <code className="font-mono">blocks/form-block/</code> in your exported ZIP.
                </div>
              )}

              {/* Gutenberg Top Block Controls Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#c3c4c7] bg-white px-3 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 pr-2 text-xs font-semibold text-[#1d2327] border-r border-[#dcdcde]">
                    <Blocks className="h-3.5 w-3.5 text-[#2271b1]" aria-hidden="true" />
                    <span className="font-mono text-[11px]">{safeSlug}/form</span>
                  </span>
                  <div className="inline-flex rounded border border-[#dcdcde] bg-[#f6f7f7] p-0.5" role="group" aria-label="Block alignment">
                    {(['default', 'wide', 'full'] as const).map((al) => (
                      <button
                        key={al}
                        type="button"
                        onClick={() => setBlockAlign(al)}
                        aria-pressed={blockAlign === al}
                        className={`rounded px-2.5 py-1 text-[11px] font-medium capitalize whitespace-nowrap ${
                          blockAlign === al
                            ? 'bg-[#1d2327] text-white'
                            : 'text-[#50575e] hover:text-[#1d2327]'
                        }`}
                      >
                        {al}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="inline-flex rounded border border-[#dcdcde] bg-[#f6f7f7] p-0.5" role="group" aria-label="Preview viewport width">
                  {(
                    [
                      ['desktop', 'Desktop', Monitor],
                      ['tablet', 'Tablet', Tablet],
                      ['mobile', 'Mobile', Smartphone],
                    ] as const
                  ).map(([vp, label, VpIcon]) => (
                    <button
                      key={vp}
                      type="button"
                      onClick={() => setBlockViewport(vp)}
                      aria-pressed={blockViewport === vp}
                      className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                        blockViewport === vp
                          ? 'bg-white text-[#1d2327] shadow-xs'
                          : 'text-[#50575e] hover:text-[#1d2327]'
                      }`}
                    >
                      <VpIcon className="h-3 w-3" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 12-Column Gutenberg Editor Canvas + Inspector Split */}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                {/* Left/Center Live ServerSideRender Canvas */}
                <div className="xl:col-span-8 flex flex-col gap-3">
                  <div className="rounded border border-[#c3c4c7] bg-[#e2e4e7]/60 p-4 sm:p-5">
                    <div className="mb-3 flex items-center justify-between text-[11px] text-[#50575e]">
                      <span className="font-medium text-[#1d2327]">
                        Post Editor Canvas &mdash; Live ServerSideRender Preview
                      </span>
                      <span className="font-mono tabular-nums">
                        align:{blockAlign} · theme:{blockTheme} · {blockRadius}px / {blockPadding}px
                      </span>
                    </div>

                    <div
                      className={`mx-auto transition-all duration-150 ${
                        blockViewport === 'mobile'
                          ? 'max-w-[360px]'
                          : blockViewport === 'tablet'
                            ? 'max-w-[540px]'
                            : blockAlign === 'full'
                              ? 'max-w-full'
                              : blockAlign === 'wide'
                                ? 'max-w-[760px]'
                                : 'max-w-[640px]'
                      }`}
                    >
                      {!blockForm ? (
                        <div className="rounded border border-dashed border-[#8c8f94] bg-white p-6 text-center text-xs text-[#50575e]">
                          Create a form first to preview it inside the Gutenberg Block Editor.
                        </div>
                      ) : (
                        <div
                          className={`transition-all ${
                            blockTheme === 'card'
                              ? 'border border-slate-200 shadow-md'
                              : blockTheme === 'minimal'
                                ? 'border-0 shadow-none'
                                : 'border border-slate-200'
                          }`}
                          style={{
                            backgroundColor:
                              blockTheme === 'minimal' ? 'transparent' : blockSurface,
                            borderRadius: `${blockRadius}px`,
                            padding: `${blockPadding}px`,
                          }}
                        >
                          <div className="pointer-events-none select-none space-y-3.5" aria-hidden="true">
                            {blockShowTitle && (
                              <h4 className="font-display text-lg font-bold tracking-tight text-slate-900">
                                {blockForm.title}
                              </h4>
                            )}
                            {blockShowDescription && blockForm.description && (
                              <p className="text-xs leading-relaxed text-slate-600">
                                {blockForm.description}
                              </p>
                            )}

                            <div className="grid grid-cols-12 gap-3 pt-1">
                              {blockForm.fields
                                .filter((f) => f.type !== 'hidden' && f.type !== 'page_break')
                                .slice(0, 8)
                                .map((field) => {
                                  const spanClass =
                                    blockViewport === 'mobile' || field.width === 'full'
                                      ? 'col-span-12'
                                      : field.width === 'third'
                                        ? 'col-span-12 sm:col-span-4'
                                        : 'col-span-12 sm:col-span-6';
                                  const inputClass =
                                    blockTheme === 'minimal'
                                      ? 'w-full border-0 border-b border-slate-300 bg-transparent px-1 py-1.5 text-xs text-slate-500'
                                      : 'w-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-500';
                                  const fieldRadius =
                                    blockTheme === 'minimal'
                                      ? '0px'
                                      : `${Math.min(blockRadius, 12)}px`;

                                  if (field.type === 'section') {
                                    return (
                                      <div key={field.id} className="col-span-12 border-b border-slate-200 pt-2 pb-1">
                                        <p className="text-xs font-semibold text-slate-900">{field.label}</p>
                                      </div>
                                    );
                                  }

                                  if (field.type === 'repeater') {
                                    const cols =
                                      field.repeaterFields && field.repeaterFields.length > 0
                                        ? field.repeaterFields
                                        : [
                                            { id: 'c1', label: 'Item Name', type: 'text' as const },
                                            { id: 'c2', label: 'Details', type: 'text' as const },
                                          ];
                                    return (
                                      <div key={field.id} className="col-span-12 space-y-1.5">
                                        <span className="block text-xs font-medium text-slate-800">
                                          {field.label}
                                          {field.required && <span className="ml-0.5 text-red-600">*</span>}
                                        </span>
                                        <div
                                          className="border border-slate-200 bg-slate-50/80 p-2.5"
                                          style={{ borderRadius: fieldRadius }}
                                        >
                                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                                            {cols.slice(0, 3).map((sub) => (
                                              <div key={sub.id}>
                                                <span className="block text-[10px] font-medium text-slate-600">
                                                  {sub.label}
                                                </span>
                                                <div
                                                  className="mt-0.5 h-7 border border-slate-300 bg-white px-2 flex items-center text-[11px] text-slate-400"
                                                  style={{ borderRadius: fieldRadius }}
                                                >
                                                  {sub.placeholder || sub.label}
                                                </div>
                                              </div>
                                            ))}
                                          </div>
                                          <div className="mt-2">
                                            <span
                                              className="inline-block border border-dashed px-2.5 py-1 text-[11px] font-medium"
                                              style={{
                                                borderColor: blockAccent,
                                                color: blockAccent,
                                                borderRadius: fieldRadius,
                                              }}
                                            >
                                              + {field.repeaterAddLabel || 'Add Row'}
                                            </span>
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  }

                                  if (field.type === 'calculation') {
                                    return (
                                      <div
                                        key={field.id}
                                        className="col-span-12 flex items-center justify-between border border-slate-200 bg-slate-50 px-3 py-2"
                                        style={{ borderRadius: fieldRadius }}
                                      >
                                        <span className="text-xs font-medium text-slate-700">{field.label}</span>
                                        <span
                                          className="font-mono text-sm font-bold tabular-nums"
                                          style={{ color: blockAccent }}
                                        >
                                          $0.00
                                        </span>
                                      </div>
                                    );
                                  }

                                  if (field.type === 'recaptcha') {
                                    return (
                                      <div
                                        key={field.id}
                                        className="col-span-12 flex items-center gap-2 border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-[11px] text-slate-600"
                                        style={{ borderRadius: fieldRadius }}
                                      >
                                        <ShieldCheck className="h-4 w-4 text-slate-500 shrink-0" />
                                        <span>
                                          Google reCAPTCHA widget renders live on the front end (editor preview placeholder).
                                        </span>
                                      </div>
                                    );
                                  }

                                  return (
                                    <div key={field.id} className={spanClass}>
                                      <span className="mb-1 block text-xs font-medium text-slate-800">
                                        {field.label}
                                        {field.required && <span className="ml-0.5 text-red-600">*</span>}
                                      </span>
                                      {field.type === 'textarea' ? (
                                        <div
                                          className={`${inputClass} h-14`}
                                          style={{ borderRadius: fieldRadius }}
                                        >
                                          {field.placeholder || 'Enter details...'}
                                        </div>
                                      ) : field.type === 'radio' || field.type === 'checkbox' ? (
                                        <div className="space-y-1 text-xs text-slate-700">
                                          {(field.choices ?? [{ label: 'Option 1', value: 'opt1' }]).slice(0, 3).map((ch, idx) => (
                                            <div key={`${field.id}-${ch.value}-${idx}`} className="flex items-center gap-1.5">
                                              <span
                                                className={`inline-block h-3.5 w-3.5 border border-slate-400 bg-white ${
                                                  field.type === 'radio' ? 'rounded-full' : 'rounded-xs'
                                                }`}
                                              />
                                              <span>{ch.label}</span>
                                            </div>
                                          ))}
                                        </div>
                                      ) : (
                                        <div
                                          className={inputClass}
                                          style={{ borderRadius: fieldRadius }}
                                        >
                                          {field.placeholder ||
                                            (field.type === 'select'
                                              ? field.choices?.[0]?.label || 'Select an option...'
                                              : `Enter ${field.label.toLowerCase()}...`)}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                            </div>

                            {blockForm.fields.length > 8 && (
                              <p className="text-[11px] text-slate-500 tabular-nums">
                                + {blockForm.fields.length - 8} more fields rendered on front end
                              </p>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                              <span
                                className="inline-flex items-center px-4 py-2 text-xs font-semibold text-white"
                                style={{
                                  backgroundColor: blockAccent,
                                  borderRadius: `${Math.min(blockRadius, 12)}px`,
                                }}
                              >
                                {blockForm.settings.submitButtonText || 'Submit Form'}
                              </span>
                              <span className="font-mono text-[10px] text-slate-400">
                                {blockAjax ? 'AJAX REST Submit' : 'Standard POST'}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Serialized Block Markup & Shortcode Output */}
                  <div className="rounded border border-[#c3c4c7] bg-white p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-semibold text-[#1d2327]">
                          Serialized WordPress Block Markup
                        </h4>
                        <p className="text-[11px] text-[#50575e]">
                          Paste directly into the WordPress Code Editor or a block theme template.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyBlockMarkup}
                        className="inline-flex min-h-[32px] items-center gap-1.5 rounded bg-[#2271b1] px-3 py-1 text-xs font-medium text-white hover:bg-[#135e96] whitespace-nowrap"
                      >
                        {blockCopied ? (
                          <>
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copied Markup</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copy Block Markup</span>
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="whitespace-pre-wrap break-all rounded bg-slate-900 px-3 py-2.5 font-mono text-[11px] leading-relaxed text-slate-100">
                      <code>{blockMarkup}</code>
                    </pre>
                    {blockForm && (
                      <p className="text-[11px] text-[#50575e]">
                        Shortcode equivalent:{' '}
                        <code className="font-mono text-[#1d2327]">
                          [{safeSlug} id=&quot;{blockForm.numericId}&quot; title=&quot;{String(blockShowTitle)}&quot; description=&quot;{String(blockShowDescription)}&quot; ajax=&quot;{String(blockAjax)}&quot;]
                        </code>
                      </p>
                    )}
                  </div>
                </div>

                {/* Right Gutenberg Block Inspector Panel */}
                <aside
                  aria-label="Gutenberg Block Inspector Settings"
                  className="xl:col-span-4 rounded border border-[#c3c4c7] bg-white divide-y divide-[#dcdcde] self-start"
                >
                  <div className="bg-[#f6f7f7] px-3.5 py-2.5">
                    <h4 className="text-xs font-semibold text-[#1d2327]">
                      Block Settings Inspector
                    </h4>
                  </div>

                  {/* Panel 1: Form Controls */}
                  <div className="p-3.5 space-y-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#50575e]">
                      Form
                    </p>
                    <div>
                      <label
                        htmlFor="wp-block-form-select"
                        className="block text-xs font-medium text-[#1d2327]"
                      >
                        Select Form
                      </label>
                      <select
                        id="wp-block-form-select"
                        value={blockForm?.id ?? ''}
                        onChange={(e) => setBlockFormId(e.target.value)}
                        className="mt-1 min-h-[36px] w-full rounded border border-[#8c8f94] bg-white px-2.5 py-1 text-xs text-[#1d2327]"
                      >
                        {forms.map((f) => (
                          <option key={f.id} value={f.id}>
                            #{f.numericId} — {f.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-2 pt-1">
                      <label className="flex items-center gap-2 text-xs text-[#1d2327]">
                        <input
                          type="checkbox"
                          checked={blockShowTitle}
                          onChange={(e) => setBlockShowTitle(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-[#2271b1]"
                        />
                        <span>Display Form Title</span>
                      </label>
                      <label className="flex items-center gap-2 text-xs text-[#1d2327]">
                        <input
                          type="checkbox"
                          checked={blockShowDescription}
                          onChange={(e) => setBlockShowDescription(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-[#2271b1]"
                        />
                        <span>Display Form Description</span>
                      </label>
                      <label className="flex items-center gap-2 text-xs text-[#1d2327]">
                        <input
                          type="checkbox"
                          checked={blockAjax}
                          onChange={(e) => setBlockAjax(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-[#2271b1]"
                        />
                        <span>Submit via AJAX (No Reload)</span>
                      </label>
                    </div>
                  </div>

                  {/* Panel 2: Appearance & Layout */}
                  <div className="p-3.5 space-y-3.5">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#50575e]">
                        Appearance &amp; Layout
                      </p>
                      <button
                        type="button"
                        onClick={resetBlockStyles}
                        className="text-[11px] font-medium text-[#2271b1] hover:underline"
                      >
                        Reset
                      </button>
                    </div>

                    <div>
                      <label
                        htmlFor="wp-block-theme-select"
                        className="block text-xs font-medium text-[#1d2327]"
                      >
                        Theme Preset
                      </label>
                      <select
                        id="wp-block-theme-select"
                        value={blockTheme}
                        onChange={(e) =>
                          setBlockTheme(e.target.value as 'default' | 'card' | 'minimal')
                        }
                        className="mt-1 min-h-[36px] w-full rounded border border-[#8c8f94] bg-white px-2.5 py-1 text-xs text-[#1d2327]"
                      >
                        <option value="default">Default</option>
                        <option value="card">Card Surface</option>
                        <option value="minimal">Minimal Borderless</option>
                      </select>
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-[#1d2327]">
                        Accent Color <span className="font-mono text-[11px] text-[#50575e]">{blockAccent}</span>
                      </span>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        {BLOCK_ACCENT_SWATCHES.map((swatch) => (
                          <button
                            key={swatch.hex}
                            type="button"
                            onClick={() => setBlockAccent(swatch.hex)}
                            aria-label={`Set accent color to ${swatch.name}`}
                            aria-pressed={blockAccent === swatch.hex}
                            title={swatch.name}
                            className={`h-7 w-7 rounded-full border transition-transform ${
                              blockAccent === swatch.hex
                                ? 'scale-110 ring-2 ring-[#2271b1] ring-offset-2 border-white'
                                : 'border-slate-300 hover:scale-105'
                            }`}
                            style={{ backgroundColor: swatch.hex }}
                          />
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-[#1d2327]">
                        Surface Background <span className="font-mono text-[11px] text-[#50575e]">{blockSurface}</span>
                      </span>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        {BLOCK_SURFACE_SWATCHES.map((swatch) => (
                          <button
                            key={swatch.hex}
                            type="button"
                            onClick={() => setBlockSurface(swatch.hex)}
                            aria-label={`Set surface background to ${swatch.name}`}
                            aria-pressed={blockSurface === swatch.hex}
                            title={swatch.name}
                            className={`h-7 w-7 rounded-full border transition-transform ${
                              blockSurface === swatch.hex
                                ? 'scale-110 ring-2 ring-[#2271b1] ring-offset-2 border-slate-400'
                                : 'border-slate-300 hover:scale-105'
                            }`}
                            style={{ backgroundColor: swatch.hex }}
                          />
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="wp-block-radius" className="font-medium text-[#1d2327]">
                          Corner Radius
                        </label>
                        <span className="font-mono text-[11px] text-[#50575e] tabular-nums">
                          {blockRadius}px
                        </span>
                      </div>
                      <input
                        id="wp-block-radius"
                        type="range"
                        min={0}
                        max={24}
                        step={2}
                        value={blockRadius}
                        onChange={(e) => setBlockRadius(Number(e.target.value))}
                        className="mt-1 w-full accent-[#2271b1]"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="wp-block-padding" className="font-medium text-[#1d2327]">
                          Container Padding
                        </label>
                        <span className="font-mono text-[11px] text-[#50575e] tabular-nums">
                          {blockPadding}px
                        </span>
                      </div>
                      <input
                        id="wp-block-padding"
                        type="range"
                        min={0}
                        max={48}
                        step={4}
                        value={blockPadding}
                        onChange={(e) => setBlockPadding(Number(e.target.value))}
                        className="mt-1 w-full accent-[#2271b1]"
                      />
                    </div>
                  </div>
                </aside>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

interface WpParityMatrixProps {
  config: PluginBundleConfig;
}

export function WpParityMatrix({ config }: WpParityMatrixProps) {
  const safeSlug =
    config.pluginSlug.replace(/[^a-z0-9-]/gi, '-').toLowerCase() || 'formaforge';

  const rows = [
    {
      capability: 'Forms Library & Lifecycle',
      studioSurface: 'Forms Library (Create, Edit, Duplicate, Delete, Search, Filter)',
      wpAdminMenu: `All Forms (page=${safeSlug})`,
      wpEndpoint: `GET/POST/PUT/DELETE /${safeSlug}/v1/forms`,
    },
    {
      capability: 'Visual Form Builder & 26 Field Types (incl. Repeater)',
      studioSurface: '3-Column Builder Canvas (Standard, Advanced, Repeater, Pricing, Multi-Page, HTML)',
      wpAdminMenu: `Form Builder (page=${safeSlug}-builder)`,
      wpEndpoint: 'formaforge-admin.js + class-ff-renderer.php',
    },
    {
      capability: 'Field Choices, Pricing & Safe Math',
      studioSurface: 'Choice/Price editor & live calculation formulas',
      wpAdminMenu: 'Form Builder -> Field Inspector',
      wpEndpoint: 'formaforge-frontend.js (safe math parser) + class-ff-submissions.php',
    },
    {
      capability: 'Conditional Logic & Multi-Page Flow',
      studioSurface: '8-operator Show/Hide rules (All/Any) & multi-page step navigation',
      wpAdminMenu: 'Form Builder -> Field Inspector -> Conditional Logic',
      wpEndpoint: 'formaforge-frontend.js + data-ff-schema',
    },
    {
      capability: 'Form Settings, Confirmations, Notifications & Webhooks',
      studioSurface: 'General, Per-Form reCAPTCHA, Confirmations, Email Templates, Webhooks',
      wpAdminMenu: 'Form Builder -> Form Settings',
      wpEndpoint: `PUT /${safeSlug}/v1/forms/{id} + wp_safe_remote_post()`,
    },
    {
      capability: 'Entries Ledger, Moderation & CSV Export',
      studioSurface: 'All/Unread/Starred/Spam filter, Detail drawer, CSV export, Mail logs',
      wpAdminMenu: `Entries (page=${safeSlug}-entries)`,
      wpEndpoint: `GET/PATCH/DELETE /${safeSlug}/v1/entries + /entries/export`,
    },
    {
      capability: 'Migration Importers & Portable Export',
      studioSurface: 'Gravity Forms, WPForms, Forminator & FormaForge JSON import/export',
      wpAdminMenu: `Import / Export (page=${safeSlug}-import)`,
      wpEndpoint: `POST /${safeSlug}/v1/import + GET /${safeSlug}/v1/export`,
    },
    {
      capability: 'Global reCAPTCHA, Mailgun & Custom SMTP',
      studioSurface: 'reCAPTCHA v2/v3, US/EU Mailgun, TLS/SSL SMTP, Fallback & Test Email',
      wpAdminMenu: 'reCAPTCHA & Mail/SMTP menus',
      wpEndpoint: `/${safeSlug}/v1/settings/{recaptcha,mailer} + /mail-logs`,
    },
    {
      capability: 'Gutenberg Form Block (Block API v3)',
      studioSurface: 'Live ServerSideRender preview, 3 theme presets, color/spacing controls & markup copy',
      wpAdminMenu: `Block Editor (${safeSlug}/form)`,
      wpEndpoint: 'blocks/form-block/{block.json,editor.asset.php,editor.js,editor.css,render.php}',
    },
  ];

  return (
    <section
      aria-label="Studio to WordPress Feature Parity Checklist"
      className="rounded-lg border border-slate-200 bg-white overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Studio-to-WordPress Parity Checklist
          </h3>
          <p className="mt-0.5 text-xs text-slate-600">
            Every Studio editor, field type, workflow rule, importer, and delivery setting is packaged natively for WordPress {config.testedUpTo} with zero external build step.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>
            {rows.length} / {rows.length} Feature Areas Native
          </span>
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <th className="px-4 py-2.5 font-semibold">Capability Area</th>
              <th className="px-4 py-2.5 font-semibold">Studio Workspace</th>
              <th className="px-4 py-2.5 font-semibold">WordPress Admin Screen</th>
              <th className="px-4 py-2.5 font-semibold">WordPress Runtime / API</th>
              <th className="px-4 py-2.5 text-right font-semibold">Parity</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.map((row) => (
              <tr key={row.capability} className="hover:bg-slate-50/70">
                <td className="px-4 py-3 font-semibold text-slate-900">
                  {row.capability}
                </td>
                <td className="px-4 py-3 text-slate-600">{row.studioSurface}</td>
                <td className="px-4 py-3 font-mono text-[11px] text-slate-700">
                  {row.wpAdminMenu}
                </td>
                <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                  {row.wpEndpoint}
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Native</span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
