import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Download, Menu } from 'lucide-react';
import type {
  ActiveWorkspaceView,
  EntryCaptchaResult,
  EntryMailLog,
  FormEntry,
  FormValuesMap,
  PluginBundleConfig,
  WordPressForm,
} from './types/forms';
import {
  flushPendingStorageWrites,
  loadEntriesFromStorage,
  loadFormsFromStorage,
  loadPluginConfigFromStorage,
  saveEntriesToStorage,
  saveFormsToStorage,
  savePluginConfigToStorage,
} from './utils/storage';
import { Sidebar } from './components/Sidebar';
import { FormsListView } from './components/FormsListView';

const loadFormBuilderView = () =>
  import('./components/FormBuilderView').then((m) => ({ default: m.FormBuilderView }));
const loadFormPreviewView = () =>
  import('./components/FormPreviewView').then((m) => ({ default: m.FormPreviewView }));
const loadImportExportView = () =>
  import('./components/ImportExportView').then((m) => ({ default: m.ImportExportView }));
const loadEntriesView = () =>
  import('./components/EntriesView').then((m) => ({ default: m.EntriesView }));
const loadPluginPackageView = () =>
  import('./components/PluginPackageView').then((m) => ({ default: m.PluginPackageView }));
const loadDriveUpdatesView = () =>
  import('./components/DriveUpdatesView').then((m) => ({ default: m.DriveUpdatesView }));
const loadHelpModal = () =>
  import('./components/HelpModal').then((m) => ({ default: m.HelpModal }));

const FormBuilderView = lazy(loadFormBuilderView);
const FormPreviewView = lazy(loadFormPreviewView);
const ImportExportView = lazy(loadImportExportView);
const EntriesView = lazy(loadEntriesView);
const PluginPackageView = lazy(loadPluginPackageView);
const DriveUpdatesView = lazy(loadDriveUpdatesView);
const HelpModal = lazy(loadHelpModal);

const VIEW_LOADERS: Partial<Record<ActiveWorkspaceView, () => Promise<unknown>>> = {
  builder: loadFormBuilderView,
  preview: loadFormPreviewView,
  import: loadImportExportView,
  entries: loadEntriesView,
  plugin: loadPluginPackageView,
  drive: loadDriveUpdatesView,
};

const VIEW_TITLES: Record<ActiveWorkspaceView, string> = {
  forms: 'Forms Library',
  builder: 'Form Builder',
  preview: 'Live Simulator',
  import: 'Import / Export',
  entries: 'Entries Ledger',
  plugin: 'WP Plugin Bundle',
  drive: 'Releases & Updates',
};

function WorkspaceViewSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading workspace view"
      className="space-y-5 animate-pulse"
    >
      <div className="h-14 rounded-lg border border-slate-200 bg-white" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="h-72 rounded-lg border border-slate-200 bg-white lg:col-span-2" />
        <div className="h-72 rounded-lg border border-slate-200 bg-white" />
      </div>
    </div>
  );
}

export default function App() {
  const [forms, setForms] = useState<WordPressForm[]>(() => loadFormsFromStorage());
  const [entries, setEntries] = useState<FormEntry[]>(() => loadEntriesFromStorage());
  const [pluginConfig, setPluginConfig] = useState<PluginBundleConfig>(() =>
    loadPluginConfigFromStorage()
  );

  const [activeView, setActiveView] = useState<ActiveWorkspaceView>('forms');
  const [activeFormId, setActiveFormId] = useState<string>(
    () => forms[0]?.id ?? ''
  );
  const [entriesFilterFormId, setEntriesFilterFormId] = useState<string>('all');
  const [helpOpen, setHelpOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const handleSidebarNavigate = useCallback((view: ActiveWorkspaceView) => {
    if (view === 'entries') {
      setEntriesFilterFormId('all');
    }
    setActiveView(view);
  }, []);

  const handlePrefetchView = useCallback((view: ActiveWorkspaceView) => {
    const loader = VIEW_LOADERS[view];
    if (loader) {
      void loader();
    }
  }, []);

  const handlePrefetchHelp = useCallback(() => {
    void loadHelpModal();
  }, []);

  useEffect(() => {
    saveFormsToStorage(forms);
  }, [forms]);

  useEffect(() => {
    saveEntriesToStorage(entries);
  }, [entries]);

  useEffect(() => {
    savePluginConfigToStorage(pluginConfig);
  }, [pluginConfig]);

  useEffect(() => {
    return () => {
      flushPendingStorageWrites();
    };
  }, []);

  const activeForm = useMemo(
    () => forms.find((f) => f.id === activeFormId) ?? forms[0],
    [forms, activeFormId]
  );

  const nextNumericId = useMemo(
    () => forms.reduce((max, f) => Math.max(max, f.numericId), 100) + 1,
    [forms]
  );

  const unreadEntriesCount = useMemo(
    () => entries.filter((e) => e.status === 'unread').length,
    [entries]
  );

  const handleCreateForm = useCallback(
    (title: string, description: string) => {
      const now = new Date().toISOString();
      const uid = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const id = `ff_custom_${uid}`;
      const newForm: WordPressForm = {
        id,
        numericId: nextNumericId,
        title,
        description: description || 'Custom WordPress form created in FormaForge Studio.',
        status: 'active',
        source: 'native',
        createdAt: now,
        updatedAt: now,
        fields: [
          {
            id: 'f_name',
            type: 'name',
            label: 'Full Name',
            placeholder: 'Alex Rivera',
            required: true,
            width: 'half',
          },
          {
            id: 'f_email',
            type: 'email',
            label: 'Email Address',
            placeholder: 'alex@company.com',
            required: true,
            width: 'half',
          },
          {
            id: 'f_message',
            type: 'textarea',
            label: 'Message',
            placeholder: 'How can we help?',
            required: true,
            width: 'full',
          },
        ],
        settings: {
          submitButtonText: 'Submit',
          honeypotEnabled: true,
          ajaxEnabled: true,
          saveAndContinue: false,
          requireLogin: false,
          limitEntries: false,
          maxEntries: 0,
          progressIndicator: 'steps',
          labelPlacement: 'top',
          theme: {
            preset: 'classic',
            labelStyle: 'top',
          },
        },
        confirmations: [
          {
            id: `conf_${uid}`,
            name: 'Default Confirmation',
            type: 'message',
            message: 'Thank you, {field:f_name}. Your message has been received.',
            isDefault: true,
          },
        ],
        notifications: [
          {
            id: `notif_${uid}`,
            name: 'Admin Notification',
            active: true,
            to: '{admin_email}',
            fromName: 'FormaForge Forms',
            fromEmail: '{admin_email}',
            subject: `New Entry: {form_title}`,
            message: '{all_fields}',
          },
        ],
        webhooks: [],
      };
      setForms((prev) => [newForm, ...prev]);
      setActiveFormId(id);
      setActiveView('builder');
    },
    [nextNumericId]
  );

  const handleUpdateForm = useCallback((updated: WordPressForm) => {
    setForms((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
  }, []);

  const handleDuplicateForm = useCallback(
    (formId: string) => {
      setForms((prev) => {
        const target = prev.find((f) => f.id === formId);
        if (!target) return prev;
        const now = new Date().toISOString();
        const copy: WordPressForm = {
          ...structuredClone(target),
          id: `ff_dup_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          numericId: nextNumericId,
          title: `${target.title} (Copy)`,
          createdAt: now,
          updatedAt: now,
        };
        return [copy, ...prev];
      });
    },
    [nextNumericId]
  );

  const handleDeleteForm = useCallback(
    (formId: string) => {
      setForms((prev) => {
        const next = prev.filter((f) => f.id !== formId);
        if (activeFormId === formId) {
          setActiveFormId(next[0]?.id ?? '');
        }
        return next;
      });
    },
    [activeFormId]
  );

  const handleToggleStatus = useCallback((formId: string) => {
    setForms((prev) =>
      prev.map((f) =>
        f.id === formId
          ? { ...f, status: f.status === 'active' ? 'draft' : 'active' }
          : f
      )
    );
  }, []);

  const handleImportForms = useCallback((imported: WordPressForm[]) => {
    if (imported.length === 0) return;
    setForms((prev) => [...imported, ...prev]);
    setActiveFormId(imported[0].id);
  }, []);

  const handleLogEntry = useCallback(
    (
      form: WordPressForm,
      values: FormValuesMap,
      calculatedTotal?: number,
      captchaResult?: EntryCaptchaResult,
      mailLogs?: EntryMailLog[]
    ) => {
      setEntries((prev) => {
        const nextNum =
          prev.reduce((max, e) => Math.max(max, e.entryNumber), 1000) + 1;
        const newEntry: FormEntry = {
          id: `ent_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          entryNumber: nextNum,
          formId: form.id,
          formTitle: form.title,
          submittedAt: new Date().toISOString(),
          status: 'unread',
          starred: false,
          sourceUrl: window.location.origin + '/wordpress-preview/',
          userAgent: navigator.userAgent,
          calculatedTotal,
          captchaResult,
          mailLogs,
          values: { ...values },
        };
        return [newEntry, ...prev];
      });
    },
    []
  );

  const handleUpdateEntry = useCallback((entryId: string, patch: Partial<FormEntry>) => {
    setEntries((prev) =>
      prev.map((e) => (e.id === entryId ? { ...e, ...patch } : e))
    );
  }, []);

  const handleDeleteEntry = useCallback((entryId: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== entryId));
  }, []);

  const handleEditForm = useCallback((id: string) => {
    setActiveFormId(id);
    setActiveView('builder');
  }, []);

  const handlePreviewForm = useCallback((id: string) => {
    setActiveFormId(id);
    setActiveView('preview');
  }, []);

  const handleViewEntriesForForm = useCallback((id: string) => {
    setEntriesFilterFormId(id);
    setActiveView('entries');
  }, []);

  const handleOpenHelp = useCallback(() => setHelpOpen(true), []);
  const handleCloseHelp = useCallback(() => setHelpOpen(false), []);
  const handleCloseMobileNav = useCallback(() => setMobileNavOpen(false), []);
  const handleGoToImport = useCallback(() => setActiveView('import'), []);
  const handleGoToPreview = useCallback(() => setActiveView('preview'), []);
  const handleGoToBuilder = useCallback(() => setActiveView('builder'), []);
  const handleGoToDrive = useCallback(() => setActiveView('drive'), []);
  const handleGoToPlugin = useCallback(() => setActiveView('plugin'), []);

  const breadcrumbTrail = useMemo(() => {
    const base = VIEW_TITLES[activeView];
    if ((activeView === 'builder' || activeView === 'preview') && activeForm) {
      return `FormaForge / ${base} / ${activeForm.title}`;
    }
    return `FormaForge / ${base}`;
  }, [activeView, activeForm]);

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        activeView={activeView}
        onNavigate={handleSidebarNavigate}
        onPrefetchView={handlePrefetchView}
        onPrefetchHelp={handlePrefetchHelp}
        formsCount={forms.length}
        unreadEntriesCount={unreadEntriesCount}
        activeFormTitle={activeForm?.title}
        onOpenHelp={handleOpenHelp}
        mobileOpen={mobileNavOpen}
        onCloseMobile={handleCloseMobileNav}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean SaaS Top Header (Breadcrumbs + Single Primary Action) */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:gap-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate font-display text-sm font-semibold text-slate-800 sm:text-base">
              {breadcrumbTrail}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setActiveView('plugin')}
            onMouseEnter={() => handlePrefetchView('plugin')}
            onFocus={() => handlePrefetchView('plugin')}
            aria-label="Export WordPress Plugin"
            className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 sm:px-4 sm:text-sm"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span className="sm:hidden">Export</span>
            <span className="hidden sm:inline">Export WP Plugin</span>
          </button>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          {activeView === 'forms' && (
            <FormsListView
              forms={forms}
              entries={entries}
              globalRecaptcha={pluginConfig.recaptcha}
              globalAntiSpam={pluginConfig.antiSpam}
              onEditForm={handleEditForm}
              onPreviewForm={handlePreviewForm}
              onViewEntries={handleViewEntriesForForm}
              onCreateForm={handleCreateForm}
              onDuplicateForm={handleDuplicateForm}
              onDeleteForm={handleDeleteForm}
              onToggleStatus={handleToggleStatus}
              onGoToImport={handleGoToImport}
            />
          )}

          {activeView !== 'forms' && (
            <Suspense fallback={<WorkspaceViewSkeleton />}>
              {activeView === 'builder' && activeForm && (
                <FormBuilderView
                  form={activeForm}
                  globalRecaptcha={pluginConfig.recaptcha}
                  globalAntiSpam={pluginConfig.antiSpam}
                  onUpdateForm={handleUpdateForm}
                  onOpenPreview={handleGoToPreview}
                />
              )}

              {activeView === 'builder' && !activeForm && (
                <div className="rounded-lg border border-slate-200 bg-white p-12 text-center">
                  <p className="text-sm text-slate-600">No forms available yet.</p>
                  <button
                    type="button"
                    onClick={() => setActiveView('forms')}
                    className="mt-4 min-h-[40px] rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white"
                  >
                    Go to Forms Library
                  </button>
                </div>
              )}

              {activeView === 'preview' && activeForm && (
                <FormPreviewView
                  form={activeForm}
                  globalRecaptcha={pluginConfig.recaptcha}
                  globalAntiSpam={pluginConfig.antiSpam}
                  globalMailer={pluginConfig.mailer}
                  onUpdateForm={handleUpdateForm}
                  onLogEntry={handleLogEntry}
                  onViewEntries={() => handleViewEntriesForForm(activeForm.id)}
                  onBackToBuilder={handleGoToBuilder}
                />
              )}

              {activeView === 'preview' && !activeForm && (
                <div className="rounded-lg border border-slate-200 bg-white p-12 text-center">
                  <p className="text-sm text-slate-600">No forms available to simulate yet.</p>
                  <button
                    type="button"
                    onClick={() => setActiveView('forms')}
                    className="mt-4 min-h-[40px] rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                  >
                    Go to Forms Library
                  </button>
                </div>
              )}

              {activeView === 'import' && (
                <ImportExportView
                  forms={forms}
                  nextNumericId={nextNumericId}
                  onImportForms={handleImportForms}
                  onEditForm={handleEditForm}
                />
              )}

              {activeView === 'entries' && (
                <EntriesView
                  forms={forms}
                  entries={entries}
                  initialFormId={entriesFilterFormId}
                  onUpdateEntry={handleUpdateEntry}
                  onDeleteEntry={handleDeleteEntry}
                  onOpenPreview={handlePreviewForm}
                />
              )}

              {activeView === 'plugin' && (
                <PluginPackageView
                  config={pluginConfig}
                  forms={forms}
                  entries={entries}
                  onUpdateConfig={setPluginConfig}
                  onOpenDriveReleases={handleGoToDrive}
                />
              )}

              {activeView === 'drive' && (
                <DriveUpdatesView
                  config={pluginConfig}
                  forms={forms}
                  onUpdateConfig={setPluginConfig}
                  onOpenPluginBundle={handleGoToPlugin}
                />
              )}
            </Suspense>
          )}
        </main>
      </div>

      {helpOpen && (
        <Suspense fallback={null}>
          <HelpModal open={helpOpen} onClose={handleCloseHelp} />
        </Suspense>
      )}
    </div>
  );
}
