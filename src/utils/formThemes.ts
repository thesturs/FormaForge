import type {
  FieldType,
  FormButtonStyle,
  FormInputStyle,
  FormLabelStyle,
  FormSettings,
  FormThemeConfig,
  FormThemePreset,
} from '../types/forms';

export interface FormThemePresetDefinition {
  id: FormThemePreset;
  name: string;
  description: string;
  isDark: boolean;
  fontDisplay: string;
  fontBody: string;
  surfaceColor: string;
  stageBackground: string;
  textColor: string;
  mutedColor: string;
  borderColor: string;
  containerBorderWidth: number;
  containerBorderColor: string;
  containerShadow: string;
  inputBg: string;
  inputFilledBg: string;
  inputBorder: string;
  accentColor: string;
  accentTextColor: string;
  borderRadius: number;
  containerPadding: number;
  inputStyle: FormInputStyle;
  buttonStyle: FormButtonStyle;
  defaultLabelStyle: FormLabelStyle;
}

export interface ResolvedFormTheme extends FormThemePresetDefinition {
  preset: FormThemePreset;
  labelStyle: FormLabelStyle;
  notchBg: string;
  hasCustomOverrides: boolean;
}

export const THEME_ACCENT_SWATCHES: Array<{ name: string; hex: string }> = [
  { name: 'Cobalt Blue', hex: '#2563eb' },
  { name: 'Slate Ink', hex: '#0f172a' },
  { name: 'Emerald', hex: '#059669' },
  { name: 'Indigo', hex: '#4f46e5' },
  { name: 'Sky Blue', hex: '#0284c7' },
  { name: 'Crimson', hex: '#dc2626' },
  { name: 'Amber', hex: '#d97706' },
  { name: 'Charcoal', hex: '#1c1917' },
];

export const THEME_SURFACE_SWATCHES: Array<{ name: string; hex: string }> = [
  { name: 'Pure White', hex: '#ffffff' },
  { name: 'Cool Slate', hex: '#f8fafc' },
  { name: 'Warm Alabaster', hex: '#fafaf9' },
  { name: 'Soft Gray', hex: '#f1f5f9' },
  { name: 'Mint Tint', hex: '#f0fdf4' },
  { name: 'Deep Slate', hex: '#0f172a' },
];

export const FORM_LABEL_STYLES: Array<{
  id: FormLabelStyle;
  name: string;
  description: string;
}> = [
  {
    id: 'top',
    name: 'Above Field',
    description: 'Classic stacked label above each input',
  },
  {
    id: 'left',
    name: 'Left of Field',
    description: 'Compact horizontal label beside inputs',
  },
  {
    id: 'floating_inside',
    name: 'Floating Inside',
    description: 'Label glides into the top inside of the field',
  },
  {
    id: 'floating_notch',
    name: 'Floating on Border',
    description: 'Label rises cleanly onto a notched top border',
  },
];

export const FORM_THEME_PRESETS: Record<FormThemePreset, FormThemePresetDefinition> = {
  classic: {
    id: 'classic',
    name: 'Classic',
    description: 'Clean white surface, crisp hairline border, balanced spacing.',
    isDark: false,
    fontDisplay: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
    fontBody: '"Public Sans", system-ui, -apple-system, sans-serif',
    surfaceColor: '#ffffff',
    stageBackground: '#f8fafc',
    textColor: '#0f172a',
    mutedColor: '#475569',
    borderColor: '#cbd5e1',
    containerBorderWidth: 1,
    containerBorderColor: '#e2e8f0',
    containerShadow: 'none',
    inputBg: '#ffffff',
    inputFilledBg: '#f1f5f9',
    inputBorder: '#cbd5e1',
    accentColor: '#2563eb',
    accentTextColor: '#ffffff',
    borderRadius: 8,
    containerPadding: 24,
    inputStyle: 'outlined',
    buttonStyle: 'solid',
    defaultLabelStyle: 'top',
  },
  card: {
    id: 'card',
    name: 'Card',
    description: 'Elevated white card on soft slate with generous padding.',
    isDark: false,
    fontDisplay: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
    fontBody: '"Public Sans", system-ui, -apple-system, sans-serif',
    surfaceColor: '#ffffff',
    stageBackground: '#eef2f6',
    textColor: '#0f172a',
    mutedColor: '#475569',
    borderColor: '#cbd5e1',
    containerBorderWidth: 1,
    containerBorderColor: '#dbe2ea',
    containerShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.08), 0 4px 10px -4px rgba(15, 23, 42, 0.04)',
    inputBg: '#ffffff',
    inputFilledBg: '#f1f5f9',
    inputBorder: '#cbd5e1',
    accentColor: '#2563eb',
    accentTextColor: '#ffffff',
    borderRadius: 12,
    containerPadding: 28,
    inputStyle: 'outlined',
    buttonStyle: 'solid',
    defaultLabelStyle: 'top',
  },
  minimal: {
    id: 'minimal',
    name: 'Minimal',
    description: 'Borderless canvas with airy underline inputs and calm ink.',
    isDark: false,
    fontDisplay: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
    fontBody: '"Public Sans", system-ui, -apple-system, sans-serif',
    surfaceColor: '#ffffff',
    stageBackground: '#ffffff',
    textColor: '#0f172a',
    mutedColor: '#64748b',
    borderColor: '#cbd5e1',
    containerBorderWidth: 0,
    containerBorderColor: 'transparent',
    containerShadow: 'none',
    inputBg: 'transparent',
    inputFilledBg: '#f8fafc',
    inputBorder: '#94a3b8',
    accentColor: '#0f172a',
    accentTextColor: '#ffffff',
    borderRadius: 2,
    containerPadding: 16,
    inputStyle: 'underline',
    buttonStyle: 'solid',
    defaultLabelStyle: 'top',
  },
  dark: {
    id: 'dark',
    name: 'Dark',
    description: 'Deep slate surface with high-contrast sky accents and dark fields.',
    isDark: true,
    fontDisplay: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
    fontBody: '"Public Sans", system-ui, -apple-system, sans-serif',
    surfaceColor: '#0f172a',
    stageBackground: '#020617',
    textColor: '#f8fafc',
    mutedColor: '#94a3b8',
    borderColor: '#334155',
    containerBorderWidth: 1,
    containerBorderColor: '#1e293b',
    containerShadow: '0 12px 30px -8px rgba(2, 6, 23, 0.5)',
    inputBg: '#1e293b',
    inputFilledBg: '#1e293b',
    inputBorder: '#475569',
    accentColor: '#0284c7',
    accentTextColor: '#ffffff',
    borderRadius: 8,
    containerPadding: 28,
    inputStyle: 'filled',
    buttonStyle: 'solid',
    defaultLabelStyle: 'top',
  },
  editorial: {
    id: 'editorial',
    name: 'Editorial',
    description: 'Warm alabaster paper, serif display headings, refined hairline rules.',
    isDark: false,
    fontDisplay: 'Georgia, "Times New Roman", serif',
    fontBody: '"Public Sans", system-ui, -apple-system, sans-serif',
    surfaceColor: '#fafaf9',
    stageBackground: '#f5f5f4',
    textColor: '#1c1917',
    mutedColor: '#57534e',
    borderColor: '#d6d3d1',
    containerBorderWidth: 1,
    containerBorderColor: '#d6d3d1',
    containerShadow: 'none',
    inputBg: '#ffffff',
    inputFilledBg: '#f5f5f4',
    inputBorder: '#a8a29e',
    accentColor: '#1c1917',
    accentTextColor: '#fafaf9',
    borderRadius: 4,
    containerPadding: 28,
    inputStyle: 'outlined',
    buttonStyle: 'solid',
    defaultLabelStyle: 'top',
  },
  bold: {
    id: 'bold',
    name: 'Bold',
    description: 'Architectural 2px ink framing, filled inputs, confident indigo accent.',
    isDark: false,
    fontDisplay: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
    fontBody: '"Public Sans", system-ui, -apple-system, sans-serif',
    surfaceColor: '#ffffff',
    stageBackground: '#f1f5f9',
    textColor: '#0f172a',
    mutedColor: '#334155',
    borderColor: '#0f172a',
    containerBorderWidth: 2,
    containerBorderColor: '#0f172a',
    containerShadow: 'none',
    inputBg: '#ffffff',
    inputFilledBg: '#f1f5f9',
    inputBorder: '#64748b',
    accentColor: '#4f46e5',
    accentTextColor: '#ffffff',
    borderRadius: 10,
    containerPadding: 28,
    inputStyle: 'filled',
    buttonStyle: 'solid',
    defaultLabelStyle: 'top',
  },
};

export const FORM_THEME_PRESET_LIST: FormThemePresetDefinition[] = [
  FORM_THEME_PRESETS.classic,
  FORM_THEME_PRESETS.card,
  FORM_THEME_PRESETS.minimal,
  FORM_THEME_PRESETS.dark,
  FORM_THEME_PRESETS.editorial,
  FORM_THEME_PRESETS.bold,
];

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function sanitizeHexColor(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

export function isDarkHexColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (full.length !== 6) return false;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  // Relative perceptual luminance (0..255)
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  return luma < 128;
}

export function normalizeThemePreset(value: string | undefined): FormThemePreset {
  if (value && value in FORM_THEME_PRESETS) {
    return value as FormThemePreset;
  }
  return 'classic';
}

export function clampBorderRadius(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(24, Math.round(value)));
}

export function resolveFormTheme(
  theme?: FormThemeConfig,
  legacyLabelPlacement?: FormSettings['labelPlacement']
): ResolvedFormTheme {
  const presetId = normalizeThemePreset(theme?.preset);
  const base = FORM_THEME_PRESETS[presetId];

  const accentColor = sanitizeHexColor(theme?.accentColor, base.accentColor);
  const surfaceColor = sanitizeHexColor(theme?.surfaceColor, base.surfaceColor);
  const borderRadius = clampBorderRadius(theme?.borderRadius, base.borderRadius);
  const inputStyle: FormInputStyle =
    theme?.inputStyle === 'outlined' ||
    theme?.inputStyle === 'filled' ||
    theme?.inputStyle === 'underline'
      ? theme.inputStyle
      : base.inputStyle;
  const buttonStyle: FormButtonStyle =
    theme?.buttonStyle === 'solid' ||
    theme?.buttonStyle === 'outline' ||
    theme?.buttonStyle === 'full'
      ? theme.buttonStyle
      : base.buttonStyle;

  const validLabelStyles: FormLabelStyle[] = [
    'top',
    'left',
    'floating_inside',
    'floating_notch',
  ];
  const labelStyle: FormLabelStyle =
    theme?.labelStyle && validLabelStyles.includes(theme.labelStyle)
      ? theme.labelStyle
      : legacyLabelPlacement === 'left'
        ? 'left'
        : base.defaultLabelStyle;

  // Adapt ink/surface tokens automatically if user explicitly switches surface to a dark/light swatch
  const surfaceIsDark = isDarkHexColor(surfaceColor);
  const textColor = surfaceIsDark ? '#f8fafc' : base.isDark ? '#0f172a' : base.textColor;
  const mutedColor = surfaceIsDark ? '#94a3b8' : base.isDark ? '#475569' : base.mutedColor;
  const inputBg = surfaceIsDark ? '#1e293b' : base.isDark ? '#ffffff' : base.inputBg;
  const inputFilledBg = surfaceIsDark ? '#1e293b' : base.isDark ? '#f1f5f9' : base.inputFilledBg;
  const inputBorder = surfaceIsDark ? '#475569' : base.isDark ? '#cbd5e1' : base.inputBorder;
  const borderColor = surfaceIsDark ? '#334155' : base.isDark ? '#cbd5e1' : base.borderColor;
  const accentTextColor = isDarkHexColor(accentColor) ? '#ffffff' : '#0f172a';
  const notchBg = surfaceColor === 'transparent' ? '#ffffff' : surfaceColor;

  const hasCustomOverrides =
    accentColor !== base.accentColor ||
    surfaceColor !== base.surfaceColor ||
    borderRadius !== base.borderRadius ||
    inputStyle !== base.inputStyle ||
    buttonStyle !== base.buttonStyle ||
    labelStyle !== base.defaultLabelStyle;

  return {
    ...base,
    preset: presetId,
    isDark: surfaceIsDark,
    accentColor,
    accentTextColor,
    surfaceColor,
    textColor,
    mutedColor,
    inputBg,
    inputFilledBg,
    inputBorder,
    borderColor,
    borderRadius,
    inputStyle,
    buttonStyle,
    labelStyle,
    notchBg,
    hasCustomOverrides,
  };
}

/**
 * Field types that support Material-style floating labels (inside or border-notch).
 * Multi-choice groups, Repeaters, Calculations, and reCAPTCHA always retain an accessible legend above.
 */
const FLOATING_ELIGIBLE_TYPES = new Set<FieldType>([
  'text',
  'textarea',
  'email',
  'phone',
  'number',
  'website',
  'date',
  'time',
  'select',
  'name',
  'address',
  'quantity',
]);

/**
 * Field types whose native browser UI (e.g. date mask, select text) requires the
 * floating label to remain permanently elevated so it never overlaps native chrome.
 */
const ALWAYS_ELEVATED_TYPES = new Set<FieldType>(['date', 'time', 'select']);

export function supportsFloatingLabel(fieldType: FieldType): boolean {
  return FLOATING_ELIGIBLE_TYPES.has(fieldType);
}

export function isAlwaysElevatedField(fieldType: FieldType): boolean {
  return ALWAYS_ELEVATED_TYPES.has(fieldType);
}
