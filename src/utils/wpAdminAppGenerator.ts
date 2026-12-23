/**
 * Generates the zero-build interactive WordPress Admin SPA (JS + CSS) bundled inside
 * the downloadable WordPress plugin ZIP so every FormaForge editor and option runs
 * natively inside wp-admin via authenticated WordPress REST API endpoints.
 */

export function generateWpAdminAppJs(
  slug: string,
  prefix: string,
  constPrefix: string,
  pluginName: string,
  pluginVersion: string
): string {
  return `(function () {
  'use strict';

  var CFG = window.FormaForgeAdminConfig || {};
  var REST = (CFG.restUrl || '/wp-json/${slug}/v1').replace(/\\/+$/, '');
  var NONCE = CFG.nonce || '';
  var PLUGIN_NAME = CFG.pluginName || ${JSON.stringify(pluginName)};
  var PLUGIN_VERSION = CFG.pluginVersion || ${JSON.stringify(pluginVersion)};
  var PLUGINS_URL = CFG.pluginsUrl || '/wp-admin/plugins.php';
  var CAN_UPDATE_PLUGINS = CFG.canUpdatePlugins !== false;
  var SHORTCODE_TAG = '${prefix}';

  var PALETTE_GROUPS = [
    {
      title: 'Standard Fields',
      items: [
        ['text', 'Single Line'],
        ['textarea', 'Paragraph'],
        ['select', 'Dropdown'],
        ['multiselect', 'Multi-Select'],
        ['number', 'Number'],
        ['checkbox', 'Checkboxes'],
        ['radio', 'Radio'],
        ['hidden', 'Hidden'],
      ],
    },
    {
      title: 'Advanced Fields',
      items: [
        ['name', 'Name'],
        ['email', 'Email'],
        ['phone', 'Phone'],
        ['address', 'Address'],
        ['date', 'Date'],
        ['time', 'Time'],
        ['website', 'Website'],
        ['file', 'File Upload'],
        ['consent', 'Consent'],
        ['rating', 'Rating'],
        ['repeater', 'Repeater'],
      ],
    },
    {
      title: 'Pricing & Calculations',
      items: [
        ['product', 'Product'],
        ['quantity', 'Quantity'],
        ['calculation', 'Calculation'],
      ],
    },
    {
      title: 'Layout & Multi-Page',
      items: [
        ['section', 'Section'],
        ['html', 'HTML Block'],
        ['page_break', 'Page Break'],
      ],
    },
    {
      title: 'Security & Anti-Spam',
      items: [['recaptcha', 'Google reCAPTCHA']],
    },
  ];

  var LOGIC_OPERATORS = [
    ['is', 'is'],
    ['is_not', 'is not'],
    ['contains', 'contains'],
    ['starts_with', 'starts with'],
    ['greater_than', 'greater than'],
    ['less_than', 'less than'],
    ['is_empty', 'is empty'],
    ['is_not_empty', 'is not empty'],
  ];

  var state = {
    route: CFG.initialRoute || 'forms',
    notice: null,
    loading: false,
    forms: [],
    formsSearch: '',
    formsSource: 'all',
    activeFormId: CFG.initialFormId ? Number(CFG.initialFormId) : null,
    draftForm: null,
    dirty: false,
    selectedFieldId: null,
    inspectorMode: 'field',
    fieldTab: 'general',
    formSettingsTab: 'general',
    entries: [],
    entriesFormFilter: 'all',
    entriesStatusFilter: 'all',
    entriesSearch: '',
    selectedEntryId: null,
    entryMailLogs: [],
    importJson: '',
    importResult: null,
    exportFormId: 'all',
    antiSpam: null,
    recaptcha: null,
    mailer: null,
    mailLogs: [],
    testEmailTo: CFG.adminEmail || '',
    testEmailResult: null,
    updater: null,
    checkingUpdates: false,
  };

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'className') {
          node.className = v;
        } else if (k === 'text') {
          node.textContent = String(v);
        } else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'required') {
          node[k] = Boolean(v);
        } else if (k === 'value') {
          node.value = String(v);
        } else if (k.indexOf('on') === 0 && typeof v === 'function') {
          node.addEventListener(k.slice(2).toLowerCase(), v);
        } else {
          node.setAttribute(k, String(v));
        }
      });
    }
    if (Array.isArray(children)) {
      children.forEach(function (ch) {
        if (ch === null || ch === undefined || ch === false) return;
        if (typeof ch === 'string' || typeof ch === 'number') {
          node.appendChild(document.createTextNode(String(ch)));
        } else {
          node.appendChild(ch);
        }
      });
    }
    return node;
  }

  function api(path, options) {
    var opts = Object.assign({ method: 'GET' }, options || {});
    var headers = Object.assign({ 'X-WP-Nonce': NONCE }, opts.headers || {});
    if (opts.body && typeof opts.body !== 'string') {
      headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(opts.body);
    }
    opts.headers = headers;
    opts.credentials = 'same-origin';
    return fetch(REST + path, opts).then(function (res) {
      return res.text().then(function (txt) {
        var data = null;
        try {
          data = txt ? JSON.parse(txt) : null;
        } catch (e) {
          data = { message: txt };
        }
        if (!res.ok) {
          var msg = (data && (data.message || data.error)) || 'WordPress REST request failed (' + res.status + ').';
          throw new Error(msg);
        }
        return data;
      });
    });
  }

  function setNotice(type, text) {
    state.notice = { type: type, text: text };
    render();
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function defaultFormSchema(title) {
    return {
      title: title || 'Untitled WordPress Form',
      description: 'Created natively inside WordPress Admin.',
      status: 'active',
      source: 'native',
      fields: [
        { id: 'f_name', type: 'name', label: 'Full Name', placeholder: 'Alex Rivera', required: true, width: 'half' },
        { id: 'f_email', type: 'email', label: 'Email Address', placeholder: 'alex@company.com', required: true, width: 'half' },
        { id: 'f_message', type: 'textarea', label: 'Message', placeholder: 'How can we help?', required: true, width: 'full' },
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
        recaptcha: { mode: 'inherit' },
      },
      confirmations: [
        {
          id: 'conf_1',
          name: 'Default Confirmation',
          type: 'message',
          message: 'Thank you, {field:f_name}. Your submission has been received.',
          isDefault: true,
        },
      ],
      notifications: [
        {
          id: 'notif_1',
          name: 'Admin Notification',
          active: true,
          to: '{admin_email}',
          fromName: PLUGIN_NAME,
          fromEmail: '{admin_email}',
          replyTo: '{field:f_email}',
          subject: 'New Entry: {form_title}',
          message: '{all_fields}',
        },
      ],
      webhooks: [],
    };
  }

  function ensureDraftDefaults(formRow) {
    var schema = formRow && formRow.schema ? clone(formRow.schema) : defaultFormSchema(formRow && formRow.title);
    schema.id = formRow ? Number(formRow.id) : null;
    schema.title = (formRow && formRow.title) || schema.title || 'Untitled Form';
    schema.status = (formRow && formRow.status) || schema.status || 'active';
    schema.source = (formRow && formRow.source) || schema.source || 'native';
    schema.fields = Array.isArray(schema.fields) ? schema.fields : [];
    schema.settings = Object.assign(
      {
        submitButtonText: 'Submit',
        honeypotEnabled: true,
        ajaxEnabled: true,
        saveAndContinue: false,
        requireLogin: false,
        limitEntries: false,
        maxEntries: 0,
        progressIndicator: 'steps',
        labelPlacement: 'top',
        recaptcha: { mode: 'inherit' },
        antiSpam: { challengeProvider: 'inherit' },
      },
      schema.settings || {}
    );
    if (!schema.settings.recaptcha) schema.settings.recaptcha = { mode: 'inherit' };
    if (!schema.settings.antiSpam) schema.settings.antiSpam = { challengeProvider: 'inherit' };
    schema.confirmations = Array.isArray(schema.confirmations) ? schema.confirmations : [];
    schema.notifications = Array.isArray(schema.notifications) ? schema.notifications : [];
    schema.webhooks = Array.isArray(schema.webhooks) ? schema.webhooks : [];
    return schema;
  }

  function loadForms() {
    state.loading = true;
    render();
    return api('/forms')
      .then(function (rows) {
        state.forms = Array.isArray(rows) ? rows : [];
        if (state.route === 'builder' && !state.draftForm && state.forms.length) {
          var targetId = state.activeFormId || Number(state.forms[0].id);
          return openFormInBuilder(targetId);
        }
      })
      .catch(function (err) {
        setNotice('error', err.message);
      })
      .finally(function () {
        state.loading = false;
        render();
      });
  }

  function openFormInBuilder(formId) {
    state.route = 'builder';
    state.activeFormId = Number(formId);
    state.loading = true;
    render();
    return api('/forms/' + Number(formId))
      .then(function (row) {
        state.draftForm = ensureDraftDefaults(row);
        state.selectedFieldId = state.draftForm.fields[0] ? state.draftForm.fields[0].id : null;
        state.inspectorMode = state.selectedFieldId ? 'field' : 'form';
        state.dirty = false;
      })
      .catch(function (err) {
        setNotice('error', err.message);
      })
      .finally(function () {
        state.loading = false;
        render();
      });
  }

  function createNewForm() {
    var schema = defaultFormSchema('New Contact Form');
    return api('/forms', {
      method: 'POST',
      body: { title: schema.title, status: 'active', source: 'native', schema: schema },
    })
      .then(function (created) {
        setNotice('success', 'Created form #' + created.id + '.');
        return loadForms().then(function () {
          return openFormInBuilder(created.id);
        });
      })
      .catch(function (err) {
        setNotice('error', err.message);
      });
  }

  function saveDraftForm() {
    if (!state.draftForm) return;
    var payload = {
      title: state.draftForm.title || 'Untitled Form',
      status: state.draftForm.status || 'active',
      source: state.draftForm.source || 'native',
      schema: state.draftForm,
    };
    var isUpdate = Boolean(state.draftForm.id);
    var req = isUpdate
      ? api('/forms/' + state.draftForm.id, { method: 'PUT', body: payload })
      : api('/forms', { method: 'POST', body: payload });

    req
      .then(function (saved) {
        state.draftForm.id = Number(saved.id);
        state.activeFormId = Number(saved.id);
        state.dirty = false;
        setNotice('success', 'Form #' + saved.id + ' saved to WordPress.');
        loadForms();
      })
      .catch(function (err) {
        setNotice('error', err.message);
      });
  }

  function loadEntries() {
    state.loading = true;
    render();
    var q = [];
    if (state.entriesFormFilter !== 'all') q.push('form_id=' + encodeURIComponent(state.entriesFormFilter));
    if (state.entriesStatusFilter !== 'all') q.push('status=' + encodeURIComponent(state.entriesStatusFilter));
    var qs = q.length ? '?' + q.join('&') : '';
    return api('/entries' + qs)
      .then(function (rows) {
        state.entries = Array.isArray(rows) ? rows : [];
        if (state.entries.length && (!state.selectedEntryId || !state.entries.some(function (e) { return Number(e.id) === Number(state.selectedEntryId); }))) {
          state.selectedEntryId = Number(state.entries[0].id);
          loadEntryMailLogs(state.selectedEntryId);
        } else if (!state.entries.length) {
          state.selectedEntryId = null;
          state.entryMailLogs = [];
        }
      })
      .catch(function (err) {
        setNotice('error', err.message);
      })
      .finally(function () {
        state.loading = false;
        render();
      });
  }

  function loadEntryMailLogs(entryId) {
    if (!entryId) {
      state.entryMailLogs = [];
      return;
    }
    api('/mail-logs?entry_id=' + Number(entryId))
      .then(function (rows) {
        state.entryMailLogs = Array.isArray(rows) ? rows : [];
        render();
      })
      .catch(function () {
        state.entryMailLogs = [];
      });
  }

  function loadRecaptchaSettings() {
    state.loading = true;
    render();
    return Promise.all([api('/settings/antispam'), api('/settings/recaptcha')])
      .then(function (results) {
        state.antiSpam = results[0];
        state.recaptcha = results[1];
      })
      .catch(function (err) {
        setNotice('error', err.message);
      })
      .finally(function () {
        state.loading = false;
        render();
      });
  }

  function loadMailerSettings() {
    state.loading = true;
    render();
    return Promise.all([api('/settings/mailer'), api('/mail-logs')])
      .then(function (results) {
        state.mailer = results[0];
        state.mailLogs = Array.isArray(results[1]) ? results[1] : [];
      })
      .catch(function (err) {
        setNotice('error', err.message);
      })
      .finally(function () {
        state.loading = false;
        render();
      });
  }

  function loadUpdaterSettings() {
    state.loading = true;
    render();
    return api('/settings/updater')
      .then(function (data) {
        state.updater = data;
      })
      .catch(function (err) {
        setNotice('error', err.message);
      })
      .finally(function () {
        state.loading = false;
        render();
      });
  }

  function navigate(route) {
    state.route = route;
    state.notice = null;
    if (route === 'forms') loadForms();
    else if (route === 'builder') {
      if (!state.draftForm) loadForms();
      else render();
    } else if (route === 'entries') {
      if (!state.forms.length) loadForms();
      loadEntries();
    } else if (route === 'import-export') {
      if (!state.forms.length) loadForms();
      else render();
    } else if (route === 'recaptcha') loadRecaptchaSettings();
    else if (route === 'mailer') loadMailerSettings();
    else if (route === 'updates') loadUpdaterSettings();
    else render();
  }

  function addFieldToDraft(type, label) {
    if (!state.draftForm) return;
    var fid = 'f_' + type + '_' + Math.random().toString(36).slice(2, 6);
    var field = {
      id: fid,
      type: type,
      label: label,
      required: ['email', 'name', 'consent', 'recaptcha'].indexOf(type) !== -1,
      width: 'full',
    };
    if (['select', 'multiselect', 'radio', 'checkbox'].indexOf(type) !== -1) {
      field.choices = [
        { label: 'Option 1', value: 'option_1', price: 0 },
        { label: 'Option 2', value: 'option_2', price: 0 },
      ];
    }
    if (type === 'calculation') {
      field.currencyPrefix = '$';
      field.calculationFormula = '0';
    }
    if (type === 'product') field.unitPrice = 99;
    if (type === 'consent') field.consentText = 'I consent to the storage of this submission.';
    if (type === 'html') field.htmlContent = 'Informational notice displayed on the form.';
    if (type === 'page_break') {
      field.nextButtonText = 'Next Step';
      field.prevButtonText = 'Previous';
    }
    if (type === 'recaptcha') {
      field.recaptchaTheme = 'light';
      field.recaptchaSize = 'normal';
    }
    if (type === 'repeater') {
      field.repeaterMinRows = 1;
      field.repeaterMaxRows = 10;
      field.repeaterAddLabel = 'Add Row';
      field.repeaterFields = [
        { id: 'col_1', label: 'Item Name', type: 'text', placeholder: 'Enter name', required: true },
        { id: 'col_2', label: 'Details', type: 'text', placeholder: 'Enter details', required: false },
      ];
    }
    state.draftForm.fields.push(field);
    state.selectedFieldId = fid;
    state.inspectorMode = 'field';
    state.fieldTab = 'general';
    state.dirty = true;
    render();
  }

  function renderNav() {
    var tabs = [
      ['forms', 'Forms Library'],
      ['builder', 'Form Builder'],
      ['entries', 'Entries Ledger'],
      ['import-export', 'Import / Export'],
      ['recaptcha', 'Anti-Spam'],
      ['mailer', 'Mailgun & SMTP'],
      ['updates', 'Updates'],
    ];
    return el('div', { className: 'ffa-topbar' }, [
      el('div', { className: 'ffa-brand' }, [
        el('strong', { text: PLUGIN_NAME }),
        el('span', { className: 'ffa-muted', text: 'v' + PLUGIN_VERSION + ' · WordPress Native Admin' }),
      ]),
      el(
        'nav',
        { className: 'ffa-tabs', 'aria-label': 'FormaForge Admin Navigation' },
        tabs.map(function (t) {
          return el('button', {
            type: 'button',
            className: 'ffa-tab' + (state.route === t[0] ? ' is-active' : ''),
            text: t[1],
            onClick: function () { navigate(t[0]); },
          });
        })
      ),
    ]);
  }

  function renderNotice() {
    if (!state.notice) return null;
    return el(
      'div',
      { className: 'ffa-notice ' + (state.notice.type === 'error' ? 'is-error' : 'is-success'), role: 'status' },
      [
        el('span', { text: state.notice.text }),
        el('button', {
          type: 'button',
          className: 'ffa-link-btn',
          text: 'Dismiss',
          onClick: function () {
            state.notice = null;
            render();
          },
        }),
      ]
    );
  }

  function renderFormsView() {
    var filtered = state.forms.filter(function (f) {
      var matchSource = state.formsSource === 'all' || f.source === state.formsSource;
      var q = state.formsSearch.trim().toLowerCase();
      var matchQ = !q || String(f.title || '').toLowerCase().indexOf(q) !== -1 || String(f.id).indexOf(q) !== -1;
      return matchSource && matchQ;
    });

    return el('div', { className: 'ffa-section' }, [
      el('div', { className: 'ffa-toolbar' }, [
        el('div', { className: 'ffa-row' }, [
          el('input', {
            type: 'search',
            className: 'ffa-input',
            placeholder: 'Search forms by title or ID...',
            value: state.formsSearch,
            onInput: function (e) { state.formsSearch = e.target.value; render(); },
          }),
          el(
            'select',
            {
              className: 'ffa-select',
              value: state.formsSource,
              onChange: function (e) { state.formsSource = e.target.value; render(); },
            },
            [
              el('option', { value: 'all', text: 'All Sources' }),
              el('option', { value: 'native', text: 'Native' }),
              el('option', { value: 'gravityforms', text: 'Gravity Forms' }),
              el('option', { value: 'wpforms', text: 'WPForms' }),
              el('option', { value: 'forminator', text: 'Forminator' }),
            ]
          ),
        ]),
        el('div', { className: 'ffa-row' }, [
          el('button', {
            type: 'button',
            className: 'button',
            text: 'Import JSON',
            onClick: function () { navigate('import-export'); },
          }),
          el('button', {
            type: 'button',
            className: 'button button-primary',
            text: '+ New Form',
            onClick: createNewForm,
          }),
        ]),
      ]),
      el('table', { className: 'widefat striped ffa-table' }, [
        el('thead', null, [
          el('tr', null, [
            el('th', { text: 'ID' }),
            el('th', { text: 'Form Title' }),
            el('th', { text: 'Shortcode' }),
            el('th', { text: 'Source' }),
            el('th', { text: 'Fields' }),
            el('th', { text: 'Entries' }),
            el('th', { text: 'Status' }),
            el('th', { text: 'Actions' }),
          ]),
        ]),
        el(
          'tbody',
          null,
          filtered.length
            ? filtered.map(function (f) {
                var sc = '[' + SHORTCODE_TAG + ' id="' + f.id + '"]';
                return el('tr', null, [
                  el('td', { className: 'ffa-mono', text: '#' + f.id }),
                  el('td', null, [
                    el('button', {
                      type: 'button',
                      className: 'ffa-title-btn',
                      text: f.title,
                      onClick: function () { openFormInBuilder(f.id); },
                    }),
                  ]),
                  el('td', null, [
                    el('code', { text: sc }),
                    el('button', {
                      type: 'button',
                      className: 'ffa-link-btn',
                      text: 'Copy',
                      onClick: function () {
                        if (navigator.clipboard) navigator.clipboard.writeText(sc);
                        setNotice('success', 'Copied shortcode ' + sc);
                      },
                    }),
                  ]),
                  el('td', { text: f.source || 'native' }),
                  el('td', { className: 'ffa-mono', text: String(f.field_count || 0) }),
                  el('td', null, [
                    el('button', {
                      type: 'button',
                      className: 'ffa-link-btn ffa-mono',
                      text: String(f.entry_count || 0),
                      onClick: function () {
                        state.entriesFormFilter = String(f.id);
                        navigate('entries');
                      },
                    }),
                  ]),
                  el('td', { text: f.status === 'active' ? 'Active' : 'Draft' }),
                  el('td', { className: 'ffa-actions-cell' }, [
                    el('button', {
                      type: 'button',
                      className: 'button button-small',
                      text: 'Edit',
                      onClick: function () { openFormInBuilder(f.id); },
                    }),
                    el('button', {
                      type: 'button',
                      className: 'button button-small',
                      text: 'Duplicate',
                      onClick: function () {
                        api('/forms/' + f.id + '/duplicate', { method: 'POST' })
                          .then(function () {
                            setNotice('success', 'Duplicated "' + f.title + '".');
                            loadForms();
                          })
                          .catch(function (err) { setNotice('error', err.message); });
                      },
                    }),
                    el('button', {
                      type: 'button',
                      className: 'button button-small ffa-danger',
                      text: 'Delete',
                      onClick: function () {
                        api('/forms/' + f.id, { method: 'DELETE' })
                          .then(function () {
                            setNotice('success', 'Deleted form #' + f.id + '.');
                            if (state.draftForm && Number(state.draftForm.id) === Number(f.id)) {
                              state.draftForm = null;
                            }
                            loadForms();
                          })
                          .catch(function (err) { setNotice('error', err.message); });
                      },
                    }),
                  ]),
                ]);
              })
            : [
                el('tr', null, [
                  el('td', { colSpan: '8', className: 'ffa-empty', text: 'No forms match your current filter. Click "+ New Form" or "Import JSON" to get started.' }),
                ]),
              ]
        ),
      ]),
    ]);
  }

  function renderFieldInspector(field) {
    if (!field) {
      return el('p', { className: 'ffa-muted', text: 'Select a field on the canvas to edit its properties, choices, or conditional logic.' });
    }
    var hasChoices = ['select', 'multiselect', 'radio', 'checkbox'].indexOf(field.type) !== -1;
    var subtabs = [['general', 'General']];
    if (hasChoices) subtabs.push(['choices', 'Choices']);
    subtabs.push(['logic', 'Logic']);

    if (state.fieldTab === 'choices' && !hasChoices) state.fieldTab = 'general';

    var body = [];
    if (state.fieldTab === 'general') {
      body.push(
        labeledInput('Field Label', field.label || '', function (v) { field.label = v; state.dirty = true; }),
        labeledInput('Field ID (Merge Tag)', field.id || '', null, true),
        labeledSelect('Column Width', field.width || 'full', [
          ['full', 'Full Width (12 cols)'],
          ['half', 'Half Width (6 cols)'],
          ['third', 'One-Third (4 cols)'],
        ], function (v) { field.width = v; state.dirty = true; render(); }),
        labeledCheckbox('Required Field', Boolean(field.required), function (c) { field.required = c; state.dirty = true; render(); }),
        labeledInput('Placeholder', field.placeholder || '', function (v) { field.placeholder = v; state.dirty = true; }),
        labeledInput('Default Value', field.defaultValue || '', function (v) { field.defaultValue = v; state.dirty = true; }),
        labeledInput('Help Description', field.description || '', function (v) { field.description = v; state.dirty = true; }),
        labeledInput('Custom CSS Class', field.cssClass || '', function (v) { field.cssClass = v; state.dirty = true; })
      );

      if (field.type === 'number' || field.type === 'quantity') {
        body.push(
          labeledInput('Min Value', field.min !== undefined ? String(field.min) : '', function (v) { field.min = v === '' ? undefined : Number(v); state.dirty = true; }, false, 'number'),
          labeledInput('Max Value', field.max !== undefined ? String(field.max) : '', function (v) { field.max = v === '' ? undefined : Number(v); state.dirty = true; }, false, 'number')
        );
      }
      if (field.type === 'product') {
        body.push(labeledInput('Unit Price ($)', field.unitPrice !== undefined ? String(field.unitPrice) : '0', function (v) { field.unitPrice = Number(v) || 0; state.dirty = true; }, false, 'number'));
      }
      if (field.type === 'calculation') {
        body.push(
          labeledInput('Currency Prefix', field.currencyPrefix || '$', function (v) { field.currencyPrefix = v; state.dirty = true; }),
          labeledTextarea('Calculation Formula (e.g. {f_service} + ({f_hours} * 150))', field.calculationFormula || '', function (v) { field.calculationFormula = v; state.dirty = true; })
        );
      }
      if (field.type === 'html') {
        body.push(labeledTextarea('HTML / Notice Text', field.htmlContent || '', function (v) { field.htmlContent = v; state.dirty = true; }));
      }
      if (field.type === 'consent') {
        body.push(labeledTextarea('Consent Agreement Text', field.consentText || '', function (v) { field.consentText = v; state.dirty = true; }));
      }
      if (field.type === 'page_break') {
        body.push(
          labeledInput('Next Button Label', field.nextButtonText || 'Next Step', function (v) { field.nextButtonText = v; state.dirty = true; }),
          labeledInput('Previous Button Label', field.prevButtonText || 'Previous', function (v) { field.prevButtonText = v; state.dirty = true; })
        );
      }
      if (field.type === 'recaptcha') {
        body.push(
          labeledSelect('Widget Theme', field.recaptchaTheme || 'light', [['light', 'Light'], ['dark', 'Dark']], function (v) { field.recaptchaTheme = v; state.dirty = true; render(); }),
          labeledSelect('Widget Size', field.recaptchaSize || 'normal', [['normal', 'Normal'], ['compact', 'Compact']], function (v) { field.recaptchaSize = v; state.dirty = true; render(); })
        );
      }
      if (field.type === 'repeater') {
        field.repeaterFields = Array.isArray(field.repeaterFields) && field.repeaterFields.length
          ? field.repeaterFields
          : [{ id: 'col_1', label: 'Column 1', type: 'text', placeholder: '', required: false }];
        body.push(
          labeledInput('Add Row Button Label', field.repeaterAddLabel || 'Add Row', function (v) { field.repeaterAddLabel = v; state.dirty = true; }),
          labeledInput('Min Rows', String(field.repeaterMinRows || 1), function (v) { field.repeaterMinRows = Math.max(1, parseInt(v, 10) || 1); state.dirty = true; }, false, 'number'),
          labeledInput('Max Rows', String(field.repeaterMaxRows || 10), function (v) { field.repeaterMaxRows = Math.max(1, parseInt(v, 10) || 10); state.dirty = true; }, false, 'number'),
          el('div', { className: 'ffa-label', text: 'Repeater Columns (' + field.repeaterFields.length + ')' })
        );
        field.repeaterFields.forEach(function (sub, sIdx) {
          body.push(
            el('div', { className: 'ffa-rule-box' }, [
              el('div', { className: 'ffa-field-meta' }, [
                el('span', { className: 'ffa-mono ffa-muted', text: sub.id || ('col_' + (sIdx + 1)) }),
                field.repeaterFields.length > 1
                  ? el('button', {
                      type: 'button',
                      className: 'ffa-mini-btn ffa-danger',
                      text: 'Remove',
                      onClick: function () {
                        field.repeaterFields.splice(sIdx, 1);
                        state.dirty = true;
                        render();
                      },
                    })
                  : null,
              ]),
              labeledInput('Column Label', sub.label || '', function (v) { sub.label = v; state.dirty = true; }),
              labeledSelect('Input Type', sub.type || 'text', [
                ['text', 'Text'],
                ['email', 'Email'],
                ['phone', 'Phone'],
                ['number', 'Number'],
                ['date', 'Date'],
                ['select', 'Dropdown'],
              ], function (v) {
                sub.type = v;
                if (v === 'select' && (!Array.isArray(sub.choices) || !sub.choices.length)) {
                  sub.choices = ['Option 1', 'Option 2'];
                }
                state.dirty = true;
                render();
              }),
              labeledInput('Placeholder', sub.placeholder || '', function (v) { sub.placeholder = v; state.dirty = true; }),
              sub.type === 'select'
                ? labeledInput(
                    'Dropdown Options (comma-separated)',
                    Array.isArray(sub.choices) ? sub.choices.join(', ') : '',
                    function (v) {
                      sub.choices = v.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
                      state.dirty = true;
                    }
                  )
                : null,
              labeledCheckbox('Required Column', Boolean(sub.required), function (c) { sub.required = c; state.dirty = true; render(); }),
            ])
          );
        });
        body.push(
          el('button', {
            type: 'button',
            className: 'button',
            text: '+ Add Column',
            onClick: function () {
              field.repeaterFields.push({
                id: 'col_' + (field.repeaterFields.length + 1) + '_' + Math.random().toString(36).slice(2, 5),
                label: 'Column ' + (field.repeaterFields.length + 1),
                type: 'text',
                placeholder: '',
                required: false,
              });
              state.dirty = true;
              render();
            },
          })
        );
      }
    } else if (state.fieldTab === 'choices') {
      field.choices = Array.isArray(field.choices) ? field.choices : [];
      field.choices.forEach(function (ch, idx) {
        body.push(
          el('div', { className: 'ffa-choice-card' }, [
            el('input', {
              type: 'text',
              className: 'ffa-input',
              placeholder: 'Label',
              value: ch.label || '',
              onInput: function (e) { ch.label = e.target.value; state.dirty = true; },
            }),
            el('input', {
              type: 'text',
              className: 'ffa-input',
              placeholder: 'Value',
              value: ch.value || '',
              onInput: function (e) { ch.value = e.target.value; state.dirty = true; },
            }),
            el('input', {
              type: 'number',
              className: 'ffa-input ffa-input-sm',
              placeholder: 'Price',
              value: ch.price !== undefined ? String(ch.price) : '',
              onInput: function (e) { ch.price = e.target.value === '' ? undefined : Number(e.target.value); state.dirty = true; },
            }),
            el('button', {
              type: 'button',
              className: 'button button-small ffa-danger',
              text: '×',
              onClick: function () {
                field.choices.splice(idx, 1);
                state.dirty = true;
                render();
              },
            }),
          ])
        );
      });
      body.push(
        el('button', {
          type: 'button',
          className: 'button',
          text: '+ Add Choice',
          onClick: function () {
            field.choices.push({ label: 'New Option', value: 'option_' + (field.choices.length + 1), price: 0 });
            state.dirty = true;
            render();
          },
        })
      );
    } else if (state.fieldTab === 'logic') {
      var cl = field.conditionalLogic || { enabled: false, action: 'show', logicType: 'all', rules: [] };
      field.conditionalLogic = cl;
      body.push(
        labeledCheckbox('Enable Conditional Logic', Boolean(cl.enabled), function (c) {
          cl.enabled = c;
          if (c && !cl.rules.length) {
            var other = state.draftForm.fields.find(function (f) { return f.id !== field.id; });
            cl.rules.push({ fieldId: other ? other.id : '', operator: 'is', value: '' });
          }
          state.dirty = true;
          render();
        })
      );
      if (cl.enabled) {
        body.push(
          labeledSelect('Action', cl.action || 'show', [['show', 'Show this field'], ['hide', 'Hide this field']], function (v) { cl.action = v; state.dirty = true; }),
          labeledSelect('Match Rules', cl.logicType || 'all', [['all', 'Match ALL rules'], ['any', 'Match ANY rule']], function (v) { cl.logicType = v; state.dirty = true; })
        );
        var otherFields = state.draftForm.fields
          .filter(function (f) { return f.id !== field.id; })
          .map(function (f) { return [f.id, f.label + ' (' + f.id + ')']; });

        (cl.rules || []).forEach(function (rule, rIdx) {
          body.push(
            el('div', { className: 'ffa-rule-box' }, [
              labeledSelect('Target Field', rule.fieldId || '', otherFields, function (v) { rule.fieldId = v; state.dirty = true; }),
              labeledSelect('Operator', rule.operator || 'is', LOGIC_OPERATORS, function (v) { rule.operator = v; state.dirty = true; }),
              labeledInput('Comparison Value', rule.value || '', function (v) { rule.value = v; state.dirty = true; }),
              el('button', {
                type: 'button',
                className: 'button button-small ffa-danger',
                text: 'Remove Rule',
                onClick: function () {
                  cl.rules.splice(rIdx, 1);
                  state.dirty = true;
                  render();
                },
              }),
            ])
          );
        });
        body.push(
          el('button', {
            type: 'button',
            className: 'button',
            text: '+ Add Condition Rule',
            onClick: function () {
              cl.rules.push({ fieldId: otherFields[0] ? otherFields[0][0] : '', operator: 'is', value: '' });
              state.dirty = true;
              render();
            },
          })
        );
      }
    }

    return el('div', { className: 'ffa-stack' }, [
      el(
        'div',
        { className: 'ffa-subtabs' },
        subtabs.map(function (st) {
          return el('button', {
            type: 'button',
            className: 'ffa-subtab' + (state.fieldTab === st[0] ? ' is-active' : ''),
            text: st[1],
            onClick: function () { state.fieldTab = st[0]; render(); },
          });
        })
      ),
      el('div', { className: 'ffa-stack' }, body),
    ]);
  }

  function renderFormSettingsInspector() {
    var f = state.draftForm;
    var s = f.settings;
    var rc = s.recaptcha || { mode: 'inherit' };
    s.recaptcha = rc;
    var as = s.antiSpam || { challengeProvider: 'inherit' };
    s.antiSpam = as;
    var th = s.theme || { preset: 'classic', labelStyle: s.labelPlacement === 'left' ? 'left' : 'top' };
    s.theme = th;

    var tabs = [
      ['general', 'General'],
      ['theme', 'Theme'],
      ['recaptcha', 'Anti-Spam'],
      ['confirmations', 'Confirmations'],
      ['notifications', 'Notifications'],
      ['webhooks', 'Webhooks'],
    ];
    var body = [];

    if (state.formSettingsTab === 'general') {
      body.push(
        labeledInput('Form Title', f.title || '', function (v) { f.title = v; state.dirty = true; }),
        labeledTextarea('Form Description', f.description || '', function (v) { f.description = v; state.dirty = true; }),
        labeledSelect('Form Status', f.status || 'active', [['active', 'Active'], ['draft', 'Draft']], function (v) { f.status = v; state.dirty = true; }),
        labeledInput('Submit Button Text', s.submitButtonText || 'Submit', function (v) { s.submitButtonText = v; state.dirty = true; }),
        labeledSelect('Progress Indicator', s.progressIndicator || 'steps', [['steps', 'Step Counter'], ['bar', 'Progress Bar'], ['none', 'None']], function (v) { s.progressIndicator = v; state.dirty = true; }),
        labeledSelect('Label Placement', s.labelPlacement || 'top', [['top', 'Top Aligned'], ['left', 'Left Aligned'], ['hidden', 'Hidden']], function (v) { s.labelPlacement = v; state.dirty = true; }),
        labeledCheckbox('Enable Honeypot Anti-Spam', Boolean(s.honeypotEnabled), function (c) { s.honeypotEnabled = c; state.dirty = true; }),
        labeledCheckbox('Enable AJAX Submission', Boolean(s.ajaxEnabled), function (c) { s.ajaxEnabled = c; state.dirty = true; }),
        labeledCheckbox('Save & Continue Later', Boolean(s.saveAndContinue), function (c) { s.saveAndContinue = c; state.dirty = true; }),
        labeledCheckbox('Require Logged-in User', Boolean(s.requireLogin), function (c) { s.requireLogin = c; state.dirty = true; }),
        labeledCheckbox('Limit Total Entries', Boolean(s.limitEntries), function (c) { s.limitEntries = c; state.dirty = true; render(); })
      );
      if (s.limitEntries) {
        body.push(labeledInput('Maximum Entries', String(s.maxEntries || 100), function (v) { s.maxEntries = Number(v) || 0; state.dirty = true; }, false, 'number'));
      }
    } else if (state.formSettingsTab === 'theme') {
      body.push(
        labeledSelect('Form Theme Preset', th.preset || 'classic', [
          ['classic', 'Classic (Clean & Neutral)'],
          ['card', 'Card Surface (Elevated)'],
          ['minimal', 'Minimal (Borderless Underline)'],
          ['dark', 'Dark Mode (High Contrast)'],
          ['editorial', 'Editorial (Serif & Warm Stone)'],
          ['bold', 'Bold (Strong Structural Borders)'],
        ], function (v) {
          th.preset = v;
          state.dirty = true;
          render();
        }),
        labeledSelect('Field Label Style', th.labelStyle || 'top', [
          ['top', 'Above Field (Classic)'],
          ['left', 'Left of Field (Horizontal)'],
          ['floating_inside', 'Floating Inside (Filled Inner Top)'],
          ['floating_notch', 'Floating on Border (Outlined Notch)'],
        ], function (v) {
          th.labelStyle = v;
          if (v === 'top' || v === 'left') s.labelPlacement = v;
          state.dirty = true;
          render();
        }),
        labeledInput('Accent Color Override (#hex, optional)', th.accentColor || '', function (v) {
          th.accentColor = v.trim();
          state.dirty = true;
        }),
        labeledInput('Surface Background Override (#hex, optional)', th.surfaceColor || '', function (v) {
          th.surfaceColor = v.trim();
          state.dirty = true;
        }),
        labeledInput('Corner Radius Override (0-24px, blank = preset)', th.borderRadius !== undefined && th.borderRadius !== null ? String(th.borderRadius) : '', function (v) {
          th.borderRadius = v === '' ? undefined : Math.min(24, Math.max(0, Number(v) || 0));
          state.dirty = true;
        }, false, 'number'),
        labeledSelect('Input Style Override', th.inputStyle || '', [
          ['', 'Use Preset Default'],
          ['outlined', 'Outlined Box'],
          ['filled', 'Filled Soft Surface'],
          ['underline', 'Bottom Underline'],
        ], function (v) {
          th.inputStyle = v || undefined;
          state.dirty = true;
        }),
        labeledSelect('Submit Button Style Override', th.buttonStyle || '', [
          ['', 'Use Preset Default'],
          ['solid', 'Solid Accent'],
          ['outline', 'Outline Border'],
          ['full', 'Full-Width Solid'],
        ], function (v) {
          th.buttonStyle = v || undefined;
          state.dirty = true;
        }),
        el('button', {
          type: 'button',
          className: 'button button-small',
          text: 'Reset Theme Overrides',
          onClick: function () {
            s.theme = { preset: th.preset || 'classic', labelStyle: 'top' };
            state.dirty = true;
            render();
          },
        })
      );
    } else if (state.formSettingsTab === 'recaptcha') {
      body.push(
        labeledSelect('Challenge Provider Override', as.challengeProvider || 'inherit', [
          ['inherit', 'Inherit Global Plugin Setting'],
          ['none', 'None (Zero-Friction Guards Only)'],
          ['turnstile', 'Cloudflare Turnstile'],
          ['hcaptcha', 'hCaptcha'],
          ['math', 'Built-in Math Challenge (No Keys)'],
        ], function (v) {
          as.challengeProvider = v;
          state.dirty = true;
          render();
        }),
        labeledCheckbox('Hidden Honeypot Field', Boolean(s.honeypotEnabled), function (c) {
          s.honeypotEnabled = c;
          state.dirty = true;
        }),
        labeledSelect('Time-Trap Override', as.timeTrapEnabled === undefined ? 'inherit' : (as.timeTrapEnabled ? 'enabled' : 'disabled'), [
          ['inherit', 'Inherit Global Default'],
          ['enabled', 'Force Enabled'],
          ['disabled', 'Disable on This Form'],
        ], function (v) {
          as.timeTrapEnabled = v === 'inherit' ? undefined : (v === 'enabled');
          state.dirty = true;
        }),
        labeledSelect('Per-IP Rate Limit Override', as.rateLimitEnabled === undefined ? 'inherit' : (as.rateLimitEnabled ? 'enabled' : 'disabled'), [
          ['inherit', 'Inherit Global Default'],
          ['enabled', 'Force Enabled'],
          ['disabled', 'Disable on This Form'],
        ], function (v) {
          as.rateLimitEnabled = v === 'inherit' ? undefined : (v === 'enabled');
          state.dirty = true;
        }),
        labeledSelect('Block Disposable Emails', as.blockDisposableEmails === undefined ? 'inherit' : (as.blockDisposableEmails ? 'enabled' : 'disabled'), [
          ['inherit', 'Inherit Global Default'],
          ['enabled', 'Force Enabled'],
          ['disabled', 'Disable on This Form'],
        ], function (v) {
          as.blockDisposableEmails = v === 'inherit' ? undefined : (v === 'enabled');
          state.dirty = true;
        }),
        labeledSelect('Keyword & Link Filter', as.keywordBlocklistEnabled === undefined ? 'inherit' : (as.keywordBlocklistEnabled ? 'enabled' : 'disabled'), [
          ['inherit', 'Inherit Global Default'],
          ['enabled', 'Force Enabled'],
          ['disabled', 'Disable on This Form'],
        ], function (v) {
          as.keywordBlocklistEnabled = v === 'inherit' ? undefined : (v === 'enabled');
          state.dirty = true;
        }),
        labeledSelect('Akismet Native Filter', as.akismetEnabled === undefined ? 'inherit' : (as.akismetEnabled ? 'enabled' : 'disabled'), [
          ['inherit', 'Inherit Global Default'],
          ['enabled', 'Force Enabled'],
          ['disabled', 'Disable on This Form'],
        ], function (v) {
          as.akismetEnabled = v === 'inherit' ? undefined : (v === 'enabled');
          state.dirty = true;
        }),
        labeledSelect('Per-Form Google reCAPTCHA Scope (Optional)', rc.mode || 'inherit', [
          ['inherit', 'Inherit Global Plugin Default'],
          ['custom', 'Custom Per-Form Override'],
          ['disabled', 'Disabled on This Form'],
        ], function (v) {
          rc.mode = v;
          if (v === 'custom' && !rc.version) rc.version = 'v3';
          if (v === 'custom' && rc.scoreThreshold === undefined) rc.scoreThreshold = 0.5;
          state.dirty = true;
          render();
        })
      );
      if (rc.mode === 'custom') {
        body.push(
          labeledSelect('reCAPTCHA Version', rc.version || 'v3', [
            ['v3', 'reCAPTCHA v3 (Score-based)'],
            ['v2_checkbox', 'reCAPTCHA v2 Checkbox'],
            ['v2_invisible', 'reCAPTCHA v2 Invisible'],
          ], function (v) { rc.version = v; state.dirty = true; render(); }),
          labeledInput('Custom Action Name', rc.actionName || '', function (v) { rc.actionName = v; state.dirty = true; })
        );
        if (rc.version === 'v3') {
          body.push(labeledInput('v3 Minimum Score (0.1 - 0.9)', String(rc.scoreThreshold !== undefined ? rc.scoreThreshold : 0.5), function (v) { rc.scoreThreshold = Math.min(0.9, Math.max(0.1, Number(v) || 0.5)); state.dirty = true; }, false, 'number'));
        } else {
          body.push(
            labeledSelect('Widget Theme', rc.theme || 'light', [['light', 'Light'], ['dark', 'Dark']], function (v) { rc.theme = v; state.dirty = true; }),
            labeledSelect('Checkbox Size', rc.size || 'normal', [['normal', 'Normal'], ['compact', 'Compact']], function (v) { rc.size = v; state.dirty = true; })
          );
        }
      }
    } else if (state.formSettingsTab === 'confirmations') {
      f.confirmations.forEach(function (conf, idx) {
        body.push(
          el('div', { className: 'ffa-rule-box' }, [
            labeledInput('Confirmation Name', conf.name || '', function (v) { conf.name = v; state.dirty = true; }),
            labeledSelect('Type', conf.type || 'message', [['message', 'Thank-You Message'], ['redirect', 'Redirect URL'], ['page', 'WordPress Page']], function (v) { conf.type = v; state.dirty = true; render(); }),
            conf.type === 'redirect'
              ? labeledInput('Redirect URL (https://...)', conf.redirectUrl || '', function (v) { conf.redirectUrl = v; state.dirty = true; })
              : labeledTextarea('Message (Merge tags: {field:id}, {form_title}, {all_fields})', conf.message || '', function (v) { conf.message = v; state.dirty = true; }),
            el('button', {
              type: 'button',
              className: 'button button-small ffa-danger',
              text: 'Delete Confirmation',
              onClick: function () { f.confirmations.splice(idx, 1); state.dirty = true; render(); },
            }),
          ])
        );
      });
      body.push(
        el('button', {
          type: 'button',
          className: 'button',
          text: '+ Add Confirmation',
          onClick: function () {
            f.confirmations.push({ id: 'conf_' + Date.now(), name: 'Confirmation ' + (f.confirmations.length + 1), type: 'message', message: 'Thank you for your submission.', isDefault: !f.confirmations.length });
            state.dirty = true;
            render();
          },
        })
      );
    } else if (state.formSettingsTab === 'notifications') {
      f.notifications.forEach(function (notif, idx) {
        body.push(
          el('div', { className: 'ffa-rule-box' }, [
            labeledCheckbox('Active Notification', Boolean(notif.active), function (c) { notif.active = c; state.dirty = true; }),
            labeledInput('Notification Name', notif.name || '', function (v) { notif.name = v; state.dirty = true; }),
            labeledInput('Send To Email / Merge Tag', notif.to || '{admin_email}', function (v) { notif.to = v; state.dirty = true; }),
            labeledInput('From Name', notif.fromName || '', function (v) { notif.fromName = v; state.dirty = true; }),
            labeledInput('From Email', notif.fromEmail || '', function (v) { notif.fromEmail = v; state.dirty = true; }),
            labeledInput('Reply-To', notif.replyTo || '', function (v) { notif.replyTo = v; state.dirty = true; }),
            labeledInput('Email Subject', notif.subject || '', function (v) { notif.subject = v; state.dirty = true; }),
            labeledTextarea('Message Body ({all_fields})', notif.message || '{all_fields}', function (v) { notif.message = v; state.dirty = true; }),
            el('button', {
              type: 'button',
              className: 'button button-small ffa-danger',
              text: 'Delete Notification',
              onClick: function () { f.notifications.splice(idx, 1); state.dirty = true; render(); },
            }),
          ])
        );
      });
      body.push(
        el('button', {
          type: 'button',
          className: 'button',
          text: '+ Add Notification',
          onClick: function () {
            f.notifications.push({ id: 'notif_' + Date.now(), name: 'Notification ' + (f.notifications.length + 1), active: true, to: '{admin_email}', fromName: PLUGIN_NAME, fromEmail: '{admin_email}', subject: 'New Entry: {form_title}', message: '{all_fields}' });
            state.dirty = true;
            render();
          },
        })
      );
    } else if (state.formSettingsTab === 'webhooks') {
      f.webhooks.forEach(function (hook, idx) {
        body.push(
          el('div', { className: 'ffa-rule-box' }, [
            labeledCheckbox('Active Webhook', Boolean(hook.active), function (c) { hook.active = c; state.dirty = true; }),
            labeledInput('Webhook Name', hook.name || '', function (v) { hook.name = v; state.dirty = true; }),
            labeledInput('Endpoint URL (https://...)', hook.url || '', function (v) { hook.url = v; state.dirty = true; }),
            labeledSelect('HTTP Method', hook.method || 'POST', [['POST', 'POST'], ['PUT', 'PUT']], function (v) { hook.method = v; state.dirty = true; }),
            el('button', {
              type: 'button',
              className: 'button button-small ffa-danger',
              text: 'Delete Webhook',
              onClick: function () { f.webhooks.splice(idx, 1); state.dirty = true; render(); },
            }),
          ])
        );
      });
      body.push(
        el('button', {
          type: 'button',
          className: 'button',
          text: '+ Add Webhook',
          onClick: function () {
            f.webhooks.push({ id: 'wh_' + Date.now(), name: 'CRM Sync', active: true, url: 'https://hooks.example.com/forms', method: 'POST' });
            state.dirty = true;
            render();
          },
        })
      );
    }

    return el('div', { className: 'ffa-stack' }, [
      el(
        'div',
        { className: 'ffa-subtabs' },
        tabs.map(function (t) {
          return el('button', {
            type: 'button',
            className: 'ffa-subtab' + (state.formSettingsTab === t[0] ? ' is-active' : ''),
            text: t[1],
            onClick: function () { state.formSettingsTab = t[0]; render(); },
          });
        })
      ),
      el('div', { className: 'ffa-stack' }, body),
    ]);
  }

  function renderBuilderView() {
    if (!state.draftForm) {
      return el('div', { className: 'ffa-card ffa-empty' }, [
        el('p', { text: 'Select a form to edit or create a new WordPress form.' }),
        el('button', { type: 'button', className: 'button button-primary', text: '+ New Form', onClick: createNewForm }),
      ]);
    }
    var form = state.draftForm;
    var selectedField = form.fields.find(function (f) { return f.id === state.selectedFieldId; }) || null;

    return el('div', { className: 'ffa-section' }, [
      el('div', { className: 'ffa-toolbar' }, [
        el('div', { className: 'ffa-row' }, [
          el(
            'select',
            {
              className: 'ffa-select',
              value: form.id ? String(form.id) : '',
              onChange: function (e) { openFormInBuilder(Number(e.target.value)); },
            },
            state.forms.map(function (item) {
              return el('option', { value: String(item.id), text: item.title + ' (#' + item.id + ')' });
            })
          ),
          el('code', { text: '[' + SHORTCODE_TAG + ' id="' + (form.id || 'new') + '"]' }),
          state.dirty ? el('span', { className: 'ffa-dirty', text: 'Unsaved changes' }) : null,
        ]),
        el('div', { className: 'ffa-row' }, [
          el('button', {
            type: 'button',
            className: 'button',
            text: state.inspectorMode === 'form' ? 'Field Inspector' : 'Form Settings',
            onClick: function () {
              state.inspectorMode = state.inspectorMode === 'form' ? 'field' : 'form';
              render();
            },
          }),
          el('button', {
            type: 'button',
            className: 'button button-primary',
            text: 'Save Form',
            onClick: saveDraftForm,
          }),
        ]),
      ]),
      el('div', { className: 'ffa-builder-grid' }, [
        // Left: Field Palette (all 26 types)
        el(
          'div',
          { className: 'ffa-card ffa-palette' },
          [el('h3', { text: 'Add Fields (26 Types)' })].concat(
            PALETTE_GROUPS.map(function (grp) {
              return el('div', { className: 'ffa-palette-group' }, [
                el('div', { className: 'ffa-palette-title', text: grp.title }),
                el(
                  'div',
                  { className: 'ffa-palette-grid' },
                  grp.items.map(function (item) {
                    return el('button', {
                      type: 'button',
                      className: 'ffa-palette-btn',
                      text: '+ ' + item[1],
                      onClick: function () { addFieldToDraft(item[0], item[1]); },
                    });
                  })
                ),
              ]);
            })
          )
        ),

        // Center: Form Canvas
        el('div', { className: 'ffa-card ffa-canvas' }, [
          el('div', { className: 'ffa-canvas-head' }, [
            el('h3', { text: form.title }),
            el('span', { className: 'ffa-muted ffa-mono', text: form.fields.length + ' fields' }),
          ]),
          el(
            'div',
            { className: 'ffa-canvas-grid' },
            form.fields.length
              ? form.fields.map(function (field, idx) {
                  var isSel = state.inspectorMode === 'field' && state.selectedFieldId === field.id;
                  var widthClass = field.width === 'half' ? 'is-half' : field.width === 'third' ? 'is-third' : 'is-full';
                  return el(
                    'div',
                    {
                      className: 'ffa-field-card ' + widthClass + (isSel ? ' is-selected' : ''),
                      onClick: function () {
                        state.selectedFieldId = field.id;
                        state.inspectorMode = 'field';
                        render();
                      },
                    },
                    [
                      el('div', { className: 'ffa-field-meta' }, [
                        el('span', { className: 'ffa-mono ffa-muted', text: field.type + ' · ' + field.id }),
                        el('div', { className: 'ffa-field-btns' }, [
                          el('button', {
                            type: 'button',
                            className: 'ffa-mini-btn',
                            text: '↑',
                            disabled: idx === 0,
                            onClick: function (ev) {
                              ev.stopPropagation();
                              var tmp = form.fields[idx - 1];
                              form.fields[idx - 1] = field;
                              form.fields[idx] = tmp;
                              state.dirty = true;
                              render();
                            },
                          }),
                          el('button', {
                            type: 'button',
                            className: 'ffa-mini-btn',
                            text: '↓',
                            disabled: idx === form.fields.length - 1,
                            onClick: function (ev) {
                              ev.stopPropagation();
                              var tmp = form.fields[idx + 1];
                              form.fields[idx + 1] = field;
                              form.fields[idx] = tmp;
                              state.dirty = true;
                              render();
                            },
                          }),
                          el('button', {
                            type: 'button',
                            className: 'ffa-mini-btn',
                            text: 'Dup',
                            onClick: function (ev) {
                              ev.stopPropagation();
                              var copy = clone(field);
                              copy.id = field.id + '_copy_' + Math.random().toString(36).slice(2, 5);
                              form.fields.splice(idx + 1, 0, copy);
                              state.selectedFieldId = copy.id;
                              state.dirty = true;
                              render();
                            },
                          }),
                          el('button', {
                            type: 'button',
                            className: 'ffa-mini-btn ffa-danger',
                            text: '×',
                            onClick: function (ev) {
                              ev.stopPropagation();
                              form.fields.splice(idx, 1);
                              if (state.selectedFieldId === field.id) {
                                state.selectedFieldId = form.fields[0] ? form.fields[0].id : null;
                              }
                              state.dirty = true;
                              render();
                            },
                          }),
                        ]),
                      ]),
                      el('div', { className: 'ffa-field-label', text: field.label + (field.required ? ' *' : '') }),
                      field.conditionalLogic && field.conditionalLogic.enabled
                        ? el('div', { className: 'ffa-field-note', text: 'Conditional Logic (' + (field.conditionalLogic.rules || []).length + ' rules)' })
                        : null,
                      field.type === 'calculation'
                        ? el('div', { className: 'ffa-field-note ffa-mono', text: 'Formula: ' + (field.calculationFormula || '0') })
                        : null,
                      field.type === 'page_break'
                        ? el('div', { className: 'ffa-field-note', text: '--- Page Break (' + (field.nextButtonText || 'Next') + ') ---' })
                        : null,
                      field.type === 'repeater'
                        ? el('div', {
                            className: 'ffa-field-note',
                            text: 'Repeater · ' + ((field.repeaterFields && field.repeaterFields.length) || 0) + ' columns · Min ' + (field.repeaterMinRows || 1) + ' / Max ' + (field.repeaterMaxRows || 10),
                          })
                        : null,
                    ]
                  );
                })
              : [el('p', { className: 'ffa-empty', text: 'Click any field on the left palette to add it to this form.' })]
          ),
        ]),

        // Right: Inspector
        el('div', { className: 'ffa-card ffa-inspector' }, [
          el('div', { className: 'ffa-subtabs' }, [
            el('button', {
              type: 'button',
              className: 'ffa-subtab' + (state.inspectorMode === 'field' ? ' is-active' : ''),
              text: 'Field Inspector',
              onClick: function () { state.inspectorMode = 'field'; render(); },
            }),
            el('button', {
              type: 'button',
              className: 'ffa-subtab' + (state.inspectorMode === 'form' ? ' is-active' : ''),
              text: 'Form Settings',
              onClick: function () { state.inspectorMode = 'form'; render(); },
            }),
          ]),
          state.inspectorMode === 'field' ? renderFieldInspector(selectedField) : renderFormSettingsInspector(),
        ]),
      ]),
    ]);
  }

  function renderEntriesView() {
    var q = state.entriesSearch.trim().toLowerCase();
    var filtered = state.entries.filter(function (entry) {
      if (!q) return true;
      return JSON.stringify(entry).toLowerCase().indexOf(q) !== -1;
    });
    var selected = filtered.find(function (e) { return Number(e.id) === Number(state.selectedEntryId); }) || filtered[0] || null;

    return el('div', { className: 'ffa-section' }, [
      el('div', { className: 'ffa-toolbar' }, [
        el('div', { className: 'ffa-row' }, [
          el('input', {
            type: 'search',
            className: 'ffa-input',
            placeholder: 'Search entries...',
            value: state.entriesSearch,
            onInput: function (e) { state.entriesSearch = e.target.value; render(); },
          }),
          el(
            'select',
            {
              className: 'ffa-select',
              value: state.entriesFormFilter,
              onChange: function (e) { state.entriesFormFilter = e.target.value; loadEntries(); },
            },
            [el('option', { value: 'all', text: 'All Forms' })].concat(
              state.forms.map(function (f) {
                return el('option', { value: String(f.id), text: f.title });
              })
            )
          ),
          el(
            'select',
            {
              className: 'ffa-select',
              value: state.entriesStatusFilter,
              onChange: function (e) { state.entriesStatusFilter = e.target.value; loadEntries(); },
            },
            [
              el('option', { value: 'all', text: 'All Statuses' }),
              el('option', { value: 'unread', text: 'Unread' }),
              el('option', { value: 'starred', text: 'Starred' }),
              el('option', { value: 'spam', text: 'Spam' }),
            ]
          ),
        ]),
        el('button', {
          type: 'button',
          className: 'button',
          text: 'Export CSV (' + filtered.length + ')',
          onClick: function () {
            var params = state.entriesFormFilter !== 'all' ? '?form_id=' + encodeURIComponent(state.entriesFormFilter) : '';
            api('/entries/export' + params)
              .then(function (res) {
                var blob = new Blob([res.csv || ''], { type: 'text/csv;charset=utf-8' });
                var url = URL.createObjectURL(blob);
                var a = document.createElement('a');
                a.href = url;
                a.download = res.filename || 'formaforge-entries.csv';
                a.click();
                URL.revokeObjectURL(url);
              })
              .catch(function (err) { setNotice('error', err.message); });
          },
        }),
      ]),
      el('div', { className: 'ffa-entries-grid' }, [
        el('div', { className: 'ffa-card' }, [
          el('table', { className: 'widefat striped ffa-table' }, [
            el('thead', null, [
              el('tr', null, [
                el('th', { text: '★' }),
                el('th', { text: 'Entry' }),
                el('th', { text: 'Form' }),
                el('th', { text: 'Status' }),
                el('th', { text: 'Date' }),
              ]),
            ]),
            el(
              'tbody',
              null,
              filtered.length
                ? filtered.map(function (entry) {
                    var isSel = selected && Number(selected.id) === Number(entry.id);
                    return el(
                      'tr',
                      {
                        className: isSel ? 'is-selected' : '',
                        onClick: function () {
                          state.selectedEntryId = Number(entry.id);
                          loadEntryMailLogs(entry.id);
                          render();
                        },
                      },
                      [
                        el('td', null, [
                          el('button', {
                            type: 'button',
                            className: 'ffa-link-btn',
                            text: entry.starred ? '★' : '☆',
                            onClick: function (ev) {
                              ev.stopPropagation();
                              api('/entries/' + entry.id, { method: 'PATCH', body: { starred: !entry.starred } })
                                .then(loadEntries)
                                .catch(function (err) { setNotice('error', err.message); });
                            },
                          }),
                        ]),
                        el('td', { className: 'ffa-mono', text: '#' + entry.id }),
                        el('td', { text: entry.form_title || 'Form #' + entry.form_id }),
                        el('td', { text: entry.status }),
                        el('td', { className: 'ffa-mono', text: entry.created_at || '' }),
                      ]
                    );
                  })
                : [el('tr', null, [el('td', { colSpan: '5', className: 'ffa-empty', text: 'No entries logged yet.' })])]
            ),
          ]),
        ]),
        el(
          'div',
          { className: 'ffa-card ffa-stack' },
          selected
            ? [
                el('div', { className: 'ffa-canvas-head' }, [
                  el('h3', { text: 'Entry #' + selected.id }),
                  el('div', { className: 'ffa-row' }, [
                    el('button', {
                      type: 'button',
                      className: 'button button-small',
                      text: selected.status === 'read' ? 'Mark Unread' : 'Mark Read',
                      onClick: function () {
                        api('/entries/' + selected.id, { method: 'PATCH', body: { status: selected.status === 'read' ? 'unread' : 'read' } }).then(loadEntries);
                      },
                    }),
                    el('button', {
                      type: 'button',
                      className: 'button button-small',
                      text: 'Spam',
                      onClick: function () {
                        api('/entries/' + selected.id, { method: 'PATCH', body: { status: 'spam' } }).then(loadEntries);
                      },
                    }),
                    el('button', {
                      type: 'button',
                      className: 'button button-small ffa-danger',
                      text: 'Delete',
                      onClick: function () {
                        api('/entries/' + selected.id, { method: 'DELETE' }).then(function () {
                          setNotice('success', 'Entry #' + selected.id + ' deleted.');
                          loadEntries();
                        });
                      },
                    }),
                  ]),
                ]),
                selected.captcha_score !== null && selected.captcha_score !== undefined
                  ? el('p', { className: 'ffa-muted ffa-mono', text: 'Google reCAPTCHA Score: ' + Number(selected.captcha_score).toFixed(2) })
                  : null,
                el(
                  'dl',
                  { className: 'ffa-dl' },
                  Object.keys(selected.values || {}).reduce(function (acc, k) {
                    var v = selected.values[k];
                    acc.push(el('dt', { text: k }));
                    if (Array.isArray(v) && v.length && typeof v[0] === 'object' && v[0] !== null) {
                      var cols = Object.keys(v[0]);
                      acc.push(
                        el('dd', null, [
                          el('table', { className: 'widefat striped ffa-repeater-table' }, [
                            el('thead', null, [
                              el('tr', null, [el('th', { text: '#' })].concat(cols.map(function (c) { return el('th', { text: c }); }))),
                            ]),
                            el(
                              'tbody',
                              null,
                              v.map(function (rowObj, rIdx) {
                                return el(
                                  'tr',
                                  null,
                                  [el('td', { className: 'ffa-mono', text: String(rIdx + 1) })].concat(
                                    cols.map(function (c) { return el('td', { text: String(rowObj[c] == null ? '' : rowObj[c]) }); })
                                  )
                                );
                              })
                            ),
                          ]),
                        ])
                      );
                    } else {
                      acc.push(el('dd', { text: Array.isArray(v) ? v.join(', ') : String(v) }));
                    }
                    return acc;
                  }, [])
                ),
                el('h4', { text: 'Email Delivery Log (' + state.entryMailLogs.length + ')' }),
                state.entryMailLogs.length
                  ? el(
                      'div',
                      { className: 'ffa-stack' },
                      state.entryMailLogs.map(function (log) {
                        return el('div', { className: 'ffa-rule-box' }, [
                          el('div', { className: 'ffa-mono', text: log.provider + ' · ' + log.status + (log.used_fallback ? ' (Fallback)' : '') }),
                          el('div', { text: 'To: ' + log.recipient + ' · Subject: ' + log.subject }),
                          log.error_message ? el('div', { className: 'ffa-muted', text: log.error_message }) : null,
                        ]);
                      })
                    )
                  : el('p', { className: 'ffa-muted', text: 'No outgoing email delivery logs recorded for this entry.' }),
              ]
            : [el('p', { className: 'ffa-empty', text: 'Select an entry to inspect submitted values and email delivery logs.' })]
        ),
      ]),
    ]);
  }

  function renderImportExportView() {
    return el('div', { className: 'ffa-two-col' }, [
      el('div', { className: 'ffa-card ffa-stack' }, [
        el('h3', { text: 'Import Forms (Gravity Forms, WPForms, Forminator, FormaForge)' }),
        el('p', { className: 'ffa-muted', text: 'Auto-detects plugin schema and preserves fields, conditional logic, calculations, confirmations, notifications, and reCAPTCHA settings.' }),
        el('input', {
          type: 'file',
          accept: '.json,application/json',
          onChange: function (e) {
            var file = e.target.files && e.target.files[0];
            if (!file) return;
            var reader = new FileReader();
            reader.onload = function () {
              state.importJson = String(reader.result || '');
              render();
            };
            reader.readAsText(file);
          },
        }),
        labeledTextarea('Or Paste Export JSON', state.importJson, function (v) { state.importJson = v; }),
        el('button', {
          type: 'button',
          className: 'button button-primary',
          text: 'Detect & Import into WordPress',
          onClick: function () {
            api('/import', { method: 'POST', body: { json: state.importJson } })
              .then(function (res) {
                state.importResult = res;
                setNotice('success', 'Imported ' + res.imported + ' form(s) from ' + res.source + '.');
                loadForms();
              })
              .catch(function (err) { setNotice('error', err.message); });
          },
        }),
        state.importResult
          ? el('div', { className: 'ffa-rule-box' }, [
              el('strong', { text: 'Import Summary' }),
              el('p', { text: 'Detected Source: ' + state.importResult.source + ' · Imported: ' + state.importResult.imported }),
            ])
          : null,
      ]),
      el('div', { className: 'ffa-card ffa-stack' }, [
        el('h3', { text: 'Export WordPress Forms JSON' }),
        el('p', { className: 'ffa-muted', text: 'Download portable FormaForge JSON compatible with FormaForge Studio or another WordPress installation.' }),
        labeledSelect(
          'Select Forms to Export',
          state.exportFormId,
          [['all', 'All Forms (' + state.forms.length + ')']].concat(
            state.forms.map(function (f) { return [String(f.id), f.title + ' (#' + f.id + ')']; })
          ),
          function (v) { state.exportFormId = v; }
        ),
        el('button', {
          type: 'button',
          className: 'button button-primary',
          text: 'Download Export (.json)',
          onClick: function () {
            var qs = state.exportFormId !== 'all' ? '?form_id=' + encodeURIComponent(state.exportFormId) : '';
            api('/export' + qs)
              .then(function (data) {
                var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                var url = URL.createObjectURL(blob);
                var a = document.createElement('a');
                a.href = url;
                a.download = '${slug}-forms-export.json';
                a.click();
                URL.revokeObjectURL(url);
                setNotice('success', 'Downloaded WordPress forms JSON export.');
              })
              .catch(function (err) { setNotice('error', err.message); });
          },
        }),
      ]),
    ]);
  }

  function renderRecaptchaView() {
    var rc = state.recaptcha;
    var as = state.antiSpam;
    if (!rc || !as) return el('p', { className: 'ffa-muted', text: 'Loading Anti-Spam & CAPTCHA settings...' });

    return el('div', { className: 'ffa-stack' }, [
      el('div', { className: 'ffa-card ffa-stack' }, [
        el('h3', { text: 'Global Anti-Spam & Alternative Challenge Protection' }),
        el('div', { className: 'ffa-two-col' }, [
          labeledSelect('Active Challenge Provider', as.challenge_provider || 'none', [
            ['none', 'None (Zero-Friction Guards Only)'],
            ['turnstile', 'Cloudflare Turnstile'],
            ['hcaptcha', 'hCaptcha'],
            ['math', 'Built-in Math Challenge (No Keys)'],
          ], function (v) { as.challenge_provider = v; render(); }),
          as.challenge_provider === 'turnstile'
            ? labeledSelect('Turnstile Mode', as.turnstile_mode || 'managed', [
                ['managed', 'Managed'],
                ['non-interactive', 'Non-Interactive'],
                ['invisible', 'Invisible'],
              ], function (v) { as.turnstile_mode = v; })
            : null,
          as.challenge_provider === 'turnstile'
            ? labeledSelect('Turnstile Theme', as.turnstile_theme || 'auto', [
                ['auto', 'Auto'],
                ['light', 'Light'],
                ['dark', 'Dark'],
              ], function (v) { as.turnstile_theme = v; })
            : null,
          as.challenge_provider === 'turnstile'
            ? labeledInput('Turnstile Site Key', as.turnstile_site_key || '', function (v) { as.turnstile_site_key = v; }, Boolean(as.turnstile_const))
            : null,
          as.challenge_provider === 'turnstile'
            ? labeledInput(
                as.has_turnstile_secret ? 'Turnstile Secret Key (Saved — leave blank to keep)' : 'Turnstile Secret Key',
                as.turnstile_secret_input || '',
                function (v) { as.turnstile_secret_input = v; },
                Boolean(as.turnstile_const),
                'password'
              )
            : null,
          as.challenge_provider === 'hcaptcha'
            ? labeledSelect('hCaptcha Theme', as.hcaptcha_theme || 'light', [['light', 'Light'], ['dark', 'Dark']], function (v) { as.hcaptcha_theme = v; })
            : null,
          as.challenge_provider === 'hcaptcha'
            ? labeledSelect('hCaptcha Size', as.hcaptcha_size || 'normal', [['normal', 'Normal'], ['compact', 'Compact']], function (v) { as.hcaptcha_size = v; })
            : null,
          as.challenge_provider === 'hcaptcha'
            ? labeledInput('hCaptcha Site Key', as.hcaptcha_site_key || '', function (v) { as.hcaptcha_site_key = v; }, Boolean(as.hcaptcha_const))
            : null,
          as.challenge_provider === 'hcaptcha'
            ? labeledInput(
                as.has_hcaptcha_secret ? 'hCaptcha Secret Key (Saved — leave blank to keep)' : 'hCaptcha Secret Key',
                as.hcaptcha_secret_input || '',
                function (v) { as.hcaptcha_secret_input = v; },
                Boolean(as.hcaptcha_const),
                'password'
              )
            : null,
        ]),
        el('div', { className: 'ffa-two-col' }, [
          labeledCheckbox('Minimum Fill Time-Trap (Reject instant bots)', Boolean(as.time_trap_enabled), function (c) { as.time_trap_enabled = c; render(); }),
          labeledInput('Minimum Fill Seconds (1-60)', String(as.min_submit_seconds || 3), function (v) { as.min_submit_seconds = Number(v) || 3; }, !as.time_trap_enabled, 'number'),
          labeledCheckbox('Per-IP Submission Rate Limit', Boolean(as.rate_limit_enabled), function (c) { as.rate_limit_enabled = c; render(); }),
          labeledInput('Max Submissions per Window', String(as.rate_limit_max || 5), function (v) { as.rate_limit_max = Number(v) || 5; }, !as.rate_limit_enabled, 'number'),
          labeledInput('Rate Limit Window (Minutes)', String(as.rate_limit_window_minutes || 10), function (v) { as.rate_limit_window_minutes = Number(v) || 10; }, !as.rate_limit_enabled, 'number'),
          labeledCheckbox('Block Disposable Email Domains', Boolean(as.block_disposable_emails), function (c) { as.block_disposable_emails = c; }),
          labeledCheckbox('Keyword & Link Limit Filter', Boolean(as.keyword_blocklist_enabled), function (c) { as.keyword_blocklist_enabled = c; render(); }),
          labeledInput('Max Links Allowed (0 = unlimited)', String(as.max_links_allowed !== undefined ? as.max_links_allowed : 2), function (v) { as.max_links_allowed = Number(v) || 0; }, !as.keyword_blocklist_enabled, 'number'),
          labeledCheckbox(
            as.akismet_active ? 'Akismet Native Filter (Plugin Detected)' : 'Akismet Native Filter (Install Akismet to activate)',
            Boolean(as.akismet_enabled),
            function (c) { as.akismet_enabled = c; }
          ),
        ]),
        as.keyword_blocklist_enabled
          ? labeledTextarea('Blocked Spam Keywords (comma-separated)', as.blocked_keywords || '', function (v) { as.blocked_keywords = v; })
          : null,
        el('div', { className: 'ffa-row' }, [
          el('button', {
            type: 'button',
            className: 'button button-primary',
            text: 'Save Anti-Spam Settings',
            onClick: function () {
              var payload = Object.assign({}, as);
              if (as.turnstile_secret_input) payload.turnstile_secret_key = as.turnstile_secret_input;
              if (as.hcaptcha_secret_input) payload.hcaptcha_secret_key = as.hcaptcha_secret_input;
              api('/settings/antispam', { method: 'POST', body: payload })
                .then(function (saved) {
                  state.antiSpam = saved;
                  setNotice('success', 'Global Anti-Spam protection settings saved.');
                })
                .catch(function (err) { setNotice('error', err.message); });
            },
          }),
        ]),
      ]),

      el('div', { className: 'ffa-card ffa-stack' }, [
        el('h3', { text: 'Global Google reCAPTCHA Defaults (v2 & v3 — Optional)' }),
        rc.using_constants
          ? el('div', { className: 'ffa-rule-box', text: 'Keys are locked via wp-config.php constants (${constPrefix}_RECAPTCHA_SITE_KEY / ${constPrefix}_RECAPTCHA_SECRET_KEY).' })
          : null,
        labeledCheckbox('Enable Global Google reCAPTCHA Protection (Disabled by Default)', Boolean(rc.enabled), function (c) { rc.enabled = c; render(); }),
        rc.enabled
          ? el('div', { className: 'ffa-two-col' }, [
              labeledSelect('Default Version', rc.version || 'v3', [
                ['v3', 'reCAPTCHA v3 (Score-based)'],
                ['v2_checkbox', 'reCAPTCHA v2 Checkbox'],
                ['v2_invisible', 'reCAPTCHA v2 Invisible'],
              ], function (v) { rc.version = v; render(); }),
              labeledInput('v3 Score Threshold (0.1 - 0.9)', String(rc.score_threshold !== undefined ? rc.score_threshold : 0.5), function (v) { rc.score_threshold = Number(v) || 0.5; }, false, 'number'),
              labeledSelect('Widget Theme', rc.theme || 'light', [['light', 'Light'], ['dark', 'Dark']], function (v) { rc.theme = v; }),
              labeledSelect('Checkbox Size', rc.size || 'normal', [['normal', 'Normal'], ['compact', 'Compact']], function (v) { rc.size = v; }),
              labeledSelect('Badge Position', rc.badge_position || 'bottomright', [['bottomright', 'Bottom Right'], ['bottomleft', 'Bottom Left'], ['inline', 'Inline']], function (v) { rc.badge_position = v; }),
              labeledInput('Google Site Key', rc.site_key || '', function (v) { rc.site_key = v; }, Boolean(rc.using_constants)),
              labeledInput(
                rc.has_secret ? 'Google Secret Key (Saved — leave blank to keep current)' : 'Google Secret Key',
                rc.secret_key_input || '',
                function (v) { rc.secret_key_input = v; },
                Boolean(rc.using_constants),
                'password'
              ),
            ])
          : el('p', { className: 'ffa-muted', text: 'Google reCAPTCHA is disabled globally. Enable above or use per-form overrides in Form Settings -> Anti-Spam.' }),
        el('div', { className: 'ffa-row' }, [
          el('button', {
            type: 'button',
            className: 'button button-primary',
            text: 'Save Google reCAPTCHA Settings',
            onClick: function () {
              var payload = Object.assign({}, rc);
              if (rc.secret_key_input) payload.secret_key = rc.secret_key_input;
              api('/settings/recaptcha', { method: 'POST', body: payload })
                .then(function (saved) {
                  state.recaptcha = saved;
                  setNotice('success', 'Global Google reCAPTCHA settings saved.');
                })
                .catch(function (err) { setNotice('error', err.message); });
            },
          }),
        ]),
      ]),
    ]);
  }

  function renderMailerView() {
    var m = state.mailer;
    if (!m) return el('p', { className: 'ffa-muted', text: 'Loading Mailgun & SMTP settings...' });
    var mgEndpoint = (m.mailgun_region === 'eu' ? 'https://api.eu.mailgun.net' : 'https://api.mailgun.net') + '/v3/' + (m.mailgun_domain || 'mg.example.com') + '/messages';

    return el('div', { className: 'ffa-stack' }, [
      el('div', { className: 'ffa-card ffa-stack' }, [
        el('h3', { text: 'Global Mailgun & Custom SMTP Delivery' }),
        el('div', { className: 'ffa-two-col' }, [
          labeledSelect('Active Mail Transport', m.provider || 'wp_mail', [
            ['mailgun', 'Mailgun REST API v3'],
            ['smtp', 'Custom SMTP (PHPMailer)'],
            ['wp_mail', 'WordPress Default wp_mail()'],
          ], function (v) { m.provider = v; render(); }),
          labeledInput('Default From Name', m.from_name || '', function (v) { m.from_name = v; }),
          labeledInput('Default From Email', m.from_email || '', function (v) { m.from_email = v; }, false, 'email'),
        ]),
        m.provider === 'mailgun'
          ? el('div', { className: 'ffa-two-col' }, [
              labeledSelect('Mailgun Region', m.mailgun_region || 'us', [['us', 'US (api.mailgun.net)'], ['eu', 'EU (api.eu.mailgun.net)']], function (v) { m.mailgun_region = v; render(); }),
              labeledInput('Verified Sending Domain', m.mailgun_domain || '', function (v) { m.mailgun_domain = v; render(); }),
              labeledInput(
                m.has_mailgun_key ? 'Mailgun Private API Key (Saved — leave blank to keep)' : 'Mailgun Private API Key',
                m.mailgun_api_key_input || '',
                function (v) { m.mailgun_api_key_input = v; },
                Boolean(m.mailgun_const),
                'password'
              ),
              labeledInput('Resolved REST Endpoint', mgEndpoint, null, true),
              labeledCheckbox('Track Link Clicks', Boolean(m.mailgun_track_clicks), function (c) { m.mailgun_track_clicks = c; }),
              labeledCheckbox('Track Email Opens', Boolean(m.mailgun_track_opens), function (c) { m.mailgun_track_opens = c; }),
            ])
          : null,
        m.provider === 'smtp'
          ? el('div', { className: 'ffa-two-col' }, [
              labeledInput('SMTP Host', m.smtp_host || '', function (v) { m.smtp_host = v; }),
              labeledSelect('Encryption', m.smtp_encryption || 'tls', [
                ['tls', 'STARTTLS (Port 587)'],
                ['ssl', 'SSL / Implicit TLS (Port 465)'],
                ['none', 'None (Port 25)'],
              ], function (v) {
                m.smtp_encryption = v;
                m.smtp_port = v === 'ssl' ? 465 : v === 'none' ? 25 : 587;
                render();
              }),
              labeledInput('SMTP Port', String(m.smtp_port || 587), function (v) { m.smtp_port = Number(v) || 587; }, false, 'number'),
              labeledInput('SMTP Username', m.smtp_username || '', function (v) { m.smtp_username = v; }),
              labeledInput(
                m.has_smtp_password ? 'SMTP Password (Saved — leave blank to keep)' : 'SMTP Password',
                m.smtp_password_input || '',
                function (v) { m.smtp_password_input = v; },
                Boolean(m.smtp_const),
                'password'
              ),
              labeledCheckbox('Require SMTP Authentication', Boolean(m.smtp_auth), function (c) { m.smtp_auth = c; }),
              labeledCheckbox('Enable Auto-TLS', Boolean(m.smtp_auto_tls), function (c) { m.smtp_auto_tls = c; }),
            ])
          : null,
        el('div', { className: 'ffa-row' }, [
          labeledCheckbox('Force Global From Name & Email', Boolean(m.force_from), function (c) { m.force_from = c; }),
          labeledCheckbox('Automatic Fallback to wp_mail() on Error', Boolean(m.fallback_to_wp_mail), function (c) { m.fallback_to_wp_mail = c; }),
          labeledCheckbox('Store Outgoing Email Delivery Logs', Boolean(m.log_emails), function (c) { m.log_emails = c; }),
        ]),
        el('div', { className: 'ffa-row' }, [
          el('button', {
            type: 'button',
            className: 'button button-primary',
            text: 'Save Mail & SMTP Settings',
            onClick: function () {
              var payload = Object.assign({}, m);
              if (m.mailgun_api_key_input) payload.mailgun_api_key = m.mailgun_api_key_input;
              if (m.smtp_password_input) payload.smtp_password = m.smtp_password_input;
              api('/settings/mailer', { method: 'POST', body: payload })
                .then(function (saved) {
                  state.mailer = saved;
                  setNotice('success', 'Global Mailgun & SMTP settings saved.');
                })
                .catch(function (err) { setNotice('error', err.message); });
            },
          }),
        ]),
      ]),
      el('div', { className: 'ffa-card ffa-stack' }, [
        el('h3', { text: 'Send Test Email' }),
        el('div', { className: 'ffa-row' }, [
          el('input', {
            type: 'email',
            className: 'ffa-input',
            value: state.testEmailTo,
            placeholder: 'admin@example.com',
            onInput: function (e) { state.testEmailTo = e.target.value; },
          }),
          el('button', {
            type: 'button',
            className: 'button',
            text: 'Send Test Email',
            onClick: function () {
              api('/settings/mailer/test', { method: 'POST', body: { to: state.testEmailTo } })
                .then(function (res) {
                  setNotice(res.ok ? 'success' : 'error', res.ok ? 'Test email delivered via ' + res.provider + ' (' + res.status + ').' : 'Test email failed: ' + res.error);
                  loadMailerSettings();
                })
                .catch(function (err) { setNotice('error', err.message); });
            },
          }),
        ]),
      ]),
      el('div', { className: 'ffa-card ffa-stack' }, [
        el('div', { className: 'ffa-canvas-head' }, [
          el('h3', { text: 'Recent Outgoing Email Delivery Log (' + state.mailLogs.length + ')' }),
          el('div', { className: 'ffa-row' }, [
            el('button', { type: 'button', className: 'button button-small', text: 'Refresh', onClick: loadMailerSettings }),
            el('button', {
              type: 'button',
              className: 'button button-small ffa-danger',
              text: 'Clear Logs',
              onClick: function () {
                api('/mail-logs', { method: 'DELETE' }).then(function () {
                  state.mailLogs = [];
                  setNotice('success', 'Cleared email delivery log.');
                });
              },
            }),
          ]),
        ]),
        el('table', { className: 'widefat striped ffa-table' }, [
          el('thead', null, [
            el('tr', null, [
              el('th', { text: 'Sent At' }),
              el('th', { text: 'Provider' }),
              el('th', { text: 'Recipient' }),
              el('th', { text: 'Subject' }),
              el('th', { text: 'Status' }),
              el('th', { text: 'Details' }),
            ]),
          ]),
          el(
            'tbody',
            null,
            state.mailLogs.length
              ? state.mailLogs.map(function (log) {
                  return el('tr', null, [
                    el('td', { className: 'ffa-mono', text: log.sent_at || '' }),
                    el('td', { text: log.provider }),
                    el('td', { className: 'ffa-mono', text: log.recipient }),
                    el('td', { text: log.subject }),
                    el('td', { text: log.status }),
                    el('td', { text: log.error_message || 'Delivered OK' }),
                  ]);
                })
              : [el('tr', null, [el('td', { colSpan: '6', className: 'ffa-empty', text: 'No email delivery logs yet.' })])]
          ),
        ]),
      ]),
    ]);
  }

  function normalizeDriveUrl(raw) {
    var trimmed = String(raw || '').trim();
    if (!trimmed) {
      return { ok: true, url: '', converted: false };
    }
    var parsed;
    try {
      parsed = new URL(trimmed);
    } catch (e) {
      return { ok: false, error: 'Enter a valid HTTPS Google Drive link.' };
    }
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'Manifest URL must use HTTPS.' };
    }
    var host = parsed.hostname.toLowerCase();
    if (
      host !== 'drive.google.com' &&
      host !== 'drive.usercontent.google.com' &&
      host !== 'docs.google.com'
    ) {
      return {
        ok: false,
        error:
          'Manifest URL must be hosted on drive.google.com, drive.usercontent.google.com, or docs.google.com.',
      };
    }
    if (/\\/folders(?:\\/|$)/i.test(parsed.pathname)) {
      return {
        ok: false,
        error: 'Paste a Google Drive manifest file link, not a folder link.',
      };
    }
    var fileId = '';
    var pathMatch = parsed.pathname.match(/\\/(?:file\\/)?d\\/([A-Za-z0-9_-]{10,128})(?:\\/|$)/);
    if (pathMatch && pathMatch[1]) {
      fileId = pathMatch[1];
    } else {
      var qId = parsed.searchParams.get('id');
      if (qId && /^[A-Za-z0-9_-]{10,128}$/.test(qId)) {
        fileId = qId;
      }
    }
    if (!fileId) {
      return {
        ok: false,
        error: 'Could not find a Google Drive file ID in this link.',
      };
    }
    var canonical =
      'https://drive.google.com/uc?export=download&id=' +
      encodeURIComponent(fileId);
    return { ok: true, url: canonical, converted: canonical !== trimmed };
  }

  function normalizeGitHubRepo(raw) {
    var trimmed = String(raw || '').trim();
    if (!trimmed) {
      return { ok: true, repo: '', converted: false };
    }
    var candidate = trimmed;
    var sshMatch = candidate.match(/^git@github\\.com:([^/]+)\\/([^/]+?)(?:\\.git)?$/i);
    if (sshMatch) {
      candidate = sshMatch[1] + '/' + sshMatch[2];
    } else if (/^https?:\\/\\//i.test(candidate)) {
      var parsed;
      try {
        parsed = new URL(candidate);
      } catch (e) {
        return { ok: false, error: 'Enter a valid GitHub repository (owner/repo or https://github.com/owner/repo).' };
      }
      if (parsed.protocol !== 'https:') {
        return { ok: false, error: 'GitHub repository URL must use HTTPS.' };
      }
      var host = parsed.hostname.toLowerCase();
      var segs = parsed.pathname.split('/').filter(Boolean);
      if (host === 'api.github.com') {
        if (segs.length < 3 || segs[0] !== 'repos') {
          return { ok: false, error: 'GitHub API URL must follow https://api.github.com/repos/owner/repo.' };
        }
        candidate = segs[1] + '/' + segs[2];
      } else if (host === 'github.com' || host === 'www.github.com') {
        if (segs.length < 2) {
          return { ok: false, error: 'Include both owner and repository name (e.g. your-org/${slug}).' };
        }
        candidate = segs[0] + '/' + segs[1];
      } else {
        return { ok: false, error: 'Only github.com repository URLs are supported.' };
      }
    } else {
      candidate = candidate.replace(/^\\/+|\\/+$/g, '');
    }
    candidate = candidate.replace(/\\.git$/i, '');
    var parts = candidate.split('/').filter(Boolean);
    if (parts.length !== 2) {
      return { ok: false, error: 'Format must be owner/repo (for example: acme-web/${slug}).' };
    }
    if (
      !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(parts[0]) ||
      !/^[A-Za-z0-9._-]{1,100}$/.test(parts[1]) ||
      parts[1] === '.' ||
      parts[1] === '..'
    ) {
      return { ok: false, error: 'Repository owner or name contains unsupported characters.' };
    }
    var canonical = parts[0] + '/' + parts[1];
    return { ok: true, repo: canonical, converted: canonical !== trimmed };
  }

  function renderUpdatesView() {
    var u = state.updater;
    if (!u) return el('p', { className: 'ffa-muted', text: 'Loading plugin update settings...' });

    var primarySource = u.source === 'github' ? 'github' : 'google_drive';
    var primaryLabel = primarySource === 'github' ? 'GitHub Releases' : 'Google Drive';
    var secondaryLabel = primarySource === 'github' ? 'Google Drive' : 'GitHub Releases';
    var activeLabel = u.active_source === 'github' ? 'GitHub Releases' : 'Google Drive';
    var hasAnyConfigured = Boolean(u.manifest_url) || Boolean(u.github_repo);

    var statusText = u.error
      ? 'Check error: ' + u.error
      : u.update_available
        ? 'Update available: v' + u.remote_version + ' via ' + activeLabel + (u.used_fallback ? ' (fallback)' : '') + ' (installed v' + (u.current_version || PLUGIN_VERSION) + ')'
        : u.remote_version
          ? 'Up to date via ' + activeLabel + (u.used_fallback ? ' (fallback)' : '') + ' (installed v' + (u.current_version || PLUGIN_VERSION) + ' · latest v' + u.remote_version + ')'
          : hasAnyConfigured
            ? 'Ready — click "Check for Updates Now" to query ' + primaryLabel + (u.fallback_to_secondary ? ' (with ' + secondaryLabel + ' fallback).' : '.')
            : 'No update feed configured yet. Add a Google Drive manifest URL or GitHub repository below.';

    function applyNormalizedManifest(rawVal) {
      var res = normalizeDriveUrl(rawVal);
      if (!res.ok) {
        setNotice('error', res.error);
        return false;
      }
      u.manifest_url = res.url;
      if (res.converted) {
        setNotice('success', 'Converted Google Drive share link to direct download URL.');
      }
      return true;
    }

    function applyNormalizedRepo(rawVal) {
      var res = normalizeGitHubRepo(rawVal);
      if (!res.ok) {
        setNotice('error', res.error);
        return false;
      }
      u.github_repo = res.repo;
      if (res.converted) {
        setNotice('success', 'Normalized GitHub repository to ' + res.repo + '.');
      }
      return true;
    }

    return el('div', { className: 'ffa-stack' }, [
      el('div', { className: 'ffa-card ffa-stack' }, [
        el('div', { className: 'ffa-canvas-head' }, [
          el('h3', { text: 'Plugin Release Feeds & Auto-Updates (Google Drive & GitHub Releases)' }),
          el('a', {
            href: PLUGINS_URL,
            className: 'button button-small',
            text: 'Open WordPress Plugins Page',
          }),
        ]),
        el('p', {
          className: 'ffa-muted',
          text: 'Choose Google Drive or GitHub Releases as your primary update source, and optionally enable automatic failover to the secondary source if the primary check fails.',
        }),
        u.using_source_constant || u.using_constant || u.using_repo_constant || u.github_token_const
          ? el('div', {
              className: 'ffa-rule-box',
              text: 'One or more updater settings are locked via wp-config.php constants (${constPrefix}_UPDATE_SOURCE, ${constPrefix}_UPDATE_MANIFEST_URL, ${constPrefix}_GITHUB_REPO, or ${constPrefix}_GITHUB_TOKEN).',
            })
          : null,
        el('div', { className: 'ffa-rule-box' }, [
          el('dl', { className: 'ffa-dl' }, [
            el('dt', { text: 'Installed Version' }),
            el('dd', { className: 'ffa-mono', text: 'v' + (u.current_version || PLUGIN_VERSION) }),
            el('dt', { text: 'Primary / Active Feed' }),
            el('dd', {
              text: primaryLabel + (u.used_fallback ? ' -> Failover active: ' + activeLabel : ' (Active: ' + activeLabel + ')'),
            }),
            el('dt', { text: 'Feed Status' }),
            el('dd', { text: statusText }),
            u.used_fallback && u.primary_error ? el('dt', { text: 'Primary Check Error' }) : null,
            u.used_fallback && u.primary_error ? el('dd', { text: u.primary_error }) : null,
            el('dt', { text: 'Last Checked' }),
            el('dd', { className: 'ffa-mono', text: u.checked_at || 'Not checked yet' }),
            u.sha256 ? el('dt', { text: 'Release SHA-256' }) : null,
            u.sha256 ? el('dd', { className: 'ffa-mono', text: u.sha256 }) : null,
          ]),
        ]),

        el('div', { className: 'ffa-row' }, [
          el('div', { className: 'ffa-field-group', style: { flex: '1', minWidth: '240px' } }, [
            el('label', { className: 'ffa-label', for: 'ffa-updater-source', text: 'Primary Update Source' }),
            el(
              'select',
              {
                id: 'ffa-updater-source',
                className: 'ffa-input',
                value: primarySource,
                disabled: Boolean(u.using_source_constant),
                onChange: function (e) {
                  u.source = e.target.value === 'github' ? 'github' : 'google_drive';
                  render();
                },
              },
              [
                el('option', { value: 'google_drive', text: 'Google Drive Manifest' }),
                el('option', { value: 'github', text: 'GitHub Releases' }),
              ]
            ),
          ]),
          el('div', { className: 'ffa-field-group', style: { flex: '1', minWidth: '240px', alignSelf: 'flex-end' } }, [
            labeledCheckbox(
              'Automatically fall back to ' + secondaryLabel + ' if ' + primaryLabel + ' fails',
              Boolean(u.fallback_to_secondary),
              function (c) {
                u.fallback_to_secondary = c;
                render();
              }
            ),
          ]),
        ]),

        /* Google Drive Section */
        el('div', { className: 'ffa-rule-box ffa-stack' }, [
          el('strong', {
            text: 'Google Drive Feed' + (primarySource === 'google_drive' ? ' (Primary)' : u.fallback_to_secondary ? ' (Fallback)' : ' (Standby)'),
          }),
          el('div', { className: 'ffa-field-group' }, [
            el('div', { className: 'ffa-canvas-head' }, [
              el('label', {
                className: 'ffa-label',
                for: 'ffa-updater-manifest-url',
                text: 'Google Drive Update Manifest URL (HTTPS)',
              }),
              !u.using_constant &&
              u.bundled_manifest_url &&
              u.manifest_url !== u.bundled_manifest_url
                ? el('button', {
                    type: 'button',
                    className: 'button button-link',
                    text: 'Restore Bundled URL',
                    onClick: function () {
                      u.manifest_url = u.bundled_manifest_url;
                      setNotice(
                        'success',
                        'Restored bundled Google Drive manifest URL. Click Save Update Settings to persist.'
                      );
                    },
                  })
                : null,
            ]),
            el('input', {
              id: 'ffa-updater-manifest-url',
              type: 'url',
              className: 'ffa-input ffa-mono',
              value: u.manifest_url || '',
              disabled: Boolean(u.using_constant),
              placeholder: 'https://drive.google.com/file/d/.../view?usp=sharing',
              onInput: function (e) {
                u.manifest_url = e.target.value;
              },
              onPaste: function (e) {
                if (u.using_constant) return;
                var pasted =
                  e.clipboardData && e.clipboardData.getData
                    ? e.clipboardData.getData('text')
                    : '';
                if (pasted) {
                  e.preventDefault();
                  applyNormalizedManifest(pasted);
                }
              },
              onBlur: function (e) {
                if (u.using_constant) return;
                var val = String(e.target.value || '').trim();
                if (!val) return;
                var res = normalizeDriveUrl(val);
                if (res.ok && res.converted) {
                  u.manifest_url = res.url;
                  setNotice(
                    'success',
                    'Converted Google Drive share link to direct download URL.'
                  );
                }
              },
            }),
          ]),
        ]),

        /* GitHub Releases Section */
        el('div', { className: 'ffa-rule-box ffa-stack' }, [
          el('strong', {
            text: 'GitHub Releases Feed' + (primarySource === 'github' ? ' (Primary)' : u.fallback_to_secondary ? ' (Fallback)' : ' (Standby)'),
          }),
          el('div', { className: 'ffa-row' }, [
            el('div', { className: 'ffa-field-group', style: { flex: '1.4', minWidth: '240px' } }, [
              el('div', { className: 'ffa-canvas-head' }, [
                el('label', {
                  className: 'ffa-label',
                  for: 'ffa-updater-github-repo',
                  text: 'GitHub Repository (owner/repo or URL)',
                }),
                !u.using_repo_constant &&
                u.bundled_github_repo &&
                u.github_repo !== u.bundled_github_repo
                  ? el('button', {
                      type: 'button',
                      className: 'button button-link',
                      text: 'Restore Bundled Repo',
                      onClick: function () {
                        u.github_repo = u.bundled_github_repo;
                        setNotice(
                          'success',
                          'Restored bundled GitHub repository. Click Save Update Settings to persist.'
                        );
                      },
                    })
                  : null,
              ]),
              el('input', {
                id: 'ffa-updater-github-repo',
                type: 'text',
                className: 'ffa-input ffa-mono',
                value: u.github_repo || '',
                disabled: Boolean(u.using_repo_constant),
                placeholder: 'your-org/${slug}',
                onInput: function (e) {
                  u.github_repo = e.target.value;
                },
                onPaste: function (e) {
                  if (u.using_repo_constant) return;
                  var pasted =
                    e.clipboardData && e.clipboardData.getData
                      ? e.clipboardData.getData('text')
                      : '';
                  if (pasted) {
                    e.preventDefault();
                    applyNormalizedRepo(pasted);
                  }
                },
                onBlur: function (e) {
                  if (u.using_repo_constant) return;
                  var val = String(e.target.value || '').trim();
                  if (!val) return;
                  var res = normalizeGitHubRepo(val);
                  if (res.ok && res.converted) {
                    u.github_repo = res.repo;
                    setNotice('success', 'Normalized GitHub repository to ' + res.repo + '.');
                  }
                },
              }),
            ]),
            el('div', { className: 'ffa-field-group', style: { flex: '1', minWidth: '200px' } }, [
              el('label', {
                className: 'ffa-label',
                for: 'ffa-updater-github-asset',
                text: 'Release ZIP Asset Name (Optional)',
              }),
              el('input', {
                id: 'ffa-updater-github-asset',
                type: 'text',
                className: 'ffa-input ffa-mono',
                value: u.github_asset_name || '',
                placeholder: '${slug}.zip (auto-detect)',
                onInput: function (e) {
                  u.github_asset_name = e.target.value;
                },
              }),
            ]),
          ]),
          el('div', { className: 'ffa-row' }, [
            el('div', { className: 'ffa-field-group', style: { flex: '1.4', minWidth: '240px' } }, [
              el('label', {
                className: 'ffa-label',
                for: 'ffa-updater-github-token',
                text: 'Private Repo Token (Optional — leave blank for public repos)',
              }),
              el('input', {
                id: 'ffa-updater-github-token',
                type: 'password',
                className: 'ffa-input ffa-mono',
                value: u._github_token_draft || '',
                disabled: Boolean(u.github_token_const),
                placeholder: u.github_token_const
                  ? 'Locked via ${constPrefix}_GITHUB_TOKEN'
                  : u.has_github_token
                    ? 'Token saved (enter a new token to replace)'
                    : 'github_pat_... (Contents: Read-only)',
                onInput: function (e) {
                  u._github_token_draft = e.target.value;
                  u._clear_github_token = false;
                },
              }),
              u.has_github_token && !u.github_token_const
                ? labeledCheckbox('Clear saved private repository token on save', Boolean(u._clear_github_token), function (c) {
                    u._clear_github_token = c;
                    if (c) u._github_token_draft = '';
                  })
                : null,
            ]),
            el('div', { className: 'ffa-field-group', style: { flex: '1', minWidth: '200px', alignSelf: 'flex-end' } }, [
              labeledCheckbox('Include GitHub pre-releases', Boolean(u.github_include_prereleases), function (c) {
                u.github_include_prereleases = c;
              }),
            ]),
          ]),
        ]),

        el('div', { className: 'ffa-row' }, [
          labeledCheckbox('Enable automatic update checks (6-hour transient cache)', Boolean(u.enabled), function (c) { u.enabled = c; }),
          labeledCheckbox('Require SHA-256 checksum verification before installing updates', Boolean(u.verify_sha256), function (c) { u.verify_sha256 = c; }),
        ]),
        el('div', { className: 'ffa-row' }, [
          el('button', {
            type: 'button',
            className: 'button button-primary',
            text: 'Save Update Settings',
            onClick: function () {
              if (!u.using_constant && !applyNormalizedManifest(u.manifest_url || '')) {
                return;
              }
              if (!u.using_repo_constant && !applyNormalizedRepo(u.github_repo || '')) {
                return;
              }
              var payload = {
                enabled: Boolean(u.enabled),
                source: u.source === 'github' ? 'github' : 'google_drive',
                fallback_to_secondary: Boolean(u.fallback_to_secondary),
                manifest_url: u.manifest_url || '',
                github_repo: u.github_repo || '',
                github_asset_name: u.github_asset_name || '',
                github_include_prereleases: Boolean(u.github_include_prereleases),
                verify_sha256: Boolean(u.verify_sha256),
              };
              if (!u.github_token_const && u._clear_github_token) {
                payload.clear_github_token = true;
              } else if (!u.github_token_const && u._github_token_draft) {
                payload.github_token = String(u._github_token_draft).trim();
              }
              api('/settings/updater', {
                method: 'POST',
                body: payload,
              })
                .then(function (saved) {
                  state.updater = saved;
                  setNotice(
                    'success',
                    saved.converted || saved.github_converted
                      ? 'Normalized feed settings and saved plugin updater configuration.'
                      : 'Plugin update settings saved.'
                  );
                })
                .catch(function (err) { setNotice('error', err.message); });
            },
          }),
          el('button', {
            type: 'button',
            className: 'button',
            disabled: !CAN_UPDATE_PLUGINS || state.checkingUpdates,
            text: state.checkingUpdates ? 'Checking for Updates...' : 'Check for Updates Now',
            onClick: function () {
              state.checkingUpdates = true;
              render();
              api('/updater/check', { method: 'POST' })
                .then(function (res) {
                  state.updater = res;
                  var srcName = res.active_source === 'github' ? 'GitHub Releases' : 'Google Drive';
                  if (res.error) {
                    setNotice('error', 'Update check failed: ' + res.error);
                  } else if (res.update_available) {
                    setNotice('success', 'Version ' + res.remote_version + ' is available via ' + srcName + (res.used_fallback ? ' (automatic fallback)' : '') + '. Open Plugins -> Installed Plugins to update.');
                  } else {
                    setNotice('success', 'Checked ' + srcName + (res.used_fallback ? ' (automatic fallback)' : '') + ': you are running the latest version (v' + (res.current_version || PLUGIN_VERSION) + ').');
                  }
                })
                .catch(function (err) { setNotice('error', err.message); })
                .finally(function () {
                  state.checkingUpdates = false;
                  render();
                });
            },
          }),
        ]),
      ]),
      u.changelog
        ? el('div', { className: 'ffa-card ffa-stack' }, [
            el('h3', { text: 'Latest Remote Release Notes (' + (u.remote_version ? 'v' + u.remote_version : 'Release') + ')' }),
            el('p', { text: u.changelog }),
          ])
        : null,
    ]);
  }

  function labeledInput(label, value, onInput, disabled, type) {
    return el('label', { className: 'ffa-field-group' }, [
      el('span', { className: 'ffa-label', text: label }),
      el('input', {
        type: type || 'text',
        className: 'ffa-input',
        value: value,
        disabled: Boolean(disabled),
        onInput: onInput ? function (e) { onInput(e.target.value); } : null,
      }),
    ]);
  }

  function labeledTextarea(label, value, onInput) {
    return el('label', { className: 'ffa-field-group' }, [
      el('span', { className: 'ffa-label', text: label }),
      el('textarea', {
        className: 'ffa-textarea',
        rows: '3',
        value: value,
        onInput: onInput ? function (e) { onInput(e.target.value); } : null,
      }),
    ]);
  }

  function labeledSelect(label, value, options, onChange) {
    return el('label', { className: 'ffa-field-group' }, [
      el('span', { className: 'ffa-label', text: label }),
      el(
        'select',
        {
          className: 'ffa-select',
          value: value,
          onChange: onChange ? function (e) { onChange(e.target.value); } : null,
        },
        options.map(function (opt) {
          return el('option', { value: opt[0], text: opt[1], selected: String(opt[0]) === String(value) });
        })
      ),
    ]);
  }

  function labeledCheckbox(label, checked, onChange) {
    return el('label', { className: 'ffa-check' }, [
      el('input', {
        type: 'checkbox',
        checked: Boolean(checked),
        onChange: onChange ? function (e) { onChange(Boolean(e.target.checked)); } : null,
      }),
      el('span', { text: label }),
    ]);
  }

  function render() {
    var root = document.getElementById('formaforge-wp-admin-root');
    if (!root) return;
    while (root.firstChild) root.removeChild(root.firstChild);

    var viewEl = null;
    if (state.route === 'forms') viewEl = renderFormsView();
    else if (state.route === 'builder') viewEl = renderBuilderView();
    else if (state.route === 'entries') viewEl = renderEntriesView();
    else if (state.route === 'import-export') viewEl = renderImportExportView();
    else if (state.route === 'recaptcha') viewEl = renderRecaptchaView();
    else if (state.route === 'mailer') viewEl = renderMailerView();
    else if (state.route === 'updates') viewEl = renderUpdatesView();

    root.appendChild(
      el('div', { className: 'ffa-shell' }, [
        renderNav(),
        renderNotice(),
        state.loading ? el('div', { className: 'ffa-loading', text: 'Syncing with WordPress...' }) : null,
        viewEl,
      ])
    );
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (!document.getElementById('formaforge-wp-admin-root')) return;
    navigate(state.route);
  });
})();
`;
}

export function generateWpAdminAppCss(): string {
  return `.ffa-shell { max-width: 1400px; margin: 16px 20px 32px 0; color: #1d2327; }
.ffa-topbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; background: #fff; border: 1px solid #dcdcde; border-radius: 6px; padding: 12px 16px; margin-bottom: 16px; }
.ffa-brand { display: flex; align-items: baseline; gap: 10px; font-size: 15px; }
.ffa-muted { color: #646970; font-size: 12px; }
.ffa-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
.ffa-tabs { display: flex; flex-wrap: wrap; gap: 6px; }
.ffa-tab { background: transparent; border: 1px solid transparent; border-radius: 4px; padding: 7px 12px; font-size: 13px; font-weight: 500; color: #2c3338; cursor: pointer; white-space: nowrap; }
.ffa-tab:hover { background: #f0f0f1; }
.ffa-tab.is-active { background: #2271b1; color: #fff; }
.ffa-notice { display: flex; justify-content: space-between; align-items: center; padding: 10px 14px; border-radius: 6px; margin-bottom: 14px; font-size: 13px; border: 1px solid #c3c4c7; background: #fff; }
.ffa-notice.is-success { border-color: #00a32a; background: #edfaef; color: #00450c; }
.ffa-notice.is-error { border-color: #d63638; background: #fcf0f1; color: #8a2424; }
.ffa-loading { font-size: 12px; color: #646970; margin-bottom: 10px; }
.ffa-section { display: flex; flex-direction: column; gap: 14px; }
.ffa-toolbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; background: #fff; border: 1px solid #dcdcde; border-radius: 6px; padding: 10px 14px; }
.ffa-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.ffa-stack { display: flex; flex-direction: column; gap: 12px; }
.ffa-card { background: #fff; border: 1px solid #dcdcde; border-radius: 6px; padding: 16px; }
.ffa-card h3 { margin: 0 0 8px; font-size: 15px; }
.ffa-input, .ffa-select, .ffa-textarea { padding: 6px 10px; border: 1px solid #8c8f94; border-radius: 4px; font-size: 13px; background: #fff; color: #1d2327; min-height: 34px; box-sizing: border-box; width: 100%; }
.ffa-toolbar .ffa-input, .ffa-toolbar .ffa-select { width: auto; min-width: 190px; }
.ffa-input-sm { max-width: 84px; }
.ffa-field-group { display: flex; flex-direction: column; gap: 4px; }
.ffa-label { font-size: 12px; font-weight: 600; color: #1d2327; }
.ffa-check { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; cursor: pointer; }
.ffa-table { display: block; width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; }
.ffa-table td, .ffa-table th { vertical-align: middle; }
.ffa-table tr.is-selected { background: #f0f6fc !important; }
.ffa-title-btn, .ffa-link-btn { background: none; border: 0; color: #2271b1; cursor: pointer; font-weight: 600; padding: 2px 4px; font-size: 13px; }
.ffa-title-btn:hover, .ffa-link-btn:hover { text-decoration: underline; }
.ffa-actions-cell { display: flex; flex-wrap: wrap; gap: 6px; }
.ffa-danger { color: #b32d2e !important; border-color: #d63638 !important; }
.ffa-dirty { font-size: 12px; font-weight: 600; color: #996800; }
.ffa-empty { text-align: center; color: #646970; padding: 24px 12px; }
.ffa-builder-grid { display: grid; grid-template-columns: 240px 1fr 320px; gap: 16px; align-items: start; }
.ffa-palette-group { margin-top: 10px; }
.ffa-palette-title { font-size: 11px; font-weight: 600; color: #646970; margin-bottom: 6px; }
.ffa-palette-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.ffa-palette-btn { text-align: left; background: #f6f7f7; border: 1px solid #dcdcde; border-radius: 4px; padding: 7px 8px; min-height: 36px; font-size: 12px; cursor: pointer; color: #1d2327; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ffa-palette-btn:hover { background: #f0f6fc; border-color: #2271b1; }
.ffa-canvas-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 12px; }
.ffa-canvas-grid { display: grid; grid-template-columns: repeat(12, 1fr); gap: 10px; }
.ffa-field-card { border: 1px solid #dcdcde; border-radius: 6px; padding: 10px 12px; cursor: pointer; background: #fff; min-width: 0; }
.ffa-field-card.is-full { grid-column: span 12; }
.ffa-field-card.is-half { grid-column: span 6; }
.ffa-field-card.is-third { grid-column: span 4; }
.ffa-field-card.is-selected { border-color: #2271b1; background: #f0f6fc; }
.ffa-field-meta { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 4px; }
.ffa-field-btns { display: flex; gap: 4px; }
.ffa-mini-btn { border: 1px solid #c3c4c7; background: #fff; border-radius: 3px; padding: 4px 8px; min-height: 28px; font-size: 11px; cursor: pointer; }
.ffa-field-label { font-weight: 600; font-size: 13px; }
.ffa-field-note { margin-top: 4px; font-size: 11px; color: #2271b1; }
.ffa-subtabs { display: flex; flex-wrap: wrap; gap: 4px; border-bottom: 1px solid #dcdcde; padding-bottom: 8px; margin-bottom: 10px; }
.ffa-subtab { border: 1px solid transparent; background: #f6f7f7; border-radius: 4px; padding: 6px 10px; min-height: 34px; font-size: 12px; cursor: pointer; color: #2c3338; }
.ffa-subtab.is-active { background: #2271b1; color: #fff; }
.ffa-choice-card { display: grid; grid-template-columns: 1fr 1fr 74px auto; gap: 6px; align-items: center; }
.ffa-rule-box { border: 1px solid #dcdcde; border-radius: 6px; padding: 10px; background: #f9f9f9; display: flex; flex-direction: column; gap: 8px; }
.ffa-entries-grid { display: grid; grid-template-columns: 1.15fr 1fr; gap: 16px; align-items: start; }
.ffa-two-col { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.ffa-dl { display: grid; grid-template-columns: 140px 1fr; gap: 6px 12px; margin: 0; font-size: 13px; }
.ffa-dl dt { font-weight: 600; color: #646970; }
.ffa-dl dd { margin: 0; word-break: break-word; }
.ffa-repeater-table { margin-top: 4px; font-size: 12px; }
.ffa-repeater-table th, .ffa-repeater-table td { padding: 4px 6px !important; }
@media (max-width: 1100px) { .ffa-builder-grid { grid-template-columns: 1fr; } .ffa-entries-grid, .ffa-two-col { grid-template-columns: 1fr; } }
@media (max-width: 782px) { .ffa-shell { margin: 12px 12px 24px 0; } .ffa-tab { min-height: 38px; padding: 8px 12px; } .ffa-mini-btn { min-height: 34px; padding: 5px 9px; } }
@media (max-width: 640px) { .ffa-field-card.is-half, .ffa-field-card.is-third { grid-column: span 12; } .ffa-toolbar .ffa-input, .ffa-toolbar .ffa-select { min-width: 0; width: 100%; } .ffa-dl { grid-template-columns: 1fr; } .ffa-choice-card { grid-template-columns: 1fr 1fr; } }
`;
}
