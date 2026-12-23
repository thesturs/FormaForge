import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FORM_THEME_PRESET_LIST,
  FORM_THEME_PRESETS,
  isAlwaysElevatedField,
  resolveFormTheme,
  supportsFloatingLabel,
} from './formThemes';

test('exposes all 6 curated Form theme presets with complete tokens', () => {
  assert.equal(FORM_THEME_PRESET_LIST.length, 6);
  const ids = FORM_THEME_PRESET_LIST.map((p) => p.id);
  assert.deepEqual(ids, ['classic', 'card', 'minimal', 'dark', 'editorial', 'bold']);
  assert.equal(FORM_THEME_PRESETS.dark.isDark, true);
  assert.equal(FORM_THEME_PRESETS.editorial.fontDisplay.includes('Georgia'), true);
  assert.equal(FORM_THEME_PRESETS.minimal.inputStyle, 'underline');
  assert.equal(FORM_THEME_PRESETS.bold.inputStyle, 'filled');
});

test('resolveFormTheme applies preset defaults, preserves legacy labelPlacement, and clamps invalid overrides', () => {
  const defaultResolved = resolveFormTheme(undefined, 'top');
  assert.equal(defaultResolved.preset, 'classic');
  assert.equal(defaultResolved.labelStyle, 'top');
  assert.equal(defaultResolved.accentColor, '#2563eb');
  assert.equal(defaultResolved.hasCustomOverrides, false);

  const legacyLeft = resolveFormTheme(undefined, 'left');
  assert.equal(legacyLeft.labelStyle, 'left');

  const custom = resolveFormTheme({
    preset: 'card',
    labelStyle: 'floating_notch',
    accentColor: '#059669',
    surfaceColor: '#0f172a',
    borderRadius: 99,
    inputStyle: 'filled',
    buttonStyle: 'full',
  });
  assert.equal(custom.preset, 'card');
  assert.equal(custom.labelStyle, 'floating_notch');
  assert.equal(custom.accentColor, '#059669');
  assert.equal(custom.surfaceColor, '#0f172a');
  assert.equal(custom.notchBg, '#0f172a');
  assert.equal(custom.isDark, true);
  assert.equal(custom.textColor, '#f8fafc');
  assert.equal(custom.borderRadius, 24);
  assert.equal(custom.inputStyle, 'filled');
  assert.equal(custom.buttonStyle, 'full');
  assert.equal(custom.hasCustomOverrides, true);

  // Invalid hex color falls back safely to preset default
  const badHex = resolveFormTheme({
    preset: 'editorial',
    accentColor: 'javascript:alert(1)',
    borderRadius: -10,
  });
  assert.equal(badHex.accentColor, FORM_THEME_PRESETS.editorial.accentColor);
  assert.equal(badHex.borderRadius, 0);
});

test('identifies floating-label-eligible and always-elevated field types accurately', () => {
  assert.equal(supportsFloatingLabel('text'), true);
  assert.equal(supportsFloatingLabel('email'), true);
  assert.equal(supportsFloatingLabel('textarea'), true);
  assert.equal(supportsFloatingLabel('select'), true);
  assert.equal(supportsFloatingLabel('date'), true);

  assert.equal(supportsFloatingLabel('radio'), false);
  assert.equal(supportsFloatingLabel('checkbox'), false);
  assert.equal(supportsFloatingLabel('repeater'), false);
  assert.equal(supportsFloatingLabel('calculation'), false);
  assert.equal(supportsFloatingLabel('recaptcha'), false);

  assert.equal(isAlwaysElevatedField('date'), true);
  assert.equal(isAlwaysElevatedField('time'), true);
  assert.equal(isAlwaysElevatedField('select'), true);
  assert.equal(isAlwaysElevatedField('text'), false);
});
