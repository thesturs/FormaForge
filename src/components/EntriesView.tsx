import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  Mail,
  MailCheck,
  MailOpen,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import type { EntryStatus, FormEntry, WordPressForm } from '../types/forms';
import { isRepeaterRows, normalizeStringValue } from '../utils/logicEngine';
import { buildEntriesCsv, triggerFileDownload } from '../utils/storage';

interface EntriesViewProps {
  forms: WordPressForm[];
  entries: FormEntry[];
  initialFormId?: string;
  onUpdateEntry: (entryId: string, patch: Partial<FormEntry>) => void;
  onDeleteEntry: (entryId: string) => void;
  onOpenPreview: (formId: string) => void;
}

export function EntriesView({
  forms,
  entries,
  initialFormId,
  onUpdateEntry,
  onDeleteEntry,
  onOpenPreview,
}: EntriesViewProps) {
  const [formFilter, setFormFilter] = useState<string>(initialFormId || 'all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unread' | 'starred' | 'spam'>('all');
  const [search, setSearch] = useState('');
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(
    entries[0]?.id ?? null
  );
  const [expandedMailLogId, setExpandedMailLogId] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState<25 | 50 | 100>(25);
  const [currentPage, setCurrentPage] = useState(1);

  const deferredSearch = useDeferredValue(search);

  useEffect(() => {
    setFormFilter(initialFormId || 'all');
  }, [initialFormId]);

  useEffect(() => {
    setCurrentPage(1);
  }, [formFilter, statusFilter, deferredSearch, pageSize]);

  const formsById = useMemo(() => new Map(forms.map((f) => [f.id, f])), [forms]);

  // Pre-compute lowercased search corpus and summary text once per entries update
  const indexedEntries = useMemo(() => {
    return entries.map((e) => {
      const entryForm = formsById.get(e.formId);
      const flatParts: string[] = [];
      let firstNonEmpty = '';
      for (const val of Object.values(e.values)) {
        const s = normalizeStringValue(val);
        if (s) {
          if (!firstNonEmpty) firstNonEmpty = s;
          flatParts.push(s.toLowerCase());
        }
      }
      const preferredField = entryForm?.fields.find(
        (f) =>
          (f.type === 'name' || f.type === 'email') &&
          normalizeStringValue(e.values[f.id]).length > 0
      );
      const summary =
        (preferredField ? normalizeStringValue(e.values[preferredField.id]) : '') ||
        firstNonEmpty ||
        'No field values';
      return {
        entry: e,
        summary,
        searchBlob: `${e.formTitle.toLowerCase()} ${e.entryNumber} ${flatParts.join(' ')}`,
      };
    });
  }, [entries, formsById]);

  const filteredIndexed = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return indexedEntries.filter(({ entry: e, searchBlob }) => {
      if (formFilter !== 'all' && e.formId !== formFilter) return false;
      if (statusFilter === 'unread' && e.status !== 'unread') return false;
      if (statusFilter === 'starred' && !e.starred) return false;
      if (statusFilter === 'spam' && e.status !== 'spam') return false;
      if (!q) return true;
      return searchBlob.includes(q);
    });
  }, [indexedEntries, formFilter, statusFilter, deferredSearch]);

  const filteredEntries = useMemo(
    () => filteredIndexed.map((item) => item.entry),
    [filteredIndexed]
  );

  const totalPages = Math.max(1, Math.ceil(filteredIndexed.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = (safePage - 1) * pageSize;
  const pagedItems = useMemo(
    () => filteredIndexed.slice(pageStart, pageStart + pageSize),
    [filteredIndexed, pageStart, pageSize]
  );

  const selectedEntry =
    filteredEntries.find((e) => e.id === selectedEntryId) ??
    pagedItems[0]?.entry ??
    filteredEntries[0] ??
    null;

  const selectedForm = selectedEntry ? formsById.get(selectedEntry.formId) : undefined;

  const handleExportCsv = () => {
    const activeForm = formFilter !== 'all' ? formsById.get(formFilter) : undefined;
    const csv = buildEntriesCsv(filteredEntries, activeForm);
    triggerFileDownload(csv, `formaforge-entries-${Date.now()}.csv`, 'text/csv;charset=utf-8');
  };

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full max-w-full sm:w-auto sm:min-w-[220px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <label htmlFor="entries-search" className="sr-only">
              Search entries
            </label>
            <input
              id="entries-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search entries, emails, IDs..."
              className="min-h-[40px] w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm"
            />
          </div>

          <div className="w-full max-w-full sm:w-auto">
            <label htmlFor="entries-form-filter" className="sr-only">
              Filter by form
            </label>
            <select
              id="entries-form-filter"
              value={formFilter}
              onChange={(e) => setFormFilter(e.target.value)}
              className="min-h-[40px] w-full max-w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 sm:w-auto"
            >
              <option value="all">All Forms</option>
              {forms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.title}
                </option>
              ))}
            </select>
          </div>

          <div
            role="group"
            aria-label="Filter entries by status"
            className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
          >
            {(
              [
                ['all', 'All'],
                ['unread', 'Unread'],
                ['starred', 'Starred'],
                ['spam', 'Spam'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap ${
                  statusFilter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filteredEntries.length === 0}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Export CSV ({filteredEntries.length})</span>
        </button>
      </div>

      {/* Master-Detail Entries Grid */}
      {filteredEntries.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white px-6 py-14 text-center">
          <h3 className="font-display text-base font-semibold text-slate-900">
            No entries found
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Submit a test entry in the Live Simulator or clear your active filters to view stored submissions.
          </p>
          {forms[0] && (
            <button
              type="button"
              onClick={() => onOpenPreview(forms[0].id)}
              className="mt-5 min-h-[40px] rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              Submit Test Entry in Simulator
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Entries Table */}
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white lg:col-span-7">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="w-10 px-3 py-3">
                      <span className="sr-only">Star</span>
                    </th>
                    <th className="px-3 py-3">Entry</th>
                    <th className="px-3 py-3">Summary</th>
                    <th className="px-3 py-3 text-right">Total</th>
                    <th className="px-3 py-3">State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {pagedItems.map(({ entry, summary: firstText }) => {
                    const isSelected = selectedEntry?.id === entry.id;

                    return (
                      <tr
                        key={entry.id}
                        className={`transition-colors ${
                          isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateEntry(entry.id, { starred: !entry.starred })
                            }
                            aria-label={
                              entry.starred
                                ? `Unstar entry #${entry.entryNumber}`
                                : `Star entry #${entry.entryNumber}`
                            }
                            className="flex h-8 w-8 items-center justify-center rounded hover:bg-slate-100"
                          >
                            <Star
                              className={`h-4 w-4 ${
                                entry.starred
                                  ? 'fill-amber-400 text-amber-500'
                                  : 'text-slate-300'
                              }`}
                            />
                          </button>
                        </td>
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedEntryId(entry.id);
                              if (entry.status === 'unread') {
                                onUpdateEntry(entry.id, { status: 'read' });
                              }
                            }}
                            className="text-left focus-visible:outline-2 focus-visible:outline-blue-600"
                          >
                            <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                              #{entry.entryNumber}
                            </div>
                            <div className="text-xs text-slate-500 whitespace-nowrap">
                              {new Date(entry.submittedAt).toLocaleDateString()}
                            </div>
                          </button>
                        </td>
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedEntryId(entry.id);
                              if (entry.status === 'unread') {
                                onUpdateEntry(entry.id, { status: 'read' });
                              }
                            }}
                            className="block max-w-[240px] truncate text-left"
                          >
                            <span
                              className={`block truncate text-sm ${
                                entry.status === 'unread'
                                  ? 'font-semibold text-slate-900'
                                  : 'font-medium text-slate-700'
                              }`}
                            >
                              {firstText}
                            </span>
                            <span className="block truncate text-xs text-slate-500">
                              {entry.formTitle}
                            </span>
                          </button>
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                          {typeof entry.calculatedTotal === 'number'
                            ? `$${entry.calculatedTotal.toLocaleString('en-US', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}`
                            : '—'}
                        </td>
                        <td className="px-3 py-3 text-xs capitalize whitespace-nowrap">
                          <span
                            className={
                              entry.status === 'unread'
                                ? 'font-semibold text-blue-700'
                                : entry.status === 'spam'
                                  ? 'font-medium text-red-700'
                                  : 'text-slate-500'
                            }
                          >
                            {entry.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
              <div className="tabular-nums">
                Showing {pageStart + 1}&ndash;{Math.min(pageStart + pageSize, filteredIndexed.length)} of{' '}
                {filteredIndexed.length} {filteredIndexed.length === 1 ? 'entry' : 'entries'}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5">
                  <span className="text-slate-500">Rows:</span>
                  <select
                    aria-label="Entries per page"
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value) as 25 | 50 | 100)}
                    className="min-h-[32px] rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
                  >
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                </label>
                {totalPages > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="min-h-[32px] rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap"
                    >
                      Previous
                    </button>
                    <span className="px-1.5 font-mono tabular-nums text-slate-600">
                      {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="min-h-[32px] rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap"
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Entry Detail Inspector */}
          {selectedEntry && (
            <aside className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 tabular-nums">
                    Entry #{selectedEntry.entryNumber}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {selectedEntry.formTitle} ·{' '}
                    {new Date(selectedEntry.submittedAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateEntry(selectedEntry.id, {
                        status:
                          selectedEntry.status === 'unread'
                            ? ('read' as EntryStatus)
                            : ('unread' as EntryStatus),
                      })
                    }
                    aria-label={
                      selectedEntry.status === 'unread'
                        ? 'Mark entry as read'
                        : 'Mark entry as unread'
                    }
                    className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  >
                    {selectedEntry.status === 'unread' ? (
                      <MailCheck className="h-4 w-4" />
                    ) : (
                      <MailOpen className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteEntry(selectedEntry.id)}
                    aria-label={`Delete entry #${selectedEntry.entryNumber}`}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <dl className="mt-4 divide-y divide-slate-100 text-sm">
                {Object.entries(selectedEntry.values).map(([fieldId, value]) => {
                  const field = selectedForm?.fields.find((f) => f.id === fieldId);
                  if (isRepeaterRows(value)) {
                    const cols =
                      field?.repeaterFields && field.repeaterFields.length > 0
                        ? field.repeaterFields.map((sf) => ({ id: sf.id, label: sf.label }))
                        : Array.from(
                            new Set(value.flatMap((r) => Object.keys(r)))
                          ).map((k) => ({ id: k, label: k }));
                    return (
                      <div key={fieldId} className="py-2.5">
                        <dt className="text-xs font-medium text-slate-500 tabular-nums">
                          {field?.label || fieldId} ({value.length} row
                          {value.length === 1 ? '' : 's'})
                        </dt>
                        <dd className="mt-1.5 overflow-x-auto rounded-md border border-slate-200">
                          <table className="w-full border-collapse text-left text-xs">
                            <thead className="bg-slate-50 text-slate-500">
                              <tr className="border-b border-slate-200">
                                <th className="px-2.5 py-1.5 font-medium">#</th>
                                {cols.map((col) => (
                                  <th key={col.id} className="px-2.5 py-1.5 font-medium">
                                    {col.label}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {value.map((row, rIdx) => (
                                <tr key={rIdx}>
                                  <td className="px-2.5 py-1.5 font-mono text-slate-400 tabular-nums">
                                    {rIdx + 1}
                                  </td>
                                  {cols.map((col) => (
                                    <td
                                      key={col.id}
                                      className="px-2.5 py-1.5 text-slate-800 break-words"
                                    >
                                      {row[col.id] || '—'}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </dd>
                      </div>
                    );
                  }
                  return (
                    <div key={fieldId} className="py-2.5">
                      <dt className="text-xs font-medium text-slate-500">
                        {field?.label || fieldId}
                      </dt>
                      <dd className="mt-0.5 text-sm text-slate-900 break-words">
                        {normalizeStringValue(value, field) || '—'}
                      </dd>
                    </div>
                  );
                })}
                {typeof selectedEntry.calculatedTotal === 'number' && (
                  <div className="py-2.5">
                    <dt className="text-xs font-medium text-slate-500">
                      Calculated Total
                    </dt>
                    <dd className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
                      $
                      {selectedEntry.calculatedTotal.toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </dd>
                  </div>
                )}
                {selectedEntry.captchaResult && (
                  <div className="py-2.5">
                    <dt className="text-xs font-medium text-slate-500">
                      Google reCAPTCHA Verification
                    </dt>
                    <dd className="mt-0.5 text-sm text-slate-900 tabular-nums">
                      <span className="font-medium">
                        {selectedEntry.captchaResult.version === 'v3'
                          ? 'reCAPTCHA v3'
                          : selectedEntry.captchaResult.version === 'v2_invisible'
                            ? 'reCAPTCHA v2 Invisible'
                            : 'reCAPTCHA v2 Checkbox'}
                      </span>
                      {' · '}
                      <span
                        className={
                          selectedEntry.captchaResult.verified
                            ? 'font-medium text-emerald-700'
                            : 'font-medium text-red-700'
                        }
                      >
                        {selectedEntry.captchaResult.verified ? 'Verified' : 'Blocked'}
                      </span>
                      {typeof selectedEntry.captchaResult.score === 'number' && (
                        <span className="text-xs text-slate-600">
                          {' '}
                          (Score {selectedEntry.captchaResult.score.toFixed(1)}
                          {typeof selectedEntry.captchaResult.threshold === 'number'
                            ? ` / Min ${selectedEntry.captchaResult.threshold.toFixed(1)}`
                            : ''}
                          )
                        </span>
                      )}
                    </dd>
                  </div>
                )}
              </dl>

              {selectedEntry.mailLogs && selectedEntry.mailLogs.length > 0 && (
                <div className="mt-5 border-t border-slate-200 pt-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="flex items-center gap-1.5 font-display text-xs font-semibold text-slate-900">
                      <Mail className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                      <span>
                        Email Delivery Log ({selectedEntry.mailLogs.length})
                      </span>
                    </h4>
                  </div>

                  <div className="divide-y divide-slate-100 border-t border-slate-100">
                    {selectedEntry.mailLogs.map((log) => {
                      const isExpanded = expandedMailLogId === log.id;
                      const statusLabel =
                        log.status === 'delivered'
                          ? 'Delivered'
                          : log.status === 'fallback_delivered'
                            ? 'Fallback Delivered'
                            : 'Failed';
                      const statusClass =
                        log.status === 'delivered'
                          ? 'font-semibold text-emerald-700'
                          : log.status === 'fallback_delivered'
                            ? 'font-semibold text-amber-700'
                            : 'font-semibold text-red-700';

                      return (
                        <div key={log.id} className="py-3 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 truncate">
                                {log.notificationName} ·{' '}
                                <span className={statusClass}>{statusLabel}</span>
                              </p>
                              <p className="mt-0.5 text-xs text-slate-600 truncate">
                                To: <span className="font-mono">{log.to}</span>
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                                {log.transportDetail} · {log.latencyMs} ms
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedMailLogId(isExpanded ? null : log.id)
                              }
                              aria-expanded={isExpanded}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                            >
                              <span>{isExpanded ? 'Hide Email' : 'Preview Email'}</span>
                              {isExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                          </div>

                          {log.errorMessage && (
                            <p className="text-xs text-amber-800 bg-amber-50 rounded px-2.5 py-1.5 border border-amber-200/80">
                              {log.errorMessage}
                            </p>
                          )}

                          {isExpanded && (
                            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs space-y-2">
                              <div className="space-y-0.5 text-slate-600 border-b border-slate-200 pb-2">
                                <div className="break-all">
                                  <span className="font-medium text-slate-800">From:</span>{' '}
                                  <span className="font-mono">{log.from}</span>
                                </div>
                                <div className="break-all">
                                  <span className="font-medium text-slate-800">To:</span>{' '}
                                  <span className="font-mono">{log.to}</span>
                                </div>
                                {log.replyTo && (
                                  <div className="break-all">
                                    <span className="font-medium text-slate-800">Reply-To:</span>{' '}
                                    <span className="font-mono">{log.replyTo}</span>
                                  </div>
                                )}
                                <div className="break-words">
                                  <span className="font-medium text-slate-800">Subject:</span>{' '}
                                  <span className="text-slate-900 font-medium">{log.subject}</span>
                                </div>
                                {log.messageId && (
                                  <div className="break-all">
                                    <span className="font-medium text-slate-800">Message-ID:</span>{' '}
                                    <span className="font-mono text-[11px]">{log.messageId}</span>
                                  </div>
                                )}
                              </div>
                              <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-slate-800">
                                {log.body}
                              </pre>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="mt-5 border-t border-slate-100 pt-4 text-xs text-slate-500 space-y-1">
                <div className="break-all">Source URL: {selectedEntry.sourceUrl}</div>
                <div className="truncate">User Agent: {selectedEntry.userAgent}</div>
              </div>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
