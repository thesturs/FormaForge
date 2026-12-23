import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileJson,
  Upload,
} from 'lucide-react';
import type { FormSource, WordPressForm } from '../types/forms';
import {
  SAMPLE_FORMINATOR_JSON,
  SAMPLE_GRAVITY_FORMS_JSON,
  SAMPLE_WPFORMS_JSON,
  parseImportPayload,
} from '../utils/importers';
import { APP_VERSION } from '../utils/seedData';
import { triggerFileDownload } from '../utils/storage';

interface ImportExportViewProps {
  forms: WordPressForm[];
  nextNumericId: number;
  onImportForms: (imported: WordPressForm[]) => void;
  onEditForm: (formId: string) => void;
}

const SOURCE_DISPLAY: Record<FormSource | 'unknown', string> = {
  gravityforms: 'Gravity Forms',
  wpforms: 'WPForms',
  forminator: 'Forminator',
  native: 'FormaForge Native',
  unknown: 'Unknown',
};

export function ImportExportView({
  forms,
  nextNumericId,
  onImportForms,
  onEditForm,
}: ImportExportViewProps) {
  const [rawJson, setRawJson] = useState('');
  const [importedBanner, setImportedBanner] = useState<{
    count: number;
    source: string;
    firstFormId: string;
  } | null>(null);
  const [exportFormId, setExportFormId] = useState<string>('all');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const analysis = useMemo(
    () => (rawJson.trim() ? parseImportPayload(rawJson, nextNumericId) : null),
    [rawJson, nextNumericId]
  );

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawJson(reader.result);
        setImportedBanner(null);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCommitImport = () => {
    if (!analysis || !analysis.ok || analysis.forms.length === 0) return;
    onImportForms(analysis.forms);
    setImportedBanner({
      count: analysis.forms.length,
      source: SOURCE_DISPLAY[analysis.source],
      firstFormId: analysis.forms[0].id,
    });
  };

  const handleExportJson = () => {
    const selected =
      exportFormId === 'all'
        ? forms
        : forms.filter((f) => f.id === exportFormId);
    const payload = {
      generator: 'formaforge',
      formaforgeVersion: APP_VERSION,
      exportedAt: new Date().toISOString(),
      forms: selected,
    };
    const filename =
      exportFormId === 'all'
        ? `formaforge-all-forms-${APP_VERSION}.json`
        : `formaforge-form-${selected[0]?.numericId ?? 'export'}.json`;
    triggerFileDownload(
      JSON.stringify(payload, null, 2),
      filename,
      'application/json'
    );
  };

  return (
    <div className="space-y-6">
      {/* Main Import Workbench */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Seamless Plugin Migration Engine
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Auto-detects and converts forms, multi-column layouts, conditional logic, calculation formulas, Google reCAPTCHA fields &amp; settings, confirmations, and email notifications from Gravity Forms, WPForms, and Forminator.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setRawJson(SAMPLE_GRAVITY_FORMS_JSON);
                setImportedBanner(null);
              }}
              className="min-h-[38px] rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Load Gravity Forms Sample
            </button>
            <button
              type="button"
              onClick={() => {
                setRawJson(SAMPLE_WPFORMS_JSON);
                setImportedBanner(null);
              }}
              className="min-h-[38px] rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Load WPForms Sample
            </button>
            <button
              type="button"
              onClick={() => {
                setRawJson(SAMPLE_FORMINATOR_JSON);
                setImportedBanner(null);
              }}
              className="min-h-[38px] rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Load Forminator Sample
            </button>
          </div>
        </div>

        {importedBanner && (
          <div
            role="status"
            className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>
                Successfully imported {importedBanner.count} {importedBanner.source} form
                {importedBanner.count > 1 ? 's' : ''} with fields, conditional logic, and settings intact.
              </span>
            </div>
            <button
              type="button"
              onClick={() => onEditForm(importedBanner.firstFormId)}
              className="min-h-[36px] rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap"
            >
              Open in Form Builder
            </button>
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Upload / Paste JSON */}
          <div className="space-y-3 lg:col-span-6">
            <div className="flex items-center justify-between">
              <label htmlFor="import-json-textarea" className="text-sm font-semibold text-slate-800">
                Plugin Export JSON
              </label>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileUpload}
                  className="sr-only"
                  aria-label="Upload JSON export file"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Upload .json File</span>
                </button>
              </div>
            </div>

            <textarea
              id="import-json-textarea"
              rows={15}
              value={rawJson}
              onChange={(e) => {
                setRawJson(e.target.value);
                setImportedBanner(null);
              }}
              placeholder="Paste raw JSON exported from Gravity Forms, WPForms, Forminator, or FormaForge — or click a sample button above..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 p-3.5 font-mono text-xs text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          {/* Right: Live Auto-Detection & Field Mapping Audit */}
          <div className="space-y-4 lg:col-span-6">
            <h3 className="text-sm font-semibold text-slate-800">
              Migration Diagnostics &amp; Mapping Preview
            </h3>

            {!analysis ? (
              <div className="flex min-h-[320px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center">
                <FileJson className="h-8 w-8 text-slate-400" aria-hidden="true" />
                <p className="mt-3 text-sm font-medium text-slate-700">
                  Awaiting plugin JSON payload
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500">
                  Upload a Gravity Forms, WPForms, or Forminator export file, or click one of the authentic sample loaders above to preview automatic field and rule translation.
                </p>
              </div>
            ) : !analysis.ok ? (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">Unable to parse export</p>
                    <p className="mt-1 text-xs leading-relaxed">{analysis.error}</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Summary Stats Strip */}
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-500">
                      Detected Source:{' '}
                      <strong className="font-semibold text-slate-900">
                        {SOURCE_DISPLAY[analysis.source]}
                      </strong>
                    </span>
                    <span className="font-mono text-xs text-slate-700 tabular-nums">
                      {analysis.stats.formsCount} form{analysis.stats.formsCount === 1 ? '' : 's'} ·{' '}
                      {analysis.stats.fieldsCount} field{analysis.stats.fieldsCount === 1 ? '' : 's'} ·{' '}
                      {analysis.stats.conditionalRulesCount} logic rule{analysis.stats.conditionalRulesCount === 1 ? '' : 's'} ·{' '}
                      {analysis.stats.notificationsCount} notification{analysis.stats.notificationsCount === 1 ? '' : 's'}
                      {analysis.stats.recaptchaConvertedCount > 0 && (
                        <>
                          {' '}
                          · {analysis.stats.recaptchaConvertedCount} reCAPTCHA converted
                        </>
                      )}
                    </span>
                  </div>
                </div>

                {/* Mapping Audit Table */}
                <div className="max-h-64 overflow-x-auto overflow-y-auto rounded-lg border border-slate-200">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-3 py-2 font-medium">Field Label</th>
                        <th className="px-3 py-2 font-medium">Source Type</th>
                        <th className="px-3 py-2 font-medium">Mapped Type</th>
                        <th className="px-3 py-2 font-medium">Logic</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {analysis.fieldMappings.map((m, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 font-medium text-slate-800">
                            {m.label}
                            {m.notes && (
                              <span className="block text-[11px] font-normal text-slate-500">
                                {m.notes}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 font-mono text-slate-500">{m.originalType}</td>
                          <td className="px-3 py-2 font-mono text-blue-700">{m.mappedType}</td>
                          <td className="px-3 py-2 text-slate-600">
                            {m.hasConditionalLogic ? 'Preserved' : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {analysis.warnings.length > 0 && (
                  <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <p className="font-semibold">Migration Notes</p>
                    <ul className="mt-1 list-disc pl-4 space-y-0.5">
                      {analysis.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleCommitImport}
                    className="min-h-[42px] rounded-md bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 whitespace-nowrap"
                  >
                    Import Form into Studio
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Export Section */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Export FormaForge Forms (.json)
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Export portable JSON schemas for backup, staging-to-production deployment, or Git version control.
            </p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto sm:flex-nowrap">
            <div className="w-full sm:w-auto">
              <label htmlFor="export-form-select" className="sr-only">
                Select form to export
              </label>
              <select
                id="export-form-select"
                value={exportFormId}
                onChange={(e) => setExportFormId(e.target.value)}
                className="min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 sm:w-auto sm:max-w-[260px]"
              >
                <option value="all">All Forms ({forms.length})</option>
                {forms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.title} (ID {f.numericId})
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Export JSON</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
