import { memo, useDeferredValue, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  Inbox,
  Pencil,
  Plus,
  Search,
  Trash2,
  CopyPlus,
  ArrowLeftRight,
} from 'lucide-react';
import type {
  FormEntry,
  FormSource,
  GlobalAntiSpamConfig,
  GlobalRecaptchaConfig,
  WordPressForm,
} from '../types/forms';
import {
  resolveEffectiveAntiSpam,
  resolveEffectiveRecaptcha,
} from '../utils/logicEngine';

interface FormsListViewProps {
  forms: WordPressForm[];
  entries: FormEntry[];
  globalRecaptcha: GlobalRecaptchaConfig;
  globalAntiSpam: GlobalAntiSpamConfig;
  onEditForm: (formId: string) => void;
  onPreviewForm: (formId: string) => void;
  onViewEntries: (formId: string) => void;
  onCreateForm: (title: string, description: string) => void;
  onDuplicateForm: (formId: string) => void;
  onDeleteForm: (formId: string) => void;
  onToggleStatus: (formId: string) => void;
  onGoToImport: () => void;
}

const SOURCE_LABELS: Record<FormSource, string> = {
  native: 'Native',
  gravityforms: 'Gravity Forms',
  wpforms: 'WPForms',
  forminator: 'Forminator',
};

export const FormsListView = memo(function FormsListView({
  forms,
  entries,
  globalRecaptcha,
  globalAntiSpam,
  onEditForm,
  onPreviewForm,
  onViewEntries,
  onCreateForm,
  onDuplicateForm,
  onDeleteForm,
  onToggleStatus,
  onGoToImport,
}: FormsListViewProps) {
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | FormSource>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [createError, setCreateError] = useState('');

  const entryCountByForm = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of entries) {
      map.set(e.formId, (map.get(e.formId) ?? 0) + 1);
    }
    return map;
  }, [entries]);

  const deferredSearch = useDeferredValue(search);

  const filteredForms = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return forms.filter((f) => {
      if (sourceFilter !== 'all' && f.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q) ||
        String(f.numericId).includes(q)
      );
    });
  }, [forms, deferredSearch, sourceFilter]);

  const totalFields = useMemo(
    () => forms.reduce((sum, f) => sum + f.fields.length, 0),
    [forms]
  );

  const migratedCount = useMemo(
    () => forms.filter((f) => f.source !== 'native').length,
    [forms]
  );

  const handleCopyShortcode = (form: WordPressForm) => {
    const code = `[formaforge id="${form.numericId}"]`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopiedId(form.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      setCreateError('Enter a form title before creating.');
      return;
    }
    onCreateForm(newTitle.trim(), newDesc.trim());
    setNewTitle('');
    setNewDesc('');
    setCreateError('');
    setCreating(false);
  };

  return (
    <div className="space-y-6">
      {/* Compact Metric Summary Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total WordPress Forms</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {forms.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {forms.filter((f) => f.status === 'active').length} active · {forms.filter((f) => f.status === 'draft').length} draft
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Migrated Forms</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {migratedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Gravity Forms · WPForms · Forminator
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Logged Entries</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {entries.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {(() => {
              const unread = entries.filter((e) => e.status === 'unread').length;
              return `${unread} unread submission${unread === 1 ? '' : 's'}`;
            })()}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Configured Fields</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {totalFields}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Multi-page · Logic · Calculations
          </p>
        </div>
      </div>

      {/* Inline Create Form Drawer */}
      {creating && (
        <form
          onSubmit={handleCreateSubmit}
          className="rounded-lg border border-blue-200 bg-white p-5"
        >
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Create New WordPress Form
            </h2>
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setCreateError('');
              }}
              className="text-sm font-medium text-slate-500 hover:text-slate-900"
            >
              Cancel
            </button>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="new-form-title" className="block text-sm font-medium text-slate-700">
                Form Title
              </label>
              <input
                id="new-form-title"
                type="text"
                value={newTitle}
                onChange={(e) => {
                  setNewTitle(e.target.value);
                  if (createError) setCreateError('');
                }}
                placeholder="e.g. Client Onboarding Questionnaire"
                className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              {createError && (
                <p className="mt-1 text-xs font-medium text-red-600">{createError}</p>
              )}
            </div>
            <div>
              <label htmlFor="new-form-desc" className="block text-sm font-medium text-slate-700">
                Description (Optional)
              </label>
              <input
                id="new-form-desc"
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Short summary for wp-admin reference"
                className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-3">
            <button
              type="submit"
              className="min-h-[40px] rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 whitespace-nowrap"
            >
              Create &amp; Open Builder
            </button>
          </div>
        </form>
      )}

      {/* Toolbar: Search + Source Filter + Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <label htmlFor="forms-search" className="sr-only">
              Search forms
            </label>
            <input
              id="forms-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search forms or IDs..."
              className="min-h-[40px] w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div
            role="group"
            aria-label="Filter by source plugin"
            className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
          >
            {(
              [
                ['all', 'All'],
                ['native', 'Native'],
                ['gravityforms', 'Gravity Forms'],
                ['wpforms', 'WPForms'],
                ['forminator', 'Forminator'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSourceFilter(key)}
                className={`min-h-[38px] sm:min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  sourceFilter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onGoToImport}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
            <span>Import Plugin JSON</span>
          </button>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Form</span>
          </button>
        </div>
      </div>

      {/* Forms Data Table */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {filteredForms.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <h3 className="font-display text-base font-semibold text-slate-900">
              No forms match your current filter
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Create a new WordPress form from scratch or import existing Gravity Forms, WPForms, or Forminator JSON exports.
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSourceFilter('all');
                }}
                className="min-h-[40px] rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Reset Filters
              </button>
              <button
                type="button"
                onClick={onGoToImport}
                className="min-h-[40px] rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                Import Existing Forms
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-3">Form</th>
                  <th scope="col" className="px-4 py-3">Shortcode</th>
                  <th scope="col" className="px-4 py-3">Source</th>
                  <th scope="col" className="px-4 py-3 text-right">Fields</th>
                  <th scope="col" className="px-4 py-3 text-right">Entries</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredForms.map((form) => {
                  const entriesCount = entryCountByForm.get(form.id) ?? 0;
                  const logicCount = form.fields.filter(
                    (f) => f.conditionalLogic?.enabled
                  ).length;
                  const captchaPolicy = resolveEffectiveRecaptcha(form, globalRecaptcha);
                  const antiSpamPolicy = resolveEffectiveAntiSpam(form, globalAntiSpam);
                  const protectionTags: string[] = [];
                  if (antiSpamPolicy.challengeProvider === 'turnstile') {
                    protectionTags.push('Turnstile');
                  } else if (antiSpamPolicy.challengeProvider === 'hcaptcha') {
                    protectionTags.push('hCaptcha');
                  } else if (antiSpamPolicy.challengeProvider === 'math') {
                    protectionTags.push('Math Challenge');
                  }
                  if (captchaPolicy.enabled) {
                    protectionTags.push(
                      captchaPolicy.version === 'v3'
                        ? 'reCAPTCHA v3'
                        : captchaPolicy.version === 'v2_invisible'
                          ? 'reCAPTCHA v2 Invisible'
                          : 'reCAPTCHA v2'
                    );
                  }
                  if (protectionTags.length === 0 && (antiSpamPolicy.honeypotEnabled || antiSpamPolicy.timeTrapEnabled)) {
                    protectionTags.push('Anti-Spam Guards');
                  }
                  const protectionSummary = protectionTags.join(' + ');

                  return (
                    <tr key={form.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => onEditForm(form.id)}
                          className="text-left font-medium text-slate-900 hover:text-blue-600 focus-visible:outline-2 focus-visible:outline-blue-600"
                        >
                          {form.title}
                        </button>
                        <div className="mt-0.5 text-xs text-slate-500">
                          ID {form.numericId}
                          {logicCount > 0 && ` · ${logicCount} conditional rule${logicCount > 1 ? 's' : ''}`}
                          {form.fields.some((f) => f.type === 'page_break') && ' · Multi-page'}
                          {protectionSummary && ` · ${protectionSummary}`}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-700">
                          <code>[formaforge id=&quot;{form.numericId}&quot;]</code>
                          <button
                            type="button"
                            onClick={() => handleCopyShortcode(form)}
                            aria-label={`Copy shortcode for ${form.title}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                          >
                            {copiedId === form.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                        {SOURCE_LABELS[form.source]}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-700 tabular-nums">
                        {form.fields.length}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => onViewEntries(form.id)}
                          className="font-mono text-xs font-medium text-blue-600 hover:underline tabular-nums"
                        >
                          {entriesCount}
                        </button>
                      </td>
                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => onToggleStatus(form.id)}
                          aria-label={`Toggle status for ${form.title}, currently ${form.status}`}
                          className={`text-xs font-medium whitespace-nowrap hover:underline ${
                            form.status === 'active'
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {form.status === 'active' ? 'Active' : 'Draft'}
                        </button>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onEditForm(form.id)}
                            aria-label={`Edit ${form.title}`}
                            className="inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onPreviewForm(form.id)}
                            aria-label={`Preview ${form.title}`}
                            className="inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onViewEntries(form.id)}
                            aria-label={`View entries for ${form.title}`}
                            className="inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Inbox className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateForm(form.id)}
                            aria-label={`Duplicate ${form.title}`}
                            className="inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <CopyPlus className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteForm(form.id)}
                            aria-label={`Delete ${form.title}`}
                            className="inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
});
