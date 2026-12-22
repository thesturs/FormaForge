import type {
  ConditionOperator,
  ConditionalLogic,
  ConditionalRule,
  FieldChoice,
  FieldType,
  FormConfirmation,
  FormField,
  FormNotification,
  FormRecaptchaSettings,
  FormSource,
  ImportDiagnosticItem,
  ImportResult,
  RecaptchaTheme,
  RecaptchaVersion,
  RepeaterSubField,
  RepeaterSubFieldType,
  WordPressForm,
} from '../types/forms';

type UnknownRecord = Record<string, unknown>;

function asRecord(val: unknown): UnknownRecord | null {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as UnknownRecord)
    : null;
}

function asString(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  return fallback;
}

function asBool(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase();
    return lower === 'true' || lower === '1' || lower === 'yes' || lower === 'on';
  }
  return false;
}

function parsePrice(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const cleaned = val.replace(/[$,\s]/g, '');
    const num = parseFloat(cleaned);
    if (Number.isFinite(num)) return num;
  }
  return undefined;
}

function normalizeOperator(raw: string): ConditionOperator {
  const op = raw.trim().toLowerCase();
  if (['is', '==', '=', 'equals', 'equal'].includes(op)) return 'is';
  if (['isnot', 'is_not', '!=', 'not_equals', 'not_equal'].includes(op)) return 'is_not';
  if (['contains', 'c', 'includes'].includes(op)) return 'contains';
  if (['starts_with', 'startswith', '^'].includes(op)) return 'starts_with';
  if (['>', 'gt', 'greater_than', 'is_great'].includes(op)) return 'greater_than';
  if (['<', 'lt', 'less_than', 'is_less'].includes(op)) return 'less_than';
  if (['empty', 'is_empty', 'null'].includes(op)) return 'is_empty';
  if (['!empty', 'is_not_empty', 'not_empty'].includes(op)) return 'is_not_empty';
  return 'is';
}

function makeFieldId(prefix: string, rawId: string | number, index: number): string {
  const cleaned = String(rawId || index + 1)
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_');
  return `${prefix}_${cleaned}`;
}

export function detectImportSource(parsed: unknown): FormSource | 'unknown' {
  // FormaForge native export
  const obj = asRecord(parsed);
  if (obj && (obj.formaforgeVersion || obj.generator === 'formaforge')) {
    return 'formaforge' as unknown as FormSource;
  }

  // Forminator export shape: { type: "form", data: { fields: [...], wrappers: [...], settings: {...} }, version: "..." }
  if (
    obj &&
    obj.type === 'form' &&
    asRecord(obj.data) &&
    (Array.isArray(asRecord(obj.data)?.wrappers) ||
      Array.isArray(asRecord(obj.data)?.fields))
  ) {
    return 'forminator';
  }

  // Gravity Forms export shape: { "0": { title, fields: [...] }, version: "2.9..." } OR [ { title, fields: [...], confirmations, notifications } ]
  if (obj && typeof obj.version === 'string' && asRecord(obj['0'])?.fields) {
    return 'gravityforms';
  }

  const arr = Array.isArray(parsed) ? parsed : obj ? [obj] : [];
  if (arr.length > 0) {
    const first = asRecord(arr[0]);
    if (first) {
      // WPForms export shape: [ { fields: { "1": {...} }, settings: { form_title, notifications, confirmations }, meta: {...} } ]
      if (
        asRecord(first.fields) &&
        !Array.isArray(first.fields) &&
        asRecord(first.settings)
      ) {
        return 'wpforms';
      }
      // FormaForge native form object/array
      if (Array.isArray(first.fields) && typeof first.numericId === 'number' && first.settings) {
        return 'native';
      }
      // Gravity Forms array or single object
      if (
        Array.isArray(first.fields) &&
        (first.confirmations || first.notifications || first.button || first.labelPlacement)
      ) {
        return 'gravityforms';
      }
      // Forminator wrapped in array
      if (first.type === 'form' && asRecord(first.data)) {
        return 'forminator';
      }
    }
  }

  return 'unknown';
}

/* -------------------------------------------------------------------------- */
/*  Gravity Forms Converter                                                   */
/* -------------------------------------------------------------------------- */

function mapGravityFieldType(gfType: string): FieldType {
  const t = gfType.toLowerCase();
  const map: Record<string, FieldType> = {
    text: 'text',
    textarea: 'textarea',
    select: 'select',
    multiselect: 'multiselect',
    number: 'number',
    checkbox: 'checkbox',
    radio: 'radio',
    hidden: 'hidden',
    html: 'html',
    section: 'section',
    page: 'page_break',
    name: 'name',
    date: 'date',
    time: 'time',
    phone: 'phone',
    address: 'address',
    website: 'website',
    email: 'email',
    fileupload: 'file',
    consent: 'consent',
    product: 'product',
    quantity: 'quantity',
    total: 'calculation',
    calculation: 'calculation',
    survey: 'rating',
    likert: 'rating',
    list: 'repeater',
    repeater: 'repeater',
    captcha: 'recaptcha',
  };
  return map[t] ?? 'text';
}

function mapRepeaterSubType(raw: string): RepeaterSubFieldType {
  const t = raw.toLowerCase();
  if (t === 'email') return 'email';
  if (t === 'phone') return 'phone';
  if (t === 'number' || t === 'quantity' || t === 'currency') return 'number';
  if (t === 'date' || t === 'date-time') return 'date';
  if (t === 'select' || t === 'radio') return 'select';
  return 'text';
}

function normalizeRecaptchaVersion(raw: string): RecaptchaVersion {
  const val = raw.trim().toLowerCase();
  if (val.includes('v3') || val === '3') return 'v3';
  if (val.includes('invisible')) return 'v2_invisible';
  return 'v2_checkbox';
}

function normalizeRecaptchaTheme(raw: string): RecaptchaTheme {
  return raw.trim().toLowerCase() === 'dark' ? 'dark' : 'light';
}

function convertGravityForms(
  rawForms: UnknownRecord[],
  pluginVersion: string,
  baseNumericId: number
): {
  forms: WordPressForm[];
  mappings: ImportDiagnosticItem[];
  warnings: string[];
} {
  const forms: WordPressForm[] = [];
  const mappings: ImportDiagnosticItem[] = [];
  const warnings: string[] = [];

  rawForms.forEach((gf, idx) => {
    const rawFields = Array.isArray(gf.fields) ? gf.fields : [];
    const idMap = new Map<string, string>();

    rawFields.forEach((f, fIdx) => {
      const rec = asRecord(f);
      if (!rec) return;
      const origId = asString(rec.id, String(fIdx + 1));
      idMap.set(origId, makeFieldId('gf', origId, fIdx));
    });

    const fields: FormField[] = [];
    let formRecaptcha: FormRecaptchaSettings | undefined;

    rawFields.forEach((f, fIdx) => {
      const rec = asRecord(f);
      if (!rec) return;
      const origType = asString(rec.type, 'text');
      const isCalcNumber = origType === 'number' && asBool(rec.enableCalculation);
      const mappedType: FieldType = isCalcNumber ? 'calculation' : mapGravityFieldType(origType);
      const origId = asString(rec.id, String(fIdx + 1));
      const newId = idMap.get(origId) ?? makeFieldId('gf', origId, fIdx);

      const rawChoices = Array.isArray(rec.choices) ? rec.choices : undefined;
      const choices: FieldChoice[] | undefined = rawChoices?.map((c) => {
        const cr = asRecord(c) ?? {};
        const label = asString(cr.text ?? cr.label, 'Option');
        const value = asString(cr.value, label);
        const price = parsePrice(cr.price);
        return price !== undefined ? { label, value, price } : { label, value };
      });

      // Conditional logic translation
      let conditionalLogic: ConditionalLogic | undefined;
      const gfLogic = asRecord(rec.conditionalLogic);
      if (gfLogic && Array.isArray(gfLogic.rules) && gfLogic.rules.length > 0) {
        const rules: ConditionalRule[] = gfLogic.rules
          .map((r) => asRecord(r))
          .filter((r): r is UnknownRecord => r !== null)
          .map((r) => {
            const targetOrig = asString(r.fieldId);
            return {
              fieldId: idMap.get(targetOrig) ?? makeFieldId('gf', targetOrig, 0),
              operator: normalizeOperator(asString(r.operator, 'is')),
              value: asString(r.value),
            };
          });

        conditionalLogic = {
          enabled: true,
          action: asString(gfLogic.actionType, 'show').toLowerCase() === 'hide' ? 'hide' : 'show',
          logicType: asString(gfLogic.logicType, 'all').toLowerCase() === 'any' ? 'any' : 'all',
          rules,
        };
      }

      // Rewrite Gravity Forms calculation formula {Label:3} -> {gf_3}
      let formula = asString(rec.calculationFormula);
      if (formula) {
        formula = formula.replace(/\{([^}]+)\}/g, (_m, inner: string) => {
          const parts = inner.split(':');
          const refId = parts[parts.length - 1].trim().split('.')[0];
          return `{${idMap.get(refId) ?? makeFieldId('gf', refId, 0)}}`;
        });
      }

      const cssClass = asString(rec.cssClass);
      const width = cssClass.includes('gf_left_half') || cssClass.includes('gf_right_half')
        ? 'half'
        : cssClass.includes('gf_left_third') || cssClass.includes('gf_middle_third') || cssClass.includes('gf_right_third')
          ? 'third'
          : 'full';

      const isCaptcha = origType.toLowerCase() === 'captcha';
      const captchaVer = isCaptcha
        ? normalizeRecaptchaVersion(asString(rec.captchaType, 'recaptcha'))
        : undefined;
      const captchaTheme = isCaptcha
        ? normalizeRecaptchaTheme(asString(rec.captchaTheme, 'light'))
        : undefined;
      if (isCaptcha && captchaVer) {
        formRecaptcha = {
          mode: 'custom',
          version: captchaVer,
          theme: captchaTheme,
          scoreThreshold: parsePrice(rec.scoreThreshold) ?? 0.5,
        };
      }

      let repeaterFields: RepeaterSubField[] | undefined;
      let repeaterMinRows: number | undefined;
      let repeaterMaxRows: number | undefined;
      let repeaterAddLabel: string | undefined;

      if (mappedType === 'repeater') {
        if (origType.toLowerCase() === 'repeater' && Array.isArray(rec.fields) && rec.fields.length > 0) {
          repeaterFields = rec.fields
            .map((sf, sIdx) => {
              const sr = asRecord(sf);
              if (!sr) return null;
              const sType = mapRepeaterSubType(asString(sr.type, 'text'));
              const sChoices = Array.isArray(sr.choices)
                ? sr.choices.map((c) => asString(asRecord(c)?.text ?? asRecord(c)?.label ?? c, 'Option'))
                : undefined;
              return {
                id: makeFieldId('col', asString(sr.id, String(sIdx + 1)), sIdx),
                label: asString(sr.label, `Column ${sIdx + 1}`),
                type: sType,
                placeholder: asString(sr.placeholder) || undefined,
                required: asBool(sr.isRequired),
                choices: sType === 'select' ? sChoices : undefined,
              } as RepeaterSubField;
            })
            .filter((sf): sf is RepeaterSubField => sf !== null);
        } else if (asBool(rec.enableColumns) && rawChoices && rawChoices.length > 0) {
          repeaterFields = rawChoices.map((c, cIdx) => {
            const cr = asRecord(c) ?? {};
            const colLabel = asString(cr.text ?? cr.label, `Column ${cIdx + 1}`);
            return {
              id: `col_${cIdx + 1}`,
              label: colLabel,
              type: 'text',
              required: false,
            };
          });
        } else {
          repeaterFields = [
            {
              id: 'col_1',
              label: asString(rec.label, 'Item'),
              type: 'text',
              required: asBool(rec.isRequired),
            },
          ];
        }
        repeaterMinRows = asBool(rec.isRequired) ? 1 : 0;
        const maxR = Number(rec.maxRows ?? rec.maxItems);
        repeaterMaxRows = Number.isFinite(maxR) && maxR > 0 ? maxR : 10;
        repeaterAddLabel = asString(rec.addButtonText, 'Add Row');
      }

      const field: FormField = {
        id: newId,
        type: mappedType,
        label: asString(rec.label, isCaptcha ? 'Google reCAPTCHA' : `Field ${fIdx + 1}`),
        adminLabel: asString(rec.adminLabel) || undefined,
        description: asString(rec.description) || undefined,
        placeholder: asString(rec.placeholder) || undefined,
        defaultValue: asString(rec.defaultValue) || undefined,
        required: isCaptcha ? true : asBool(rec.isRequired),
        width,
        cssClass: cssClass || undefined,
        choices: mappedType === 'repeater' ? undefined : choices,
        unitPrice: parsePrice(rec.basePrice),
        calculationFormula: formula || undefined,
        currencyPrefix: mappedType === 'calculation' ? '$' : undefined,
        htmlContent: origType === 'html' ? asString(rec.content) : undefined,
        consentText: origType === 'consent' ? asString(rec.checkboxLabel, 'I agree to the privacy policy.') : undefined,
        nextButtonText: asString(asRecord(rec.nextButton)?.text) || undefined,
        prevButtonText: asString(asRecord(rec.previousButton)?.text) || undefined,
        recaptchaTheme: captchaTheme,
        recaptchaSize: isCaptcha && asString(rec.simpleCaptchaSize) === 'small' ? 'compact' : isCaptcha ? 'normal' : undefined,
        repeaterFields,
        repeaterMinRows,
        repeaterMaxRows,
        repeaterAddLabel,
        conditionalLogic,
      };

      fields.push(field);

      const unknownNote =
        !['text', 'textarea', 'select', 'multiselect', 'number', 'checkbox', 'radio', 'hidden', 'html', 'section', 'page', 'name', 'date', 'time', 'phone', 'address', 'website', 'email', 'fileupload', 'consent', 'product', 'quantity', 'total', 'calculation', 'survey', 'list', 'repeater', 'captcha'].includes(origType.toLowerCase())
          ? `Converted custom Gravity Forms "${origType}" to ${mappedType}`
          : isCalcNumber
            ? 'Converted calculated number field with formula preserved'
            : mappedType === 'repeater'
              ? `Converted Gravity Forms ${origType} to Repeater (${repeaterFields?.length ?? 1} column${(repeaterFields?.length ?? 1) === 1 ? '' : 's'})`
              : isCaptcha
                ? `Auto-converted Gravity Forms CAPTCHA to Google reCAPTCHA (${captchaVer})`
                : undefined;

      if (unknownNote && !isCalcNumber && !isCaptcha && mappedType !== 'repeater') {
        warnings.push(`${field.label}: ${unknownNote}`);
      }

      mappings.push({
        originalType: origType,
        mappedType,
        label: field.label,
        hasConditionalLogic: Boolean(conditionalLogic?.enabled),
        notes: unknownNote,
      });
    });

    // Convert confirmations
    const confirmations: FormConfirmation[] = [];
    const rawConfs = asRecord(gf.confirmations);
    if (rawConfs) {
      Object.values(rawConfs).forEach((c, cIdx) => {
        const cr = asRecord(c);
        if (!cr) return;
        const typeRaw = asString(cr.type, 'message').toLowerCase();
        confirmations.push({
          id: `conf_${idx}_${cIdx}`,
          name: asString(cr.name, 'Default Confirmation'),
          type: typeRaw === 'redirect' ? 'redirect' : typeRaw === 'page' ? 'page' : 'message',
          message: rewriteGravityMergeTags(asString(cr.message, 'Thank you for contacting us.'), idMap),
          redirectUrl: asString(cr.url) || undefined,
          isDefault: asBool(cr.isDefault) || cIdx === 0,
        });
      });
    }
    if (confirmations.length === 0) {
      confirmations.push({
        id: `conf_${idx}_0`,
        name: 'Default Confirmation',
        type: 'message',
        message: 'Thanks for contacting us! We will get in touch with you shortly.',
        isDefault: true,
      });
    }

    // Convert notifications
    const notifications: FormNotification[] = [];
    const rawNotifs = asRecord(gf.notifications);
    if (rawNotifs) {
      Object.values(rawNotifs).forEach((n, nIdx) => {
        const nr = asRecord(n);
        if (!nr) return;
        notifications.push({
          id: `notif_${idx}_${nIdx}`,
          name: asString(nr.name, 'Admin Notification'),
          active: nr.isActive === undefined ? true : asBool(nr.isActive),
          to: rewriteGravityMergeTags(asString(nr.to, '{admin_email}'), idMap),
          fromName: asString(nr.fromName, 'WordPress'),
          fromEmail: asString(nr.from, '{admin_email}'),
          replyTo: rewriteGravityMergeTags(asString(nr.replyTo), idMap) || undefined,
          subject: rewriteGravityMergeTags(asString(nr.subject, 'New submission from {form_title}'), idMap),
          message: rewriteGravityMergeTags(asString(nr.message, '{all_fields}'), idMap),
        });
      });
    }

    const now = new Date().toISOString();
    const buttonRec = asRecord(gf.button);
    const paginationRec = asRecord(gf.pagination);

    forms.push({
      id: `ff_gf_${Date.now()}_${idx}`,
      numericId: baseNumericId + idx,
      title: asString(gf.title, `Imported Gravity Form ${idx + 1}`),
      description: asString(gf.description, 'Imported seamlessly from Gravity Forms JSON export.'),
      status: gf.is_active === false || gf.is_active === '0' ? 'draft' : 'active',
      source: 'gravityforms',
      sourceMeta: {
        originalId: asString(gf.id, String(idx + 1)),
        importedAt: now,
        originalPluginVersion: pluginVersion || '2.9',
      },
      createdAt: now,
      updatedAt: now,
      fields,
      settings: {
        submitButtonText: asString(buttonRec?.text, 'Submit'),
        honeypotEnabled: asBool(gf.enableHoneypot ?? true),
        ajaxEnabled: true,
        saveAndContinue: asBool(asRecord(gf.save)?.enabled),
        requireLogin: asBool(gf.requireLogin),
        limitEntries: asBool(gf.limitEntries),
        maxEntries: Number(gf.limitEntriesCount) || 0,
        progressIndicator:
          asString(paginationRec?.type) === 'steps'
            ? 'steps'
            : asString(paginationRec?.type) === 'percentage'
              ? 'bar'
              : 'steps',
        labelPlacement: asString(gf.labelPlacement) === 'left_label' ? 'left' : 'top',
        customCssClass: asString(gf.cssClass) || undefined,
        recaptcha: formRecaptcha ?? { mode: 'inherit' },
      },
      confirmations,
      notifications,
      webhooks: [],
    });
  });

  return { forms, mappings, warnings };
}

function rewriteGravityMergeTags(text: string, idMap: Map<string, string>): string {
  return text.replace(/\{([^:}]+):(\d+)(?:\.\d+)?\}/g, (_match, _label: string, id: string) => {
    const mapped = idMap.get(id);
    return mapped ? `{field:${mapped}}` : _match;
  });
}

/* -------------------------------------------------------------------------- */
/*  WPForms Converter                                                         */
/* -------------------------------------------------------------------------- */

function mapWpFormsFieldType(wpfType: string): FieldType {
  const t = wpfType.toLowerCase();
  const map: Record<string, FieldType> = {
    text: 'text',
    textarea: 'textarea',
    select: 'select',
    radio: 'radio',
    checkbox: 'checkbox',
    number: 'number',
    'number-slider': 'number',
    name: 'name',
    email: 'email',
    phone: 'phone',
    url: 'website',
    address: 'address',
    'date-time': 'date',
    'file-upload': 'file',
    'gdpr-checkbox': 'consent',
    hidden: 'hidden',
    html: 'html',
    divider: 'section',
    pagebreak: 'page_break',
    rating: 'rating',
    'payment-single': 'product',
    'payment-multiple': 'radio',
    'payment-select': 'select',
    'payment-checkbox': 'checkbox',
    'payment-total': 'calculation',
    repeater: 'repeater',
  };
  return map[t] ?? 'text';
}

function convertWpForms(
  rawForms: UnknownRecord[],
  baseNumericId: number
): {
  forms: WordPressForm[];
  mappings: ImportDiagnosticItem[];
  warnings: string[];
} {
  const forms: WordPressForm[] = [];
  const mappings: ImportDiagnosticItem[] = [];
  const warnings: string[] = [];

  rawForms.forEach((wpf, idx) => {
    const settingsRec = asRecord(wpf.settings) ?? {};
    const fieldsObj = asRecord(wpf.fields) ?? {};
    const fieldEntries = Object.values(fieldsObj)
      .map((v) => asRecord(v))
      .filter((v): v is UnknownRecord => v !== null);

    const idMap = new Map<string, string>();
    fieldEntries.forEach((rec, fIdx) => {
      const origId = asString(rec.id, String(fIdx + 1));
      idMap.set(origId, makeFieldId('wpf', origId, fIdx));
    });

    const fields: FormField[] = [];
    const paymentFieldIds: string[] = [];

    fieldEntries.forEach((rec, fIdx) => {
      const origType = asString(rec.type, 'text');
      const mappedType = mapWpFormsFieldType(origType);
      const origId = asString(rec.id, String(fIdx + 1));
      const newId = idMap.get(origId) ?? makeFieldId('wpf', origId, fIdx);

      if (origType.startsWith('payment-') && origType !== 'payment-total') {
        paymentFieldIds.push(newId);
      }

      const rawChoices = asRecord(rec.choices);
      let choices: FieldChoice[] | undefined;
      if (rawChoices) {
        choices = Object.values(rawChoices)
          .map((c) => asRecord(c))
          .filter((c): c is UnknownRecord => c !== null)
          .map((c) => {
            const label = asString(c.label, 'Choice');
            const value = asString(c.value, label);
            const price = parsePrice(c.price ?? (origType.startsWith('payment-') ? c.value : undefined));
            return price !== undefined ? { label, value, price } : { label, value };
          });
      }

      // WPForms conditional logic structure: conditional_logic: "1", conditional_type: "show", conditionals: [ [ { field, operator, value } ] ]
      let conditionalLogic: ConditionalLogic | undefined;
      if (asBool(rec.conditional_logic) && Array.isArray(rec.conditionals)) {
        const rules: ConditionalRule[] = [];
        for (const group of rec.conditionals) {
          const groupArr = Array.isArray(group) ? group : [group];
          for (const ruleRaw of groupArr) {
            const rr = asRecord(ruleRaw);
            if (!rr || !rr.field) continue;
            const targetOrig = asString(rr.field);
            rules.push({
              fieldId: idMap.get(targetOrig) ?? makeFieldId('wpf', targetOrig, 0),
              operator: normalizeOperator(asString(rr.operator, '==')),
              value: asString(rr.value),
            });
          }
        }
        if (rules.length > 0) {
          conditionalLogic = {
            enabled: true,
            action: asString(rec.conditional_type, 'show') === 'hide' ? 'hide' : 'show',
            logicType: rec.conditionals.length > 1 ? 'any' : 'all',
            rules,
          };
        }
      }

      const cssClass = asString(rec.css);
      const width = cssClass.includes('wpforms-one-half')
        ? 'half'
        : cssClass.includes('wpforms-one-third')
          ? 'third'
          : 'full';

      let wpfRepeaterFields: RepeaterSubField[] | undefined;
      if (mappedType === 'repeater') {
        const nestedCols = Array.isArray(rec.columns)
          ? rec.columns
          : Array.isArray(rec.fields)
            ? rec.fields
            : [];
        wpfRepeaterFields =
          nestedCols.length > 0
            ? nestedCols.map((col, cIdx) => {
                const cr = asRecord(col) ?? {};
                return {
                  id: `col_${cIdx + 1}`,
                  label: asString(cr.label, `Column ${cIdx + 1}`),
                  type: mapRepeaterSubType(asString(cr.type, 'text')),
                  required: asBool(cr.required),
                };
              })
            : [
                { id: 'col_1', label: 'Item', type: 'text', required: asBool(rec.required) },
                { id: 'col_2', label: 'Details', type: 'text', required: false },
              ];
      }

      const field: FormField = {
        id: newId,
        type: mappedType,
        label: asString(rec.label, `Field ${fIdx + 1}`),
        description: asString(rec.description) || undefined,
        placeholder: asString(rec.placeholder) || undefined,
        defaultValue: asString(rec.default_value) || undefined,
        required: asBool(rec.required),
        width,
        cssClass: cssClass || undefined,
        choices,
        unitPrice: parsePrice(rec.price),
        calculationFormula:
          origType === 'payment-total' && paymentFieldIds.length > 0
            ? paymentFieldIds.map((pid) => `{${pid}}`).join(' + ')
            : undefined,
        currencyPrefix: mappedType === 'calculation' ? '$' : undefined,
        htmlContent: origType === 'html' ? asString(rec.code) : undefined,
        consentText:
          origType === 'gdpr-checkbox'
            ? asString(rec.label, 'I consent to having this website store my submitted information.')
            : undefined,
        nextButtonText: asString(rec.next) || undefined,
        prevButtonText: asString(rec.prev) || undefined,
        repeaterFields: wpfRepeaterFields,
        repeaterMinRows: mappedType === 'repeater' ? (asBool(rec.required) ? 1 : 0) : undefined,
        repeaterMaxRows: mappedType === 'repeater' ? (Number(rec.rows_limit) || 10) : undefined,
        repeaterAddLabel: mappedType === 'repeater' ? asString(rec.button_add_label, 'Add Row') : undefined,
        conditionalLogic,
      };

      fields.push(field);

      mappings.push({
        originalType: origType,
        mappedType,
        label: field.label,
        hasConditionalLogic: Boolean(conditionalLogic?.enabled),
        notes:
          origType === 'payment-total'
            ? 'Auto-linked calculation formula to imported WPForms payment fields'
            : undefined,
      });
    });

    // Confirmations
    const confirmations: FormConfirmation[] = [];
    const rawConfs = asRecord(settingsRec.confirmations);
    if (rawConfs) {
      Object.values(rawConfs).forEach((c, cIdx) => {
        const cr = asRecord(c);
        if (!cr) return;
        const typeRaw = asString(cr.type, 'message');
        confirmations.push({
          id: `conf_wpf_${idx}_${cIdx}`,
          name: asString(cr.name, 'Default Confirmation'),
          type: typeRaw === 'redirect' ? 'redirect' : typeRaw === 'page' ? 'page' : 'message',
          message: rewriteWpFormsSmartTags(
            asString(cr.message, 'Thanks for contacting us! We will be in touch soon.'),
            idMap
          ),
          redirectUrl: asString(cr.redirect) || undefined,
          isDefault: cIdx === 0,
        });
      });
    }
    if (confirmations.length === 0) {
      confirmations.push({
        id: `conf_wpf_${idx}_0`,
        name: 'Default Confirmation',
        type: 'message',
        message: 'Thanks for contacting us! We will be in touch with you shortly.',
        isDefault: true,
      });
    }

    // Notifications
    const notifications: FormNotification[] = [];
    const rawNotifs = asRecord(settingsRec.notifications);
    if (rawNotifs) {
      Object.values(rawNotifs).forEach((n, nIdx) => {
        const nr = asRecord(n);
        if (!nr) return;
        notifications.push({
          id: `notif_wpf_${idx}_${nIdx}`,
          name: asString(nr.notification_name, `Notification ${nIdx + 1}`),
          active: settingsRec.notification_enable === '0' ? false : true,
          to: rewriteWpFormsSmartTags(asString(nr.email, '{admin_email}'), idMap),
          fromName: asString(nr.sender_name, 'WordPress'),
          fromEmail: asString(nr.sender_address, '{admin_email}'),
          replyTo: rewriteWpFormsSmartTags(asString(nr.replyto), idMap) || undefined,
          subject: rewriteWpFormsSmartTags(asString(nr.subject, 'New Entry: {form_title}'), idMap),
          message: rewriteWpFormsSmartTags(asString(nr.message, '{all_fields}'), idMap),
        });
      });
    }

    // Auto-convert WPForms reCAPTCHA setting (settings.recaptcha / recaptcha_type)
    let wpfRecaptcha: FormRecaptchaSettings = { mode: 'inherit' };
    if (asBool(settingsRec.recaptcha)) {
      const wpfVer = normalizeRecaptchaVersion(
        asString(settingsRec.recaptcha_type, 'v2_checkbox')
      );
      const threshold = parsePrice(settingsRec.recaptcha_score_threshold) ?? 0.5;
      wpfRecaptcha = {
        mode: 'custom',
        version: wpfVer,
        scoreThreshold: threshold,
        theme: normalizeRecaptchaTheme(asString(settingsRec.recaptcha_theme, 'light')),
      };
      if (wpfVer === 'v2_checkbox') {
        fields.push({
          id: `wpf_recaptcha_${idx}`,
          type: 'recaptcha',
          label: 'Google reCAPTCHA',
          required: true,
          width: 'full',
          recaptchaTheme: wpfRecaptcha.theme,
          recaptchaSize: 'normal',
        });
      }
      mappings.push({
        originalType: 'settings.recaptcha',
        mappedType: 'recaptcha',
        label: 'Google reCAPTCHA Protection',
        hasConditionalLogic: false,
        notes: `Auto-converted WPForms reCAPTCHA (${wpfVer}) from form settings`,
      });
    }

    const now = new Date().toISOString();
    forms.push({
      id: `ff_wpf_${Date.now()}_${idx}`,
      numericId: baseNumericId + idx,
      title: asString(settingsRec.form_title, `Imported WPForm ${idx + 1}`),
      description: asString(settingsRec.form_desc, 'Imported seamlessly from WPForms JSON export.'),
      status: 'active',
      source: 'wpforms',
      sourceMeta: {
        originalId: asString(wpf.id, String(idx + 1)),
        importedAt: now,
        originalPluginVersion: '1.9',
      },
      createdAt: now,
      updatedAt: now,
      fields,
      settings: {
        submitButtonText: asString(settingsRec.submit_text, 'Submit'),
        honeypotEnabled: asBool(settingsRec.honeypot ?? settingsRec.antispam ?? true),
        ajaxEnabled: asBool(settingsRec.ajax_submit ?? true),
        saveAndContinue: false,
        requireLogin: false,
        limitEntries: false,
        maxEntries: 0,
        progressIndicator: 'bar',
        labelPlacement: 'top',
        customCssClass: asString(settingsRec.form_class) || undefined,
        recaptcha: wpfRecaptcha,
      },
      confirmations,
      notifications,
      webhooks: [],
    });
  });

  return { forms, mappings, warnings };
}

function rewriteWpFormsSmartTags(text: string, idMap: Map<string, string>): string {
  return text
    .replace(/\{field_id="(\d+)"\}/g, (_m, id: string) => {
      const mapped = idMap.get(id);
      return mapped ? `{field:${mapped}}` : _m;
    })
    .replace(/\{form_name\}/g, '{form_title}');
}

/* -------------------------------------------------------------------------- */
/*  Forminator Converter                                                      */
/* -------------------------------------------------------------------------- */

function mapForminatorFieldType(fmType: string): FieldType {
  const t = fmType.toLowerCase();
  const map: Record<string, FieldType> = {
    name: 'name',
    email: 'email',
    phone: 'phone',
    address: 'address',
    url: 'website',
    text: 'text',
    textarea: 'textarea',
    number: 'number',
    currency: 'number',
    select: 'select',
    radio: 'radio',
    checkbox: 'checkbox',
    date: 'date',
    time: 'time',
    upload: 'file',
    gdprcheckbox: 'consent',
    consent: 'consent',
    hidden: 'hidden',
    html: 'html',
    section: 'section',
    pagination: 'page_break',
    calculation: 'calculation',
    rating: 'rating',
    group: 'repeater',
    captcha: 'recaptcha',
  };
  return map[t] ?? 'text';
}

function convertForminator(
  rawForms: UnknownRecord[],
  baseNumericId: number
): {
  forms: WordPressForm[];
  mappings: ImportDiagnosticItem[];
  warnings: string[];
} {
  const forms: WordPressForm[] = [];
  const mappings: ImportDiagnosticItem[] = [];
  const warnings: string[] = [];

  rawForms.forEach((fm, idx) => {
    const dataRec = asRecord(fm.data) ?? fm;
    const settingsRec = asRecord(dataRec.settings) ?? {};

    // Forminator stores fields inside data.fields[] or nested inside data.wrappers[].fields[]
    const rawFields: Array<{ field: UnknownRecord; colCount: number; wrapperParentGroup: string }> = [];

    if (Array.isArray(dataRec.fields) && dataRec.fields.length > 0) {
      dataRec.fields.forEach((f) => {
        const rec = asRecord(f);
        if (rec) rawFields.push({ field: rec, colCount: 1, wrapperParentGroup: '' });
      });
    } else if (Array.isArray(dataRec.wrappers)) {
      dataRec.wrappers.forEach((w) => {
        const wr = asRecord(w);
        const wrapperParentGroup = asString(wr?.parent_group);
        const wFields = Array.isArray(wr?.fields) ? wr.fields : [];
        const colCount = wFields.length;
        wFields.forEach((f) => {
          const rec = asRecord(f);
          if (rec) rawFields.push({ field: rec, colCount, wrapperParentGroup });
        });
      });
    }

    const idMap = new Map<string, string>();
    rawFields.forEach(({ field }, fIdx) => {
      const origId = asString(field.element_id ?? field.id, `field_${fIdx + 1}`);
      idMap.set(origId, makeFieldId('fm', origId, fIdx));
    });

    const fields: FormField[] = [];
    let fmRecaptcha: FormRecaptchaSettings | undefined;

    // Collect Forminator child fields belonging to a Field Group (repeater)
    const groupedChildrenByParent = new Map<string, UnknownRecord[]>();
    rawFields.forEach(({ field: rec, wrapperParentGroup }) => {
      const parentGroup = asString(rec.parent_group) || wrapperParentGroup;
      if (parentGroup) {
        const list = groupedChildrenByParent.get(parentGroup) ?? [];
        list.push(rec);
        groupedChildrenByParent.set(parentGroup, list);
      }
    });

    rawFields.forEach(({ field: rec, colCount, wrapperParentGroup }, fIdx) => {
      // Skip child fields already nested inside a parent Forminator group repeater
      if (asString(rec.parent_group) || wrapperParentGroup) return;
      const origType = asString(rec.type, 'text');
      const mappedType = mapForminatorFieldType(origType);
      const origId = asString(rec.element_id ?? rec.id, `field_${fIdx + 1}`);
      const newId = idMap.get(origId) ?? makeFieldId('fm', origId, fIdx);

      const rawOptions = Array.isArray(rec.options) ? rec.options : undefined;
      const choices: FieldChoice[] | undefined = rawOptions?.map((o) => {
        const or = asRecord(o) ?? {};
        const label = asString(or.label, 'Option');
        const value = asString(or.value, label);
        const price = parsePrice(or.calculation);
        return price !== undefined ? { label, value, price } : { label, value };
      });

      // Forminator conditional logic: condition_action ("show"/"hide"), condition_rule ("all"/"any"), conditions: [{ element_id, rule, value }]
      let conditionalLogic: ConditionalLogic | undefined;
      if (Array.isArray(rec.conditions) && rec.conditions.length > 0) {
        const rules: ConditionalRule[] = rec.conditions
          .map((c) => asRecord(c))
          .filter((c): c is UnknownRecord => c !== null)
          .map((c) => {
            const targetOrig = asString(c.element_id);
            return {
              fieldId: idMap.get(targetOrig) ?? makeFieldId('fm', targetOrig, 0),
              operator: normalizeOperator(asString(c.rule, 'is')),
              value: asString(c.value),
            };
          });
        conditionalLogic = {
          enabled: true,
          action: asString(rec.condition_action, 'show') === 'hide' ? 'hide' : 'show',
          logicType: asString(rec.condition_rule, 'all') === 'any' ? 'any' : 'all',
          rules,
        };
      }

      // Rewrite Forminator calculation formula {number-1} * {select-1}
      let formula = asString(rec.formula);
      if (formula) {
        formula = formula.replace(/\{([^}]+)\}/g, (_m, refId: string) => {
          const clean = refId.trim();
          return `{${idMap.get(clean) ?? makeFieldId('fm', clean, 0)}}`;
        });
      }

      const width = colCount >= 3 ? 'third' : colCount === 2 ? 'half' : 'full';

      const isFmCaptcha = origType.toLowerCase() === 'captcha';
      const fmCaptchaVer = isFmCaptcha
        ? normalizeRecaptchaVersion(asString(rec.captcha_type, 'v2_checkbox'))
        : undefined;
      const fmCaptchaTheme = isFmCaptcha
        ? normalizeRecaptchaTheme(asString(rec.captcha_theme, 'light'))
        : undefined;
      if (isFmCaptcha && fmCaptchaVer) {
        fmRecaptcha = {
          mode: 'custom',
          version: fmCaptchaVer,
          theme: fmCaptchaTheme,
          scoreThreshold: parsePrice(rec.score_threshold) ?? 0.5,
        };
      }

      let fmRepeaterFields: RepeaterSubField[] | undefined;
      let fmRepeaterMin: number | undefined;
      let fmRepeaterMax: number | undefined;
      let fmRepeaterAdd: string | undefined;

      if (mappedType === 'repeater') {
        const childRecs =
          groupedChildrenByParent.get(origId) ??
          (Array.isArray(rec.fields)
            ? rec.fields.map((x) => asRecord(x)).filter((x): x is UnknownRecord => x !== null)
            : []);
        fmRepeaterFields =
          childRecs.length > 0
            ? childRecs.map((child, cIdx) => {
                const cType = mapRepeaterSubType(asString(child.type, 'text'));
                const cOpts = Array.isArray(child.options)
                  ? child.options.map((o) => asString(asRecord(o)?.label ?? o, 'Option'))
                  : undefined;
                return {
                  id: makeFieldId('col', asString(child.element_id ?? child.id, String(cIdx + 1)), cIdx),
                  label: asString(child.field_label ?? child.title, `Field ${cIdx + 1}`),
                  type: cType,
                  placeholder: asString(child.placeholder) || undefined,
                  required: asBool(child.required),
                  choices: cType === 'select' ? cOpts : undefined,
                };
              })
            : [
                { id: 'col_1', label: 'Item Name', type: 'text', required: false },
                { id: 'col_2', label: 'Value', type: 'text', required: false },
              ];
        const minL = Number(rec.min_limit);
        const maxL = Number(rec.max_limit);
        fmRepeaterMin = Number.isFinite(minL) && minL > 0 ? minL : 1;
        fmRepeaterMax = Number.isFinite(maxL) && maxL > 0 ? maxL : 10;
        fmRepeaterAdd = asString(rec.add_action_text, 'Add Item');
      }

      const field: FormField = {
        id: newId,
        type: mappedType,
        label: asString(rec.field_label ?? rec.title, isFmCaptcha ? 'Google reCAPTCHA' : `Field ${fIdx + 1}`),
        description: asString(rec.description) || undefined,
        placeholder: asString(rec.placeholder) || undefined,
        defaultValue: asString(rec.default_value ?? rec.default) || undefined,
        required: isFmCaptcha ? true : asBool(rec.required),
        width,
        choices,
        calculationFormula: formula || undefined,
        currencyPrefix: asString(rec.prefix, mappedType === 'calculation' ? '$' : '') || undefined,
        htmlContent: origType === 'html' ? asString(rec.variations ?? rec.content) : undefined,
        consentText:
          mappedType === 'consent'
            ? asString(rec.consent_description, 'I agree to the terms and privacy policy.')
            : undefined,
        nextButtonText: asString(rec['pagination-label']) || undefined,
        recaptchaTheme: fmCaptchaTheme,
        recaptchaSize: isFmCaptcha && asString(rec.captcha_size) === 'compact' ? 'compact' : isFmCaptcha ? 'normal' : undefined,
        repeaterFields: fmRepeaterFields,
        repeaterMinRows: fmRepeaterMin,
        repeaterMaxRows: fmRepeaterMax,
        repeaterAddLabel: fmRepeaterAdd,
        conditionalLogic,
      };

      fields.push(field);

      mappings.push({
        originalType: origType,
        mappedType,
        label: field.label,
        hasConditionalLogic: Boolean(conditionalLogic?.enabled),
        notes: isFmCaptcha
          ? `Auto-converted Forminator CAPTCHA (${fmCaptchaVer}, threshold ${fmRecaptcha?.scoreThreshold ?? 0.5})`
          : mappedType === 'repeater'
            ? `Converted Forminator Field Group repeater (${fmRepeaterFields?.length ?? 0} sub-fields)`
            : colCount > 1
              ? `Preserved ${colCount}-column Forminator wrapper layout`
              : undefined,
      });
    });

    // Confirmations from behaviors[]
    const confirmations: FormConfirmation[] = [];
    const behaviors = Array.isArray(dataRec.behaviors) ? dataRec.behaviors : [];
    behaviors.forEach((b, bIdx) => {
      const br = asRecord(b);
      if (!br) return;
      const bType = asString(br['submission-behaviour'], 'behaviour-thankyou');
      confirmations.push({
        id: `conf_fm_${idx}_${bIdx}`,
        name: bIdx === 0 ? 'Default Confirmation' : `Confirmation ${bIdx + 1}`,
        type: bType === 'behaviour-redirect' ? 'redirect' : 'message',
        message: rewriteForminatorTags(
          asString(br['thankyou-message'], 'Thank you for contacting us, we will be in touch shortly.'),
          idMap
        ),
        redirectUrl: asString(br['redirect-url']) || undefined,
        isDefault: bIdx === 0,
      });
    });
    if (confirmations.length === 0) {
      confirmations.push({
        id: `conf_fm_${idx}_0`,
        name: 'Default Confirmation',
        type: 'message',
        message: rewriteForminatorTags(
          asString(settingsRec['thankyou-message'], 'Thank you for contacting us!'),
          idMap
        ),
        isDefault: true,
      });
    }

    // Notifications
    const notifications: FormNotification[] = [];
    const rawNotifs = Array.isArray(dataRec.notifications) ? dataRec.notifications : [];
    rawNotifs.forEach((n, nIdx) => {
      const nr = asRecord(n);
      if (!nr) return;
      notifications.push({
        id: `notif_fm_${idx}_${nIdx}`,
        name: asString(nr.label, `Notification ${nIdx + 1}`),
        active: true,
        to: rewriteForminatorTags(asString(nr['email-recipients'], '{admin_email}'), idMap),
        fromName: asString(nr['from-name'], 'WordPress'),
        fromEmail: asString(nr['from-email'], '{admin_email}'),
        replyTo: rewriteForminatorTags(asString(nr['replyto-email']), idMap) || undefined,
        subject: rewriteForminatorTags(asString(nr['email-subject'], 'New Form Entry #{form_id}'), idMap),
        message: rewriteForminatorTags(asString(nr['email-editor'], '{all_fields}'), idMap),
      });
    });

    const now = new Date().toISOString();
    forms.push({
      id: `ff_fm_${Date.now()}_${idx}`,
      numericId: baseNumericId + idx,
      title: asString(settingsRec.formName, `Imported Forminator Form ${idx + 1}`),
      description: 'Imported seamlessly from Forminator JSON export.',
      status: asString(fm.status, 'publish') === 'draft' ? 'draft' : 'active',
      source: 'forminator',
      sourceMeta: {
        originalId: asString(settingsRec.form_id, String(idx + 1)),
        importedAt: now,
        originalPluginVersion: asString(fm.version, '1.38'),
      },
      createdAt: now,
      updatedAt: now,
      fields,
      settings: {
        submitButtonText: asString(settingsRec['submitData'] && asRecord(settingsRec['submitData'])?.['custom-submit-text'], 'Send Message'),
        honeypotEnabled: asBool(settingsRec.honeypot ?? true),
        ajaxEnabled: asBool(settingsRec['use-ajax-load'] ?? true),
        saveAndContinue: asBool(settingsRec['use_save_and_continue']),
        requireLogin: asBool(settingsRec['logged-users']),
        limitEntries: asBool(settingsRec['enable-submissions-limit']),
        maxEntries: Number(settingsRec['submissions-limit']) || 0,
        progressIndicator: asString(settingsRec['pagination-header']) === 'bar' ? 'bar' : 'steps',
        labelPlacement: 'top',
        recaptcha: fmRecaptcha ?? { mode: 'inherit' },
      },
      confirmations,
      notifications,
      webhooks: [],
    });
  });

  return { forms, mappings, warnings };
}

function rewriteForminatorTags(text: string, idMap: Map<string, string>): string {
  return text.replace(/\{([a-z]+-\d+)\}/gi, (_m, elemId: string) => {
    const mapped = idMap.get(elemId);
    return mapped ? `{field:${mapped}}` : _m;
  });
}

/* -------------------------------------------------------------------------- */
/*  Unified Import Parser                                                     */
/* -------------------------------------------------------------------------- */

export function parseImportPayload(
  rawText: string,
  nextNumericId = 200
): ImportResult {
  const emptyStats = {
    formsCount: 0,
    fieldsCount: 0,
    conditionalRulesCount: 0,
    notificationsCount: 0,
    confirmationsCount: 0,
    recaptchaConvertedCount: 0,
  };

  if (!rawText.trim()) {
    return {
      ok: false,
      source: 'unknown',
      forms: [],
      fieldMappings: [],
      stats: emptyStats,
      warnings: [],
      error: 'Paste a JSON export from Gravity Forms, WPForms, Forminator, or FormaForge to begin.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return {
      ok: false,
      source: 'unknown',
      forms: [],
      fieldMappings: [],
      stats: emptyStats,
      warnings: [],
      error: `Invalid JSON syntax: ${err instanceof Error ? err.message : 'Unable to parse file'}. Ensure you uploaded an unmodified plugin export (.json).`,
    };
  }

  const detected = detectImportSource(parsed);

  if (detected === 'unknown') {
    return {
      ok: false,
      source: 'unknown',
      forms: [],
      fieldMappings: [],
      stats: emptyStats,
      warnings: [],
      error:
        'Unrecognized JSON structure. Supported formats: Gravity Forms (.json), WPForms (.json), Forminator (.json), and FormaForge Native (.json).',
    };
  }

  let forms: WordPressForm[] = [];
  let fieldMappings: ImportDiagnosticItem[] = [];
  let warnings: string[] = [];
  let finalSource: FormSource = 'native';

  if (detected === 'gravityforms') {
    finalSource = 'gravityforms';
    const obj = asRecord(parsed);
    const version = obj ? asString(obj.version, '2.9') : '2.9';
    let rawForms: UnknownRecord[] = [];
    if (Array.isArray(parsed)) {
      rawForms = parsed.map((x) => asRecord(x)).filter((x): x is UnknownRecord => x !== null);
    } else if (obj) {
      if (Array.isArray(obj.fields)) {
        rawForms = [obj];
      } else {
        rawForms = Object.entries(obj)
          .filter(([k]) => /^\d+$/.test(k))
          .map(([, v]) => asRecord(v))
          .filter((v): v is UnknownRecord => v !== null);
      }
    }
    const res = convertGravityForms(rawForms, version, nextNumericId);
    forms = res.forms;
    fieldMappings = res.mappings;
    warnings = res.warnings;
  } else if (detected === 'wpforms') {
    finalSource = 'wpforms';
    const rawForms = (Array.isArray(parsed) ? parsed : [parsed])
      .map((x) => asRecord(x))
      .filter((x): x is UnknownRecord => x !== null);
    const res = convertWpForms(rawForms, nextNumericId);
    forms = res.forms;
    fieldMappings = res.mappings;
    warnings = res.warnings;
  } else if (detected === 'forminator') {
    finalSource = 'forminator';
    const rawForms = (Array.isArray(parsed) ? parsed : [parsed])
      .map((x) => asRecord(x))
      .filter((x): x is UnknownRecord => x !== null);
    const res = convertForminator(rawForms, nextNumericId);
    forms = res.forms;
    fieldMappings = res.mappings;
    warnings = res.warnings;
  } else {
    // FormaForge native export
    finalSource = 'native';
    const obj = asRecord(parsed);
    const nativeForms = obj && Array.isArray(obj.forms)
      ? (obj.forms as WordPressForm[])
      : Array.isArray(parsed)
        ? (parsed as WordPressForm[])
        : [parsed as WordPressForm];
    const now = new Date().toISOString();
    forms = nativeForms.map((nf, idx) => ({
      ...nf,
      id: `ff_imp_${Date.now()}_${idx}`,
      numericId: nextNumericId + idx,
      updatedAt: now,
    }));
    fieldMappings = forms.flatMap((f) =>
      f.fields.map((field) => ({
        originalType: field.type,
        mappedType: field.type,
        label: field.label,
        hasConditionalLogic: Boolean(field.conditionalLogic?.enabled),
      }))
    );
  }

  const fieldsCount = forms.reduce((acc, f) => acc + f.fields.length, 0);
  const conditionalRulesCount = forms.reduce(
    (acc, f) =>
      acc +
      f.fields.reduce(
        (fa, fld) => fa + (fld.conditionalLogic?.enabled ? fld.conditionalLogic.rules.length : 0),
        0
      ),
    0
  );
  const notificationsCount = forms.reduce((acc, f) => acc + f.notifications.length, 0);
  const confirmationsCount = forms.reduce((acc, f) => acc + f.confirmations.length, 0);
  const recaptchaConvertedCount = forms.filter(
    (f) =>
      f.settings.recaptcha?.mode === 'custom' ||
      f.fields.some((fld) => fld.type === 'recaptcha')
  ).length;

  return {
    ok: forms.length > 0,
    source: finalSource,
    forms,
    fieldMappings,
    stats: {
      formsCount: forms.length,
      fieldsCount,
      conditionalRulesCount,
      notificationsCount,
      confirmationsCount,
      recaptchaConvertedCount,
    },
    warnings,
    error: forms.length === 0 ? 'No importable forms found inside the JSON file.' : undefined,
  };
}

/* -------------------------------------------------------------------------- */
/*  Authentic Sample Exports for One-Click Migration Testing                  */
/* -------------------------------------------------------------------------- */

export const SAMPLE_GRAVITY_FORMS_JSON = JSON.stringify(
  {
    '0': {
      title: 'Agency Retainer Application (GF Export)',
      description: 'Gravity Forms 2.9 export with conditional budget fields, product pricing, and email routing.',
      labelPlacement: 'top_label',
      enableHoneypot: true,
      button: { type: 'text', text: 'Submit Retainer Inquiry' },
      pagination: { type: 'steps' },
      fields: [
        { id: 1, type: 'name', label: 'Primary Contact', isRequired: true, cssClass: 'gf_left_half', placeholder: 'Jordan Vance' },
        { id: 2, type: 'email', label: 'Business Email', isRequired: true, cssClass: 'gf_right_half', placeholder: 'jordan@agency.co' },
        {
          id: 3,
          type: 'select',
          label: 'Retainer Tier',
          isRequired: true,
          choices: [
            { text: 'Growth Care Plan ($1,200/mo)', value: 'growth', price: '$1200' },
            { text: 'Enterprise SLA ($3,400/mo)', value: 'enterprise', price: '$3400' },
          ],
        },
        {
          id: 4,
          type: 'number',
          label: 'Dedicated SLA Hours',
          defaultValue: '10',
          isRequired: false,
          conditionalLogic: {
            actionType: 'show',
            logicType: 'all',
            rules: [{ fieldId: '3', operator: 'is', value: 'enterprise' }],
          },
        },
        {
          id: 5,
          type: 'number',
          label: 'Monthly Estimate',
          enableCalculation: true,
          calculationFormula: '{Retainer Tier:3} + ({Dedicated SLA Hours:4} * 125)',
        },
        { id: 6, type: 'consent', label: 'Data Agreement', checkboxLabel: 'I accept the service terms.', isRequired: true },
        { id: 7, type: 'captcha', label: 'Anti-Spam Verification', captchaType: 'recaptcha', captchaTheme: 'light' },
      ],
      confirmations: {
        c1: {
          name: 'Default Confirmation',
          type: 'message',
          isDefault: true,
          message: 'Thank you, {Primary Contact:1}! Your retainer estimate ({Monthly Estimate:5}) is queued for review.',
        },
      },
      notifications: {
        n1: {
          name: 'Sales Team Alert',
          isActive: true,
          to: 'sales@example.com',
          fromName: 'Agency Portal',
          from: '{admin_email}',
          replyTo: '{Business Email:2}',
          subject: 'New Retainer Application from {Primary Contact:1}',
          message: '{all_fields}',
        },
      },
    },
    version: '2.9.2',
  },
  null,
  2
);

export const SAMPLE_WPFORMS_JSON = JSON.stringify(
  [
    {
      id: '882',
      fields: {
        '1': { id: '1', type: 'name', label: 'Your Name', required: '1', css: 'wpforms-one-half', placeholder: 'Claire Bennett' },
        '2': { id: '2', type: 'email', label: 'Email Address', required: '1', css: 'wpforms-one-half', placeholder: 'claire@pressworks.io' },
        '3': {
          id: '3',
          type: 'payment-select',
          label: 'License Package',
          required: '1',
          choices: {
            '1': { label: 'Single Site License ($99)', value: '99' },
            '2': { label: 'Agency Unlimited ($299)', value: '299' },
          },
        },
        '4': {
          id: '4',
          type: 'url',
          label: 'Agency Portfolio URL',
          placeholder: 'https://youragency.com',
          conditional_logic: '1',
          conditional_type: 'show',
          conditionals: [[{ field: '3', operator: '==', value: '299' }]],
        },
        '5': { id: '5', type: 'payment-total', label: 'Order Total' },
        '6': { id: '6', type: 'gdpr-checkbox', label: 'Consent to store order details', required: '1' },
      },
      settings: {
        form_title: 'Plugin License Checkout (WPForms Export)',
        form_desc: 'WPForms 1.9 export with smart tags, conditional URL field, and payment total.',
        submit_text: 'Complete Order',
        honeypot: '1',
        ajax_submit: '1',
        recaptcha: '1',
        recaptcha_type: 'v3',
        recaptcha_score_threshold: '0.6',
        notifications: {
          '1': {
            notification_name: 'Order Notification',
            email: '{admin_email}',
            subject: 'New WPForms License Order from {field_id="1"}',
            sender_name: 'PressWorks Store',
            sender_address: '{admin_email}',
            replyto: '{field_id="2"}',
            message: '{all_fields}',
          },
        },
        confirmations: {
          '1': {
            name: 'Default Confirmation',
            type: 'message',
            message: 'Order confirmed for {field_id="1"}! Receipt emailed to {field_id="2"}.',
          },
        },
      },
    },
  ],
  null,
  2
);

export const SAMPLE_FORMINATOR_JSON = JSON.stringify(
  {
    type: 'form',
    status: 'publish',
    version: '1.38.1',
    data: {
      wrappers: [
        {
          wrapper_id: 'wrapper-1',
          fields: [
            { element_id: 'name-1', type: 'name', field_label: 'Full Name', placeholder: 'Soren Lindqvist', required: true },
            { element_id: 'email-1', type: 'email', field_label: 'Work Email', placeholder: 'soren@studio.se', required: true },
          ],
        },
        {
          wrapper_id: 'wrapper-2',
          fields: [
            {
              element_id: 'radio-1',
              type: 'radio',
              field_label: 'Project Hosting Plan',
              required: true,
              options: [
                { label: 'Managed Cloud ($45/mo)', value: 'cloud', calculation: '45' },
                { label: 'Dedicated Cluster ($190/mo)', value: 'cluster', calculation: '190' },
              ],
            },
            {
              element_id: 'number-1',
              type: 'number',
              field_label: 'Additional Staging Environments ($15 each)',
              default_value: '2',
              required: false,
            },
          ],
        },
        {
          wrapper_id: 'wrapper-3',
          fields: [
            {
              element_id: 'text-1',
              type: 'text',
              field_label: 'Preferred Data Center Region',
              placeholder: 'e.g. Frankfurt EU-Central',
              required: true,
              condition_action: 'show',
              condition_rule: 'all',
              conditions: [{ element_id: 'radio-1', rule: 'is', value: 'cluster' }],
            },
          ],
        },
        {
          wrapper_id: 'wrapper-4',
          fields: [
            {
              element_id: 'calculation-1',
              type: 'calculation',
              field_label: 'Estimated Monthly Hosting',
              prefix: '$',
              formula: '{radio-1} + ({number-1} * 15)',
            },
          ],
        },
        {
          wrapper_id: 'wrapper-5',
          fields: [
            {
              element_id: 'captcha-1',
              type: 'captcha',
              field_label: 'Google reCAPTCHA Verification',
              captcha_type: 'v2_checkbox',
              captcha_theme: 'light',
            },
          ],
        },
      ],
      settings: {
        formName: 'Managed WordPress Hosting Quote (Forminator)',
        form_id: '412',
        honeypot: '1',
        'use-ajax-load': '1',
        submitData: { 'custom-submit-text': 'Request Hosting Proposal' },
      },
      behaviors: [
        {
          'submission-behaviour': 'behaviour-thankyou',
          'thankyou-message': 'Thanks {name-1}! Your estimated hosting plan is {calculation-1}/mo. We sent details to {email-1}.',
        },
      ],
      notifications: [
        {
          label: 'Provisioning Desk',
          'email-recipients': '{admin_email}',
          'from-name': 'Cloud Ops',
          'from-email': '{admin_email}',
          'replyto-email': '{email-1}',
          'email-subject': 'Hosting Quote Request: {name-1}',
          'email-editor': '{all_fields}',
        },
      ],
    },
  },
  null,
  2
);
