import type {
  AntiSpamChallengeProvider,
  ConditionalLogic,
  ConditionalRule,
  EffectiveAntiSpamPolicy,
  EffectiveRecaptchaPolicy,
  EntryCaptchaResult,
  EntryMailLog,
  EntryValue,
  FormField,
  FormValuesMap,
  GlobalAntiSpamConfig,
  GlobalMailerConfig,
  GlobalRecaptchaConfig,
  MailSimOutcome,
  MailgunRegion,
  RepeaterRow,
  RepeaterSubField,
  SmtpEncryption,
  WordPressForm,
} from '../types/forms';

export function isRepeaterRows(val: EntryValue | undefined): val is RepeaterRow[] {
  return (
    Array.isArray(val) &&
    val.length > 0 &&
    val.every(
      (item) => item !== null && typeof item === 'object' && !Array.isArray(item)
    )
  );
}

export function isRowNonEmpty(row: RepeaterRow): boolean {
  return Object.values(row).some((v) => String(v ?? '').trim().length > 0);
}

export function formatRepeaterRows(
  rows: RepeaterRow[],
  subFields?: RepeaterSubField[]
): string {
  const nonEmpty = rows.filter(isRowNonEmpty);
  if (nonEmpty.length === 0) return '';
  return nonEmpty
    .map((row, idx) => {
      const pairs =
        subFields && subFields.length > 0
          ? subFields
              .map((sf) => {
                const v = String(row[sf.id] ?? '').trim();
                return v ? `${sf.label}: ${v}` : '';
              })
              .filter(Boolean)
          : Object.entries(row)
              .map(([k, v]) => {
                const trimmed = String(v ?? '').trim();
                return trimmed ? `${k}: ${trimmed}` : '';
              })
              .filter(Boolean);
      return `Row ${idx + 1}: ${pairs.join(', ')}`;
    })
    .join(' | ');
}

export function normalizeStringValue(
  val: EntryValue | undefined,
  field?: FormField
): string {
  if (val === undefined || val === null) return '';
  if (isRepeaterRows(val)) {
    return formatRepeaterRows(val, field?.repeaterFields);
  }
  if (Array.isArray(val)) {
    return (val as string[]).join(', ');
  }
  if (typeof val === 'boolean') return val ? 'true' : '';
  return String(val);
}

export function extractNumericValue(
  val: EntryValue | undefined,
  field?: FormField
): number {
  if (val === undefined || val === null || val === '') return 0;

  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : 0;
  }

  if (typeof val === 'boolean') {
    return val ? 1 : 0;
  }

  if (isRepeaterRows(val)) {
    return val.filter(isRowNonEmpty).length;
  }

  // If field has choices with prices (e.g., product, select, radio, checkbox)
  if (field?.choices && field.choices.length > 0) {
    if (Array.isArray(val)) {
      return (val as string[]).reduce((sum, item) => {
        const match = field.choices?.find(
          (c) => c.value === item || c.label === item
        );
        if (match && typeof match.price === 'number') {
          return sum + match.price;
        }
        const parsed = parseFloat(item);
        return sum + (Number.isFinite(parsed) ? parsed : 0);
      }, 0);
    }

    const match = field.choices.find((c) => c.value === val || c.label === val);
    if (match && typeof match.price === 'number') {
      return match.price;
    }
  }

  if (field?.type === 'product' && typeof field.unitPrice === 'number') {
    const qty = parseFloat(String(val));
    return Number.isFinite(qty) ? qty * field.unitPrice : field.unitPrice;
  }

  if (Array.isArray(val)) {
    return val.length;
  }

  const cleaned = String(val).replace(/[$,\s]/g, '');
  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function evaluateRule(
  rule: ConditionalRule,
  values: FormValuesMap,
  fieldsById?: Map<string, FormField>
): boolean {
  const raw = values[rule.fieldId];
  const target = (rule.value ?? '').trim();
  const field = fieldsById?.get(rule.fieldId);

  const strVal = normalizeStringValue(raw, field).trim();
  const lowerVal = strVal.toLowerCase();
  const lowerTarget = target.toLowerCase();

  switch (rule.operator) {
    case 'is':
      if (isRepeaterRows(raw)) {
        return raw.some((row) =>
          Object.values(row).some(
            (cell) => String(cell ?? '').trim().toLowerCase() === lowerTarget
          )
        );
      }
      if (Array.isArray(raw)) {
        return (raw as string[]).some((item) => item.toLowerCase() === lowerTarget);
      }
      return lowerVal === lowerTarget;
    case 'is_not':
      if (isRepeaterRows(raw)) {
        return !raw.some((row) =>
          Object.values(row).some(
            (cell) => String(cell ?? '').trim().toLowerCase() === lowerTarget
          )
        );
      }
      if (Array.isArray(raw)) {
        return !(raw as string[]).some((item) => item.toLowerCase() === lowerTarget);
      }
      return lowerVal !== lowerTarget;
    case 'contains':
      return lowerVal.includes(lowerTarget);
    case 'starts_with':
      return lowerVal.startsWith(lowerTarget);
    case 'greater_than': {
      const lhs = extractNumericValue(raw, field);
      const rhs = parseFloat(target);
      return Number.isFinite(rhs) ? lhs > rhs : false;
    }
    case 'less_than': {
      const lhs = extractNumericValue(raw, field);
      const rhs = parseFloat(target);
      return Number.isFinite(rhs) ? lhs < rhs : false;
    }
    case 'is_empty':
      if (isRepeaterRows(raw)) return raw.filter(isRowNonEmpty).length === 0;
      return Array.isArray(raw) ? raw.length === 0 : strVal.length === 0;
    case 'is_not_empty':
      if (isRepeaterRows(raw)) return raw.filter(isRowNonEmpty).length > 0;
      return Array.isArray(raw) ? raw.length > 0 : strVal.length > 0;
    default:
      return true;
  }
}

export function evaluateConditionalLogic(
  logic: ConditionalLogic | undefined,
  values: FormValuesMap,
  fieldsById?: Map<string, FormField>
): boolean {
  if (!logic || !logic.enabled || logic.rules.length === 0) {
    return true;
  }

  const results = logic.rules.map((r) => evaluateRule(r, values, fieldsById));
  const matched =
    logic.logicType === 'all'
      ? results.every(Boolean)
      : results.some(Boolean);

  return logic.action === 'show' ? matched : !matched;
}

export function evaluateFieldVisibility(
  field: FormField,
  values: FormValuesMap,
  allFields: FormField[]
): boolean {
  const fieldsById = new Map(allFields.map((f) => [f.id, f]));
  return evaluateConditionalLogic(field.conditionalLogic, values, fieldsById);
}

/**
 * Safe recursive-descent arithmetic expression parser supporting +, -, *, /, parentheses, and decimals.
 * Never uses eval() or new Function().
 */
export function evaluateSafeMathExpression(expr: string): number {
  const tokens: string[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if ('+-*/()'.includes(ch)) {
      tokens.push(ch);
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        numStr += expr[i];
        i++;
      }
      tokens.push(numStr);
      continue;
    }
    // Unsupported token — abort safely
    return 0;
  }

  let pos = 0;

  function peek(): string | undefined {
    return tokens[pos];
  }

  function consume(): string {
    return tokens[pos++];
  }

  function parseExpression(): number {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseFactor();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parseFactor();
      if (op === '*') {
        left = left * right;
      } else {
        left = right === 0 ? 0 : left / right;
      }
    }
    return left;
  }

  function parseFactor(): number {
    const tok = peek();
    if (tok === '+') {
      consume();
      return parseFactor();
    }
    if (tok === '-') {
      consume();
      return -parseFactor();
    }
    if (tok === '(') {
      consume();
      const val = parseExpression();
      if (peek() === ')') consume();
      return val;
    }
    if (tok !== undefined) {
      consume();
      const parsed = parseFloat(tok);
      return Number.isFinite(parsed) ? parsed : 0;
    }
    return 0;
  }

  if (tokens.length === 0) return 0;
  const result = parseExpression();
  return Number.isFinite(result) ? Math.round(result * 100) / 100 : 0;
}

export function evaluateCalculationFormula(
  formula: string | undefined,
  values: FormValuesMap,
  allFields: FormField[]
): number {
  if (!formula || !formula.trim()) return 0;

  const fieldsById = new Map(allFields.map((f) => [f.id, f]));

  // Support both {field_id} and {Field Label:field_id} syntax (Gravity Forms compatible)
  const substituted = formula.replace(/\{([^}]+)\}/g, (_match, rawToken: string) => {
    const parts = rawToken.split(':');
    const id = parts[parts.length - 1].trim();
    const field = fieldsById.get(id);

    // If referenced field is hidden by conditional logic, treat its value as 0
    if (field && !evaluateConditionalLogic(field.conditionalLogic, values, fieldsById)) {
      return '0';
    }

    const num = extractNumericValue(values[id], field);
    return String(num);
  });

  return evaluateSafeMathExpression(substituted);
}

export function splitFieldsIntoPages(fields: FormField[]): FormField[][] {
  const pages: FormField[][] = [[]];
  for (const field of fields) {
    if (field.type === 'page_break') {
      pages.push([]);
    } else {
      pages[pages.length - 1].push(field);
    }
  }
  return pages.length > 0 ? pages : [[]];
}

export function getPageBreakMeta(fields: FormField[]): FormField[] {
  return fields.filter((f) => f.type === 'page_break');
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL_RE = /^https?:\/\/.+/i;

export function validateFieldValue(
  field: FormField,
  value: EntryValue | undefined
): string | null {
  if (
    field.type === 'section' ||
    field.type === 'page_break' ||
    field.type === 'html' ||
    field.type === 'hidden' ||
    field.type === 'calculation' ||
    field.type === 'recaptcha'
  ) {
    return null;
  }

  if (field.type === 'repeater') {
    const rows: RepeaterRow[] = isRepeaterRows(value) ? value : [];
    const subFields = field.repeaterFields ?? [];
    const minRows = Math.max(0, field.repeaterMinRows ?? (field.required ? 1 : 0));
    const maxRows = field.repeaterMaxRows ?? 0;
    const nonEmptyCount = rows.filter(isRowNonEmpty).length;

    if ((field.required || minRows > 0) && nonEmptyCount < Math.max(field.required ? 1 : 0, minRows)) {
      const needed = Math.max(field.required ? 1 : 0, minRows);
      return `${field.label} requires at least ${needed} completed row${needed === 1 ? '' : 's'}.`;
    }

    if (maxRows > 0 && rows.length > maxRows) {
      return `${field.label} allows a maximum of ${maxRows} row${maxRows === 1 ? '' : 's'}.`;
    }

    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const row = rows[rIdx];
      const mustValidateRow = field.required || rIdx < minRows || isRowNonEmpty(row);
      if (!mustValidateRow) continue;

      for (const sf of subFields) {
        const cell = String(row[sf.id] ?? '').trim();
        if (sf.required && cell.length === 0) {
          return `Row ${rIdx + 1}: ${sf.label} is required.`;
        }
        if (cell.length > 0 && sf.type === 'email' && !EMAIL_RE.test(cell)) {
          return `Row ${rIdx + 1}: Enter a valid email for ${sf.label}.`;
        }
        if (cell.length > 0 && sf.type === 'number' && !Number.isFinite(Number(cell))) {
          return `Row ${rIdx + 1}: Enter a valid number for ${sf.label}.`;
        }
      }
    }

    return null;
  }

  const str = normalizeStringValue(value, field).trim();

  if (field.required) {
    if (field.type === 'consent') {
      if (value !== true && str !== 'true') {
        return `Please confirm "${field.label}" to continue.`;
      }
    } else if (field.type === 'checkbox' || field.type === 'multiselect') {
      if (!Array.isArray(value) || value.length === 0) {
        return `Select at least one option for ${field.label}.`;
      }
    } else if (str.length === 0) {
      return `${field.label} is required.`;
    }
  }

  if (str.length === 0) return null;

  if (field.type === 'email' && !EMAIL_RE.test(str)) {
    return 'Enter a valid email address (for example, name@company.com).';
  }

  if (field.type === 'website' && !URL_RE.test(str)) {
    return 'Enter a valid URL starting with http:// or https://.';
  }

  if (field.type === 'number' || field.type === 'quantity') {
    const num = Number(str);
    if (!Number.isFinite(num)) {
      return 'Enter a valid number.';
    }
    if (typeof field.min === 'number' && num < field.min) {
      return `${field.label} must be at least ${field.min}.`;
    }
    if (typeof field.max === 'number' && num > field.max) {
      return `${field.label} must be at most ${field.max}.`;
    }
  }

  return null;
}

export function validateFormFields(
  fieldsToCheck: FormField[],
  values: FormValuesMap,
  allFields: FormField[]
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of fieldsToCheck) {
    if (!evaluateFieldVisibility(field, values, allFields)) {
      continue;
    }
    const err = validateFieldValue(field, values[field.id]);
    if (err) {
      errors[field.id] = err;
    }
  }
  return errors;
}

export function resolveMergeTags(
  template: string,
  form: WordPressForm,
  values: FormValuesMap
): string {
  const fieldsById = new Map(form.fields.map((f) => [f.id, f]));

  return template.replace(/\{([^}]+)\}/g, (match, token: string) => {
    const trimmed = token.trim();

    if (trimmed === 'form_title') return form.title;
    if (trimmed === 'form_id') return String(form.numericId);
    if (trimmed === 'admin_email') return 'admin@example.com';
    if (trimmed === 'date_mdy') {
      const now = new Date();
      return `${now.getMonth() + 1}/${now.getDate()}/${now.getFullYear()}`;
    }
    if (trimmed === 'all_fields') {
      return form.fields
        .filter(
          (f) =>
            !['section', 'page_break', 'html', 'recaptcha'].includes(f.type) &&
            evaluateFieldVisibility(f, values, form.fields)
        )
        .map((f) => {
          const val =
            f.type === 'calculation'
              ? `${f.currencyPrefix ?? '$'}${evaluateCalculationFormula(
                  f.calculationFormula,
                  values,
                  form.fields
                ).toFixed(2)}`
              : normalizeStringValue(values[f.id], f) || '—';
          return `${f.label}: ${val}`;
        })
        .join('\n');
    }

    // Support {field:id} or {Label:id} or {id}
    const parts = trimmed.split(':');
    const fieldId = parts[parts.length - 1].trim();
    const field = fieldsById.get(fieldId);
    if (field) {
      if (field.type === 'calculation') {
        const calc = evaluateCalculationFormula(
          field.calculationFormula,
          values,
          form.fields
        );
        return `${field.currencyPrefix ?? '$'}${calc.toFixed(2)}`;
      }
      return normalizeStringValue(values[fieldId], field) || '—';
    }

    return match;
  });
}

export function computeFormTotal(
  form: WordPressForm,
  values: FormValuesMap
): number | undefined {
  const calcFields = form.fields.filter((f) => f.type === 'calculation');
  if (calcFields.length === 0) return undefined;
  const lastCalc = calcFields[calcFields.length - 1];
  return evaluateCalculationFormula(
    lastCalc.calculationFormula,
    values,
    form.fields
  );
}

export function resolveEffectiveRecaptcha(
  form: WordPressForm,
  globalConfig: GlobalRecaptchaConfig
): EffectiveRecaptchaPolicy {
  const override = form.settings.recaptcha;
  const placedField = form.fields.find((f) => f.type === 'recaptcha');
  const defaultAction = `formaforge_form_${form.numericId}`;

  if (override?.mode === 'disabled') {
    return {
      enabled: false,
      source: 'disabled',
      version: globalConfig.version,
      scoreThreshold: globalConfig.scoreThreshold,
      theme: globalConfig.theme,
      size: globalConfig.size,
      badgePosition: globalConfig.badgePosition,
      actionName: override.actionName || defaultAction,
    };
  }

  if (override?.mode === 'custom') {
    return {
      enabled: true,
      source: 'custom',
      version: override.version ?? globalConfig.version,
      scoreThreshold: override.scoreThreshold ?? globalConfig.scoreThreshold,
      theme: placedField?.recaptchaTheme ?? override.theme ?? globalConfig.theme,
      size: placedField?.recaptchaSize ?? override.size ?? globalConfig.size,
      badgePosition: globalConfig.badgePosition,
      actionName: override.actionName || defaultAction,
    };
  }

  // Inherit global default (or activate v2_checkbox if user explicitly placed a recaptcha field while global is off)
  const enabled = globalConfig.enabled || Boolean(placedField);
  return {
    enabled,
    source: globalConfig.enabled ? 'global' : placedField ? 'custom' : 'disabled',
    version: globalConfig.enabled ? globalConfig.version : 'v2_checkbox',
    scoreThreshold: globalConfig.scoreThreshold,
    theme: placedField?.recaptchaTheme ?? globalConfig.theme,
    size: placedField?.recaptchaSize ?? globalConfig.size,
    badgePosition: globalConfig.badgePosition,
    actionName: override?.actionName || defaultAction,
  };
}

export type RecaptchaSimOutcome = 'human' | 'borderline' | 'bot' | 'expired';

export function evaluateRecaptchaSubmission(
  policy: EffectiveRecaptchaPolicy,
  state: {
    v2Checked: boolean;
    simOutcome: RecaptchaSimOutcome;
  }
): {
  ok: boolean;
  error?: string;
  result?: EntryCaptchaResult;
} {
  if (!policy.enabled) {
    return { ok: true };
  }

  if (policy.version === 'v2_checkbox') {
    if (!state.v2Checked) {
      return {
        ok: false,
        error: 'Please complete the Google reCAPTCHA checkbox ("I\'m not a robot") before submitting.',
      };
    }
    return {
      ok: true,
      result: {
        version: 'v2_checkbox',
        verified: true,
      },
    };
  }

  if (state.simOutcome === 'expired') {
    return {
      ok: false,
      error: 'Google reCAPTCHA token expired. Please retry your submission.',
    };
  }

  if (policy.version === 'v2_invisible') {
    if (state.simOutcome === 'bot') {
      return {
        ok: false,
        error: 'Google reCAPTCHA v2 Invisible challenge failed. Submission blocked as automated spam.',
      };
    }
    return {
      ok: true,
      result: {
        version: 'v2_invisible',
        verified: true,
      },
    };
  }

  // reCAPTCHA v3 score-based verification
  const scoreMap: Record<Exclude<RecaptchaSimOutcome, 'expired'>, number> = {
    human: 0.9,
    borderline: 0.5,
    bot: 0.2,
  };
  const score = scoreMap[state.simOutcome];

  if (score < policy.scoreThreshold) {
    return {
      ok: false,
      error: `Blocked by Google reCAPTCHA v3: verification score (${score.toFixed(1)}) is below the configured threshold (${policy.scoreThreshold.toFixed(1)}).`,
    };
  }

  return {
    ok: true,
    result: {
      version: 'v3',
      verified: true,
      score,
      threshold: policy.scoreThreshold,
    },
  };
}

export const DISPOSABLE_EMAIL_DOMAINS = [
  'mailinator.com',
  'guerrillamail.com',
  '10minutemail.com',
  'tempmail.com',
  'temp-mail.org',
  'yopmail.com',
  'trashmail.com',
  'sharklasers.com',
  'getnada.com',
  'dispostable.com',
];

export function parseBlockedKeywords(raw: string): string[] {
  return String(raw ?? '')
    .split(/[,\n]+/)
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);
}

export function resolveEffectiveAntiSpam(
  form: WordPressForm,
  globalConfig: GlobalAntiSpamConfig
): EffectiveAntiSpamPolicy {
  const override = form.settings.antiSpam;
  const challengeMode = override?.challengeMode ?? 'inherit';
  const challengeProvider: AntiSpamChallengeProvider =
    challengeMode === 'inherit' ? globalConfig.challengeProvider : challengeMode;
  const challengeSource: EffectiveAntiSpamPolicy['challengeSource'] =
    challengeProvider === 'none'
      ? 'none'
      : challengeMode === 'inherit'
        ? 'global'
        : 'custom';

  return {
    honeypotEnabled: Boolean(form.settings.honeypotEnabled),
    challengeProvider,
    challengeSource,
    turnstileMode: globalConfig.turnstileMode,
    turnstileTheme: globalConfig.turnstileTheme,
    hcaptchaTheme: globalConfig.hcaptchaTheme,
    hcaptchaSize: globalConfig.hcaptchaSize,
    timeTrapEnabled:
      override?.timeTrapEnabled !== undefined
        ? override.timeTrapEnabled
        : globalConfig.timeTrapEnabled,
    minSubmitSeconds: Math.max(
      1,
      Math.min(
        30,
        override?.minSubmitSeconds !== undefined
          ? override.minSubmitSeconds
          : globalConfig.minSubmitSeconds
      )
    ),
    rateLimitEnabled:
      override?.rateLimitEnabled !== undefined
        ? override.rateLimitEnabled
        : globalConfig.rateLimitEnabled,
    rateLimitMax: Math.max(1, globalConfig.rateLimitMax),
    rateLimitWindowMinutes: Math.max(1, globalConfig.rateLimitWindowMinutes),
    keywordBlocklistEnabled:
      override?.keywordBlocklistEnabled !== undefined
        ? override.keywordBlocklistEnabled
        : globalConfig.keywordBlocklistEnabled,
    blockedKeywords: parseBlockedKeywords(globalConfig.blockedKeywords),
    blockDisposableEmails:
      override?.blockDisposableEmails !== undefined
        ? override.blockDisposableEmails
        : globalConfig.blockDisposableEmails,
    maxLinksAllowed: Math.max(0, globalConfig.maxLinksAllowed),
    akismetEnabled:
      override?.akismetEnabled !== undefined
        ? override.akismetEnabled
        : globalConfig.akismetEnabled,
  };
}

export function formatAntiSpamSummary(
  policy: EffectiveAntiSpamPolicy,
  recaptchaPolicy: EffectiveRecaptchaPolicy
): string {
  const parts: string[] = [];
  if (policy.honeypotEnabled) parts.push('Honeypot');
  if (policy.timeTrapEnabled) parts.push(`Time-Trap (${policy.minSubmitSeconds}s)`);
  if (policy.rateLimitEnabled) {
    parts.push(`Rate Limit (${policy.rateLimitMax}/${policy.rateLimitWindowMinutes}m)`);
  }
  if (policy.challengeProvider === 'turnstile') parts.push('Cloudflare Turnstile');
  else if (policy.challengeProvider === 'hcaptcha') parts.push('hCaptcha');
  else if (policy.challengeProvider === 'math') parts.push('Math Challenge');
  if (recaptchaPolicy.enabled) {
    parts.push(
      recaptchaPolicy.version === 'v3'
        ? `reCAPTCHA v3 (>= ${recaptchaPolicy.scoreThreshold.toFixed(1)})`
        : recaptchaPolicy.version === 'v2_invisible'
          ? 'reCAPTCHA v2 Invisible'
          : 'reCAPTCHA v2'
    );
  }
  if (policy.blockDisposableEmails) parts.push('Disposable Email Guard');
  if (policy.keywordBlocklistEnabled && policy.blockedKeywords.length > 0) {
    parts.push('Keyword Filter');
  }
  if (policy.akismetEnabled) parts.push('Akismet');
  return parts.length > 0 ? parts.join(' · ') : 'No active anti-spam guards';
}

export interface AntiSpamRuntimeCheckState {
  elapsedSeconds: number;
  recentSubmissionCount: number;
  honeypotValue?: string;
  challengeVerified?: boolean;
  mathInput?: string;
  mathExpected?: number;
  simulateAkismetSpam?: boolean;
}

export function evaluateAntiSpamSubmission(
  policy: EffectiveAntiSpamPolicy,
  values: FormValuesMap,
  fields: FormField[],
  state: AntiSpamRuntimeCheckState
): {
  ok: boolean;
  blockedBy?:
    | 'honeypot'
    | 'time_trap'
    | 'rate_limit'
    | 'disposable_email'
    | 'keyword_blocklist'
    | 'link_limit'
    | 'challenge'
    | 'akismet';
  error?: string;
} {
  if (policy.honeypotEnabled && state.honeypotValue && state.honeypotValue.trim() !== '') {
    return {
      ok: false,
      blockedBy: 'honeypot',
      error: 'Blocked by hidden honeypot trap (automated bot submission detected).',
    };
  }

  if (policy.timeTrapEnabled && state.elapsedSeconds < policy.minSubmitSeconds) {
    return {
      ok: false,
      blockedBy: 'time_trap',
      error: `Blocked by Time-Trap: form submitted in ${state.elapsedSeconds.toFixed(1)}s (minimum ${policy.minSubmitSeconds}s required).`,
    };
  }

  if (policy.rateLimitEnabled && state.recentSubmissionCount >= policy.rateLimitMax) {
    return {
      ok: false,
      blockedBy: 'rate_limit',
      error: `Rate limit reached: maximum ${policy.rateLimitMax} submissions per ${policy.rateLimitWindowMinutes} minutes.`,
    };
  }

  if (policy.challengeProvider === 'turnstile' && !state.challengeVerified) {
    return {
      ok: false,
      blockedBy: 'challenge',
      error: 'Please complete the Cloudflare Turnstile verification before submitting.',
    };
  }

  if (policy.challengeProvider === 'hcaptcha' && !state.challengeVerified) {
    return {
      ok: false,
      blockedBy: 'challenge',
      error: 'Please complete the hCaptcha verification before submitting.',
    };
  }

  if (policy.challengeProvider === 'math') {
    const parsed = parseInt(String(state.mathInput ?? '').trim(), 10);
    if (!Number.isFinite(parsed) || parsed !== state.mathExpected) {
      return {
        ok: false,
        blockedBy: 'challenge',
        error: 'Incorrect math verification answer. Please solve the anti-spam question to continue.',
      };
    }
  }

  // Collect all submitted string values for content inspection
  const fieldsById = new Map(fields.map((f) => [f.id, f]));
  const combinedTexts: string[] = [];

  for (const [fieldId, val] of Object.entries(values)) {
    const field = fieldsById.get(fieldId);
    const text = normalizeStringValue(val, field);
    if (!text) continue;
    combinedTexts.push(text);

    if (policy.blockDisposableEmails && field?.type === 'email') {
      const domain = text.trim().toLowerCase().split('@')[1] ?? '';
      if (DISPOSABLE_EMAIL_DOMAINS.includes(domain)) {
        return {
          ok: false,
          blockedBy: 'disposable_email',
          error: `Disposable email addresses (@${domain}) are not permitted on this form.`,
        };
      }
    }
  }

  const corpus = combinedTexts.join(' ').toLowerCase();

  if (policy.keywordBlocklistEnabled && policy.blockedKeywords.length > 0) {
    const hit = policy.blockedKeywords.find((kw) => corpus.includes(kw));
    if (hit) {
      return {
        ok: false,
        blockedBy: 'keyword_blocklist',
        error: `Blocked by keyword filter: submission contains restricted term "${hit}".`,
      };
    }
  }

  if (policy.keywordBlocklistEnabled && policy.maxLinksAllowed >= 0) {
    const links = corpus.match(/https?:\/\/[^\s]+/gi) ?? [];
    if (links.length > policy.maxLinksAllowed) {
      return {
        ok: false,
        blockedBy: 'link_limit',
        error: `Blocked by link filter: submission contains ${links.length} links (maximum ${policy.maxLinksAllowed} allowed).`,
      };
    }
  }

  if (policy.akismetEnabled && state.simulateAkismetSpam) {
    return {
      ok: false,
      blockedBy: 'akismet',
      error: 'Blocked by Akismet spam analysis (submission flagged as spam).',
    };
  }

  return { ok: true };
}

export function getMailgunEndpoint(region: MailgunRegion, domain: string): string {
  const host = region === 'eu' ? 'https://api.eu.mailgun.net' : 'https://api.mailgun.net';
  const cleanDomain = domain.trim().replace(/^https?:\/\//i, '').replace(/\/+$/g, '') || 'mg.example.com';
  return `${host}/v3/${cleanDomain}/messages`;
}

export function getDefaultSmtpPort(encryption: SmtpEncryption): number {
  if (encryption === 'ssl') return 465;
  if (encryption === 'none') return 25;
  return 587;
}

export function formatMailerSummary(mailer: GlobalMailerConfig): string {
  if (mailer.provider === 'mailgun') {
    return `Mailgun (${mailer.mailgun.region.toUpperCase()})`;
  }
  if (mailer.provider === 'smtp') {
    const enc = mailer.smtp.encryption.toUpperCase();
    return `SMTP ${enc} :${mailer.smtp.port}`;
  }
  return 'WordPress wp_mail';
}

export function simulateFormNotifications(
  form: WordPressForm,
  values: FormValuesMap,
  mailer: GlobalMailerConfig,
  simOutcome: MailSimOutcome = 'delivered'
): EntryMailLog[] {
  const activeNotifications = form.notifications.filter((n) => n.active);
  if (activeNotifications.length === 0) return [];

  const nowIso = new Date().toISOString();

  return activeNotifications.map((notif, idx) => {
    const to = resolveMergeTags(notif.to || '{admin_email}', form, values).trim();
    const subject = resolveMergeTags(
      notif.subject || `New Entry: ${form.title}`,
      form,
      values
    ).trim();
    const body = resolveMergeTags(notif.message || '{all_fields}', form, values);
    const replyTo = notif.replyTo
      ? resolveMergeTags(notif.replyTo, form, values).trim()
      : undefined;

    const fromName = mailer.forceFrom
      ? mailer.fromName
      : notif.fromName || mailer.fromName;
    const fromEmail = mailer.forceFrom
      ? mailer.fromEmail
      : resolveMergeTags(notif.fromEmail || mailer.fromEmail, form, values);
    const from = `${fromName} <${fromEmail}>`;

    const primaryDetail =
      mailer.provider === 'mailgun'
        ? `Mailgun API v3 (${mailer.mailgun.region.toUpperCase()} · ${mailer.mailgun.domain || 'mg.example.com'})`
        : mailer.provider === 'smtp'
          ? `SMTP (${mailer.smtp.host || 'smtp.example.com'}:${mailer.smtp.port} · ${mailer.smtp.encryption.toUpperCase()})`
          : 'WordPress wp_mail()';

    const msgDomain =
      mailer.provider === 'mailgun'
        ? mailer.mailgun.domain || 'mg.example.com'
        : mailer.smtp.host || 'example.com';
    const messageId = `<ff-${form.numericId}-${Date.now().toString(36)}-${idx + 1}@${msgDomain}>`;

    if (simOutcome === 'delivered' || mailer.provider === 'wp_mail') {
      return {
        id: `mlog_${Date.now().toString(36)}_${idx}`,
        notificationName: notif.name,
        to,
        from,
        replyTo,
        subject,
        body,
        provider: mailer.provider,
        attemptedProvider: mailer.provider,
        transportDetail: primaryDetail,
        status: 'delivered',
        usedFallback: false,
        messageId,
        latencyMs: mailer.provider === 'mailgun' ? 184 : mailer.provider === 'smtp' ? 248 : 92,
        sentAt: nowIso,
      };
    }

    const failureReason =
      simOutcome === 'auth_error'
        ? mailer.provider === 'mailgun'
          ? 'Mailgun API returned HTTP 401 Forbidden — verify API key and US/EU region.'
          : 'SMTP 535 Authentication failed — verify username and password.'
        : simOutcome === 'timeout'
          ? `Connection timed out contacting ${mailer.provider === 'mailgun' ? 'Mailgun REST API' : mailer.smtp.host} (10,000 ms).`
          : `Primary ${mailer.provider === 'mailgun' ? 'Mailgun' : 'SMTP'} endpoint temporarily unavailable (503).`;

    if (mailer.fallbackToWpMail) {
      return {
        id: `mlog_${Date.now().toString(36)}_${idx}`,
        notificationName: notif.name,
        to,
        from,
        replyTo,
        subject,
        body,
        provider: 'wp_mail',
        attemptedProvider: mailer.provider,
        transportDetail: `${primaryDetail} -> Fallback wp_mail()`,
        status: 'fallback_delivered',
        usedFallback: true,
        messageId: `<ff-fb-${form.numericId}-${Date.now().toString(36)}-${idx + 1}@wordpress.local>`,
        errorMessage: `${failureReason} Automatically delivered via WordPress wp_mail().`,
        latencyMs: 615,
        sentAt: nowIso,
      };
    }

    return {
      id: `mlog_${Date.now().toString(36)}_${idx}`,
      notificationName: notif.name,
      to,
      from,
      replyTo,
      subject,
      body,
      provider: mailer.provider,
      attemptedProvider: mailer.provider,
      transportDetail: primaryDetail,
      status: 'failed',
      usedFallback: false,
      errorMessage: `${failureReason} Automatic wp_mail() fallback is disabled.`,
      latencyMs: simOutcome === 'timeout' ? 10000 : 412,
      sentAt: nowIso,
    };
  });
}

