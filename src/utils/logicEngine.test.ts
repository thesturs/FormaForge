import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateAntiSpamSubmission,
  evaluateCalculationFormula,
  evaluateFieldVisibility,
  evaluateRecaptchaSubmission,
  evaluateSafeMathExpression,
  formatAntiSpamSummary,
  formatMailerSummary,
  getDefaultSmtpPort,
  getMailgunEndpoint,
  resolveEffectiveAntiSpam,
  resolveEffectiveRecaptcha,
  resolveMergeTags,
  simulateFormNotifications,
  splitFieldsIntoPages,
  validateFormFields,
} from './logicEngine';
import { DEFAULT_PLUGIN_CONFIG, SEED_FORMS } from './seedData';

test('safe math parser evaluates operator precedence and parentheses accurately', () => {
  assert.equal(evaluateSafeMathExpression('2500 + 650 + (4 * 150)'), 3750);
  assert.equal(evaluateSafeMathExpression('(10 + 5) * 2 / 3'), 10);
  assert.equal(evaluateSafeMathExpression('100 / 0'), 0);
  assert.equal(evaluateSafeMathExpression('invalid + script()'), 0);
});

test('conditional logic shows and hides fields accurately across rules', () => {
  const quoteForm = SEED_FORMS[0];
  const migrationCountField = quoteForm.fields.find((f) => f.id === 'f_migration_count')!;

  // Hidden when platform is empty or "none"
  assert.equal(evaluateFieldVisibility(migrationCountField, {}, quoteForm.fields), false);
  assert.equal(
    evaluateFieldVisibility(migrationCountField, { f_platform: 'none' }, quoteForm.fields),
    false
  );

  // Visible when migrating from Gravity Forms or Forminator
  assert.equal(
    evaluateFieldVisibility(migrationCountField, { f_platform: 'gravityforms' }, quoteForm.fields),
    true
  );
  assert.equal(
    evaluateFieldVisibility(migrationCountField, { f_platform: 'forminator' }, quoteForm.fields),
    true
  );
});

test('calculation formula evaluates choice prices, checkboxes, and quantity fields', () => {
  const quoteForm = SEED_FORMS[0];
  const calcField = quoteForm.fields.find((f) => f.id === 'f_total')!;

  const total = evaluateCalculationFormula(
    calcField.calculationFormula,
    {
      f_service: 'plugin', // 4800
      f_addons: ['crm', 'support'], // 650 + 450 = 1100
      f_hours: '2', // 2 * 150 = 300
    },
    quoteForm.fields
  );

  assert.equal(total, 6200);
});

test('multi-page splitter separates fields by page_break correctly', () => {
  const quoteForm = SEED_FORMS[0];
  const pages = splitFieldsIntoPages(quoteForm.fields);
  assert.equal(pages.length, 2);
  assert.ok(pages[0].some((f) => f.id === 'f_email'));
  assert.ok(pages[1].some((f) => f.id === 'f_total'));
});

test('form validation catches missing required inputs and invalid emails, skipping hidden conditional fields', () => {
  const supportForm = SEED_FORMS[2];
  const errsEmpty = validateFormFields(supportForm.fields, {}, supportForm.fields);
  assert.ok(errsEmpty.sup_email);
  assert.ok(errsEmpty.sup_severity);
  assert.ok(errsEmpty.sup_details);
  // sup_site_url is hidden when severity is empty, so it should NOT produce an error
  assert.equal(errsEmpty.sup_site_url, undefined);

  // When severity is urgent, sup_site_url becomes visible and required
  const errsUrgent = validateFormFields(
    supportForm.fields,
    { sup_email: 'not-an-email', sup_severity: 'urgent', sup_details: 'Broken' },
    supportForm.fields
  );
  assert.ok(errsUrgent.sup_email);
  assert.ok(errsUrgent.sup_site_url);
});

test('merge tag resolver replaces field values, calculations, and form title', () => {
  const quoteForm = SEED_FORMS[0];
  const resolved = resolveMergeTags(
    quoteForm.confirmations[0].message,
    quoteForm,
    {
      f_name: 'Elena',
      f_email: 'elena@northwind.io',
      f_service: 'migration',
      f_addons: ['crm'],
      f_hours: '2',
    }
  );
  assert.ok(resolved.includes('Thank you, Elena'));
  assert.ok(resolved.includes('$3450.00'));
  assert.ok(resolved.includes('elena@northwind.io'));
});

test('resolveEffectiveRecaptcha defaults to globally disabled and resolves inherit, override, and disabled modes', () => {
  // Global Google reCAPTCHA defaults are disabled out of the box
  assert.equal(DEFAULT_PLUGIN_CONFIG.recaptcha.enabled, false);

  const defaultQuotePolicy = resolveEffectiveRecaptcha(
    SEED_FORMS[0],
    DEFAULT_PLUGIN_CONFIG.recaptcha
  );
  assert.equal(defaultQuotePolicy.enabled, false);
  assert.equal(defaultQuotePolicy.source, 'disabled');

  const globalV3 = { ...DEFAULT_PLUGIN_CONFIG.recaptcha, enabled: true };

  // Quote form inherits global v3 when global protection is explicitly enabled
  const quotePolicy = resolveEffectiveRecaptcha(SEED_FORMS[0], globalV3);
  assert.equal(quotePolicy.enabled, true);
  assert.equal(quotePolicy.version, 'v3');
  assert.equal(quotePolicy.source, 'global');
  assert.equal(quotePolicy.scoreThreshold, 0.5);

  // Support form overrides to v2_checkbox (works even when global is disabled)
  const supportPolicy = resolveEffectiveRecaptcha(SEED_FORMS[2], DEFAULT_PLUGIN_CONFIG.recaptcha);
  assert.equal(supportPolicy.enabled, true);
  assert.equal(supportPolicy.version, 'v2_checkbox');
  assert.equal(supportPolicy.source, 'custom');

  // Explicit disabled mode turns off protection even when global is enabled
  const disabledForm = {
    ...SEED_FORMS[0],
    settings: {
      ...SEED_FORMS[0].settings,
      recaptcha: { mode: 'disabled' as const },
    },
  };
  const disabledPolicy = resolveEffectiveRecaptcha(disabledForm, globalV3);
  assert.equal(disabledPolicy.enabled, false);
  assert.equal(disabledPolicy.source, 'disabled');
});

test('evaluateRecaptchaSubmission enforces v2 checkbox, v2 invisible, and v3 score thresholds', () => {
  const globalV3 = { ...DEFAULT_PLUGIN_CONFIG.recaptcha, enabled: true };
  const v2CheckboxPolicy = resolveEffectiveRecaptcha(SEED_FORMS[2], globalV3);

  // Unchecked v2 fails
  const v2Fail = evaluateRecaptchaSubmission(v2CheckboxPolicy, {
    v2Checked: false,
    simOutcome: 'human',
  });
  assert.equal(v2Fail.ok, false);
  assert.ok(v2Fail.error?.includes('not a robot'));

  // Checked v2 passes
  const v2Pass = evaluateRecaptchaSubmission(v2CheckboxPolicy, {
    v2Checked: true,
    simOutcome: 'human',
  });
  assert.equal(v2Pass.ok, true);
  assert.equal(v2Pass.result?.version, 'v2_checkbox');
  assert.equal(v2Pass.result?.verified, true);

  // v3 score evaluation against threshold 0.5
  const v3Policy = resolveEffectiveRecaptcha(SEED_FORMS[0], globalV3);

  const v3Bot = evaluateRecaptchaSubmission(v3Policy, {
    v2Checked: false,
    simOutcome: 'bot',
  });
  assert.equal(v3Bot.ok, false);
  assert.ok(v3Bot.error?.includes('0.2'));

  const v3Expired = evaluateRecaptchaSubmission(v3Policy, {
    v2Checked: false,
    simOutcome: 'expired',
  });
  assert.equal(v3Expired.ok, false);
  assert.ok(v3Expired.error?.toLowerCase().includes('expired'));

  const v3Human = evaluateRecaptchaSubmission(v3Policy, {
    v2Checked: false,
    simOutcome: 'human',
  });
  assert.equal(v3Human.ok, true);
  assert.equal(v3Human.result?.version, 'v3');
  assert.equal(v3Human.result?.score, 0.9);
});

test('resolveEffectiveAntiSpam and formatAntiSpamSummary inherit global defaults and apply per-form overrides', () => {
  const quoteForm = SEED_FORMS[0];
  const defaultPolicy = resolveEffectiveAntiSpam(quoteForm, DEFAULT_PLUGIN_CONFIG.antiSpam);
  assert.equal(defaultPolicy.honeypotEnabled, true);
  assert.equal(defaultPolicy.timeTrapEnabled, true);
  assert.equal(defaultPolicy.minSubmitSeconds, 3);
  assert.equal(defaultPolicy.rateLimitEnabled, true);
  assert.equal(defaultPolicy.blockDisposableEmails, true);
  assert.equal(defaultPolicy.challengeProvider, 'none');

  const defaultRecaptcha = resolveEffectiveRecaptcha(quoteForm, DEFAULT_PLUGIN_CONFIG.recaptcha);
  const summary = formatAntiSpamSummary(defaultPolicy, defaultRecaptcha);
  assert.ok(summary.includes('Honeypot'));
  assert.ok(summary.includes('Time-Trap (3s)'));
  assert.ok(summary.includes('Rate Limit (5/10m)'));
  assert.ok(summary.includes('Disposable Email Guard'));
  assert.equal(summary.includes('reCAPTCHA'), false);

  const customForm = {
    ...quoteForm,
    settings: {
      ...quoteForm.settings,
      antiSpam: {
        challengeMode: 'turnstile' as const,
        keywordBlocklistEnabled: true,
        akismetEnabled: true,
        minSubmitSeconds: 5,
      },
    },
  };
  const customPolicy = resolveEffectiveAntiSpam(customForm, DEFAULT_PLUGIN_CONFIG.antiSpam);
  assert.equal(customPolicy.challengeProvider, 'turnstile');
  assert.equal(customPolicy.challengeSource, 'custom');
  assert.equal(customPolicy.minSubmitSeconds, 5);
  assert.equal(customPolicy.keywordBlocklistEnabled, true);
  assert.equal(customPolicy.akismetEnabled, true);

  const customSummary = formatAntiSpamSummary(customPolicy, defaultRecaptcha);
  assert.ok(customSummary.includes('Cloudflare Turnstile'));
  assert.ok(customSummary.includes('Keyword Filter'));
  assert.ok(customSummary.includes('Akismet'));
});

test('evaluateAntiSpamSubmission enforces honeypot, time-trap, rate limit, challenges, disposable email, keywords, links, and Akismet', () => {
  const quoteForm = SEED_FORMS[0];
  const basePolicy = resolveEffectiveAntiSpam(quoteForm, {
    ...DEFAULT_PLUGIN_CONFIG.antiSpam,
    keywordBlocklistEnabled: true,
    blockedKeywords: 'casino, crypto airdrop',
    maxLinksAllowed: 1,
    akismetEnabled: true,
  });

  const cleanValues = {
    f_name: 'Elena Rostova',
    f_email: 'elena@northwind.io',
    f_notes: 'Looking forward to collaborating.',
  };

  // 1. Clean human submission passes
  const pass = evaluateAntiSpamSubmission(basePolicy, cleanValues, quoteForm.fields, {
    elapsedSeconds: 8,
    recentSubmissionCount: 0,
  });
  assert.equal(pass.ok, true);

  // 2. Honeypot catches bot filling hidden input
  const hpBlock = evaluateAntiSpamSubmission(basePolicy, cleanValues, quoteForm.fields, {
    elapsedSeconds: 8,
    recentSubmissionCount: 0,
    honeypotValue: 'bot@spam.example',
  });
  assert.equal(hpBlock.ok, false);
  assert.equal(hpBlock.blockedBy, 'honeypot');

  // 3. Time-Trap blocks instant submissions
  const timeBlock = evaluateAntiSpamSubmission(basePolicy, cleanValues, quoteForm.fields, {
    elapsedSeconds: 1.2,
    recentSubmissionCount: 0,
  });
  assert.equal(timeBlock.ok, false);
  assert.equal(timeBlock.blockedBy, 'time_trap');

  // 4. Rate Limit blocks excessive submissions in window
  const rateBlock = evaluateAntiSpamSubmission(basePolicy, cleanValues, quoteForm.fields, {
    elapsedSeconds: 10,
    recentSubmissionCount: 5,
  });
  assert.equal(rateBlock.ok, false);
  assert.equal(rateBlock.blockedBy, 'rate_limit');

  // 5. Disposable Email Guard blocks throwaway domains
  const disposableBlock = evaluateAntiSpamSubmission(
    basePolicy,
    { ...cleanValues, f_email: 'tester@mailinator.com' },
    quoteForm.fields,
    { elapsedSeconds: 10, recentSubmissionCount: 0 }
  );
  assert.equal(disposableBlock.ok, false);
  assert.equal(disposableBlock.blockedBy, 'disposable_email');

  // 6. Keyword blocklist catches restricted terms
  const kwBlock = evaluateAntiSpamSubmission(
    basePolicy,
    { ...cleanValues, f_notes: 'Claim your free Crypto Airdrop now!' },
    quoteForm.fields,
    { elapsedSeconds: 10, recentSubmissionCount: 0 }
  );
  assert.equal(kwBlock.ok, false);
  assert.equal(kwBlock.blockedBy, 'keyword_blocklist');

  // 7. Max links limit blocks link spam
  const linkBlock = evaluateAntiSpamSubmission(
    basePolicy,
    { ...cleanValues, f_notes: 'See https://one.example and https://two.example' },
    quoteForm.fields,
    { elapsedSeconds: 10, recentSubmissionCount: 0 }
  );
  assert.equal(linkBlock.ok, false);
  assert.equal(linkBlock.blockedBy, 'link_limit');

  // 8. Akismet spam flag blocks flagged payloads
  const akismetBlock = evaluateAntiSpamSubmission(basePolicy, cleanValues, quoteForm.fields, {
    elapsedSeconds: 10,
    recentSubmissionCount: 0,
    simulateAkismetSpam: true,
  });
  assert.equal(akismetBlock.ok, false);
  assert.equal(akismetBlock.blockedBy, 'akismet');

  // 9. Cloudflare Turnstile challenge verification
  const turnstilePolicy = { ...basePolicy, challengeProvider: 'turnstile' as const };
  assert.equal(
    evaluateAntiSpamSubmission(turnstilePolicy, cleanValues, quoteForm.fields, {
      elapsedSeconds: 10,
      recentSubmissionCount: 0,
      challengeVerified: false,
    }).blockedBy,
    'challenge'
  );
  assert.equal(
    evaluateAntiSpamSubmission(turnstilePolicy, cleanValues, quoteForm.fields, {
      elapsedSeconds: 10,
      recentSubmissionCount: 0,
      challengeVerified: true,
    }).ok,
    true
  );

  // 10. hCaptcha challenge verification
  const hcaptchaPolicy = { ...basePolicy, challengeProvider: 'hcaptcha' as const };
  assert.equal(
    evaluateAntiSpamSubmission(hcaptchaPolicy, cleanValues, quoteForm.fields, {
      elapsedSeconds: 10,
      recentSubmissionCount: 0,
      challengeVerified: false,
    }).blockedBy,
    'challenge'
  );
  assert.equal(
    evaluateAntiSpamSubmission(hcaptchaPolicy, cleanValues, quoteForm.fields, {
      elapsedSeconds: 10,
      recentSubmissionCount: 0,
      challengeVerified: true,
    }).ok,
    true
  );

  // 11. Built-in Math Challenge verification
  const mathPolicy = { ...basePolicy, challengeProvider: 'math' as const };
  assert.equal(
    evaluateAntiSpamSubmission(mathPolicy, cleanValues, quoteForm.fields, {
      elapsedSeconds: 10,
      recentSubmissionCount: 0,
      mathInput: '9',
      mathExpected: 11,
    }).blockedBy,
    'challenge'
  );
  assert.equal(
    evaluateAntiSpamSubmission(mathPolicy, cleanValues, quoteForm.fields, {
      elapsedSeconds: 10,
      recentSubmissionCount: 0,
      mathInput: '11',
      mathExpected: 11,
    }).ok,
    true
  );
});

test('Mailgun endpoint and SMTP port helpers handle US/EU regions and TLS/SSL/None encryption', () => {
  assert.equal(
    getMailgunEndpoint('us', 'mg.northwind.io'),
    'https://api.mailgun.net/v3/mg.northwind.io/messages'
  );
  assert.equal(
    getMailgunEndpoint('eu', 'https://eu.mail.example.com/'),
    'https://api.eu.mailgun.net/v3/eu.mail.example.com/messages'
  );
  assert.equal(getDefaultSmtpPort('tls'), 587);
  assert.equal(getDefaultSmtpPort('ssl'), 465);
  assert.equal(getDefaultSmtpPort('none'), 25);
  assert.equal(formatMailerSummary(DEFAULT_PLUGIN_CONFIG.mailer), 'Mailgun (US)');
});

test('simulateFormNotifications handles Mailgun delivery, automatic wp_mail fallback, disabled fallback failure, SMTP, and forceFrom', () => {
  const quoteForm = SEED_FORMS[0];
  const values = {
    f_name: 'Elena',
    f_email: 'elena@northwind.io',
    f_service: 'migration',
    f_addons: ['crm'],
    f_hours: '2',
  };

  // Delivered via Mailgun US
  const deliveredLogs = simulateFormNotifications(
    quoteForm,
    values,
    DEFAULT_PLUGIN_CONFIG.mailer,
    'delivered'
  );
  assert.ok(deliveredLogs.length >= 1);
  assert.equal(deliveredLogs[0].status, 'delivered');
  assert.equal(deliveredLogs[0].provider, 'mailgun');
  assert.equal(deliveredLogs[0].usedFallback, false);
  assert.ok(deliveredLogs[0].transportDetail.includes('Mailgun API v3 (US'));
  assert.ok(deliveredLogs[0].subject.includes('Elena'));

  // Primary failure triggers automatic wp_mail fallback when enabled
  const fallbackLogs = simulateFormNotifications(
    quoteForm,
    values,
    { ...DEFAULT_PLUGIN_CONFIG.mailer, fallbackToWpMail: true },
    'auth_error'
  );
  assert.equal(fallbackLogs[0].status, 'fallback_delivered');
  assert.equal(fallbackLogs[0].provider, 'wp_mail');
  assert.equal(fallbackLogs[0].attemptedProvider, 'mailgun');
  assert.equal(fallbackLogs[0].usedFallback, true);
  assert.ok(fallbackLogs[0].errorMessage?.includes('401 Forbidden'));

  // Primary failure stays failed when fallback is disabled
  const failedLogs = simulateFormNotifications(
    quoteForm,
    values,
    { ...DEFAULT_PLUGIN_CONFIG.mailer, fallbackToWpMail: false },
    'timeout'
  );
  assert.equal(failedLogs[0].status, 'failed');
  assert.equal(failedLogs[0].usedFallback, false);
  assert.ok(failedLogs[0].errorMessage?.includes('fallback is disabled'));

  // SMTP transport + forceFrom enforcement
  const smtpMailer = {
    ...DEFAULT_PLUGIN_CONFIG.mailer,
    provider: 'smtp' as const,
    forceFrom: true,
    fromName: 'Central Ops',
    fromEmail: 'noreply@centralops.io',
    smtp: {
      ...DEFAULT_PLUGIN_CONFIG.mailer.smtp,
      host: 'smtp.postmarkapp.com',
      port: 465,
      encryption: 'ssl' as const,
    },
  };
  const smtpLogs = simulateFormNotifications(quoteForm, values, smtpMailer, 'delivered');
  assert.equal(smtpLogs[0].provider, 'smtp');
  assert.equal(smtpLogs[0].from, 'Central Ops <noreply@centralops.io>');
  assert.ok(smtpLogs[0].transportDetail.includes('smtp.postmarkapp.com:465 · SSL'));
});

test('Repeater field validates min/max rows and sub-fields, computes row-count formulas, evaluates rules, and formats merge tags', () => {
  const eventForm = SEED_FORMS[1];
  const repField = eventForm.fields.find((f) => f.id === 'ev_attendees')!;
  assert.equal(repField.type, 'repeater');

  // Empty repeater fails required/min-rows validation
  const emptyErrs = validateFormFields(
    [repField],
    { ev_attendees: [{ att_name: '', att_email: '', att_diet: '' }] },
    eventForm.fields
  );
  assert.ok(emptyErrs.ev_attendees);

  // Invalid sub-field email fails validation
  const badEmailErrs = validateFormFields(
    [repField],
    { ev_attendees: [{ att_name: 'Ada Lovelace', att_email: 'bad-email', att_diet: 'None' }] },
    eventForm.fields
  );
  assert.ok(badEmailErrs.ev_attendees?.includes('Row 1'));

  // Valid multi-row repeater passes validation
  const rows = [
    { att_name: 'Ada Lovelace', att_email: 'ada@example.com', att_diet: 'Vegetarian' },
    { att_name: 'Grace Hopper', att_email: 'grace@example.com', att_diet: 'None' },
  ];
  const validErrs = validateFormFields([repField], { ev_attendees: rows }, eventForm.fields);
  assert.equal(validErrs.ev_attendees, undefined);

  // Calculation referencing repeater ID uses count of non-empty rows
  const total = evaluateCalculationFormula('{ev_attendees} * 125', { ev_attendees: rows }, eventForm.fields);
  assert.equal(total, 250);

  // Conditional logic targeting repeater row count and text content
  const bonusField = {
    ...repField,
    id: 'group_bonus',
    conditionalLogic: {
      enabled: true,
      action: 'show' as const,
      logicType: 'all' as const,
      rules: [
        { fieldId: 'ev_attendees', operator: 'greater_than' as const, value: '1' },
        { fieldId: 'ev_attendees', operator: 'contains' as const, value: 'vegetarian' },
      ],
    },
  };
  assert.equal(evaluateFieldVisibility(bonusField, { ev_attendees: rows }, eventForm.fields), true);
  assert.equal(evaluateFieldVisibility(bonusField, { ev_attendees: [rows[0]] }, eventForm.fields), false);

  // Merge tags format repeater rows cleanly using sub-field labels
  const merged = resolveMergeTags('Roster: {field:ev_attendees}', eventForm, { ev_attendees: rows });
  assert.ok(merged.includes('Row 1: Full Name: Ada Lovelace'));
  assert.ok(merged.includes('Row 2: Full Name: Grace Hopper'));
});


