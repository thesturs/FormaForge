import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAMPLE_FORMINATOR_JSON,
  SAMPLE_GRAVITY_FORMS_JSON,
  SAMPLE_WPFORMS_JSON,
  parseImportPayload,
} from './importers';
import { evaluateCalculationFormula, evaluateFieldVisibility } from './logicEngine';

test('auto-detects and imports Gravity Forms JSON with conditional logic, calculations, notifications, and confirmations', () => {
  const res = parseImportPayload(SAMPLE_GRAVITY_FORMS_JSON, 300);
  assert.equal(res.ok, true);
  assert.equal(res.source, 'gravityforms');
  assert.equal(res.forms.length, 1);

  const form = res.forms[0];
  assert.equal(form.numericId, 300);
  assert.equal(form.fields.length, 7);
  assert.equal(form.notifications.length, 1);
  assert.equal(form.confirmations.length, 1);
  assert.equal(res.stats.conditionalRulesCount, 1);
  assert.equal(res.stats.recaptchaConvertedCount, 1);
  assert.equal(form.settings.recaptcha?.mode, 'custom');
  assert.equal(form.settings.recaptcha?.version, 'v2_checkbox');
  assert.ok(form.fields.some((f) => f.type === 'recaptcha'));

  // Verify rewritten conditional logic actually works in engine
  const slaField = form.fields.find((f) => f.label === 'Dedicated SLA Hours')!;
  assert.equal(evaluateFieldVisibility(slaField, { gf_3: 'growth' }, form.fields), false);
  assert.equal(evaluateFieldVisibility(slaField, { gf_3: 'enterprise' }, form.fields), true);

  // Verify rewritten calculation formula evaluates accurately
  const calcField = form.fields.find((f) => f.type === 'calculation')!;
  const total = evaluateCalculationFormula(
    calcField.calculationFormula,
    { gf_3: 'enterprise', gf_4: '4' },
    form.fields
  );
  assert.equal(total, 3900);
});

test('auto-detects and imports WPForms JSON with smart tags, conditionals, and payment totals', () => {
  const res = parseImportPayload(SAMPLE_WPFORMS_JSON, 400);
  assert.equal(res.ok, true);
  assert.equal(res.source, 'wpforms');
  assert.equal(res.forms.length, 1);

  const form = res.forms[0];
  assert.equal(form.fields.length, 6);
  assert.equal(res.stats.conditionalRulesCount, 1);
  assert.equal(res.stats.recaptchaConvertedCount, 1);
  assert.equal(form.settings.recaptcha?.mode, 'custom');
  assert.equal(form.settings.recaptcha?.version, 'v3');
  assert.equal(form.settings.recaptcha?.scoreThreshold, 0.6);
  assert.ok(form.confirmations[0].message.includes('{field:wpf_1}'));

  const urlField = form.fields.find((f) => f.label === 'Agency Portfolio URL')!;
  assert.equal(evaluateFieldVisibility(urlField, { wpf_3: '99' }, form.fields), false);
  assert.equal(evaluateFieldVisibility(urlField, { wpf_3: '299' }, form.fields), true);
});

test('auto-detects and imports Forminator JSON preserving wrappers, conditions, and calculations', () => {
  const res = parseImportPayload(SAMPLE_FORMINATOR_JSON, 500);
  assert.equal(res.ok, true);
  assert.equal(res.source, 'forminator');
  assert.equal(res.forms.length, 1);

  const form = res.forms[0];
  assert.equal(form.fields.length, 7);
  assert.equal(res.stats.recaptchaConvertedCount, 1);
  assert.equal(form.settings.recaptcha?.mode, 'custom');
  assert.equal(form.settings.recaptcha?.version, 'v2_checkbox');
  assert.ok(form.fields.some((f) => f.type === 'recaptcha'));
  // Wrapper 1 has 2 fields -> half width preserved
  assert.equal(form.fields[0].width, 'half');
  assert.equal(form.fields[1].width, 'half');

  const calcField = form.fields.find((f) => f.type === 'calculation')!;
  const total = evaluateCalculationFormula(
    calcField.calculationFormula,
    { fm_radio_1: 'cluster', fm_number_1: '3' },
    form.fields
  );
  assert.equal(total, 235);
});

test('returns actionable error for malformed or unrecognized JSON', () => {
  const badJson = parseImportPayload('{ broken json');
  assert.equal(badJson.ok, false);
  assert.ok(badJson.error?.includes('Invalid JSON'));

  const unknownObj = parseImportPayload('{"hello":"world"}');
  assert.equal(unknownObj.ok, false);
  assert.ok(unknownObj.error?.includes('Unrecognized JSON'));
});
