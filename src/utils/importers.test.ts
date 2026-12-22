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

test('auto-converts Gravity Forms list/repeater and Forminator field groups into FormaForge repeater fields', () => {
  const gfPayload = JSON.stringify({
    '0': {
      title: 'Team Roster GF',
      fields: [
        {
          id: 10,
          type: 'list',
          label: 'Team Members',
          isRequired: true,
          enableColumns: true,
          maxRows: 6,
          choices: [
            { text: 'Member Name', value: 'Member Name' },
            { text: 'Role', value: 'Role' },
          ],
        },
      ],
      confirmations: {},
      notifications: {},
    },
    version: '2.8.12',
  });
  const gfRes = parseImportPayload(gfPayload, 600);
  assert.equal(gfRes.ok, true);
  const gfRep = gfRes.forms[0].fields[0];
  assert.equal(gfRep.type, 'repeater');
  assert.equal(gfRep.repeaterMaxRows, 6);
  assert.equal(gfRep.repeaterFields?.length, 2);
  assert.equal(gfRep.repeaterFields?.[0].label, 'Member Name');

  const fmPayload = JSON.stringify({
    type: 'form',
    data: {
      settings: { formName: 'Emergency Contacts FM' },
      wrappers: [
        {
          wrapper_id: 'wrapper-1',
          fields: [
            {
              element_id: 'group-1',
              type: 'group',
              field_label: 'Emergency Contacts',
              min_limit: 1,
              max_limit: 4,
              add_action_text: 'Add Contact',
            },
          ],
        },
        {
          wrapper_id: 'wrapper-2',
          parent_group: 'group-1',
          fields: [
            { element_id: 'text-1', type: 'text', field_label: 'Contact Name', required: true },
            { element_id: 'phone-1', type: 'phone', field_label: 'Phone Number', required: true },
          ],
        },
      ],
    },
  });
  const fmRes = parseImportPayload(fmPayload, 610);
  assert.equal(fmRes.ok, true);
  assert.equal(fmRes.forms[0].fields.length, 1);
  const fmRep = fmRes.forms[0].fields[0];
  assert.equal(fmRep.type, 'repeater');
  assert.equal(fmRep.repeaterAddLabel, 'Add Contact');
  assert.equal(fmRep.repeaterMaxRows, 4);
  assert.equal(fmRep.repeaterFields?.length, 2);
  assert.equal(fmRep.repeaterFields?.[1].type, 'phone');
});

