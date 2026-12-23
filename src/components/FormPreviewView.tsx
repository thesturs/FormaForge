import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Mail,
  Palette,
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
  FormLabelStyle,
  FormThemePreset,
  FormValuesMap,
  GlobalAntiSpamConfig,
  GlobalMailerConfig,
  GlobalRecaptchaConfig,
  MailSimOutcome,
  RepeaterRow,
  WordPressForm,
} from '../types/forms';
import {
  computeFormTotal,
  evaluateAntiSpamSubmission,
  evaluateCalculationFormula,
  evaluateFieldVisibility,
  evaluateRecaptchaSubmission,
  formatAntiSpamSummary,
  formatMailerSummary,
  getPageBreakMeta,
  isRepeaterRows,
  resolveEffectiveAntiSpam,
  resolveEffectiveRecaptcha,
  resolveMergeTags,
  simulateFormNotifications,
  splitFieldsIntoPages,
  validateFormFields,
  type RecaptchaSimOutcome,
} from '../utils/logicEngine';
import {
  FORM_LABEL_STYLES,
  FORM_THEME_PRESET_LIST,
  isAlwaysElevatedField,
  resolveFormTheme,
  supportsFloatingLabel,
} from '../utils/formThemes';

interface FormPreviewViewProps {
  form: WordPressForm;
  globalRecaptcha: GlobalRecaptchaConfig;
  globalAntiSpam: GlobalAntiSpamConfig;
  globalMailer: GlobalMailerConfig;
  onUpdateForm?: (updated: WordPressForm) => void;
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
  globalAntiSpam,
  globalMailer,
  onUpdateForm,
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
  const [focusedFieldId, setFocusedFieldId] = useState<string | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmationText, setConfirmationText] = useState<string | null>(null);
  const [v2Checked, setV2Checked] = useState(false);
  const [simOutcome, setSimOutcome] = useState<RecaptchaSimOutcome>('human');
  const [captchaError, setCaptchaError] = useState<string | null>(null);
  const [lastCaptchaResult, setLastCaptchaResult] = useState<EntryCaptchaResult | null>(
    null
  );
  const [turnstileVerified, setTurnstileVerified] = useState(false);
  const [hcaptchaVerified, setHcaptchaVerified] = useState(false);
  const [mathPrompt, setMathPrompt] = useState<{ a: number; b: number }>({ a: 4, b: 7 });
  const [mathAnswer, setMathAnswer] = useState('');
  const [antiSpamSimMode, setAntiSpamSimMode] = useState<
    'human' | 'fast_bot' | 'honeypot' | 'akismet_spam'
  >('human');
  const [recentSubmissions, setRecentSubmissions] = useState(0);
  const [antiSpamError, setAntiSpamError] = useState<string | null>(null);
  const [mailSimOutcome, setMailSimOutcome] = useState<MailSimOutcome>('delivered');
  const [lastMailLogs, setLastMailLogs] = useState<EntryMailLog[]>([]);

  useEffect(() => {
    setValues(buildInitialValues(form));
    setFocusedFieldId(null);
    setPageIndex(0);
    setErrors({});
    setConfirmationText(null);
    setV2Checked(false);
    setSimOutcome('human');
    setCaptchaError(null);
    setLastCaptchaResult(null);
    setTurnstileVerified(false);
    setHcaptchaVerified(false);
    setMathPrompt({ a: 4, b: 7 });
    setMathAnswer('');
    setAntiSpamSimMode('human');
    setRecentSubmissions(0);
    setAntiSpamError(null);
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

  const antiSpamPolicy = useMemo(
    () => resolveEffectiveAntiSpam(form, globalAntiSpam),
    [form, globalAntiSpam]
  );

  const resolvedTheme = useMemo(
    () => resolveFormTheme(form.settings.theme, form.settings.labelPlacement),
    [form.settings.theme, form.settings.labelPlacement]
  );

  const handleQuickPresetChange = (preset: FormThemePreset) => {
    if (!onUpdateForm) return;
    onUpdateForm({
      ...form,
      updatedAt: new Date().toISOString(),
      settings: {
        ...form.settings,
        theme: {
          preset,
          labelStyle: resolvedTheme.labelStyle,
        },
      },
    });
  };

  const handleQuickLabelStyleChange = (labelStyle: FormLabelStyle) => {
    if (!onUpdateForm) return;
    onUpdateForm({
      ...form,
      updatedAt: new Date().toISOString(),
      settings: {
        ...form.settings,
        labelPlacement:
          labelStyle === 'left'
            ? 'left'
            : labelStyle === 'top'
              ? 'top'
              : form.settings.labelPlacement,
        theme: {
          ...(form.settings.theme ?? { preset: resolvedTheme.preset }),
          preset: resolvedTheme.preset,
          labelStyle,
        },
      },
    });
  };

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

  const handleNextPage = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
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

    const antiSpamEval = evaluateAntiSpamSubmission(antiSpamPolicy, values, form.fields, {
      honeypotValue: antiSpamSimMode === 'honeypot' ? 'http://spam-bot.invalid' : '',
      elapsedSeconds:
        antiSpamSimMode === 'fast_bot'
          ? 0.4
          : Math.max(5, antiSpamPolicy.minSubmitSeconds + 1),
      recentSubmissionCount: recentSubmissions,
      challengeVerified:
        antiSpamPolicy.challengeProvider === 'turnstile'
          ? turnstileVerified
          : antiSpamPolicy.challengeProvider === 'hcaptcha'
            ? hcaptchaVerified
            : undefined,
      mathExpected: mathPrompt.a + mathPrompt.b,
      mathInput: mathAnswer,
      simulateAkismetSpam: antiSpamSimMode === 'akismet_spam',
    });
    if (!antiSpamEval.ok) {
      setAntiSpamError(antiSpamEval.error || 'Submission blocked by anti-spam protection.');
      setErrors({});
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
    setRecentSubmissions((c) => c + 1);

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
    setAntiSpamError(null);
  };

  const handleReset = () => {
    setValues(buildInitialValues(form));
    setFocusedFieldId(null);
    setPageIndex(0);
    setErrors({});
    setConfirmationText(null);
    setV2Checked(false);
    setSimOutcome('human');
    setCaptchaError(null);
    setLastCaptchaResult(null);
    setTurnstileVerified(false);
    setHcaptchaVerified(false);
    setMathAnswer('');
    setAntiSpamSimMode('human');
    setRecentSubmissions(0);
    setAntiSpamError(null);
    setMailSimOutcome('delivered');
    setLastMailLogs([]);
  };

  const fieldRadiusPx = Math.min(resolvedTheme.borderRadius, 14);
  const subSurfaceBg = resolvedTheme.isDark ? '#1e293b' : '#f8fafc';
  const subSurfaceBorder = resolvedTheme.isDark ? '#334155' : resolvedTheme.borderColor;
  const errorColor = resolvedTheme.isDark ? '#fca5a5' : '#dc2626';

  const getInputInlineStyle = (
    isFocused: boolean,
    hasError: boolean,
    labelMode: FormLabelStyle
  ): React.CSSProperties => {
    const activeBorder = hasError
      ? '#dc2626'
      : isFocused
        ? resolvedTheme.accentColor
        : resolvedTheme.inputBorder;
    const isUnderline = resolvedTheme.inputStyle === 'underline';
    const isFilled =
      resolvedTheme.inputStyle === 'filled' ||
      (labelMode === 'floating_inside' && resolvedTheme.inputStyle !== 'outlined' && !isUnderline);

    if (labelMode === 'floating_inside') {
      if (isUnderline) {
        return {
          backgroundColor: 'transparent',
          color: resolvedTheme.textColor,
          borderTop: 'none',
          borderLeft: 'none',
          borderRight: 'none',
          borderBottom: `${isFocused ? 2 : 1}px solid ${activeBorder}`,
          borderRadius: '0px',
          outline: 'none',
        };
      }
      if (isFilled) {
        return {
          backgroundColor: resolvedTheme.inputFilledBg,
          color: resolvedTheme.textColor,
          borderTop: 'none',
          borderLeft: 'none',
          borderRight: 'none',
          borderBottom: `${isFocused ? 2 : 1}px solid ${activeBorder}`,
          borderRadius: `${Math.min(fieldRadiusPx, 8)}px ${Math.min(fieldRadiusPx, 8)}px 0px 0px`,
          outline: 'none',
        };
      }
      return {
        backgroundColor: resolvedTheme.inputBg,
        color: resolvedTheme.textColor,
        border: `${isFocused ? 2 : 1}px solid ${activeBorder}`,
        borderRadius: `${fieldRadiusPx}px`,
        outline: 'none',
      };
    }

    if (labelMode === 'floating_notch') {
      return {
        backgroundColor:
          resolvedTheme.inputStyle === 'filled'
            ? resolvedTheme.inputFilledBg
            : resolvedTheme.inputBg,
        color: resolvedTheme.textColor,
        border: `${isFocused ? 2 : 1}px solid ${activeBorder}`,
        borderRadius: `${fieldRadiusPx}px`,
        outline: 'none',
      };
    }

    if (isUnderline) {
      return {
        backgroundColor: 'transparent',
        color: resolvedTheme.textColor,
        borderTop: 'none',
        borderLeft: 'none',
        borderRight: 'none',
        borderBottom: `${isFocused ? 2 : 1}px solid ${activeBorder}`,
        borderRadius: '0px',
        paddingLeft: '2px',
        outline: 'none',
      };
    }

    return {
      backgroundColor: isFilled ? resolvedTheme.inputFilledBg : resolvedTheme.inputBg,
      color: resolvedTheme.textColor,
      border: `1px solid ${activeBorder}`,
      borderRadius: `${fieldRadiusPx}px`,
      boxShadow: isFocused ? `0 0 0 2px ${resolvedTheme.accentColor}33` : 'none',
      outline: 'none',
    };
  };

  const primaryButtonStyle: React.CSSProperties =
    resolvedTheme.buttonStyle === 'outline'
      ? {
          backgroundColor: 'transparent',
          color: resolvedTheme.isDark ? '#f8fafc' : resolvedTheme.accentColor,
          border: `2px solid ${resolvedTheme.accentColor}`,
          borderRadius: `${Math.min(resolvedTheme.borderRadius, 14)}px`,
        }
      : {
          backgroundColor: resolvedTheme.accentColor,
          color: resolvedTheme.accentTextColor,
          border: `1px solid ${resolvedTheme.accentColor}`,
          borderRadius: `${Math.min(resolvedTheme.borderRadius, 14)}px`,
        };

  const renderRecaptchaWidget = (field?: FormField) => {
    if (!recaptchaPolicy.enabled) return null;

    const theme = field?.recaptchaTheme ?? (resolvedTheme.isDark ? 'dark' : recaptchaPolicy.theme);
    const size = field?.recaptchaSize ?? recaptchaPolicy.size;

    if (recaptchaPolicy.version === 'v2_checkbox') {
      const isDark = theme === 'dark';
      return (
        <div
          className={field ? 'space-y-1.5' : 'space-y-1.5 pt-2'}
          data-testid="sim-recaptcha-v2-widget"
        >
          {field && (
            <span
              className="block text-sm font-medium"
              style={{ color: resolvedTheme.textColor }}
            >
              {field.label}
              <span className="ml-1" style={{ color: errorColor }} aria-hidden="true">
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
                className={`h-5 w-5 ${isDark ? 'text-sky-400' : 'text-blue-600'}`}
                aria-hidden="true"
              />
              <span className="mt-0.5 text-[10px] font-semibold tracking-tight opacity-80">
                reCAPTCHA
              </span>
              <span className="text-[9px] opacity-60">Privacy · Terms</span>
            </div>
          </div>
          {captchaError && (
            <p className="text-xs font-medium" style={{ color: errorColor }}>
              {captchaError}
            </p>
          )}
        </div>
      );
    }

    return (
      <div
        className="rounded-lg border px-4 py-3 space-y-2.5"
        style={{
          backgroundColor: subSurfaceBg,
          borderColor: subSurfaceBorder,
          borderRadius: `${fieldRadiusPx}px`,
        }}
        data-testid="sim-recaptcha-v3-widget"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-xs" style={{ color: resolvedTheme.textColor }}>
            <ShieldCheck
              className="h-4 w-4 shrink-0"
              style={{ color: resolvedTheme.accentColor }}
              aria-hidden="true"
            />
            <span className="font-medium">
              {recaptchaPolicy.version === 'v3'
                ? `Google reCAPTCHA v3 Active (Min Score ${recaptchaPolicy.scoreThreshold.toFixed(1)})`
                : 'Google reCAPTCHA v2 Invisible Active'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
            <label
              htmlFor="sim-recaptcha-outcome"
              className="text-xs font-medium whitespace-nowrap"
              style={{ color: resolvedTheme.mutedColor }}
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
              className="min-h-[34px] max-w-full rounded-md border px-2.5 py-1 text-xs font-medium"
              style={{
                backgroundColor: resolvedTheme.inputBg,
                borderColor: resolvedTheme.inputBorder,
                color: resolvedTheme.textColor,
              }}
            >
              <option value="human">Human (Score 0.9)</option>
              <option value="borderline">Borderline (Score 0.5)</option>
              <option value="bot">Suspicious Bot (Score 0.2)</option>
              <option value="expired">Expired Token</option>
            </select>
          </div>
        </div>
        {captchaError && (
          <p className="flex items-center gap-1.5 text-xs font-medium" style={{ color: errorColor }}>
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{captchaError}</span>
          </p>
        )}
      </div>
    );
  };

  const renderAntiSpamChallengeWidget = () => {
    const hasGuards =
      antiSpamPolicy.honeypotEnabled ||
      antiSpamPolicy.timeTrapEnabled ||
      antiSpamPolicy.rateLimitEnabled ||
      antiSpamPolicy.blockDisposableEmails ||
      antiSpamPolicy.keywordBlocklistEnabled ||
      antiSpamPolicy.akismetEnabled;

    if (antiSpamPolicy.challengeProvider === 'none' && !hasGuards) return null;

    return (
      <div className="space-y-3 pt-2" data-testid="sim-antispam-panel">
        {antiSpamPolicy.challengeProvider === 'turnstile' && (
          <div
            data-testid="sim-turnstile-widget"
            className={`flex max-w-[340px] items-center justify-between gap-4 rounded-md border px-4 py-3 ${
              resolvedTheme.isDark || antiSpamPolicy.turnstileTheme === 'dark'
                ? 'border-slate-700 bg-slate-900 text-slate-100'
                : 'border-slate-300 bg-slate-50 text-slate-900'
            }`}
          >
            <label
              htmlFor="sim-turnstile-checkbox"
              className="flex min-h-[38px] cursor-pointer items-center gap-3 text-sm font-medium"
            >
              <input
                id="sim-turnstile-checkbox"
                type="checkbox"
                checked={turnstileVerified}
                onChange={(e) => {
                  setTurnstileVerified(e.target.checked);
                  if (e.target.checked) setAntiSpamError(null);
                }}
                className="h-5 w-5 rounded border-slate-400 text-emerald-600 focus:ring-emerald-600"
              />
              <span>Verify you are human</span>
            </label>
            <div className="flex flex-col items-end text-right shrink-0">
              <span className="text-[11px] font-bold tracking-tight text-amber-600">
                Cloudflare
              </span>
              <span className="text-[10px] font-semibold opacity-80">Turnstile</span>
            </div>
          </div>
        )}

        {antiSpamPolicy.challengeProvider === 'hcaptcha' && (
          <div
            data-testid="sim-hcaptcha-widget"
            className={`flex items-center justify-between gap-4 rounded-md border px-4 py-3 ${
              antiSpamPolicy.hcaptchaSize === 'compact' ? 'max-w-[230px]' : 'max-w-[320px]'
            } ${
              resolvedTheme.isDark || antiSpamPolicy.hcaptchaTheme === 'dark'
                ? 'border-slate-700 bg-slate-900 text-slate-100'
                : 'border-slate-300 bg-slate-50 text-slate-900'
            }`}
          >
            <label
              htmlFor="sim-hcaptcha-checkbox"
              className="flex min-h-[38px] cursor-pointer items-center gap-3 text-sm font-medium"
            >
              <input
                id="sim-hcaptcha-checkbox"
                type="checkbox"
                checked={hcaptchaVerified}
                onChange={(e) => {
                  setHcaptchaVerified(e.target.checked);
                  if (e.target.checked) setAntiSpamError(null);
                }}
                className="h-5 w-5 rounded border-slate-400 text-cyan-600 focus:ring-cyan-600"
              />
              <span>I am human</span>
            </label>
            <div className="flex flex-col items-end text-right shrink-0">
              <ShieldCheck className="h-5 w-5 text-cyan-600" aria-hidden="true" />
              <span className="mt-0.5 text-[10px] font-semibold opacity-80">hCaptcha</span>
            </div>
          </div>
        )}

        {antiSpamPolicy.challengeProvider === 'math' && (
          <div
            data-testid="sim-math-widget"
            className="max-w-sm rounded-md border px-4 py-3 space-y-2"
            style={{
              backgroundColor: subSurfaceBg,
              borderColor: subSurfaceBorder,
              borderRadius: `${fieldRadiusPx}px`,
            }}
          >
            <label
              htmlFor="sim-math-answer"
              className="block text-xs font-semibold"
              style={{ color: resolvedTheme.textColor }}
            >
              Spam Check: What is {mathPrompt.a} + {mathPrompt.b}?{' '}
              <span style={{ color: errorColor }} aria-hidden="true">*</span>
            </label>
            <input
              id="sim-math-answer"
              type="text"
              inputMode="numeric"
              value={mathAnswer}
              onChange={(e) => {
                setMathAnswer(e.target.value);
                setAntiSpamError(null);
              }}
              placeholder="Enter numeric answer"
              style={{
                backgroundColor: resolvedTheme.inputBg,
                borderColor: resolvedTheme.inputBorder,
                color: resolvedTheme.textColor,
                borderRadius: `${Math.min(fieldRadiusPx, 10)}px`,
              }}
              className="min-h-[38px] w-full border px-3 py-1.5 text-sm font-mono tabular-nums"
            />
          </div>
        )}

        {hasGuards && (
          <div
            className="border px-4 py-3 space-y-2"
            style={{
              backgroundColor: subSurfaceBg,
              borderColor: subSurfaceBorder,
              borderRadius: `${fieldRadiusPx}px`,
            }}
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-xs" style={{ color: resolvedTheme.textColor }}>
                <ShieldCheck
                  className="h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <span className="font-medium">
                  Anti-Spam Guards: {formatAntiSpamSummary(antiSpamPolicy, recaptchaPolicy)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
                <label
                  htmlFor="sim-antispam-mode"
                  className="text-xs font-medium whitespace-nowrap"
                  style={{ color: resolvedTheme.mutedColor }}
                >
                  Simulate Bot Check:
                </label>
                <select
                  id="sim-antispam-mode"
                  value={antiSpamSimMode}
                  onChange={(e) => {
                    setAntiSpamSimMode(
                      e.target.value as 'human' | 'fast_bot' | 'honeypot' | 'akismet_spam'
                    );
                    setAntiSpamError(null);
                  }}
                  style={{
                    backgroundColor: resolvedTheme.inputBg,
                    borderColor: resolvedTheme.inputBorder,
                    color: resolvedTheme.textColor,
                  }}
                  className="min-h-[34px] max-w-full rounded-md border px-2.5 py-1 text-xs font-medium"
                >
                  <option value="human">Normal Human Visitor</option>
                  {antiSpamPolicy.timeTrapEnabled && (
                    <option value="fast_bot">
                      Fast Bot (0.4s &lt; {antiSpamPolicy.minSubmitSeconds}s Time-Trap)
                    </option>
                  )}
                  {antiSpamPolicy.honeypotEnabled && (
                    <option value="honeypot">Bot Filling Honeypot</option>
                  )}
                  {antiSpamPolicy.akismetEnabled && (
                    <option value="akismet_spam">Akismet Flagged Spam</option>
                  )}
                </select>
              </div>
            </div>
          </div>
        )}

        {antiSpamError && (
          <p
            role="alert"
            data-testid="sim-antispam-error"
            className="flex items-center gap-1.5 text-xs font-medium"
            style={{ color: errorColor }}
          >
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{antiSpamError}</span>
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
    <div className="mx-auto max-w-4xl space-y-4">
      {/* Simulator Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
        <div className="text-xs text-slate-600 tabular-nums">
          WordPress Frontend Simulator · Shortcode{' '}
          <code className="font-mono text-slate-900">[formaforge id=&quot;{form.numericId}&quot;]</code>
          {' · '}
          {visibleCount} active fields
          {' · '}
          {formatAntiSpamSummary(antiSpamPolicy, recaptchaPolicy)}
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

      {/* Quick Theme & Label Style Audition Bar */}
      {onUpdateForm && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap">
              <Palette className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
              <span>Theme:</span>
            </span>
            <div
              role="group"
              aria-label="Quick form theme preset switcher"
              className="flex flex-wrap gap-1 rounded-md bg-slate-100 p-0.5"
            >
              {FORM_THEME_PRESET_LIST.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={resolvedTheme.preset === p.id}
                  onClick={() => handleQuickPresetChange(p.id)}
                  className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    resolvedTheme.preset === p.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="sim-label-style-select"
              className="text-xs font-semibold text-slate-700 whitespace-nowrap"
            >
              Labels:
            </label>
            <select
              id="sim-label-style-select"
              value={resolvedTheme.labelStyle}
              onChange={(e) =>
                handleQuickLabelStyleChange(e.target.value as FormLabelStyle)
              }
              className="min-h-[34px] rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800"
            >
              {FORM_LABEL_STYLES.map((ls) => (
                <option key={ls.id} value={ls.id}>
                  {ls.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Themed Preview Stage & Rendered WordPress Form Container */}
      <div
        className="rounded-xl border border-slate-200 p-2.5 sm:p-7 transition-colors duration-150 overflow-hidden"
        style={{ backgroundColor: resolvedTheme.stageBackground }}
        data-testid="sim-theme-stage"
        data-theme-preset={resolvedTheme.preset}
        data-label-style={resolvedTheme.labelStyle}
      >
        <div
          className="mx-auto transition-all duration-150"
          style={{
            backgroundColor: resolvedTheme.surfaceColor,
            color: resolvedTheme.textColor,
            fontFamily: resolvedTheme.fontBody,
            borderRadius: `${resolvedTheme.borderRadius}px`,
            padding: `clamp(16px, 4vw, ${resolvedTheme.containerPadding}px)`,
            border:
              resolvedTheme.containerBorderWidth > 0
                ? `${resolvedTheme.containerBorderWidth}px solid ${resolvedTheme.containerBorderColor}`
                : 'none',
            boxShadow: resolvedTheme.containerShadow,
          }}
        >
          <div
            className="pb-5"
            style={{
              borderBottom: `1px solid ${subSurfaceBorder}`,
            }}
          >
            <h2
              className="text-2xl font-bold tracking-tight"
              style={{
                fontFamily: resolvedTheme.fontDisplay,
                color: resolvedTheme.textColor,
              }}
            >
              {form.title}
            </h2>
            {form.description && (
              <p className="mt-1.5 text-sm leading-relaxed" style={{ color: resolvedTheme.mutedColor }}>
                {form.description}
              </p>
            )}

            {totalPages > 1 && !confirmationText && (
              <div className="mt-5">
                <div
                  className="flex items-center justify-between text-xs font-medium tabular-nums"
                  style={{ color: resolvedTheme.mutedColor }}
                >
                  <span>
                    Step {pageIndex + 1} of {totalPages}
                  </span>
                  <span>{Math.round(((pageIndex + 1) / totalPages) * 100)}%</span>
                </div>
                <div
                  className="mt-2 h-2 w-full overflow-hidden rounded-full"
                  style={{
                    backgroundColor: resolvedTheme.isDark ? '#1e293b' : '#e2e8f0',
                  }}
                >
                  <div
                    className="h-full transition-all duration-200"
                    style={{
                      width: `${((pageIndex + 1) / totalPages) * 100}%`,
                      backgroundColor: resolvedTheme.accentColor,
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {confirmationText ? (
            <div className="py-8 space-y-5" role="status" aria-live="polite">
              <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50/90 p-5 text-slate-900">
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
                      Google reCAPTCHA verified (
                      {lastCaptchaResult.version === 'v3'
                        ? 'v3'
                        : lastCaptchaResult.version === 'v2_invisible'
                          ? 'v2 Invisible'
                          : 'v2 Checkbox'}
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
                  style={primaryButtonStyle}
                  className="min-h-[42px] px-4 py-2 text-sm font-medium transition-opacity hover:opacity-90"
                >
                  Inspect Logged Entry
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="min-h-[42px] rounded-md border px-4 py-2 text-sm font-medium"
                  style={{
                    borderColor: subSurfaceBorder,
                    backgroundColor: subSurfaceBg,
                    color: resolvedTheme.textColor,
                  }}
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
                  className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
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
                      <div
                        key={field.id}
                        className="col-span-12 pt-4"
                        style={{ borderTop: `1px solid ${subSurfaceBorder}` }}
                      >
                        <h3
                          className="text-base font-semibold"
                          style={{
                            fontFamily: resolvedTheme.fontDisplay,
                            color: resolvedTheme.textColor,
                          }}
                        >
                          {field.label}
                        </h3>
                        {field.description && (
                          <p className="mt-0.5 text-xs" style={{ color: resolvedTheme.mutedColor }}>
                            {field.description}
                          </p>
                        )}
                      </div>
                    );
                  }

                  if (field.type === 'html') {
                    return (
                      <div
                        key={field.id}
                        className="col-span-12 p-4 text-sm"
                        style={{
                          backgroundColor: subSurfaceBg,
                          color: resolvedTheme.textColor,
                          borderRadius: `${fieldRadiusPx}px`,
                        }}
                      >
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
                        className={`${colSpan} border px-4 py-3`}
                        style={{
                          backgroundColor: subSurfaceBg,
                          borderColor: subSurfaceBorder,
                          borderRadius: `${fieldRadiusPx}px`,
                        }}
                      >
                        <span
                          className="block text-xs font-medium"
                          style={{ color: resolvedTheme.mutedColor }}
                        >
                          {field.label}
                        </span>
                        <p
                          data-testid={`calc-${field.id}`}
                          className="mt-1 font-mono text-2xl font-semibold tabular-nums"
                          style={{ color: resolvedTheme.accentColor }}
                        >
                          {field.currencyPrefix ?? '$'}
                          {computed.toLocaleString('en-US', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </p>
                        {field.description && (
                          <p className="mt-1 text-xs" style={{ color: resolvedTheme.mutedColor }}>
                            {field.description}
                          </p>
                        )}
                      </div>
                    );
                  }

                  const useFloating =
                    (resolvedTheme.labelStyle === 'floating_inside' ||
                      resolvedTheme.labelStyle === 'floating_notch') &&
                    supportsFloatingLabel(field.type);

                  const isLeftLayout =
                    resolvedTheme.labelStyle === 'left' && field.type !== 'consent';

                  const isFocused = focusedFieldId === field.id;
                  const strVal = String(values[field.id] ?? '');
                  const isFloated =
                    isFocused ||
                    strVal.trim().length > 0 ||
                    isAlwaysElevatedField(field.type);

                  const inputInlineStyle = getInputInlineStyle(
                    isFocused,
                    Boolean(errorMsg),
                    useFloating ? resolvedTheme.labelStyle : 'top'
                  );

                  const floatingInputPadding =
                    resolvedTheme.labelStyle === 'floating_inside'
                      ? field.type === 'textarea'
                        ? 'pt-6 pb-2 px-3'
                        : 'pt-5 pb-1.5 px-3 min-h-[52px]'
                      : field.type === 'textarea'
                        ? 'py-3 px-3'
                        : 'py-2.5 px-3 min-h-[48px]';

                  const standardInputPadding =
                    field.type === 'textarea'
                      ? 'px-3 py-2'
                      : 'min-h-[42px] px-3 py-2';

                  const renderControl = () => {
                    if (field.type === 'textarea') {
                      return (
                        <textarea
                          id={inputId}
                          rows={3}
                          value={strVal}
                          onFocus={() => setFocusedFieldId(field.id)}
                          onBlur={() => setFocusedFieldId(null)}
                          onChange={(e) => setFieldValue(field.id, e.target.value)}
                          placeholder={useFloating ? (isFocused ? field.placeholder : '') : field.placeholder}
                          aria-invalid={Boolean(errorMsg)}
                          style={inputInlineStyle}
                          className={`w-full text-sm transition-all ${useFloating ? floatingInputPadding : standardInputPadding}`}
                        />
                      );
                    }

                    if (field.type === 'select') {
                      return (
                        <select
                          id={inputId}
                          value={strVal}
                          onFocus={() => setFocusedFieldId(field.id)}
                          onBlur={() => setFocusedFieldId(null)}
                          onChange={(e) => setFieldValue(field.id, e.target.value)}
                          aria-invalid={Boolean(errorMsg)}
                          style={inputInlineStyle}
                          className={`w-full text-sm transition-all ${useFloating ? floatingInputPadding : standardInputPadding}`}
                        >
                          <option value="">Select an option...</option>
                          {(field.choices ?? []).map((c, idx) => (
                            <option key={idx} value={c.value}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      );
                    }

                    if (field.type === 'radio') {
                      return (
                        <div className="space-y-2" role="radiogroup" aria-label={field.label}>
                          {(field.choices ?? []).map((c, idx) => (
                            <label
                              key={idx}
                              className="flex min-h-[36px] items-center gap-2.5 text-sm cursor-pointer"
                              style={{ color: resolvedTheme.textColor }}
                            >
                              <input
                                type="radio"
                                name={inputId}
                                value={c.value}
                                checked={values[field.id] === c.value}
                                onChange={() => setFieldValue(field.id, c.value)}
                                style={{ accentColor: resolvedTheme.accentColor }}
                                className="h-4 w-4"
                              />
                              <span>{c.label}</span>
                            </label>
                          ))}
                        </div>
                      );
                    }

                    if (field.type === 'checkbox' || field.type === 'multiselect') {
                      return (
                        <div className="space-y-2">
                          {(field.choices ?? []).map((c, idx) => {
                            const selected = Array.isArray(values[field.id])
                              ? (values[field.id] as string[]).includes(c.value)
                              : false;
                            return (
                              <label
                                key={idx}
                                className="flex min-h-[36px] items-center gap-2.5 text-sm cursor-pointer"
                                style={{ color: resolvedTheme.textColor }}
                              >
                                <input
                                  type="checkbox"
                                  checked={selected}
                                  onChange={() => handleToggleCheckbox(field.id, c.value)}
                                  style={{ accentColor: resolvedTheme.accentColor }}
                                  className="h-4 w-4 rounded"
                                />
                                <span>{c.label}</span>
                              </label>
                            );
                          })}
                        </div>
                      );
                    }

                    if (field.type === 'consent') {
                      return (
                        <label
                          className="flex min-h-[40px] items-start gap-2.5 text-sm cursor-pointer"
                          style={{ color: resolvedTheme.textColor }}
                        >
                          <input
                            id={inputId}
                            type="checkbox"
                            checked={values[field.id] === true}
                            onChange={(e) => setFieldValue(field.id, e.target.checked)}
                            style={{ accentColor: resolvedTheme.accentColor }}
                            className="mt-1 h-4 w-4 rounded"
                          />
                          <span>
                            {field.consentText || field.label}
                            {field.required && (
                              <span className="ml-1" style={{ color: errorColor }}>
                                *
                              </span>
                            )}
                          </span>
                        </label>
                      );
                    }

                    if (field.type === 'repeater') {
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
                          className="space-y-3 border p-3.5"
                          style={{
                            backgroundColor: subSurfaceBg,
                            borderColor: subSurfaceBorder,
                            borderRadius: `${fieldRadiusPx}px`,
                          }}
                          data-testid={`repeater-${field.id}`}
                        >
                          {rows.map((row, rowIdx) => (
                            <div
                              key={rowIdx}
                              className="border p-3 space-y-2.5"
                              style={{
                                backgroundColor: resolvedTheme.surfaceColor,
                                borderColor: subSurfaceBorder,
                                borderRadius: `${Math.max(2, fieldRadiusPx - 2)}px`,
                              }}
                            >
                              <div
                                className="flex items-center justify-between gap-2 pb-2"
                                style={{ borderBottom: `1px solid ${subSurfaceBorder}` }}
                              >
                                <span
                                  className="text-xs font-semibold tabular-nums"
                                  style={{ color: resolvedTheme.mutedColor }}
                                >
                                  Row {rowIdx + 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => removeRow(rowIdx)}
                                  disabled={rows.length <= Math.max(1, minRows)}
                                  aria-label={`Remove ${field.label} row ${rowIdx + 1}`}
                                  className="inline-flex min-h-[30px] items-center gap-1 rounded px-2 py-1 text-xs font-medium hover:text-red-500 disabled:opacity-35"
                                  style={{ color: resolvedTheme.mutedColor }}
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
                                        className="block text-xs font-medium"
                                        style={{ color: resolvedTheme.mutedColor }}
                                      >
                                        {sf.label}
                                        {sf.required && (
                                          <span className="ml-0.5" style={{ color: errorColor }}>
                                            *
                                          </span>
                                        )}
                                      </label>
                                      {sf.type === 'select' ? (
                                        <select
                                          id={cellId}
                                          value={row[sf.id] ?? ''}
                                          onChange={(e) =>
                                            updateCell(rowIdx, sf.id, e.target.value)
                                          }
                                          style={{
                                            backgroundColor: resolvedTheme.inputBg,
                                            borderColor: resolvedTheme.inputBorder,
                                            color: resolvedTheme.textColor,
                                            borderRadius: `${Math.min(fieldRadiusPx, 8)}px`,
                                          }}
                                          className="mt-1 min-h-[38px] w-full border px-2.5 py-1.5 text-sm focus:outline-none"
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
                                          style={{
                                            backgroundColor: resolvedTheme.inputBg,
                                            borderColor: resolvedTheme.inputBorder,
                                            color: resolvedTheme.textColor,
                                            borderRadius: `${Math.min(fieldRadiusPx, 8)}px`,
                                          }}
                                          className="mt-1 min-h-[38px] w-full border px-2.5 py-1.5 text-sm focus:outline-none"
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
                              style={{
                                borderColor: resolvedTheme.accentColor,
                                color: resolvedTheme.isDark ? '#f8fafc' : resolvedTheme.accentColor,
                                backgroundColor: resolvedTheme.surfaceColor,
                                borderRadius: `${Math.min(fieldRadiusPx, 8)}px`,
                              }}
                              className="inline-flex min-h-[36px] items-center gap-1.5 border px-3 py-1.5 text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{field.repeaterAddLabel || 'Add Row'}</span>
                            </button>
                            <span
                              className="text-xs tabular-nums"
                              style={{ color: resolvedTheme.mutedColor }}
                            >
                              {rows.length}
                              {maxRows > 0 ? ` / ${maxRows}` : ''} row
                              {rows.length === 1 ? '' : 's'}
                            </span>
                          </div>
                        </div>
                      );
                    }

                    if (field.type === 'rating') {
                      return (
                        <div className="flex items-center gap-2">
                          {[1, 2, 3, 4, 5].map((star) => {
                            const active = values[field.id] === String(star);
                            return (
                              <button
                                key={star}
                                type="button"
                                onClick={() => setFieldValue(field.id, String(star))}
                                style={{
                                  backgroundColor: active
                                    ? resolvedTheme.accentColor
                                    : resolvedTheme.inputBg,
                                  color: active
                                    ? resolvedTheme.accentTextColor
                                    : resolvedTheme.textColor,
                                  borderColor: active
                                    ? resolvedTheme.accentColor
                                    : resolvedTheme.inputBorder,
                                  borderRadius: `${Math.min(fieldRadiusPx, 8)}px`,
                                }}
                                className="h-10 w-10 border text-sm font-semibold tabular-nums transition-colors"
                              >
                                {star}
                              </button>
                            );
                          })}
                        </div>
                      );
                    }

                    return (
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
                        value={strVal}
                        onFocus={() => setFocusedFieldId(field.id)}
                        onBlur={() => setFocusedFieldId(null)}
                        onChange={(e) => setFieldValue(field.id, e.target.value)}
                        placeholder={useFloating ? (isFocused ? field.placeholder : '') : field.placeholder}
                        aria-invalid={Boolean(errorMsg)}
                        style={inputInlineStyle}
                        className={`w-full text-sm transition-all ${useFloating ? floatingInputPadding : standardInputPadding}`}
                      />
                    );
                  };

                  return (
                    <div
                      key={field.id}
                      className={`${colSpan} ${isLeftLayout ? 'sm:grid sm:grid-cols-12 sm:items-start sm:gap-3' : ''}`}
                    >
                      {!useFloating && field.type !== 'consent' && (
                        <label
                          htmlFor={inputId}
                          className={`block text-sm font-medium ${isLeftLayout ? 'sm:col-span-4 sm:pt-2.5' : ''}`}
                          style={{ color: resolvedTheme.textColor }}
                        >
                          {field.label}
                          {field.required && (
                            <span className="ml-1" style={{ color: errorColor }} aria-hidden="true">
                              *
                            </span>
                          )}
                        </label>
                      )}

                      <div
                        className={`${
                          useFloating
                            ? 'relative'
                            : isLeftLayout
                              ? 'mt-1.5 sm:col-span-8 sm:mt-0'
                              : 'mt-1.5'
                        }`}
                      >
                        {renderControl()}

                        {/* Floating Inside Label (Reference #1) */}
                        {useFloating && resolvedTheme.labelStyle === 'floating_inside' && (
                          <label
                            htmlFor={inputId}
                            data-floating-state={isFloated ? 'floated' : 'resting'}
                            className="pointer-events-none absolute left-3 origin-top-left transition-all duration-150"
                            style={{
                              top: isFloated ? '6px' : '15px',
                              fontSize: isFloated ? '11px' : '14px',
                              fontWeight: isFloated ? 600 : 400,
                              lineHeight: isFloated ? '14px' : '20px',
                              color: isFocused
                                ? resolvedTheme.accentColor
                                : resolvedTheme.mutedColor,
                            }}
                          >
                            {field.label}
                            {field.required && (
                              <span className="ml-0.5" style={{ color: errorColor }} aria-hidden="true">
                                *
                              </span>
                            )}
                          </label>
                        )}

                        {/* Floating on Border Notch Label (Reference #2) */}
                        {useFloating && resolvedTheme.labelStyle === 'floating_notch' && (
                          <label
                            htmlFor={inputId}
                            data-floating-state={isFloated ? 'floated' : 'resting'}
                            className="pointer-events-none absolute transition-all duration-150"
                            style={{
                              left: isFloated ? '10px' : '12px',
                              top: isFloated
                                ? '0px'
                                : field.type === 'textarea'
                                  ? '14px'
                                  : '50%',
                              transform: isFloated
                                ? 'translateY(-50%)'
                                : field.type === 'textarea'
                                  ? 'none'
                                  : 'translateY(-50%)',
                              padding: isFloated ? '0 5px' : '0 2px',
                              backgroundColor: isFloated ? resolvedTheme.notchBg : 'transparent',
                              fontSize: isFloated ? '11px' : '14px',
                              fontWeight: isFloated ? 600 : 400,
                              lineHeight: isFloated ? '14px' : '20px',
                              color: isFocused
                                ? resolvedTheme.accentColor
                                : resolvedTheme.mutedColor,
                            }}
                          >
                            {field.label}
                            {field.required && (
                              <span className="ml-0.5" style={{ color: errorColor }} aria-hidden="true">
                                *
                              </span>
                            )}
                          </label>
                        )}

                        {field.description && (
                          <p className="mt-1 text-xs" style={{ color: resolvedTheme.mutedColor }}>
                            {field.description}
                          </p>
                        )}
                        {errorMsg && (
                          <p className="mt-1 text-xs font-medium" style={{ color: errorColor }}>
                            {errorMsg}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Automatic Anti-Spam Challenge & Guards on Final Page */}
              {pageIndex === totalPages - 1 && renderAntiSpamChallengeWidget()}

              {/* Automatic reCAPTCHA Widget on Final Page when no dedicated field is placed */}
              {recaptchaPolicy.enabled &&
                pageIndex === totalPages - 1 &&
                !hasRecaptchaFieldOnCurrentPage &&
                renderRecaptchaWidget()}

              {/* Email Notification Dispatch Simulator Control on Final Page */}
              {pageIndex === totalPages - 1 &&
                form.notifications.some((n) => n.active) && (
                  <div
                    className="border px-4 py-3"
                    style={{
                      backgroundColor: subSurfaceBg,
                      borderColor: subSurfaceBorder,
                      borderRadius: `${fieldRadiusPx}px`,
                    }}
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2 text-xs" style={{ color: resolvedTheme.textColor }}>
                        <Mail
                          className="h-4 w-4 shrink-0"
                          style={{ color: resolvedTheme.accentColor }}
                          aria-hidden="true"
                        />
                        <span>
                          <strong className="font-medium">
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
                        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
                          <label
                            htmlFor="sim-mail-outcome"
                            className="text-xs font-medium whitespace-nowrap"
                            style={{ color: resolvedTheme.mutedColor }}
                          >
                            Simulate Mail Dispatch:
                          </label>
                          <select
                            id="sim-mail-outcome"
                            value={mailSimOutcome}
                            onChange={(e) =>
                              setMailSimOutcome(e.target.value as MailSimOutcome)
                            }
                            style={{
                              backgroundColor: resolvedTheme.inputBg,
                              borderColor: resolvedTheme.inputBorder,
                              color: resolvedTheme.textColor,
                            }}
                            className="min-h-[34px] max-w-full rounded-md border px-2.5 py-1 text-xs font-medium"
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
              <div
                className="flex flex-wrap items-center justify-between gap-3 pt-5"
                style={{ borderTop: `1px solid ${subSurfaceBorder}` }}
              >
                <div
                  className={`flex items-center gap-2 ${
                    resolvedTheme.buttonStyle === 'full' ? 'w-full' : ''
                  }`}
                >
                  {pageIndex > 0 && (
                    <button
                      type="button"
                      onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                      style={{
                        borderColor: subSurfaceBorder,
                        backgroundColor: subSurfaceBg,
                        color: resolvedTheme.textColor,
                        borderRadius: `${Math.min(resolvedTheme.borderRadius, 14)}px`,
                      }}
                      className="min-h-[42px] border px-4 py-2 text-sm font-medium whitespace-nowrap"
                    >
                      {pageBreakMeta[pageIndex - 1]?.prevButtonText || 'Previous'}
                    </button>
                  )}

                  {pageIndex < totalPages - 1 ? (
                    <button
                      key="next-step"
                      type="button"
                      onClick={handleNextPage}
                      style={primaryButtonStyle}
                      className={`min-h-[42px] px-5 py-2 text-sm font-semibold transition-opacity hover:opacity-90 whitespace-nowrap ${
                        resolvedTheme.buttonStyle === 'full' ? 'flex-1' : ''
                      }`}
                    >
                      {pageBreakMeta[pageIndex]?.nextButtonText || 'Next Step'}
                    </button>
                  ) : (
                    <button
                      key="submit-form"
                      type="submit"
                      style={primaryButtonStyle}
                      className={`min-h-[42px] px-5 py-2 text-sm font-semibold transition-opacity hover:opacity-90 whitespace-nowrap ${
                        resolvedTheme.buttonStyle === 'full' ? 'flex-1' : ''
                      }`}
                    >
                      {form.settings.submitButtonText || 'Submit'}
                    </button>
                  )}
                </div>

                {form.settings.honeypotEnabled && (
                  <span
                    className="inline-flex items-center gap-1.5 text-xs"
                    style={{ color: resolvedTheme.mutedColor }}
                  >
                    <ShieldCheck className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                    <span>Anti-spam honeypot active</span>
                  </span>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
