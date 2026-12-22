import { useEffect, useMemo, useState } from 'react';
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
  loadEntriesFromStorage,
  loadFormsFromStorage,
  loadPluginConfigFromStorage,
  saveEntriesToStorage,
  saveFormsToStorage,
  savePluginConfigToStorage,
} from './utils/storage';
import { Sidebar } from './components/Sidebar';
import { FormsListView } from './components/FormsListView';
import { FormBuilderView } from './components/FormBuilderView';
import { FormPreviewView } from './components/FormPreviewView';
import { ImportExportView } from './components/ImportExportView';
import { EntriesView } from './components/EntriesView';
import { PluginPackageView } from './components/PluginPackageView';
import { HelpModal } from './components/HelpModal';

const VIEW_TITLES: Record<ActiveWorkspaceView, string> = {
  forms: 'Forms Library',
  builder: 'Form Builder',
  preview: 'Live Simulator',
  import: 'Import / Export',
  entries: 'Entries Ledger',
  plugin: 'WP Plugin Bundle',
};

export default function App() {
  const [forms, setForms] = useState<WordPressForm[]>(() => loadFormsFromStorage());
  const [entries, setEntries] = useState<FormEntry[]>(() => loadEntriesFromStorage());
  const [pluginConfig, setPluginConfig] = useState<PluginBundleConfig>(() =>
    loadPluginConfigFromStorage()
  );

  const [activeView, setActiveView] = useState<ActiveWorkspaceView>('forms');
  const [activeFormId, setActiveFormId] = useState<string>(
    () => loadFormsFromStorage()[0]?.id ?? ''
  );
  const [entriesFilterFormId, setEntriesFilterFormId] = useState<string>('all');
  const [helpOpen, setHelpOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    saveFormsToStorage(forms);
  }, [forms]);

  useEffect(() => {
    saveEntriesToStorage(entries);
  }, [entries]);

  useEffect(() => {
    savePluginConfigToStorage(pluginConfig);
  }, [pluginConfig]);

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

  const handleCreateForm = (title: string, description: string) => {
    const now = new Date().toISOString();
    const id = `ff_custom_${Date.now().toString(36)}`;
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
      },
      confirmations: [
        {
          id: `conf_${Date.now()}`,
          name: 'Default Confirmation',
          type: 'message',
          message: 'Thank you, {field:f_name}. Your message has been received.',
          isDefault: true,
        },
      ],
      notifications: [
        {
          id: `notif_${Date.now()}`,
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
  };

  const handleUpdateForm = (updated: WordPressForm) => {
    setForms((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
  };

  const handleDuplicateForm = (formId: string) => {
    const target = forms.find((f) => f.id === formId);
    if (!target) return;
    const now = new Date().toISOString();
    const copy: WordPressForm = {
      ...JSON.parse(JSON.stringify(target)),
      id: `ff_dup_${Date.now().toString(36)}`,
      numericId: nextNumericId,
      title: `${target.title} (Copy)`,
      createdAt: now,
      updatedAt: now,
    };
    setForms((prev) => [copy, ...prev]);
  };

  const handleDeleteForm = (formId: string) => {
    setForms((prev) => {
      const next = prev.filter((f) => f.id !== formId);
      if (activeFormId === formId) {
        setActiveFormId(next[0]?.id ?? '');
      }
      return next;
    });
  };

  const handleToggleStatus = (formId: string) => {
    setForms((prev) =>
      prev.map((f) =>
        f.id === formId
          ? { ...f, status: f.status === 'active' ? 'draft' : 'active' }
          : f
      )
    );
  };

  const handleImportForms = (imported: WordPressForm[]) => {
    if (imported.length === 0) return;
    setForms((prev) => [...imported, ...prev]);
    setActiveFormId(imported[0].id);
  };

  const handleLogEntry = (
    form: WordPressForm,
    values: FormValuesMap,
    calculatedTotal?: number,
    captchaResult?: EntryCaptchaResult,
    mailLogs?: EntryMailLog[]
  ) => {
    const nextNum =
      entries.reduce((max, e) => Math.max(max, e.entryNumber), 1000) + 1;
    const newEntry: FormEntry = {
      id: `ent_${Date.now().toString(36)}`,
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
    setEntries((prev) => [newEntry, ...prev]);
  };

  const handleUpdateEntry = (entryId: string, patch: Partial<FormEntry>) => {
    setEntries((prev) =>
      prev.map((e) => (e.id === entryId ? { ...e, ...patch } : e))
    );
  };

  const handleDeleteEntry = (entryId: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== entryId));
  };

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
        onNavigate={setActiveView}
        formsCount={forms.length}
        unreadEntriesCount={unreadEntriesCount}
        activeFormTitle={activeForm?.title}
        onOpenHelp={() => setHelpOpen(true)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean SaaS Top Header (Breadcrumbs + Single Primary Action) */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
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
            className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 sm:text-sm"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export WP Plugin</span>
          </button>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          {activeView === 'forms' && (
            <FormsListView
              forms={forms}
              entries={entries}
              globalRecaptcha={pluginConfig.recaptcha}
              onEditForm={(id) => {
                setActiveFormId(id);
                setActiveView('builder');
              }}
              onPreviewForm={(id) => {
                setActiveFormId(id);
                setActiveView('preview');
              }}
              onViewEntries={(id) => {
                setEntriesFilterFormId(id);
                setActiveView('entries');
              }}
              onCreateForm={handleCreateForm}
              onDuplicateForm={handleDuplicateForm}
              onDeleteForm={handleDeleteForm}
              onToggleStatus={handleToggleStatus}
              onGoToImport={() => setActiveView('import')}
            />
          )}

          {activeView === 'builder' && activeForm && (
            <FormBuilderView
              form={activeForm}
              globalRecaptcha={pluginConfig.recaptcha}
              onUpdateForm={handleUpdateForm}
              onOpenPreview={() => setActiveView('preview')}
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
              globalMailer={pluginConfig.mailer}
              onLogEntry={handleLogEntry}
              onViewEntries={() => {
                setEntriesFilterFormId(activeForm.id);
                setActiveView('entries');
              }}
              onBackToBuilder={() => setActiveView('builder')}
            />
          )}

          {activeView === 'import' && (
            <ImportExportView
              forms={forms}
              nextNumericId={nextNumericId}
              onImportForms={handleImportForms}
              onEditForm={(id) => {
                setActiveFormId(id);
                setActiveView('builder');
              }}
            />
          )}

          {activeView === 'entries' && (
            <EntriesView
              forms={forms}
              entries={entries}
              initialFormId={entriesFilterFormId}
              onUpdateEntry={handleUpdateEntry}
              onDeleteEntry={handleDeleteEntry}
              onOpenPreview={(id) => {
                setActiveFormId(id);
                setActiveView('preview');
              }}
            />
          )}

          {activeView === 'plugin' && (
            <PluginPackageView
              config={pluginConfig}
              forms={forms}
              entries={entries}
              onUpdateConfig={setPluginConfig}
            />
          )}
        </main>
      </div>

      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}
