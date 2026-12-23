export type FieldType =
  | 'text'
  | 'textarea'
  | 'email'
  | 'phone'
  | 'number'
  | 'website'
  | 'date'
  | 'time'
  | 'select'
  | 'multiselect'
  | 'radio'
  | 'checkbox'
  | 'name'
  | 'address'
  | 'file'
  | 'consent'
  | 'hidden'
  | 'product'
  | 'quantity'
  | 'calculation'
  | 'rating'
  | 'repeater'
  | 'recaptcha'
  | 'section'
  | 'page_break'
  | 'html';

export type RepeaterSubFieldType =
  | 'text'
  | 'email'
  | 'phone'
  | 'number'
  | 'date'
  | 'select';

export interface RepeaterSubField {
  id: string;
  label: string;
  type: RepeaterSubFieldType;
  placeholder?: string;
  required?: boolean;
  choices?: string[];
}

export type RepeaterRow = Record<string, string>;

export type RecaptchaVersion = 'v2_checkbox' | 'v2_invisible' | 'v3';
export type RecaptchaTheme = 'light' | 'dark';
export type RecaptchaSize = 'normal' | 'compact';
export type RecaptchaBadgePosition = 'bottomright' | 'bottomleft' | 'inline';
export type RecaptchaCredentialMode = 'wp_admin' | 'wp_config';

export interface GlobalRecaptchaConfig {
  enabled: boolean;
  version: RecaptchaVersion;
  scoreThreshold: number;
  theme: RecaptchaTheme;
  size: RecaptchaSize;
  badgePosition: RecaptchaBadgePosition;
  credentialMode: RecaptchaCredentialMode;
}

export interface FormRecaptchaSettings {
  mode: 'inherit' | 'custom' | 'disabled';
  version?: RecaptchaVersion;
  scoreThreshold?: number;
  theme?: RecaptchaTheme;
  size?: RecaptchaSize;
  actionName?: string;
}

export interface EffectiveRecaptchaPolicy {
  enabled: boolean;
  source: 'global' | 'custom' | 'disabled';
  version: RecaptchaVersion;
  scoreThreshold: number;
  theme: RecaptchaTheme;
  size: RecaptchaSize;
  badgePosition: RecaptchaBadgePosition;
  actionName: string;
}

export type AntiSpamChallengeProvider = 'none' | 'turnstile' | 'hcaptcha' | 'math';
export type TurnstileMode = 'managed' | 'non-interactive' | 'invisible';

export interface GlobalAntiSpamConfig {
  challengeProvider: AntiSpamChallengeProvider;
  turnstileMode: TurnstileMode;
  turnstileTheme: 'auto' | 'light' | 'dark';
  hcaptchaTheme: 'light' | 'dark';
  hcaptchaSize: 'normal' | 'compact';
  credentialMode: RecaptchaCredentialMode;
  timeTrapEnabled: boolean;
  minSubmitSeconds: number;
  rateLimitEnabled: boolean;
  rateLimitMax: number;
  rateLimitWindowMinutes: number;
  keywordBlocklistEnabled: boolean;
  blockedKeywords: string;
  blockDisposableEmails: boolean;
  maxLinksAllowed: number;
  akismetEnabled: boolean;
}

export interface FormAntiSpamSettings {
  challengeMode: 'inherit' | AntiSpamChallengeProvider;
  timeTrapEnabled?: boolean;
  minSubmitSeconds?: number;
  rateLimitEnabled?: boolean;
  keywordBlocklistEnabled?: boolean;
  blockDisposableEmails?: boolean;
  akismetEnabled?: boolean;
}

export interface EffectiveAntiSpamPolicy {
  honeypotEnabled: boolean;
  challengeProvider: AntiSpamChallengeProvider;
  challengeSource: 'global' | 'custom' | 'none';
  turnstileMode: TurnstileMode;
  turnstileTheme: 'auto' | 'light' | 'dark';
  hcaptchaTheme: 'light' | 'dark';
  hcaptchaSize: 'normal' | 'compact';
  timeTrapEnabled: boolean;
  minSubmitSeconds: number;
  rateLimitEnabled: boolean;
  rateLimitMax: number;
  rateLimitWindowMinutes: number;
  keywordBlocklistEnabled: boolean;
  blockedKeywords: string[];
  blockDisposableEmails: boolean;
  maxLinksAllowed: number;
  akismetEnabled: boolean;
}

export type MailProvider = 'wp_mail' | 'mailgun' | 'smtp';
export type MailgunRegion = 'us' | 'eu';
export type SmtpEncryption = 'tls' | 'ssl' | 'none';
export type MailCredentialMode = 'wp_admin' | 'wp_config';
export type MailDeliveryStatus = 'delivered' | 'fallback_delivered' | 'failed';
export type MailSimOutcome = 'delivered' | 'fallback' | 'auth_error' | 'timeout';

export interface GlobalMailerConfig {
  provider: MailProvider;
  fromName: string;
  fromEmail: string;
  forceFrom: boolean;
  fallbackToWpMail: boolean;
  logEmails: boolean;
  credentialMode: MailCredentialMode;
  mailgun: {
    region: MailgunRegion;
    domain: string;
    trackClicks: boolean;
    trackOpens: boolean;
  };
  smtp: {
    host: string;
    port: number;
    encryption: SmtpEncryption;
    auth: boolean;
    username: string;
    autoTls: boolean;
  };
}

export interface EntryMailLog {
  id: string;
  notificationName: string;
  to: string;
  from: string;
  replyTo?: string;
  subject: string;
  body: string;
  provider: MailProvider;
  attemptedProvider: MailProvider;
  transportDetail: string;
  status: MailDeliveryStatus;
  usedFallback: boolean;
  messageId?: string;
  errorMessage?: string;
  latencyMs: number;
  sentAt: string;
}

export type FieldWidth = 'full' | 'half' | 'third';

export type ConditionOperator =
  | 'is'
  | 'is_not'
  | 'contains'
  | 'starts_with'
  | 'greater_than'
  | 'less_than'
  | 'is_empty'
  | 'is_not_empty';

export interface FieldChoice {
  label: string;
  value: string;
  price?: number;
}

export interface ConditionalRule {
  fieldId: string;
  operator: ConditionOperator;
  value: string;
}

export interface ConditionalLogic {
  enabled: boolean;
  action: 'show' | 'hide';
  logicType: 'all' | 'any';
  rules: ConditionalRule[];
}

export interface FormField {
  id: string;
  type: FieldType;
  label: string;
  adminLabel?: string;
  description?: string;
  placeholder?: string;
  defaultValue?: string;
  required: boolean;
  width: FieldWidth;
  cssClass?: string;
  choices?: FieldChoice[];
  min?: number;
  max?: number;
  step?: number;
  allowedExtensions?: string;
  maxFileSizeMb?: number;
  unitPrice?: number;
  calculationFormula?: string;
  currencyPrefix?: string;
  htmlContent?: string;
  consentText?: string;
  nextButtonText?: string;
  prevButtonText?: string;
  recaptchaTheme?: RecaptchaTheme;
  recaptchaSize?: RecaptchaSize;
  repeaterFields?: RepeaterSubField[];
  repeaterMinRows?: number;
  repeaterMaxRows?: number;
  repeaterAddLabel?: string;
  conditionalLogic?: ConditionalLogic;
}

export interface FormConfirmation {
  id: string;
  name: string;
  type: 'message' | 'redirect' | 'page';
  message: string;
  redirectUrl?: string;
  pageSlug?: string;
  isDefault: boolean;
}

export interface FormNotification {
  id: string;
  name: string;
  active: boolean;
  to: string;
  fromName: string;
  fromEmail: string;
  replyTo?: string;
  subject: string;
  message: string;
}

export interface FormWebhook {
  id: string;
  name: string;
  active: boolean;
  url: string;
  method: 'POST' | 'PUT';
  format: 'json' | 'form';
  secretHeader?: string;
}

export type FormThemePreset =
  | 'classic'
  | 'card'
  | 'minimal'
  | 'dark'
  | 'editorial'
  | 'bold';

export type FormInputStyle = 'outlined' | 'filled' | 'underline';
export type FormButtonStyle = 'solid' | 'outline' | 'full';
export type FormLabelStyle =
  | 'top'
  | 'left'
  | 'floating_inside'
  | 'floating_notch';

export interface FormThemeConfig {
  preset: FormThemePreset;
  labelStyle?: FormLabelStyle;
  accentColor?: string;
  surfaceColor?: string;
  borderRadius?: number;
  inputStyle?: FormInputStyle;
  buttonStyle?: FormButtonStyle;
}

export interface FormSettings {
  submitButtonText: string;
  honeypotEnabled: boolean;
  ajaxEnabled: boolean;
  saveAndContinue: boolean;
  requireLogin: boolean;
  limitEntries: boolean;
  maxEntries: number;
  progressIndicator: 'steps' | 'bar' | 'none';
  labelPlacement: 'top' | 'left';
  customCssClass?: string;
  recaptcha?: FormRecaptchaSettings;
  antiSpam?: FormAntiSpamSettings;
  theme?: FormThemeConfig;
}

export type FormSource = 'native' | 'gravityforms' | 'wpforms' | 'forminator';

export interface WordPressForm {
  id: string;
  numericId: number;
  title: string;
  description: string;
  status: 'active' | 'draft';
  source: FormSource;
  sourceMeta?: {
    originalId?: string;
    importedAt?: string;
    originalPluginVersion?: string;
  };
  createdAt: string;
  updatedAt: string;
  fields: FormField[];
  settings: FormSettings;
  confirmations: FormConfirmation[];
  notifications: FormNotification[];
  webhooks: FormWebhook[];
}

export type EntryValue =
  | string
  | string[]
  | number
  | boolean
  | RepeaterRow[];
export type FormValuesMap = Record<string, EntryValue>;

export type EntryStatus = 'unread' | 'read' | 'spam' | 'trash';

export interface EntryCaptchaResult {
  version: RecaptchaVersion;
  verified: boolean;
  score?: number;
  threshold?: number;
}

export interface FormEntry {
  id: string;
  entryNumber: number;
  formId: string;
  formTitle: string;
  submittedAt: string;
  status: EntryStatus;
  starred: boolean;
  sourceUrl: string;
  userAgent: string;
  calculatedTotal?: number;
  captchaResult?: EntryCaptchaResult;
  mailLogs?: EntryMailLog[];
  values: FormValuesMap;
}

export interface ImportDiagnosticItem {
  originalType: string;
  mappedType: FieldType;
  label: string;
  hasConditionalLogic: boolean;
  notes?: string;
}

export interface ImportResult {
  ok: boolean;
  source: FormSource | 'unknown';
  forms: WordPressForm[];
  fieldMappings: ImportDiagnosticItem[];
  stats: {
    formsCount: number;
    fieldsCount: number;
    conditionalRulesCount: number;
    notificationsCount: number;
    confirmationsCount: number;
    recaptchaConvertedCount: number;
  };
  warnings: string[];
  error?: string;
}

export type PluginUpdateSource = 'google_drive' | 'github';

export interface PluginUpdaterConfig {
  enabled: boolean;
  source: PluginUpdateSource;
  fallbackToSecondary: boolean;
  driveFolderId: string;
  driveFolderName: string;
  manifestFileId: string;
  manifestUrl: string;
  manualManifestOverride?: boolean;
  latestZipFileId: string;
  githubRepo: string;
  githubAssetName: string;
  githubIncludePrereleases: boolean;
  githubLastReleaseUrl?: string;
  githubLastReleaseTag?: string;
  keepVersionedArchives: boolean;
  verifySha256: boolean;
  releaseNotes: string;
  lastPublishedVersion?: string;
  lastPublishedAt?: string;
  lastPublishedSha256?: string;
  lastPublishedBytes?: number;
}

export interface PluginBundleConfig {
  pluginName: string;
  pluginSlug: string;
  pluginVersion: string;
  testedUpTo: string;
  requiresPhp: string;
  authorName: string;
  includeWorkspaceForms: boolean;
  enableGutenbergBlock: boolean;
  enableRestApi: boolean;
  enableImporters: boolean;
  enableHoneypot: boolean;
  recaptcha: GlobalRecaptchaConfig;
  antiSpam: GlobalAntiSpamConfig;
  mailer: GlobalMailerConfig;
  updater: PluginUpdaterConfig;
}

export interface GeneratedPluginFile {
  path: string;
  language: 'php' | 'json' | 'js' | 'css' | 'txt';
  description: string;
  content: string;
}

export type ActiveWorkspaceView =
  | 'forms'
  | 'builder'
  | 'preview'
  | 'import'
  | 'entries'
  | 'plugin'
  | 'drive';
