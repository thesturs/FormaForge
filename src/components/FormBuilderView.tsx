import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CopyPlus,
  Eye,
  GitBranch,
  Palette,
  Plus,
  RotateCcw,
  Settings,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  AntiSpamChallengeProvider,
  ConditionOperator,
  FieldType,
  FieldWidth,
  FormAntiSpamSettings,
  FormButtonStyle,
  FormField,
  FormInputStyle,
  FormLabelStyle,
  FormRecaptchaSettings,
  FormThemeConfig,
  FormThemePreset,
  GlobalAntiSpamConfig,
  GlobalRecaptchaConfig,
  RecaptchaSize,
  RecaptchaTheme,
  RecaptchaVersion,
  RepeaterSubField,
  RepeaterSubFieldType,
  WordPressForm,
} from '../types/forms';
import {
  formatAntiSpamSummary,
  resolveEffectiveAntiSpam,
  resolveEffectiveRecaptcha,
} from '../utils/logicEngine';
import {
  FORM_LABEL_STYLES,
  FORM_THEME_PRESET_LIST,
  resolveFormTheme,
  THEME_ACCENT_SWATCHES,
  THEME_SURFACE_SWATCHES,
} from '../utils/formThemes';

interface FormBuilderViewProps {
  form: WordPressForm;
  globalRecaptcha: GlobalRecaptchaConfig;
  globalAntiSpam: GlobalAntiSpamConfig;
  onUpdateForm: (updated: WordPressForm) => void;
  onOpenPreview: () => void;
}

interface PaletteItem {
  type: FieldType;
  label: string;
}

const PALETTE_GROUPS: Array<{ title: string; items: PaletteItem[] }> = [
  {
    title: 'Standard Fields',
    items: [
      { type: 'text', label: 'Single Line' },
      { type: 'textarea', label: 'Paragraph' },
      { type: 'select', label: 'Dropdown' },
      { type: 'multiselect', label: 'Multi-Select' },
      { type: 'number', label: 'Number' },
      { type: 'checkbox', label: 'Checkboxes' },
      { type: 'radio', label: 'Radio' },
      { type: 'hidden', label: 'Hidden' },
    ],
  },
  {
    title: 'Advanced Fields',
    items: [
      { type: 'name', label: 'Name' },
      { type: 'email', label: 'Email' },
      { type: 'phone', label: 'Phone' },
      { type: 'address', label: 'Address' },
      { type: 'date', label: 'Date' },
      { type: 'time', label: 'Time' },
      { type: 'website', label: 'Website' },
      { type: 'file', label: 'File Upload' },
      { type: 'consent', label: 'Consent' },
      { type: 'rating', label: 'Rating' },
      { type: 'repeater', label: 'Repeater' },
    ],
  },
  {
    title: 'Pricing & Calculations',
    items: [
      { type: 'product', label: 'Product' },
      { type: 'quantity', label: 'Quantity' },
      { type: 'calculation', label: 'Calculation' },
    ],
  },
  {
    title: 'Layout & Multi-Page',
    items: [
      { type: 'section', label: 'Section' },
      { type: 'page_break', label: 'Page Break' },
      { type: 'html', label: 'HTML Block' },
    ],
  },
  {
    title: 'Security & Anti-Spam',
    items: [{ type: 'recaptcha', label: 'reCAPTCHA' }],
  },
];

const OPERATORS: Array<{ value: ConditionOperator; label: string }> = [
  { value: 'is', label: 'is' },
  { value: 'is_not', label: 'is not' },
  { value: 'contains', label: 'contains' },
  { value: 'starts_with', label: 'starts with' },
  { value: 'greater_than', label: 'greater than' },
  { value: 'less_than', label: 'less than' },
  { value: 'is_empty', label: 'is empty' },
  { value: 'is_not_empty', label: 'is not empty' },
];

function createDefaultField(type: FieldType, count: number): FormField {
  const id = `f_${type}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}_${count}`;
  const labels: Record<FieldType, string> = {
    text: 'Single Line Text',
    textarea: 'Message',
    email: 'Email Address',
    phone: 'Phone Number',
    number: 'Number',
    website: 'Website URL',
    date: 'Preferred Date',
    time: 'Preferred Time',
    select: 'Dropdown Choice',
    multiselect: 'Select Multiple',
    radio: 'Radio Selection',
    checkbox: 'Checkboxes',
    name: 'Full Name',
    address: 'Street Address',
    file: 'File Attachment',
    consent: 'Privacy Consent',
    hidden: 'Hidden Tracking Value',
    product: 'Service Package',
    quantity: 'Quantity',
    calculation: 'Calculated Total',
    rating: 'Satisfaction Rating',
    repeater: 'Repeating Group',
    section: 'Section Heading',
    page_break: 'Next Step',
    html: 'Informational HTML',
    recaptcha: 'Google reCAPTCHA',
  };

  const hasChoices = ['select', 'multiselect', 'radio', 'checkbox'].includes(type);

  return {
    id,
    type,
    label: labels[type],
    placeholder: type === 'email' ? 'name@example.com' : '',
    required: ['name', 'email', 'recaptcha'].includes(type),
    width: 'full',
    choices: hasChoices
      ? [
          { label: 'First Option', value: 'option_1', price: 0 },
          { label: 'Second Option', value: 'option_2', price: 0 },
        ]
      : undefined,
    unitPrice: type === 'product' ? 99 : undefined,
    calculationFormula: type === 'calculation' ? '0' : undefined,
    currencyPrefix: type === 'calculation' ? '$' : undefined,
    consentText:
      type === 'consent'
        ? 'I agree to the terms and allow my submission to be stored.'
        : undefined,
    htmlContent:
      type === 'html'
        ? 'Add custom guidance or compliance copy here.'
        : undefined,
    nextButtonText: type === 'page_break' ? 'Next Step' : undefined,
    prevButtonText: type === 'page_break' ? 'Previous' : undefined,
    recaptchaTheme: type === 'recaptcha' ? 'light' : undefined,
    recaptchaSize: type === 'recaptcha' ? 'normal' : undefined,
    repeaterFields:
      type === 'repeater'
        ? [
            { id: 'col_1', label: 'Name', type: 'text', placeholder: 'Enter name', required: true },
            { id: 'col_2', label: 'Email', type: 'email', placeholder: 'name@example.com', required: false },
          ]
        : undefined,
    repeaterMinRows: type === 'repeater' ? 1 : undefined,
    repeaterMaxRows: type === 'repeater' ? 10 : undefined,
    repeaterAddLabel: type === 'repeater' ? 'Add Row' : undefined,
  };
}

export function FormBuilderView({
  form,
  globalRecaptcha,
  globalAntiSpam,
  onUpdateForm,
  onOpenPreview,
}: FormBuilderViewProps) {
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(
    form.fields[0]?.id ?? null
  );
  const [fieldTab, setFieldTab] = useState<'general' | 'appearance' | 'logic'>('general');
  const [formSettingsTab, setFormSettingsTab] = useState<
    'general' | 'theme' | 'spam' | 'confirmations' | 'notifications' | 'webhooks'
  >('general');
  const [inspectorMode, setInspectorMode] = useState<'field' | 'form'>('field');

  useEffect(() => {
    setSelectedFieldId(form.fields[0]?.id ?? null);
  }, [form.id]);

  const selectedField =
    inspectorMode === 'field'
      ? form.fields.find((f) => f.id === selectedFieldId) ?? null
      : null;

  const commitForm = (patch: Partial<WordPressForm>) => {
    onUpdateForm({
      ...form,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddField = (type: FieldType) => {
    const newField = createDefaultField(type, form.fields.length + 1);
    commitForm({ fields: [...form.fields, newField] });
    setSelectedFieldId(newField.id);
    setInspectorMode('field');
    setFieldTab('general');
  };

  const handleUpdateField = (fieldId: string, patch: Partial<FormField>) => {
    commitForm({
      fields: form.fields.map((f) => (f.id === fieldId ? { ...f, ...patch } : f)),
    });
  };

  const handleMoveField = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= form.fields.length) return;
    const copy = [...form.fields];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    commitForm({ fields: copy });
  };

  const handleDuplicateField = (field: FormField, index: number) => {
    const dup: FormField = {
      ...JSON.parse(JSON.stringify(field)),
      id: `${field.id}_copy_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      label: `${field.label} (Copy)`,
    };
    const copy = [...form.fields];
    copy.splice(index + 1, 0, dup);
    commitForm({ fields: copy });
    setSelectedFieldId(dup.id);
    setInspectorMode('field');
  };

  const handleDeleteField = (fieldId: string) => {
    const next = form.fields.filter((f) => f.id !== fieldId);
    commitForm({ fields: next });
    if (selectedFieldId === fieldId) {
      setSelectedFieldId(next[0]?.id ?? null);
    }
  };

  const otherInputFields = useMemo(
    () =>
      form.fields.filter(
        (f) =>
          f.id !== selectedField?.id &&
          !['section', 'page_break', 'html', 'recaptcha'].includes(f.type)
      ),
    [form.fields, selectedField?.id]
  );

  const effectiveRecaptcha = useMemo(
    () => resolveEffectiveRecaptcha(form, globalRecaptcha),
    [form, globalRecaptcha]
  );
  const effectiveAntiSpam = useMemo(
    () => resolveEffectiveAntiSpam(form, globalAntiSpam),
    [form, globalAntiSpam]
  );
  const resolvedTheme = useMemo(
    () => resolveFormTheme(form.settings.theme, form.settings.labelPlacement),
    [form.settings.theme, form.settings.labelPlacement]
  );
  const formRecaptcha: FormRecaptchaSettings = form.settings.recaptcha ?? {
    mode: 'inherit',
  };
  const formAntiSpam: FormAntiSpamSettings = form.settings.antiSpam ?? {
    challengeMode: 'inherit',
  };

  const updateFormRecaptcha = (patch: Partial<FormRecaptchaSettings>) => {
    commitForm({
      settings: {
        ...form.settings,
        recaptcha: {
          ...formRecaptcha,
          ...patch,
        },
      },
    });
  };

  const updateFormAntiSpam = (patch: Partial<FormAntiSpamSettings>) => {
    commitForm({
      settings: {
        ...form.settings,
        antiSpam: {
          ...formAntiSpam,
          ...patch,
        },
      },
    });
  };

  const updateFormTheme = (patch: Partial<FormThemeConfig>) => {
    const current: FormThemeConfig = form.settings.theme ?? {
      preset: resolvedTheme.preset,
      labelStyle: resolvedTheme.labelStyle,
    };
    const nextTheme: FormThemeConfig = {
      ...current,
      ...patch,
    };
    const nextPlacement =
      nextTheme.labelStyle === 'left'
        ? 'left'
        : nextTheme.labelStyle === 'top'
          ? 'top'
          : form.settings.labelPlacement;
    commitForm({
      settings: {
        ...form.settings,
        labelPlacement: nextPlacement,
        theme: nextTheme,
      },
    });
  };

  const selectThemePreset = (preset: FormThemePreset) => {
    const keepLabelStyle = form.settings.theme?.labelStyle ?? resolvedTheme.labelStyle;
    commitForm({
      settings: {
        ...form.settings,
        theme: {
          preset,
          labelStyle: keepLabelStyle,
        },
      },
    });
  };

  const resetThemeToPreset = () => {
    commitForm({
      settings: {
        ...form.settings,
        labelPlacement: 'top',
        theme: {
          preset: resolvedTheme.preset,
          labelStyle: 'top',
        },
      },
    });
  };

  const activeLabelStyleMeta =
    FORM_LABEL_STYLES.find((s) => s.id === resolvedTheme.labelStyle) ??
    FORM_LABEL_STYLES[0];

  const recaptchaVersionLabel = (version: RecaptchaVersion): string => {
    if (version === 'v3') return 'reCAPTCHA v3 (Score-based)';
    if (version === 'v2_invisible') return 'reCAPTCHA v2 Invisible';
    return 'reCAPTCHA v2 Checkbox';
  };

  return (
    <div className="space-y-4">
      {/* Builder Workspace Sub-Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
        <div className="min-w-0 flex-1">
          <label htmlFor="builder-form-title" className="sr-only">
            Form Title
          </label>
          <input
            id="builder-form-title"
            type="text"
            value={form.title}
            onChange={(e) => commitForm({ title: e.target.value })}
            className="w-full max-w-lg rounded border border-transparent bg-transparent font-display text-lg font-semibold text-slate-900 hover:border-slate-200 focus:border-blue-600 focus:bg-white focus:px-2 focus:outline-none"
          />
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            Shortcode [formaforge id=&quot;{form.numericId}&quot;] · {form.fields.length}{' '}
            field{form.fields.length === 1 ? '' : 's'} · Theme: {resolvedTheme.name} ({activeLabelStyleMeta.name}) ·{' '}
            {formatAntiSpamSummary(effectiveAntiSpam, effectiveRecaptcha)}
          </p>
        </div>

        <div className="flex w-full max-w-full flex-wrap items-center gap-2 sm:w-auto">
          <button
            type="button"
            onClick={() => {
              setInspectorMode('form');
              setFormSettingsTab('theme');
            }}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-md border px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
              inspectorMode === 'form' && formSettingsTab === 'theme'
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Palette className="h-4 w-4" aria-hidden="true" />
            <span>Theme</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (inspectorMode === 'form' && formSettingsTab !== 'theme') {
                setInspectorMode('field');
              } else {
                setInspectorMode('form');
                if (formSettingsTab === 'theme') setFormSettingsTab('general');
              }
            }}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-md border px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
              inspectorMode === 'form' && formSettingsTab !== 'theme'
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            <span>Form Settings</span>
          </button>
          <button
            type="button"
            onClick={onOpenPreview}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
            <span>Live Simulator</span>
          </button>
        </div>
      </div>

      {/* 3-Column Visual Builder Grid */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Column 1: Field Palette */}
        <section
          aria-label="Add fields palette"
          className="rounded-lg border border-slate-200 bg-white p-4 xl:col-span-3"
        >
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Add Fields
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Click any field type to append it to your form canvas.
          </p>

          <div className="mt-4 space-y-5">
            {PALETTE_GROUPS.map((group) => (
              <div key={group.title}>
                <h3 className="text-xs font-semibold text-slate-500">
                  {group.title}
                </h3>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {group.items.map((item) => (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => handleAddField(item.type)}
                      className="flex min-h-[38px] items-center justify-between gap-1 rounded-md border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:border-blue-400 hover:bg-blue-50/50 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-blue-600"
                    >
                      <span className="truncate">{item.label}</span>
                      <Plus className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Column 2: Form Canvas */}
        <section
          aria-label="Form canvas"
          className="rounded-lg border border-slate-200 bg-white p-5 xl:col-span-6"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Form Canvas
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {form.fields.filter((f) => f.type === 'page_break').length + 1} page
              {form.fields.some((f) => f.type === 'page_break') ? 's' : ''}
            </span>
          </div>

          {form.fields.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-sm font-medium text-slate-700">Your canvas is empty</p>
              <p className="mt-1 text-xs text-slate-500">
                Select any field from the Add Fields palette on the left to start building.
              </p>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-12 gap-3">
              {form.fields.map((field, idx) => {
                const isSelected =
                  inspectorMode === 'field' && selectedFieldId === field.id;
                const colSpan =
                  field.width === 'half'
                    ? 'col-span-12 sm:col-span-6'
                    : field.width === 'third'
                      ? 'col-span-12 sm:col-span-4'
                      : 'col-span-12';

                return (
                  <div
                    key={field.id}
                    className={`${colSpan} rounded-lg border p-3.5 transition-colors ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600'
                        : 'border-slate-200 bg-slate-50/40 hover:border-slate-300'
                    }`}
                  >
                    {/* Top Utility Bar: Field Type/ID + Compact Reorder/Duplicate/Delete Controls */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 truncate font-mono text-[11px] text-slate-500">
                        {field.type} · {field.id}
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMoveField(idx, -1)}
                          disabled={idx === 0}
                          aria-label={`Move ${field.label} up`}
                          className="inline-flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded text-slate-500 hover:bg-white hover:text-slate-900 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveField(idx, 1)}
                          disabled={idx === form.fields.length - 1}
                          aria-label={`Move ${field.label} down`}
                          className="inline-flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded text-slate-500 hover:bg-white hover:text-slate-900 disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateField(field, idx)}
                          aria-label={`Duplicate ${field.label}`}
                          className="inline-flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded text-slate-500 hover:bg-white hover:text-slate-900"
                        >
                          <CopyPlus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteField(field.id)}
                          aria-label={`Delete ${field.label}`}
                          className="inline-flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Full-Width Clickable Field Label & Logic Metadata */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFieldId(field.id);
                        setInspectorMode('field');
                      }}
                      className="mt-1 block w-full text-left focus-visible:outline-2 focus-visible:outline-blue-600"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {field.label}
                          {field.required && (
                            <span className="ml-1 text-xs font-semibold text-red-600" aria-label="Required">
                              *
                            </span>
                          )}
                        </span>
                        {field.conditionalLogic?.enabled && (
                          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-blue-700">
                            <GitBranch className="h-3 w-3" aria-hidden="true" />
                            Logic ({field.conditionalLogic.rules.length})
                          </span>
                        )}
                      </div>
                    </button>

                    {/* Visual Field Preview Skeleton */}
                    <div className="mt-2.5 pointer-events-none select-none">
                      {field.type === 'page_break' ? (
                        <div className="flex items-center gap-2 py-1 text-xs font-medium text-blue-700">
                          <span className="h-px flex-1 bg-blue-300" />
                          <span>Page Break · {field.nextButtonText || 'Next'}</span>
                          <span className="h-px flex-1 bg-blue-300" />
                        </div>
                      ) : field.type === 'recaptcha' ? (
                        <div
                          className={`flex items-center justify-between rounded border px-3 py-2 text-xs ${
                            (field.recaptchaTheme ?? effectiveRecaptcha.theme) === 'dark'
                              ? 'border-slate-700 bg-slate-900 text-slate-100'
                              : 'border-slate-300 bg-white text-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="inline-block h-4 w-4 rounded-xs border-2 border-slate-400" />
                            <span className="font-medium">I&apos;m not a robot</span>
                          </div>
                          <span className="flex items-center gap-1 text-[11px] opacity-80">
                            <ShieldCheck className="h-3.5 w-3.5 text-blue-500" aria-hidden="true" />
                            <span>
                              reCAPTCHA ({field.recaptchaTheme ?? effectiveRecaptcha.theme} ·{' '}
                              {field.recaptchaSize ?? effectiveRecaptcha.size})
                            </span>
                          </span>
                        </div>
                      ) : field.type === 'repeater' ? (
                        <div className="rounded border border-slate-200 bg-white p-2.5 space-y-2">
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            {(field.repeaterFields ?? []).slice(0, 3).map((sf) => (
                              <div key={sf.id} className="space-y-1">
                                <div className="truncate text-[11px] font-medium text-slate-600">
                                  {sf.label}
                                  {sf.required ? ' *' : ''}
                                </div>
                                <div className="h-7 rounded border border-slate-200 bg-slate-50 px-2 leading-7 text-[11px] text-slate-400 truncate">
                                  {sf.placeholder || sf.type}
                                </div>
                              </div>
                            ))}
                          </div>
                          <div className="flex items-center justify-between border-t border-slate-100 pt-1.5 text-[11px] text-slate-500 tabular-nums">
                            <span className="font-medium text-blue-700">
                              + {field.repeaterAddLabel || 'Add Row'}
                            </span>
                            <span>
                              {(field.repeaterFields ?? []).length} col
                              {(field.repeaterFields ?? []).length === 1 ? '' : 's'} · Min{' '}
                              {field.repeaterMinRows ?? 0} / Max {field.repeaterMaxRows ?? 10}
                            </span>
                          </div>
                        </div>
                      ) : field.type === 'calculation' ? (
                        <div className="rounded border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-600">
                          Formula: {field.calculationFormula || '0'}
                        </div>
                      ) : field.type === 'textarea' ? (
                        <div className="h-12 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-400">
                          {field.placeholder || 'Multi-line text area'}
                        </div>
                      ) : field.choices && field.choices.length > 0 ? (
                        <div className="text-xs text-slate-500 truncate">
                          Options: {field.choices.map((c) => c.label).join(' · ')}
                        </div>
                      ) : (
                        <div className="h-8 rounded border border-slate-200 bg-white px-2.5 leading-8 text-xs text-slate-400 truncate">
                          {field.placeholder || field.consentText || field.htmlContent || 'Input value'}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Column 3: Field Inspector OR Form Settings Inspector */}
        <section
          aria-label="Settings inspector"
          className="rounded-lg border border-slate-200 bg-white p-4 xl:col-span-3"
        >
          {inspectorMode === 'field' && selectedField ? (
            <div className="space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-display text-sm font-semibold text-slate-900">
                    Field Inspector
                  </h2>
                  <p className="truncate font-mono text-xs text-slate-500">
                    {selectedField.id}
                  </p>
                </div>
                <div
                  role="tablist"
                  aria-label="Field settings tabs"
                  className="mt-2.5 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1"
                >
                  {(['general', 'appearance', 'logic'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={fieldTab === tab}
                      onClick={() => setFieldTab(tab)}
                      className={`rounded-md px-2 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                        fieldTab === tab
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              {fieldTab === 'general' && (
                <div className="space-y-3.5">
                  <div>
                    <label htmlFor="insp-label" className="block text-xs font-medium text-slate-700">
                      Field Label
                    </label>
                    <input
                      id="insp-label"
                      type="text"
                      value={selectedField.label}
                      onChange={(e) =>
                        handleUpdateField(selectedField.id, { label: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="insp-desc" className="block text-xs font-medium text-slate-700">
                      Help Description
                    </label>
                    <input
                      id="insp-desc"
                      type="text"
                      value={selectedField.description ?? ''}
                      onChange={(e) =>
                        handleUpdateField(selectedField.id, { description: e.target.value })
                      }
                      placeholder="Optional guidance shown beneath field"
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  {!['section', 'page_break', 'html', 'consent', 'calculation', 'recaptcha', 'repeater'].includes(
                    selectedField.type
                  ) && (
                    <div>
                      <label htmlFor="insp-placeholder" className="block text-xs font-medium text-slate-700">
                        Placeholder
                      </label>
                      <input
                        id="insp-placeholder"
                        type="text"
                        value={selectedField.placeholder ?? ''}
                        onChange={(e) =>
                          handleUpdateField(selectedField.id, {
                            placeholder: e.target.value,
                          })
                        }
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  )}

                  {!['section', 'page_break', 'html', 'calculation', 'hidden', 'recaptcha'].includes(
                    selectedField.type
                  ) && (
                    <label className="flex min-h-[38px] items-center gap-2.5 text-sm font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={selectedField.required}
                        onChange={(e) =>
                          handleUpdateField(selectedField.id, {
                            required: e.target.checked,
                          })
                        }
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                      />
                      <span>Required field</span>
                    </label>
                  )}

                  {selectedField.type === 'recaptcha' && (
                    <div className="space-y-3 border-t border-slate-100 pt-3">
                      <div>
                        <label htmlFor="insp-recaptcha-theme" className="block text-xs font-medium text-slate-700">
                          Widget Theme
                        </label>
                        <select
                          id="insp-recaptcha-theme"
                          value={selectedField.recaptchaTheme ?? 'light'}
                          onChange={(e) =>
                            handleUpdateField(selectedField.id, {
                              recaptchaTheme: e.target.value as RecaptchaTheme,
                            })
                          }
                          className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                        >
                          <option value="light">Light</option>
                          <option value="dark">Dark</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="insp-recaptcha-size" className="block text-xs font-medium text-slate-700">
                          Checkbox Size
                        </label>
                        <select
                          id="insp-recaptcha-size"
                          value={selectedField.recaptchaSize ?? 'normal'}
                          onChange={(e) =>
                            handleUpdateField(selectedField.id, {
                              recaptchaSize: e.target.value as RecaptchaSize,
                            })
                          }
                          className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                        >
                          <option value="normal">Normal</option>
                          <option value="compact">Compact</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setInspectorMode('form');
                          setFormSettingsTab('spam');
                        }}
                        className="text-xs font-medium text-blue-600 hover:underline"
                      >
                        Configure Form reCAPTCHA Version &amp; Threshold &rarr;
                      </button>
                    </div>
                  )}

                  {selectedField.type === 'consent' && (
                    <div>
                      <label htmlFor="insp-consent" className="block text-xs font-medium text-slate-700">
                        Consent Checkbox Copy
                      </label>
                      <textarea
                        id="insp-consent"
                        rows={2}
                        value={selectedField.consentText ?? ''}
                        onChange={(e) =>
                          handleUpdateField(selectedField.id, {
                            consentText: e.target.value,
                          })
                        }
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      />
                    </div>
                  )}

                  {selectedField.type === 'calculation' && (
                    <div className="space-y-2">
                      <label htmlFor="insp-formula" className="block text-xs font-medium text-slate-700">
                        Calculation Formula
                      </label>
                      <input
                        id="insp-formula"
                        type="text"
                        value={selectedField.calculationFormula ?? ''}
                        onChange={(e) =>
                          handleUpdateField(selectedField.id, {
                            calculationFormula: e.target.value,
                          })
                        }
                        placeholder="{f_service} + ({f_hours} * 150)"
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
                      />
                      <div className="flex flex-wrap gap-1">
                        {otherInputFields.map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() =>
                              handleUpdateField(selectedField.id, {
                                calculationFormula: `${selectedField.calculationFormula ?? ''} {${f.id}}`.trim(),
                              })
                            }
                            className="rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-700 hover:border-blue-400 hover:text-blue-700"
                          >
                            +{f.id}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedField.type === 'repeater' && (
                    <div className="space-y-3 border-t border-slate-100 pt-3">
                      <div>
                        <label
                          htmlFor="insp-repeater-add-label"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Add Row Button Label
                        </label>
                        <input
                          id="insp-repeater-add-label"
                          type="text"
                          value={selectedField.repeaterAddLabel ?? 'Add Row'}
                          onChange={(e) =>
                            handleUpdateField(selectedField.id, {
                              repeaterAddLabel: e.target.value,
                            })
                          }
                          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label
                            htmlFor="insp-repeater-min"
                            className="block text-xs font-medium text-slate-700"
                          >
                            Min Rows
                          </label>
                          <input
                            id="insp-repeater-min"
                            type="number"
                            min={0}
                            max={50}
                            value={selectedField.repeaterMinRows ?? 1}
                            onChange={(e) =>
                              handleUpdateField(selectedField.id, {
                                repeaterMinRows: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs tabular-nums"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="insp-repeater-max"
                            className="block text-xs font-medium text-slate-700"
                          >
                            Max Rows
                          </label>
                          <input
                            id="insp-repeater-max"
                            type="number"
                            min={1}
                            max={100}
                            value={selectedField.repeaterMaxRows ?? 10}
                            onChange={(e) =>
                              handleUpdateField(selectedField.id, {
                                repeaterMaxRows: Math.max(1, Number(e.target.value) || 10),
                              })
                            }
                            className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs tabular-nums"
                          />
                        </div>
                      </div>

                      <div className="space-y-2 border-t border-slate-100 pt-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-700">
                            Sub-Fields / Columns ({(selectedField.repeaterFields ?? []).length})
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const current = selectedField.repeaterFields ?? [];
                              const nextCol: RepeaterSubField = {
                                id: `col_${Date.now().toString(36)}_${current.length + 1}`,
                                label: `Column ${current.length + 1}`,
                                type: 'text',
                                required: false,
                              };
                              handleUpdateField(selectedField.id, {
                                repeaterFields: [...current, nextCol],
                              });
                            }}
                            className="text-xs font-medium text-blue-600 hover:underline"
                          >
                            + Add Column
                          </button>
                        </div>

                        <div className="space-y-2.5">
                          {(selectedField.repeaterFields ?? []).map((sf, sfIdx) => {
                            const updateSub = (patch: Partial<RepeaterSubField>) => {
                              const next = [...(selectedField.repeaterFields ?? [])];
                              next[sfIdx] = { ...sf, ...patch };
                              handleUpdateField(selectedField.id, { repeaterFields: next });
                            };
                            return (
                              <div
                                key={sf.id}
                                className="rounded-md border border-slate-200 bg-slate-50/70 p-2.5 space-y-2"
                              >
                                <div className="flex flex-wrap items-center gap-1.5 min-w-0 sm:flex-nowrap">
                                  <input
                                    type="text"
                                    aria-label={`Column ${sfIdx + 1} label`}
                                    value={sf.label}
                                    onChange={(e) => updateSub({ label: e.target.value })}
                                    placeholder="Column label"
                                    className="min-w-[110px] flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                                  />
                                  <select
                                    aria-label={`Column ${sfIdx + 1} type`}
                                    value={sf.type}
                                    onChange={(e) =>
                                      updateSub({
                                        type: e.target.value as RepeaterSubFieldType,
                                        choices:
                                          e.target.value === 'select' && !sf.choices?.length
                                            ? ['Option A', 'Option B']
                                            : sf.choices,
                                      })
                                    }
                                    className="shrink-0 rounded border border-slate-300 bg-white px-1.5 py-1 text-xs"
                                  >
                                    <option value="text">Text</option>
                                    <option value="email">Email</option>
                                    <option value="phone">Phone</option>
                                    <option value="number">Number</option>
                                    <option value="date">Date</option>
                                    <option value="select">Select</option>
                                  </select>
                                  <button
                                    type="button"
                                    aria-label={`Remove column ${sf.label}`}
                                    disabled={(selectedField.repeaterFields ?? []).length <= 1}
                                    onClick={() => {
                                      const next = (selectedField.repeaterFields ?? []).filter(
                                        (_, i) => i !== sfIdx
                                      );
                                      handleUpdateField(selectedField.id, {
                                        repeaterFields: next,
                                      });
                                    }}
                                    className="flex h-8 w-8 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>

                                <div className="flex items-center justify-between gap-2 min-w-0">
                                  <input
                                    type="text"
                                    aria-label={`Column ${sfIdx + 1} placeholder`}
                                    value={sf.placeholder ?? ''}
                                    onChange={(e) =>
                                      updateSub({ placeholder: e.target.value })
                                    }
                                    placeholder="Placeholder"
                                    className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                                  />
                                  <label className="flex shrink-0 items-center gap-1 text-[11px] text-slate-700 whitespace-nowrap">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(sf.required)}
                                      onChange={(e) =>
                                        updateSub({ required: e.target.checked })
                                      }
                                    />
                                    <span>Req</span>
                                  </label>
                                </div>

                                {sf.type === 'select' && (
                                  <input
                                    type="text"
                                    aria-label={`Column ${sfIdx + 1} select options`}
                                    value={(sf.choices ?? []).join(', ')}
                                    onChange={(e) =>
                                      updateSub({
                                        choices: e.target.value
                                          .split(',')
                                          .map((s) => s.trim())
                                          .filter(Boolean),
                                      })
                                    }
                                    placeholder="Option A, Option B, Option C"
                                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                                  />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {selectedField.choices && (
                    <div className="space-y-2 border-t border-slate-100 pt-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700">
                          Choices (Label / Value / Price)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateField(selectedField.id, {
                              choices: [
                                ...(selectedField.choices ?? []),
                                {
                                  label: `Option ${(selectedField.choices?.length ?? 0) + 1}`,
                                  value: `option_${(selectedField.choices?.length ?? 0) + 1}`,
                                  price: 0,
                                },
                              ],
                            })
                          }
                          className="text-xs font-medium text-blue-600 hover:underline"
                        >
                          + Add Choice
                        </button>
                      </div>
                      <div className="space-y-2">
                        {selectedField.choices.map((choice, cIdx) => (
                          <div key={cIdx} className="grid grid-cols-12 gap-1.5">
                            <input
                              type="text"
                              aria-label={`Choice ${cIdx + 1} label`}
                              value={choice.label}
                              onChange={(e) => {
                                const next = [...(selectedField.choices ?? [])];
                                next[cIdx] = { ...choice, label: e.target.value };
                                handleUpdateField(selectedField.id, { choices: next });
                              }}
                              className="col-span-12 sm:col-span-5 rounded border border-slate-300 px-2 py-1.5 text-xs"
                              placeholder="Label"
                            />
                            <input
                              type="text"
                              aria-label={`Choice ${cIdx + 1} value`}
                              value={choice.value}
                              onChange={(e) => {
                                const next = [...(selectedField.choices ?? [])];
                                next[cIdx] = { ...choice, value: e.target.value };
                                handleUpdateField(selectedField.id, { choices: next });
                              }}
                              className="col-span-7 sm:col-span-4 rounded border border-slate-300 px-2 py-1.5 font-mono text-xs"
                              placeholder="Value"
                            />
                            <input
                              type="number"
                              aria-label={`Choice ${cIdx + 1} price`}
                              value={choice.price ?? ''}
                              onChange={(e) => {
                                const next = [...(selectedField.choices ?? [])];
                                const val = e.target.value === '' ? undefined : Number(e.target.value);
                                next[cIdx] = { ...choice, price: val };
                                handleUpdateField(selectedField.id, { choices: next });
                              }}
                              className="col-span-3 sm:col-span-2 rounded border border-slate-300 px-1.5 py-1.5 font-mono text-xs"
                              placeholder="$"
                            />
                            <button
                              type="button"
                              aria-label={`Remove choice ${cIdx + 1}`}
                              onClick={() => {
                                const next = (selectedField.choices ?? []).filter(
                                  (_, i) => i !== cIdx
                                );
                                handleUpdateField(selectedField.id, { choices: next });
                              }}
                              className="col-span-2 sm:col-span-1 flex min-h-[32px] items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {fieldTab === 'appearance' && (
                <div className="space-y-4">
                  <div>
                    <span className="block text-xs font-medium text-slate-700">
                      Column Width
                    </span>
                    <div className="mt-1.5 grid grid-cols-3 gap-2">
                      {(['full', 'half', 'third'] as FieldWidth[]).map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => handleUpdateField(selectedField.id, { width: w })}
                          className={`min-h-[38px] rounded-md border text-xs font-medium capitalize ${
                            selectedField.width === w
                              ? 'border-blue-600 bg-blue-50 text-blue-700'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label htmlFor="insp-css" className="block text-xs font-medium text-slate-700">
                      Custom CSS Class
                    </label>
                    <input
                      id="insp-css"
                      type="text"
                      value={selectedField.cssClass ?? ''}
                      onChange={(e) =>
                        handleUpdateField(selectedField.id, { cssClass: e.target.value })
                      }
                      placeholder="e.g. gf_left_half custom-highlight"
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="insp-admin-label" className="block text-xs font-medium text-slate-700">
                      Admin Label
                    </label>
                    <input
                      id="insp-admin-label"
                      type="text"
                      value={selectedField.adminLabel ?? ''}
                      onChange={(e) =>
                        handleUpdateField(selectedField.id, { adminLabel: e.target.value })
                      }
                      placeholder="Internal entries table column name"
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              {fieldTab === 'logic' && (
                <div className="space-y-4">
                  <label className="flex min-h-[38px] items-center gap-2.5 text-sm font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedField.conditionalLogic?.enabled)}
                      onChange={(e) => {
                        const enabled = e.target.checked;
                        const existing = selectedField.conditionalLogic;
                        handleUpdateField(selectedField.id, {
                          conditionalLogic: {
                            enabled,
                            action: existing?.action ?? 'show',
                            logicType: existing?.logicType ?? 'all',
                            rules:
                              existing?.rules && existing.rules.length > 0
                                ? existing.rules
                                : [
                                    {
                                      fieldId: otherInputFields[0]?.id ?? '',
                                      operator: 'is',
                                      value: '',
                                    },
                                  ],
                          },
                        });
                      }}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600"
                    />
                    <span>Enable Conditional Logic</span>
                  </label>

                  {selectedField.conditionalLogic?.enabled && (
                    <div className="space-y-3 border-t border-slate-100 pt-3">
                      <div className="flex items-center gap-2 text-xs text-slate-700">
                        <select
                          aria-label="Conditional action"
                          value={selectedField.conditionalLogic.action}
                          onChange={(e) =>
                            handleUpdateField(selectedField.id, {
                              conditionalLogic: {
                                ...selectedField.conditionalLogic!,
                                action: e.target.value as 'show' | 'hide',
                              },
                            })
                          }
                          className="rounded border border-slate-300 px-2 py-1.5 text-xs font-medium"
                        >
                          <option value="show">Show</option>
                          <option value="hide">Hide</option>
                        </select>
                        <span>this field if</span>
                        <select
                          aria-label="Conditional match type"
                          value={selectedField.conditionalLogic.logicType}
                          onChange={(e) =>
                            handleUpdateField(selectedField.id, {
                              conditionalLogic: {
                                ...selectedField.conditionalLogic!,
                                logicType: e.target.value as 'all' | 'any',
                              },
                            })
                          }
                          className="rounded border border-slate-300 px-2 py-1.5 text-xs font-medium"
                        >
                          <option value="all">All</option>
                          <option value="any">Any</option>
                        </select>
                        <span>rules match:</span>
                      </div>

                      <div className="space-y-2">
                        {selectedField.conditionalLogic.rules.map((rule, rIdx) => (
                          <div key={rIdx} className="grid grid-cols-12 gap-1.5">
                            <select
                              aria-label={`Rule ${rIdx + 1} field`}
                              value={rule.fieldId}
                              onChange={(e) => {
                                const rules = [...selectedField.conditionalLogic!.rules];
                                rules[rIdx] = { ...rule, fieldId: e.target.value };
                                handleUpdateField(selectedField.id, {
                                  conditionalLogic: {
                                    ...selectedField.conditionalLogic!,
                                    rules,
                                  },
                                });
                              }}
                              className="col-span-12 sm:col-span-5 rounded border border-slate-300 px-2 py-1.5 text-xs"
                            >
                              {otherInputFields.map((f) => (
                                <option key={f.id} value={f.id}>
                                  {f.label}
                                </option>
                              ))}
                            </select>

                            <select
                              aria-label={`Rule ${rIdx + 1} operator`}
                              value={rule.operator}
                              onChange={(e) => {
                                const rules = [...selectedField.conditionalLogic!.rules];
                                rules[rIdx] = {
                                  ...rule,
                                  operator: e.target.value as ConditionOperator,
                                };
                                handleUpdateField(selectedField.id, {
                                  conditionalLogic: {
                                    ...selectedField.conditionalLogic!,
                                    rules,
                                  },
                                });
                              }}
                              className="col-span-5 sm:col-span-3 rounded border border-slate-300 px-1.5 py-1.5 text-xs"
                            >
                              {OPERATORS.map((op) => (
                                <option key={op.value} value={op.value}>
                                  {op.label}
                                </option>
                              ))}
                            </select>

                            <input
                              type="text"
                              aria-label={`Rule ${rIdx + 1} value`}
                              value={rule.value}
                              disabled={
                                rule.operator === 'is_empty' ||
                                rule.operator === 'is_not_empty'
                              }
                              onChange={(e) => {
                                const rules = [...selectedField.conditionalLogic!.rules];
                                rules[rIdx] = { ...rule, value: e.target.value };
                                handleUpdateField(selectedField.id, {
                                  conditionalLogic: {
                                    ...selectedField.conditionalLogic!,
                                    rules,
                                  },
                                });
                              }}
                              placeholder="Value"
                              className="col-span-5 sm:col-span-3 rounded border border-slate-300 px-2 py-1.5 text-xs disabled:bg-slate-100"
                            />

                            <button
                              type="button"
                              aria-label={`Remove rule ${rIdx + 1}`}
                              onClick={() => {
                                const rules = selectedField.conditionalLogic!.rules.filter(
                                  (_, i) => i !== rIdx
                                );
                                handleUpdateField(selectedField.id, {
                                  conditionalLogic: {
                                    ...selectedField.conditionalLogic!,
                                    rules,
                                  },
                                });
                              }}
                              className="col-span-2 sm:col-span-1 flex min-h-[32px] items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateField(selectedField.id, {
                            conditionalLogic: {
                              ...selectedField.conditionalLogic!,
                              rules: [
                                ...selectedField.conditionalLogic!.rules,
                                {
                                  fieldId: otherInputFields[0]?.id ?? '',
                                  operator: 'is',
                                  value: '',
                                },
                              ],
                            },
                          })
                        }
                        className="text-xs font-medium text-blue-600 hover:underline"
                      >
                        + Add Condition Rule
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            /* Form Settings Inspector (Settings / Confirmations / Notifications / Webhooks) */
            <div className="space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Form Settings &amp; Workflows
                </h2>
                <div role="tablist" aria-label="Form workflow tabs" className="mt-2.5 flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
                  {(
                    [
                      ['general', 'General'],
                      ['theme', 'Theme'],
                      ['spam', 'Anti-Spam'],
                      ['confirmations', 'Confirmations'],
                      ['notifications', 'Notifications'],
                      ['webhooks', 'Webhooks'],
                    ] as const
                  ).map(([tab, label]) => (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={formSettingsTab === tab}
                      onClick={() => setFormSettingsTab(tab)}
                      className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        formSettingsTab === tab
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {formSettingsTab === 'theme' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-900">
                        Preset Form Themes
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Applied across Studio, WP shortcodes &amp; Gutenberg blocks.
                      </p>
                    </div>
                    {resolvedTheme.hasCustomOverrides && (
                      <button
                        type="button"
                        onClick={resetThemeToPreset}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-blue-600 hover:bg-blue-50 whitespace-nowrap"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>

                  {/* 6 Visual Theme Preset Cards */}
                  <div
                    role="radiogroup"
                    aria-label="Form preset themes"
                    className="grid grid-cols-2 gap-2"
                  >
                    {FORM_THEME_PRESET_LIST.map((preset) => {
                      const isSelected = resolvedTheme.preset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => selectThemePreset(preset.id)}
                          className={`group rounded-lg border p-2.5 text-left transition-all focus-visible:outline-2 focus-visible:outline-blue-600 ${
                            isSelected
                              ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          {/* Miniature Theme Preview Thumbnail */}
                          <div
                            className="mb-2 overflow-hidden rounded p-2"
                            style={{
                              backgroundColor: preset.surfaceColor,
                              border:
                                preset.containerBorderWidth > 0
                                  ? `${preset.containerBorderWidth}px solid ${preset.containerBorderColor}`
                                  : '1px dashed #e2e8f0',
                            }}
                          >
                            <div
                              className="h-1.5 w-12 rounded-xs"
                              style={{ backgroundColor: preset.textColor, opacity: 0.85 }}
                            />
                            <div
                              className="mt-1.5 h-3.5 w-full"
                              style={{
                                backgroundColor:
                                  preset.inputStyle === 'filled'
                                    ? preset.inputFilledBg
                                    : preset.inputBg,
                                borderBottom: `1px solid ${preset.inputBorder}`,
                                borderTop:
                                  preset.inputStyle === 'underline'
                                    ? 'none'
                                    : `1px solid ${preset.inputBorder}`,
                                borderLeft:
                                  preset.inputStyle === 'underline'
                                    ? 'none'
                                    : `1px solid ${preset.inputBorder}`,
                                borderRight:
                                  preset.inputStyle === 'underline'
                                    ? 'none'
                                    : `1px solid ${preset.inputBorder}`,
                                borderRadius:
                                  preset.inputStyle === 'underline'
                                    ? '0px'
                                    : `${Math.min(preset.borderRadius, 6)}px`,
                              }}
                            />
                            <div
                              className="mt-1.5 h-2.5 w-10"
                              style={{
                                backgroundColor: preset.accentColor,
                                borderRadius: `${Math.min(preset.borderRadius, 4)}px`,
                              }}
                            />
                          </div>

                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-semibold text-slate-900">
                              {preset.name}
                            </span>
                            {isSelected && (
                              <Check className="h-3.5 w-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                            )}
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-500">
                            {preset.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Field Label Placement & Floating Modes */}
                  <div className="border-t border-slate-100 pt-3.5 space-y-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-900">
                        Field Label Style
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Place labels above, beside, inside the field, or notched on the border.
                      </p>
                    </div>
                    <div
                      role="radiogroup"
                      aria-label="Field label style"
                      className="grid grid-cols-2 gap-2"
                    >
                      {FORM_LABEL_STYLES.map((ls) => {
                        const isSelected = resolvedTheme.labelStyle === ls.id;
                        return (
                          <button
                            key={ls.id}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            onClick={() => updateFormTheme({ labelStyle: ls.id as FormLabelStyle })}
                            className={`rounded-lg border p-2 text-left transition-all focus-visible:outline-2 focus-visible:outline-blue-600 ${
                              isSelected
                                ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                          >
                            {/* Miniature Label Placement Diagram */}
                            <div className="mb-1.5 flex h-10 items-center justify-center rounded bg-slate-50 px-2">
                              {ls.id === 'top' && (
                                <div className="w-full space-y-1">
                                  <div className="h-1.5 w-8 rounded-xs bg-slate-600" />
                                  <div className="h-4 w-full rounded border border-slate-300 bg-white" />
                                </div>
                              )}
                              {ls.id === 'left' && (
                                <div className="flex w-full items-center gap-1.5">
                                  <div className="h-1.5 w-7 shrink-0 rounded-xs bg-slate-600" />
                                  <div className="h-4 flex-1 rounded border border-slate-300 bg-white" />
                                </div>
                              )}
                              {ls.id === 'floating_inside' && (
                                <div className="w-full rounded-t bg-slate-200/80 px-1.5 pt-1 pb-1 border-b-2 border-blue-600">
                                  <div className="text-[8px] font-semibold leading-none text-blue-700">
                                    Label
                                  </div>
                                  <div className="mt-0.5 text-[9px] leading-none text-slate-600">
                                    Input text
                                  </div>
                                </div>
                              )}
                              {ls.id === 'floating_notch' && (
                                <div className="relative mt-1 w-full rounded border border-blue-600 bg-white px-1.5 py-1.5">
                                  <span className="absolute -top-1.5 left-1.5 bg-white px-0.5 text-[8px] font-semibold leading-none text-blue-700">
                                    Label
                                  </span>
                                  <div className="text-[9px] leading-none text-slate-600">
                                    Input text
                                  </div>
                                </div>
                              )}
                            </div>
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11px] font-semibold text-slate-900">
                                {ls.name}
                              </span>
                              {isSelected && (
                                <Check className="h-3 w-3 text-blue-600 shrink-0" aria-hidden="true" />
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Per-Form Visual Overrides */}
                  <div className="border-t border-slate-100 pt-3.5 space-y-3.5">
                    <p className="text-xs font-semibold text-slate-900">
                      Custom Overrides
                    </p>

                    {/* Accent Color */}
                    <div>
                      <div className="flex items-center justify-between">
                        <label htmlFor="theme-accent-hex" className="text-xs font-medium text-slate-700">
                          Accent Color
                        </label>
                        <input
                          id="theme-accent-hex"
                          type="text"
                          value={resolvedTheme.accentColor}
                          onChange={(e) => updateFormTheme({ accentColor: e.target.value })}
                          className="w-20 rounded border border-slate-300 px-1.5 py-0.5 font-mono text-[11px] text-slate-700"
                        />
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {THEME_ACCENT_SWATCHES.map((sw) => (
                          <button
                            key={sw.hex}
                            type="button"
                            title={sw.name}
                            aria-label={`Set theme accent to ${sw.name}`}
                            aria-pressed={resolvedTheme.accentColor === sw.hex}
                            onClick={() => updateFormTheme({ accentColor: sw.hex })}
                            className={`h-6 w-6 rounded-full border transition-transform ${
                              resolvedTheme.accentColor === sw.hex
                                ? 'scale-110 ring-2 ring-blue-600 ring-offset-1 border-white'
                                : 'border-slate-300 hover:scale-105'
                            }`}
                            style={{ backgroundColor: sw.hex }}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Surface Background */}
                    <div>
                      <div className="flex items-center justify-between">
                        <label htmlFor="theme-surface-hex" className="text-xs font-medium text-slate-700">
                          Surface Background
                        </label>
                        <input
                          id="theme-surface-hex"
                          type="text"
                          value={resolvedTheme.surfaceColor}
                          onChange={(e) => updateFormTheme({ surfaceColor: e.target.value })}
                          className="w-20 rounded border border-slate-300 px-1.5 py-0.5 font-mono text-[11px] text-slate-700"
                        />
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {THEME_SURFACE_SWATCHES.map((sw) => (
                          <button
                            key={sw.hex}
                            type="button"
                            title={sw.name}
                            aria-label={`Set theme surface to ${sw.name}`}
                            aria-pressed={resolvedTheme.surfaceColor === sw.hex}
                            onClick={() => updateFormTheme({ surfaceColor: sw.hex })}
                            className={`h-6 w-6 rounded-full border transition-transform ${
                              resolvedTheme.surfaceColor === sw.hex
                                ? 'scale-110 ring-2 ring-blue-600 ring-offset-1 border-slate-400'
                                : 'border-slate-300 hover:scale-105'
                            }`}
                            style={{ backgroundColor: sw.hex }}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Corner Radius */}
                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="theme-border-radius" className="font-medium text-slate-700">
                          Corner Radius
                        </label>
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {resolvedTheme.borderRadius}px
                        </span>
                      </div>
                      <input
                        id="theme-border-radius"
                        type="range"
                        min={0}
                        max={24}
                        step={2}
                        value={resolvedTheme.borderRadius}
                        onChange={(e) =>
                          updateFormTheme({ borderRadius: Number(e.target.value) })
                        }
                        className="mt-1 w-full accent-blue-600"
                      />
                    </div>

                    {/* Input Style */}
                    <div>
                      <span className="block text-xs font-medium text-slate-700">
                        Input Style
                      </span>
                      <div
                        role="group"
                        aria-label="Input field style"
                        className="mt-1.5 grid grid-cols-3 gap-1 rounded-md bg-slate-100 p-1"
                      >
                        {(
                          [
                            ['outlined', 'Outlined'],
                            ['filled', 'Filled'],
                            ['underline', 'Underline'],
                          ] as const
                        ).map(([styleId, label]) => (
                          <button
                            key={styleId}
                            type="button"
                            aria-pressed={resolvedTheme.inputStyle === styleId}
                            onClick={() =>
                              updateFormTheme({ inputStyle: styleId as FormInputStyle })
                            }
                            className={`rounded px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                              resolvedTheme.inputStyle === styleId
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Button Style */}
                    <div>
                      <span className="block text-xs font-medium text-slate-700">
                        Submit Button Style
                      </span>
                      <div
                        role="group"
                        aria-label="Submit button style"
                        className="mt-1.5 grid grid-cols-3 gap-1 rounded-md bg-slate-100 p-1"
                      >
                        {(
                          [
                            ['solid', 'Solid'],
                            ['outline', 'Outline'],
                            ['full', 'Full Width'],
                          ] as const
                        ).map(([btnId, label]) => (
                          <button
                            key={btnId}
                            type="button"
                            aria-pressed={resolvedTheme.buttonStyle === btnId}
                            onClick={() =>
                              updateFormTheme({ buttonStyle: btnId as FormButtonStyle })
                            }
                            className={`rounded px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                              resolvedTheme.buttonStyle === btnId
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {formSettingsTab === 'spam' && (
                <div className="space-y-4">
                  {/* Effective Anti-Spam & CAPTCHA Policy Summary */}
                  <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                      <span>Active Protection</span>
                    </div>
                    <p className="text-slate-600 leading-relaxed tabular-nums">
                      {formatAntiSpamSummary(effectiveAntiSpam, effectiveRecaptcha)}
                    </p>
                  </div>

                  {/* Per-Form Challenge & Automated Guards */}
                  <div className="space-y-3">
                    <div>
                      <label htmlFor="fs-antispam-provider" className="block text-xs font-medium text-slate-700">
                        Challenge Provider Override
                      </label>
                      <select
                        id="fs-antispam-provider"
                        value={formAntiSpam.challengeMode ?? 'inherit'}
                        onChange={(e) =>
                          updateFormAntiSpam({
                            challengeMode: e.target.value as 'inherit' | AntiSpamChallengeProvider,
                          })
                        }
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                      >
                        <option value="inherit">
                          Inherit Global ({globalAntiSpam.challengeProvider === 'none'
                            ? 'None'
                            : globalAntiSpam.challengeProvider === 'turnstile'
                              ? 'Cloudflare Turnstile'
                              : globalAntiSpam.challengeProvider === 'hcaptcha'
                                ? 'hCaptcha'
                                : 'Math Challenge'})
                        </option>
                        <option value="none">None (Zero-Friction Guards Only)</option>
                        <option value="turnstile">Cloudflare Turnstile</option>
                        <option value="hcaptcha">hCaptcha</option>
                        <option value="math">Built-in Math Challenge (No Keys)</option>
                      </select>
                    </div>

                    <div className="space-y-2 rounded-md border border-slate-200 bg-white p-3">
                      <p className="text-xs font-semibold text-slate-900">
                        Automated Anti-Spam Guards
                      </p>

                      <label className="flex min-h-[32px] items-center justify-between gap-2 text-xs text-slate-700">
                        <span>Hidden Honeypot Field</span>
                        <input
                          type="checkbox"
                          checked={form.settings.honeypotEnabled}
                          onChange={(e) =>
                            commitForm({
                              settings: { ...form.settings, honeypotEnabled: e.target.checked },
                            })
                          }
                          className="h-4 w-4 rounded border-slate-300 text-blue-600"
                        />
                      </label>

                      {(
                        [
                          [
                            'timeTrapEnabled',
                            `Minimum Fill Time-Trap (${globalAntiSpam.minSubmitSeconds}s)`,
                            globalAntiSpam.timeTrapEnabled,
                          ],
                          [
                            'rateLimitEnabled',
                            `Per-IP Rate Limit (${globalAntiSpam.rateLimitMax}/${globalAntiSpam.rateLimitWindowMinutes}m)`,
                            globalAntiSpam.rateLimitEnabled,
                          ],
                          [
                            'blockDisposableEmails',
                            'Block Disposable Email Domains',
                            globalAntiSpam.blockDisposableEmails,
                          ],
                          [
                            'keywordBlocklistEnabled',
                            'Keyword & Link Limit Filter',
                            globalAntiSpam.keywordBlocklistEnabled,
                          ],
                          [
                            'akismetEnabled',
                            'Akismet Native WP Filter',
                            globalAntiSpam.akismetEnabled,
                          ],
                        ] as const
                      ).map(([key, label, globalDefault]) => {
                        const overrideVal = formAntiSpam[key];
                        const selectVal =
                          overrideVal === undefined
                            ? 'inherit'
                            : overrideVal
                              ? 'enabled'
                              : 'disabled';
                        return (
                          <div
                            key={key}
                            className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs"
                          >
                            <label htmlFor={`fs-as-${key}`} className="text-slate-700">
                              {label}
                            </label>
                            <select
                              id={`fs-as-${key}`}
                              value={selectVal}
                              onChange={(e) => {
                                const v = e.target.value;
                                updateFormAntiSpam({
                                  [key]:
                                    v === 'inherit'
                                      ? undefined
                                      : v === 'enabled',
                                } as Partial<FormAntiSpamSettings>);
                              }}
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-800"
                            >
                              <option value="inherit">
                                Inherit ({globalDefault ? 'On' : 'Off'})
                              </option>
                              <option value="enabled">Force On</option>
                              <option value="disabled">Disable</option>
                            </select>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Optional Google reCAPTCHA Scope */}
                  <div className="border-t border-slate-200 pt-3 space-y-3">
                    <div>
                      <label htmlFor="fs-recaptcha-mode" className="block text-xs font-medium text-slate-700">
                        Google reCAPTCHA Scope (Optional)
                      </label>
                      <select
                        id="fs-recaptcha-mode"
                        value={formRecaptcha.mode}
                        onChange={(e) => {
                          const mode = e.target.value as FormRecaptchaSettings['mode'];
                          updateFormRecaptcha({
                            mode,
                            version:
                              mode === 'custom'
                                ? formRecaptcha.version ?? globalRecaptcha.version
                                : formRecaptcha.version,
                            scoreThreshold:
                              mode === 'custom'
                                ? formRecaptcha.scoreThreshold ?? globalRecaptcha.scoreThreshold
                                : formRecaptcha.scoreThreshold,
                          });
                        }}
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                      >
                        <option value="inherit">
                          Inherit Global Default ({globalRecaptcha.enabled ? 'Enabled' : 'Disabled'})
                        </option>
                        <option value="custom">Enable Custom Per-Form Override</option>
                        <option value="disabled">Disable on This Form</option>
                      </select>
                    </div>

                    {formRecaptcha.mode === 'custom' && (
                      <div className="space-y-3 border-t border-slate-100 pt-3">
                        <div>
                          <label htmlFor="fs-recaptcha-version" className="block text-xs font-medium text-slate-700">
                            Override Version
                          </label>
                          <select
                            id="fs-recaptcha-version"
                            value={formRecaptcha.version ?? globalRecaptcha.version}
                            onChange={(e) =>
                              updateFormRecaptcha({
                                version: e.target.value as RecaptchaVersion,
                              })
                            }
                            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                          >
                            <option value="v3">reCAPTCHA v3 (Score-based)</option>
                            <option value="v2_checkbox">reCAPTCHA v2 (Checkbox)</option>
                            <option value="v2_invisible">reCAPTCHA v2 (Invisible Badge)</option>
                          </select>
                        </div>

                        {(formRecaptcha.version ?? globalRecaptcha.version) === 'v3' ? (
                          <>
                            <div>
                              <label
                                htmlFor="fs-recaptcha-threshold"
                                className="block text-xs font-medium text-slate-700 tabular-nums"
                              >
                                v3 Score Threshold (
                                {(
                                  formRecaptcha.scoreThreshold ??
                                  globalRecaptcha.scoreThreshold
                                ).toFixed(1)}
                                )
                              </label>
                              <input
                                id="fs-recaptcha-threshold"
                                type="range"
                                min="0.1"
                                max="0.9"
                                step="0.1"
                                value={
                                  formRecaptcha.scoreThreshold ??
                                  globalRecaptcha.scoreThreshold
                                }
                                onChange={(e) =>
                                  updateFormRecaptcha({
                                    scoreThreshold: Number(e.target.value),
                                  })
                                }
                                className="mt-1.5 w-full accent-blue-600"
                              />
                            </div>
                            <div>
                              <label htmlFor="fs-recaptcha-action" className="block text-xs font-medium text-slate-700">
                                v3 Action Name
                              </label>
                              <input
                                id="fs-recaptcha-action"
                                type="text"
                                value={formRecaptcha.actionName ?? `formaforge_form_${form.numericId}`}
                                onChange={(e) =>
                                  updateFormRecaptcha({ actionName: e.target.value })
                                }
                                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
                              />
                            </div>
                          </>
                        ) : (
                          <>
                            <div>
                              <label htmlFor="fs-recaptcha-theme" className="block text-xs font-medium text-slate-700">
                                Widget Theme
                              </label>
                              <select
                                id="fs-recaptcha-theme"
                                value={formRecaptcha.theme ?? globalRecaptcha.theme}
                                onChange={(e) =>
                                  updateFormRecaptcha({
                                    theme: e.target.value as RecaptchaTheme,
                                  })
                                }
                                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                              >
                                <option value="light">Light</option>
                                <option value="dark">Dark</option>
                              </select>
                            </div>
                            {(formRecaptcha.version ?? globalRecaptcha.version) ===
                              'v2_checkbox' && (
                              <div>
                                <label htmlFor="fs-recaptcha-size" className="block text-xs font-medium text-slate-700">
                                  Checkbox Size
                                </label>
                                <select
                                  id="fs-recaptcha-size"
                                  value={formRecaptcha.size ?? globalRecaptcha.size}
                                  onChange={(e) =>
                                    updateFormRecaptcha({
                                      size: e.target.value as RecaptchaSize,
                                    })
                                  }
                                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                                >
                                  <option value="normal">Normal</option>
                                  <option value="compact">Compact</option>
                                </select>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {formSettingsTab === 'general' && (
                <div className="space-y-3">
                  <div>
                    <label htmlFor="fs-submit-text" className="block text-xs font-medium text-slate-700">
                      Submit Button Label
                    </label>
                    <input
                      id="fs-submit-text"
                      type="text"
                      value={form.settings.submitButtonText}
                      onChange={(e) =>
                        commitForm({
                          settings: { ...form.settings, submitButtonText: e.target.value },
                        })
                      }
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <label className="flex min-h-[36px] items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.settings.honeypotEnabled}
                      onChange={(e) =>
                        commitForm({
                          settings: { ...form.settings, honeypotEnabled: e.target.checked },
                        })
                      }
                    />
                    <span>Enable Honeypot Anti-Spam Protection</span>
                  </label>
                  <label className="flex min-h-[36px] items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.settings.ajaxEnabled}
                      onChange={(e) =>
                        commitForm({
                          settings: { ...form.settings, ajaxEnabled: e.target.checked },
                        })
                      }
                    />
                    <span>Submit via AJAX without page reload</span>
                  </label>
                  <label className="flex min-h-[36px] items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.settings.saveAndContinue}
                      onChange={(e) =>
                        commitForm({
                          settings: { ...form.settings, saveAndContinue: e.target.checked },
                        })
                      }
                    />
                    <span>Allow Save &amp; Continue Later</span>
                  </label>
                </div>
              )}

              {formSettingsTab === 'confirmations' && (
                <div className="space-y-3">
                  {form.confirmations.map((conf, cIdx) => (
                    <div key={conf.id} className="space-y-2.5 border-b border-slate-100 pb-3 last:border-0">
                      <p className="text-xs font-semibold text-slate-800">{conf.name}</p>
                      <select
                        aria-label="Confirmation type"
                        value={conf.type}
                        onChange={(e) => {
                          const next = [...form.confirmations];
                          next[cIdx] = {
                            ...conf,
                            type: e.target.value as 'message' | 'redirect' | 'page',
                          };
                          commitForm({ confirmations: next });
                        }}
                        className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                      >
                        <option value="message">Text Message</option>
                        <option value="redirect">External Redirect URL</option>
                        <option value="page">WordPress Page</option>
                      </select>
                      {conf.type === 'redirect' ? (
                        <input
                          type="url"
                          value={conf.redirectUrl ?? ''}
                          onChange={(e) => {
                            const next = [...form.confirmations];
                            next[cIdx] = { ...conf, redirectUrl: e.target.value };
                            commitForm({ confirmations: next });
                          }}
                          placeholder="https://yoursite.com/thank-you"
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                        />
                      ) : (
                        <textarea
                          rows={3}
                          value={conf.message}
                          onChange={(e) => {
                            const next = [...form.confirmations];
                            next[cIdx] = { ...conf, message: e.target.value };
                            commitForm({ confirmations: next });
                          }}
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}

              {formSettingsTab === 'notifications' && (
                <div className="space-y-3">
                  {form.notifications.map((notif, nIdx) => (
                    <div key={notif.id} className="space-y-2 border-b border-slate-100 pb-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-800">
                          {notif.name}
                        </span>
                        <label className="flex items-center gap-1.5 text-xs text-slate-600">
                          <input
                            type="checkbox"
                            checked={notif.active}
                            onChange={(e) => {
                              const next = [...form.notifications];
                              next[nIdx] = { ...notif, active: e.target.checked };
                              commitForm({ notifications: next });
                            }}
                          />
                          Active
                        </label>
                      </div>
                      <input
                        type="text"
                        aria-label={`${notif.name} recipient`}
                        value={notif.to}
                        onChange={(e) => {
                          const next = [...form.notifications];
                          next[nIdx] = { ...notif, to: e.target.value };
                          commitForm({ notifications: next });
                        }}
                        placeholder="To: {admin_email}"
                        className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        aria-label={`${notif.name} subject`}
                        value={notif.subject}
                        onChange={(e) => {
                          const next = [...form.notifications];
                          next[nIdx] = { ...notif, subject: e.target.value };
                          commitForm({ notifications: next });
                        }}
                        placeholder="Subject"
                        className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      commitForm({
                        notifications: [
                          ...form.notifications,
                          {
                            id: `notif_${Date.now()}`,
                            name: `Notification ${form.notifications.length + 1}`,
                            active: true,
                            to: '{admin_email}',
                            fromName: 'FormaForge Forms',
                            fromEmail: '{admin_email}',
                            subject: `New Entry: {form_title}`,
                            message: '{all_fields}',
                          },
                        ],
                      })
                    }
                    className="text-xs font-medium text-blue-600 hover:underline"
                  >
                    + Add Email Notification
                  </button>
                </div>
              )}

              {formSettingsTab === 'webhooks' && (
                <div className="space-y-3">
                  {form.webhooks.length === 0 && (
                    <p className="text-xs text-slate-500">
                      Dispatch signed JSON payloads to Zapier, Make, Slack, or custom CRMs upon every submission.
                    </p>
                  )}
                  {form.webhooks.map((hook, wIdx) => (
                    <div key={hook.id} className="space-y-2 border-b border-slate-100 pb-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-800">{hook.name}</span>
                        <label className="flex items-center gap-1.5 text-xs text-slate-600">
                          <input
                            type="checkbox"
                            checked={hook.active}
                            onChange={(e) => {
                              const next = [...form.webhooks];
                              next[wIdx] = { ...hook, active: e.target.checked };
                              commitForm({ webhooks: next });
                            }}
                          />
                          Active
                        </label>
                      </div>
                      <input
                        type="url"
                        aria-label={`${hook.name} endpoint URL`}
                        value={hook.url}
                        onChange={(e) => {
                          const next = [...form.webhooks];
                          next[wIdx] = { ...hook, url: e.target.value };
                          commitForm({ webhooks: next });
                        }}
                        placeholder="https://hooks.example.com/endpoint"
                        className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      commitForm({
                        webhooks: [
                          ...form.webhooks,
                          {
                            id: `wh_${Date.now()}`,
                            name: `Webhook ${form.webhooks.length + 1}`,
                            active: true,
                            url: 'https://hooks.example.com/formaforge',
                            method: 'POST',
                            format: 'json',
                          },
                        ],
                      })
                    }
                    className="text-xs font-medium text-blue-600 hover:underline"
                  >
                    + Add Webhook Endpoint
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
