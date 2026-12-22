import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Mail,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  EntryCaptchaResult,
  EntryMailLog,
  EntryValue,
  FormField,
  FormValuesMap,
  GlobalMailerConfig,
  GlobalRecaptchaConfig,
  MailSimOutcome,
  RepeaterRow,
  WordPressForm,
} from '../types/forms';
import {
  computeFormTotal,
  evaluateCalculationFormula,
  evaluateFieldVisibility,
  evaluateRecaptchaSubmission,
  formatMailerSummary,
  getPageBreakMeta,
  isRepeaterRows,
  resolveEffectiveRecaptcha,
  resolveMergeTags,
  simulateFormNotifications,
  splitFieldsIntoPages,
  validateFormFields,
  type RecaptchaSimOutcome,
} from '../utils/logicEngine';

interface FormPreviewViewProps {
  form: WordPressForm;
  globalRecaptcha: GlobalRecaptchaConfig;
  globalMailer: GlobalMailerConfig;
  onLogEntry: (
    form: WordPressForm,
    values: FormValuesMap,
    calculatedTotal?: number,
    captchaResult?: EntryCaptchaResult,
    mailLogs?: EntryMailLog[]
  ) => void;
  onViewEntries: () => void;
  onBackToBuilder: () => void;
}

export function FormPreviewView({
  form,
  globalRecaptcha,
  globalMailer,
  onLogEntry,
  onViewEntries,
  onBackToBuilder,
}: FormPreviewViewProps) {
  const createEmptyRepeaterRow = (field: FormField): RepeaterRow => {
    const row: RepeaterRow = {};
    for (const sf of field.repeaterFields ?? []) {
      row[sf.id] = '';
    }
    return row;
  };

  const buildInitialValues = (targetForm: WordPressForm): FormValuesMap => {
    const init: FormValuesMap = {};
    for (const f of targetForm.fields) {
      if (f.type === 'repeater') {
        const startCount = Math.max(1, f.repeaterMinRows ?? 1);
        init[f.id] = Array.from({ length: startCount }, () =>
          createEmptyRepeaterRow(f)
        );
      } else if (f.defaultValue !== undefined && f.defaultValue !== '') {
        init[f.id] = f.defaultValue;
      } else if (f.type === 'checkbox' || f.type === 'multiselect') {
        init[f.id] = [];
      } else if (f.type === 'consent') {
        init[f.id] = false;
      }
    }
    return init;
  };

  const [values, setValues] = useState<FormValuesMap>(() => buildInitialValues(form));
  const [pageIndex, setPageIndex] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmationText, setConfirmationText] = useState<string | null>(null);
  const [v2Checked, setV2Checked] = useState(false);
  const [simOutcome, setSimOutcome] = useState<RecaptchaSimOutcome>('human');
  const [captchaError, setCaptchaError] = useState<string | null>(null);
  const [lastCaptchaResult, setLastCaptchaResult] = useState<EntryCaptchaResult | null>(
    null
  );
  const [mailSimOutcome, setMailSimOutcome] = useState<MailSimOutcome>('delivered');
  const [lastMailLogs, setLastMailLogs] = useState<EntryMailLog[]>([]);

  useEffect(() => {
    setValues(buildInitialValues(form));
    setPageIndex(0);
    setErrors({});
    setConfirmationText(null);
    setV2Checked(false);
    setSimOutcome('human');
    setCaptchaError(null);
    setLastCaptchaResult(null);
    setMailSimOutcome('delivered');
    setLastMailLogs([]);
  }, [form.id]);

  const pages = useMemo(() => splitFieldsIntoPages(form.fields), [form.fields]);
  const pageBreakMeta = useMemo(() => getPageBreakMeta(form.fields), [form.fields]);
  const currentFields = pages[pageIndex] ?? [];
  const totalPages = pages.length;

  const recaptchaPolicy = useMemo(
    () => resolveEffectiveRecaptcha(form, globalRecaptcha),
    [form, globalRecaptcha]
  );

  const hasRecaptchaFieldOnCurrentPage = currentFields.some(
    (f) => f.type === 'recaptcha' && evaluateFieldVisibility(f, values, form.fields)
  );

  const setFieldValue = (fieldId: string, val: EntryValue) => {
    setValues((prev) => ({ ...prev, [fieldId]: val }));
    setErrors((prev) => {
      if (!prev[fieldId]) return prev;
      const copy = { ...prev };
      delete copy[fieldId];
      return copy;
    });
  };

  const handleToggleCheckbox = (fieldId: string, optionValue: string) => {
    const current = Array.isArray(values[fieldId]) ? (values[fieldId] as string[]) : [];
    const next = current.includes(optionValue)
      ? current.filter((v) => v !== optionValue)
      : [...current, optionValue];
    setFieldValue(fieldId, next);
  };

  const handleNextPage = () => {
    const pageErrors = validateFormFields(currentFields, values, form.fields);
    if (Object.keys(pageErrors).length > 0) {
      setErrors(pageErrors);
      return;
    }
    setErrors({});
    setPageIndex((p) => Math.min(totalPages - 1, p + 1));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const pageErrors = validateFormFields(currentFields, values, form.fields);
    if (Object.keys(pageErrors).length > 0) {
      setErrors(pageErrors);
      return;
    }

    const captchaEval = evaluateRecaptchaSubmission(recaptchaPolicy, {
      v2Checked,
      simOutcome,
    });
    if (!captchaEval.ok) {
      setCaptchaError(captchaEval.error || 'Google reCAPTCHA verification failed.');
      setErrors({});
      return;
    }

    const total = computeFormTotal(form, values);
    const submittedValues: FormValuesMap = {};
    for (const f of form.fields) {
      if (
        ['section', 'page_break', 'html', 'calculation', 'recaptcha'].includes(f.type) ||
        !evaluateFieldVisibility(f, values, form.fields)
      ) {
        continue;
      }
      if (values[f.id] !== undefined) {
        submittedValues[f.id] = values[f.id];
      }
    }
    const simulatedMailLogs = simulateFormNotifications(
      form,
      values,
      globalMailer,
      mailSimOutcome
    );
    onLogEntry(
      form,
      submittedValues,
      total,
      captchaEval.result,
      globalMailer.logEmails ? simulatedMailLogs : undefined
    );

    const defaultConf =
      form.confirmations.find((c) => c.isDefault) ?? form.confirmations[0];
    const messageTemplate =
      defaultConf?.type === 'redirect'
        ? `Submission logged. In WordPress production this redirects to: ${defaultConf.redirectUrl || '/'}`
        : defaultConf?.message || 'Thank you for your submission.';

    setLastCaptchaResult(captchaEval.result ?? null);
    setLastMailLogs(simulatedMailLogs);
    setConfirmationText(resolveMergeTags(messageTemplate, form, values));
    setErrors({});
    setCaptchaError(null);
  };

  const handleReset = () => {
    setValues(buildInitialValues(form));
    setPageIndex(0);
    setErrors({});
    setConfirmationText(null);
    setV2Checked(false);
    setSimOutcome('human');
    setCaptchaError(null);
    setLastCaptchaResult(null);
    setMailSimOutcome('delivered');
    setLastMailLogs([]);
  };

  const renderRecaptchaWidget = (field?: FormField) => {
    if (!recaptchaPolicy.enabled) return null;

    const theme = field?.recaptchaTheme ?? recaptchaPolicy.theme;
    const size = field?.recaptchaSize ?? recaptchaPolicy.size;

    if (recaptchaPolicy.version === 'v2_checkbox') {
      const isDark = theme === 'dark';
      return (
        <div
          className={field ? 'space-y-1.5' : 'space-y-1.5 pt-2'}
          data-testid="sim-recaptcha-v2-widget"
        >
          {field && (
            <span className="block text-sm font-medium text-slate-800">
              {field.label}
              <span className="ml-1 text-red-600" aria-hidden="true">
                *
              </span>
            </span>
          )}
          <div
            className={`flex items-center justify-between gap-4 rounded-md border px-4 py-3 ${
              size === 'compact' ? 'max-w-[230px]' : 'max-w-[320px]'
            } ${
              isDark
                ? 'border-slate-700 bg-slate-900 text-slate-100'
                : 'border-slate-300 bg-slate-50 text-slate-900'
            }`}
          >
            <label
              htmlFor="sim-recaptcha-v2-checkbox"
              className="flex min-h-[38px] cursor-pointer items-center gap-3 text-sm font-medium"
            >
              <input
                id="sim-recaptcha-v2-checkbox"
                type="checkbox"
                checked={v2Checked}
                onChange={(e) => {
                  setV2Checked(e.target.checked);
                  if (e.target.checked) setCaptchaError(null);
                }}
                className="h-5 w-5 rounded border-slate-400 text-blue-600 focus:ring-blue-600"
              />
              <span>I&apos;m not a robot</span>
            </label>
            <div className="flex flex-col items-center text-right shrink-0">
              <ShieldCheck
                className={`h-5 w-5 ${isDark ? 'text-blue-400' : 'text-blue-600'}`}
                aria-hidden="true"
              />
              <span className="mt-0.5 text-[10px] font-semibold tracking-tight opacity-80">
                reCAPTCHA
              </span>
              <span className="text-[9px] opacity-60">Privacy · Terms</span>
            </div>
          </div>
          {captchaError && (
            <p className="text-xs font-medium text-red-600">{captchaError}</p>
          )}
        </div>
      );
    }

    return (
      <div
        className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 space-y-2.5"
        data-testid="sim-recaptcha-v3-widget"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-700">
            <ShieldCheck className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
            <span className="font-medium text-slate-900">
              {recaptchaPolicy.version === 'v3'
                ? `Google reCAPTCHA v3 Active (Min Score ${recaptchaPolicy.scoreThreshold.toFixed(1)})`
                : 'Google reCAPTCHA v2 Invisible Active'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <label
              htmlFor="sim-recaptcha-outcome"
              className="text-xs font-medium text-slate-600 whitespace-nowrap"
            >
              Simulate Verification:
            </label>
            <select
              id="sim-recaptcha-outcome"
              value={simOutcome}
              onChange={(e) => {
                setSimOutcome(e.target.value as RecaptchaSimOutcome);
                setCaptchaError(null);
              }}
              className="min-h-[34px] rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800"
            >
              <option value="human">Human (Score 0.9)</option>
              <option value="borderline">Borderline (Score 0.5)</option>
              <option value="bot">Suspicious Bot (Score 0.2)</option>
              <option value="expired">Expired Token</option>
            </select>
          </div>
        </div>
        {captchaError && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-red-700">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{captchaError}</span>
          </p>
        )}
      </div>
    );
  };

  const visibleCount = form.fields.filter(
    (f) =>
      !['section', 'page_break', 'html', 'recaptcha'].includes(f.type) &&
      evaluateFieldVisibility(f, values, form.fields)
  ).length;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Simulator Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
        <div className="text-xs text-slate-600 tabular-nums">
          WordPress Frontend Simulator · Shortcode{' '}
          <code className="font-mono text-slate-900">[formaforge id=&quot;{form.numericId}&quot;]</code>
          {' · '}
          {visibleCount} active fields
          {form.settings.honeypotEnabled && ' · Honeypot armed'}
          {recaptchaPolicy.enabled &&
            (recaptchaPolicy.version === 'v3'
              ? ` · reCAPTCHA v3 (>= ${recaptchaPolicy.scoreThreshold.toFixed(1)})`
              : recaptchaPolicy.version === 'v2_invisible'
                ? ' · reCAPTCHA v2 Invisible'
                : ' · reCAPTCHA v2 Checkbox')}
          {' · '}
          {formatMailerSummary(globalMailer)}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Form</span>
          </button>
          <button
            type="button"
            onClick={onBackToBuilder}
            className="inline-flex min-h-[38px] items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            Edit in Builder
          </button>
        </div>
      </div>

      {/* Rendered WordPress Form Container */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="border-b border-slate-100 pb-5">
          <h2 className="font-display text-2xl font-bold text-slate-900">{form.title}</h2>
          {form.description && (
            <p className="mt-1.5 text-sm text-slate-600">{form.description}</p>
          )}

          {totalPages > 1 && !confirmationText && (
            <div className="mt-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-600 tabular-nums">
                <span>
                  Step {pageIndex + 1} of {totalPages}
                </span>
                <span>{Math.round(((pageIndex + 1) / totalPages) * 100)}%</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-blue-600 transition-all duration-200"
                  style={{ width: `${((pageIndex + 1) / totalPages) * 100}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {confirmationText ? (
          <div className="py-8 space-y-5" role="status" aria-live="polite">
            <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
              <div className="space-y-1">
                <h3 className="font-display text-base font-semibold text-emerald-950">
                  Entry Recorded in WordPress Ledger
                </h3>
                <p className="text-sm text-emerald-900 whitespace-pre-line">
                  {confirmationText}
                </p>
                {lastCaptchaResult && (
                  <p className="pt-1 text-xs font-medium text-emerald-800 tabular-nums">
                    Google reCAPTCHA verified ({lastCaptchaResult.version === 'v3' ? 'v3' : lastCaptchaResult.version === 'v2_invisible' ? 'v2 Invisible' : 'v2 Checkbox'}
                    {typeof lastCaptchaResult.score === 'number'
                      ? ` · Score ${lastCaptchaResult.score.toFixed(1)}`
                      : ''}
                    )
                  </p>
                )}
                {lastMailLogs.length > 0 && (
                  <div className="pt-2 space-y-1 border-t border-emerald-200/70">
                    {lastMailLogs.map((log) => (
                      <p key={log.id} className="text-xs text-emerald-900 tabular-nums">
                        <strong className="font-semibold">{log.notificationName}</strong> &rarr;{' '}
                        <span className="font-mono">{log.to}</span> ·{' '}
                        <span
                          className={
                            log.status === 'delivered'
                              ? 'font-semibold text-emerald-800'
                              : log.status === 'fallback_delivered'
                                ? 'font-semibold text-amber-800'
                                : 'font-semibold text-red-700'
                          }
                        >
                          {log.status === 'delivered'
                            ? 'Delivered'
                            : log.status === 'fallback_delivered'
                              ? 'Delivered via wp_mail Fallback'
                              : 'Failed'}
                        </span>{' '}
                        ({log.transportDetail} · {log.latencyMs} ms)
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onViewEntries}
                className="min-h-[42px] rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                Inspect Logged Entry
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="min-h-[42px] rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Submit Another Test
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-6">
            {(Object.keys(errors).length > 0 || captchaError) && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                {Object.keys(errors).length > 0
                  ? `Please correct the ${Object.keys(errors).length} highlighted field${Object.keys(errors).length > 1 ? 's' : ''} before continuing.`
                  : captchaError}
              </div>
            )}

            <div className="grid grid-cols-12 gap-5">
              {currentFields.map((field) => {
                if (!evaluateFieldVisibility(field, values, form.fields)) {
                  return null;
                }

                const colSpan =
                  field.width === 'half'
                    ? 'col-span-12 sm:col-span-6'
                    : field.width === 'third'
                      ? 'col-span-12 sm:col-span-4'
                      : 'col-span-12';

                const errorMsg = errors[field.id];
                const inputId = `sim_${field.id}`;

                if (field.type === 'section') {
                  return (
                    <div key={field.id} className="col-span-12 border-t border-slate-200 pt-4">
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        {field.label}
                      </h3>
                      {field.description && (
                        <p className="mt-0.5 text-xs text-slate-500">{field.description}</p>
                      )}
                    </div>
                  );
                }

                if (field.type === 'html') {
                  return (
                    <div key={field.id} className="col-span-12 rounded-md bg-slate-50 p-4 text-sm text-slate-700">
                      {field.htmlContent || field.label}
                    </div>
                  );
                }

                if (field.type === 'hidden') {
                  return null;
                }

                if (field.type === 'recaptcha') {
                  return (
                    <div key={field.id} className={colSpan}>
                      {renderRecaptchaWidget(field)}
                    </div>
                  );
                }

                if (field.type === 'calculation') {
                  const computed = evaluateCalculationFormula(
                    field.calculationFormula,
                    values,
                    form.fields
                  );
                  return (
                    <div
                      key={field.id}
                      className={`${colSpan} rounded-lg border border-slate-200 bg-slate-50 px-4 py-3`}
                    >
                      <span className="block text-xs font-medium text-slate-600">
                        {field.label}
                      </span>
                      <p
                        data-testid={`calc-${field.id}`}
                        className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums"
                      >
                        {field.currencyPrefix ?? '$'}
                        {computed.toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </p>
                      {field.description && (
                        <p className="mt-1 text-xs text-slate-500">{field.description}</p>
                      )}
                    </div>
                  );
                }

                return (
                  <div key={field.id} className={colSpan}>
                    {field.type !== 'consent' && (
                      <label
                        htmlFor={inputId}
                        className="block text-sm font-medium text-slate-800"
                      >
                        {field.label}
                        {field.required && (
                          <span className="ml-1 text-red-600" aria-hidden="true">
                            *
                          </span>
                        )}
                      </label>
                    )}

                    <div className="mt-1.5">
                      {field.type === 'textarea' ? (
                        <textarea
                          id={inputId}
                          rows={3}
                          value={String(values[field.id] ?? '')}
                          onChange={(e) => setFieldValue(field.id, e.target.value)}
                          placeholder={field.placeholder}
                          aria-invalid={Boolean(errorMsg)}
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        />
                      ) : field.type === 'select' ? (
                        <select
                          id={inputId}
                          value={String(values[field.id] ?? '')}
                          onChange={(e) => setFieldValue(field.id, e.target.value)}
                          aria-invalid={Boolean(errorMsg)}
                          className="min-h-[42px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        >
                          <option value="">Select an option...</option>
                          {(field.choices ?? []).map((c, idx) => (
                            <option key={idx} value={c.value}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      ) : field.type === 'radio' ? (
                        <div className="space-y-2" role="radiogroup" aria-label={field.label}>
                          {(field.choices ?? []).map((c, idx) => (
                            <label
                              key={idx}
                              className="flex min-h-[36px] items-center gap-2.5 text-sm text-slate-700"
                            >
                              <input
                                type="radio"
                                name={inputId}
                                value={c.value}
                                checked={values[field.id] === c.value}
                                onChange={() => setFieldValue(field.id, c.value)}
                                className="h-4 w-4 border-slate-300 text-blue-600"
                              />
                              <span>{c.label}</span>
                            </label>
                          ))}
                        </div>
                      ) : field.type === 'checkbox' || field.type === 'multiselect' ? (
                        <div className="space-y-2">
                          {(field.choices ?? []).map((c, idx) => {
                            const selected = Array.isArray(values[field.id])
                              ? (values[field.id] as string[]).includes(c.value)
                              : false;
                            return (
                              <label
                                key={idx}
                                className="flex min-h-[36px] items-center gap-2.5 text-sm text-slate-700"
                              >
                                <input
                                  type="checkbox"
                                  checked={selected}
                                  onChange={() => handleToggleCheckbox(field.id, c.value)}
                                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                                />
                                <span>{c.label}</span>
                              </label>
                            );
                          })}
                        </div>
                      ) : field.type === 'consent' ? (
                        <label className="flex min-h-[40px] items-start gap-2.5 text-sm text-slate-700">
                          <input
                            id={inputId}
                            type="checkbox"
                            checked={values[field.id] === true}
                            onChange={(e) => setFieldValue(field.id, e.target.checked)}
                            className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600"
                          />
                          <span>
                            {field.consentText || field.label}
                            {field.required && <span className="ml-1 text-red-600">*</span>}
                          </span>
                        </label>
                      ) : field.type === 'repeater' ? (
                        (() => {
                          const subFields = field.repeaterFields ?? [];
                          const rawVal = values[field.id];
                          const rows: RepeaterRow[] = isRepeaterRows(rawVal)
                            ? rawVal
                            : [createEmptyRepeaterRow(field)];
                          const minRows = Math.max(0, field.repeaterMinRows ?? 1);
                          const maxRows = field.repeaterMaxRows ?? 10;

                          const updateCell = (rowIdx: number, subId: string, cellVal: string) => {
                            const nextRows = rows.map((r, i) =>
                              i === rowIdx ? { ...r, [subId]: cellVal } : r
                            );
                            setFieldValue(field.id, nextRows);
                          };

                          const addRow = () => {
                            if (maxRows > 0 && rows.length >= maxRows) return;
                            setFieldValue(field.id, [...rows, createEmptyRepeaterRow(field)]);
                          };

                          const removeRow = (rowIdx: number) => {
                            if (rows.length <= Math.max(1, minRows)) return;
                            setFieldValue(
                              field.id,
                              rows.filter((_, i) => i !== rowIdx)
                            );
                          };

                          return (
                            <div
                              className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5"
                              data-testid={`repeater-${field.id}`}
                            >
                              {rows.map((row, rowIdx) => (
                                <div
                                  key={rowIdx}
                                  className="rounded-md border border-slate-200 bg-white p-3 space-y-2.5"
                                >
                                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                                    <span className="text-xs font-semibold text-slate-600 tabular-nums">
                                      Row {rowIdx + 1}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => removeRow(rowIdx)}
                                      disabled={rows.length <= Math.max(1, minRows)}
                                      aria-label={`Remove ${field.label} row ${rowIdx + 1}`}
                                      className="inline-flex min-h-[30px] items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-35"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>Remove</span>
                                    </button>
                                  </div>

                                  <div
                                    className={`grid grid-cols-1 gap-3 ${
                                      subFields.length === 2
                                        ? 'sm:grid-cols-2'
                                        : subFields.length >= 3
                                          ? 'sm:grid-cols-3'
                                          : ''
                                    }`}
                                  >
                                    {subFields.map((sf) => {
                                      const cellId = `${inputId}_r${rowIdx}_${sf.id}`;
                                      return (
                                        <div key={sf.id}>
                                          <label
                                            htmlFor={cellId}
                                            className="block text-xs font-medium text-slate-700"
                                          >
                                            {sf.label}
                                            {sf.required && (
                                              <span className="ml-0.5 text-red-600">*</span>
                                            )}
                                          </label>
                                          {sf.type === 'select' ? (
                                            <select
                                              id={cellId}
                                              value={row[sf.id] ?? ''}
                                              onChange={(e) =>
                                                updateCell(rowIdx, sf.id, e.target.value)
                                              }
                                              className="mt-1 min-h-[38px] w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                                            >
                                              <option value="">Select...</option>
                                              {(sf.choices ?? []).map((opt, oIdx) => (
                                                <option key={oIdx} value={opt}>
                                                  {opt}
                                                </option>
                                              ))}
                                            </select>
                                          ) : (
                                            <input
                                              id={cellId}
                                              type={
                                                sf.type === 'email'
                                                  ? 'email'
                                                  : sf.type === 'number'
                                                    ? 'number'
                                                    : sf.type === 'date'
                                                      ? 'date'
                                                      : sf.type === 'phone'
                                                        ? 'tel'
                                                        : 'text'
                                              }
                                              value={row[sf.id] ?? ''}
                                              onChange={(e) =>
                                                updateCell(rowIdx, sf.id, e.target.value)
                                              }
                                              placeholder={sf.placeholder}
                                              className="mt-1 min-h-[38px] w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                                            />
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              ))}

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={addRow}
                                  disabled={maxRows > 0 && rows.length >= maxRows}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-blue-600 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-40 whitespace-nowrap"
                                >
                                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{field.repeaterAddLabel || 'Add Row'}</span>
                                </button>
                                <span className="text-xs text-slate-500 tabular-nums">
                                  {rows.length}
                                  {maxRows > 0 ? ` / ${maxRows}` : ''} row
                                  {rows.length === 1 ? '' : 's'}
                                </span>
                              </div>
                            </div>
                          );
                        })()
                      ) : field.type === 'rating' ? (
                        <div className="flex items-center gap-2">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setFieldValue(field.id, String(star))}
                              className={`h-10 w-10 rounded-md border text-sm font-semibold tabular-nums ${
                                values[field.id] === String(star)
                                  ? 'border-blue-600 bg-blue-600 text-white'
                                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {star}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <input
                          id={inputId}
                          type={
                            field.type === 'email'
                              ? 'email'
                              : field.type === 'number' || field.type === 'quantity'
                                ? 'number'
                                : field.type === 'date'
                                  ? 'date'
                                  : field.type === 'time'
                                    ? 'time'
                                    : field.type === 'website'
                                      ? 'url'
                                      : 'text'
                          }
                          min={field.min}
                          max={field.max}
                          value={String(values[field.id] ?? '')}
                          onChange={(e) => setFieldValue(field.id, e.target.value)}
                          placeholder={field.placeholder}
                          aria-invalid={Boolean(errorMsg)}
                          className="min-h-[42px] w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        />
                      )}
                    </div>

                    {field.description && (
                      <p className="mt-1 text-xs text-slate-500">{field.description}</p>
                    )}
                    {errorMsg && (
                      <p className="mt-1 text-xs font-medium text-red-600">{errorMsg}</p>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Automatic reCAPTCHA Widget on Final Page when no dedicated field is placed */}
            {recaptchaPolicy.enabled &&
              pageIndex === totalPages - 1 &&
              !hasRecaptchaFieldOnCurrentPage &&
              renderRecaptchaWidget()}

            {/* Email Notification Dispatch Simulator Control on Final Page */}
            {pageIndex === totalPages - 1 &&
              form.notifications.some((n) => n.active) && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2 text-xs text-slate-700">
                      <Mail className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
                      <span>
                        <strong className="font-medium text-slate-900">
                          {formatMailerSummary(globalMailer)}
                        </strong>{' '}
                        · {form.notifications.filter((n) => n.active).length} active notification
                        {form.notifications.filter((n) => n.active).length === 1 ? '' : 's'}
                        {globalMailer.fallbackToWpMail && globalMailer.provider !== 'wp_mail'
                          ? ' · Fallback On'
                          : ''}
                      </span>
                    </div>
                    {globalMailer.provider !== 'wp_mail' && (
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor="sim-mail-outcome"
                          className="text-xs font-medium text-slate-600 whitespace-nowrap"
                        >
                          Simulate Mail Dispatch:
                        </label>
                        <select
                          id="sim-mail-outcome"
                          value={mailSimOutcome}
                          onChange={(e) =>
                            setMailSimOutcome(e.target.value as MailSimOutcome)
                          }
                          className="min-h-[34px] rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800"
                        >
                          <option value="delivered">Delivered (200 OK)</option>
                          <option value="fallback">
                            {globalMailer.fallbackToWpMail
                              ? 'Primary Error -> Fallback wp_mail'
                              : 'Primary Error (503)'}
                          </option>
                          <option value="auth_error">Auth Failed (401 / 535)</option>
                          <option value="timeout">Connection Timeout</option>
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              )}

            {/* Pagination & Submit Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
              <div className="flex items-center gap-2">
                {pageIndex > 0 && (
                  <button
                    type="button"
                    onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                    className="min-h-[42px] rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {pageBreakMeta[pageIndex - 1]?.prevButtonText || 'Previous'}
                  </button>
                )}

                {pageIndex < totalPages - 1 ? (
                  <button
                    type="button"
                    onClick={handleNextPage}
                    className="min-h-[42px] rounded-md bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700"
                  >
                    {pageBreakMeta[pageIndex]?.nextButtonText || 'Next Step'}
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="min-h-[42px] rounded-md bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700"
                  >
                    {form.settings.submitButtonText || 'Submit'}
                  </button>
                )}
              </div>

              {form.settings.honeypotEnabled && (
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  <span>Anti-spam honeypot active</span>
                </span>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
