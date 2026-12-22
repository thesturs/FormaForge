/**
 * Generates zero-build WordPress frontend runtime assets (JS & CSS)
 * and the WordPress 6.8 Block API v3 Gutenberg Block editor script + server render callback.
 */

export function generateWpFrontendJs(prefix: string): string {
  return `(function () {
  'use strict';

  function evalSafeMath(expr) {
    var tokens = String(expr || '').match(/\\d+(?:\\.\\d+)?|[()+\\-*/]/g) || [];
    var idx = 0;
    function peek() { return tokens[idx]; }
    function next() { return tokens[idx++]; }
    function parseExpr() {
      var left = parseTerm();
      while (peek() === '+' || peek() === '-') {
        var op = next();
        var right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }
    function parseTerm() {
      var left = parseFactor();
      while (peek() === '*' || peek() === '/') {
        var op = next();
        var right = parseFactor();
        left = op === '*' ? left * right : right === 0 ? 0 : left / right;
      }
      return left;
    }
    function parseFactor() {
      if (peek() === '-') { next(); return -parseFactor(); }
      if (peek() === '+') { next(); return parseFactor(); }
      if (peek() === '(') {
        next();
        var v = parseExpr();
        if (peek() === ')') next();
        return v;
      }
      var tok = next();
      var n = parseFloat(tok);
      return isFinite(n) ? n : 0;
    }
    if (!tokens.length) return 0;
    var out = parseExpr();
    return isFinite(out) ? Math.round(out * 100) / 100 : 0;
  }

  function readFormValues(form, schema) {
    var values = {};
    var fields = (schema && schema.fields) || [];
    fields.forEach(function (field) {
      if (!field || !field.id) return;
      if (field.type === 'checkbox') {
        var checked = form.querySelectorAll('input[name="fields[' + field.id + '][]"]:checked');
        values[field.id] = Array.prototype.map.call(checked, function (el) { return el.value; });
      } else if (field.type === 'radio' || field.type === 'rating') {
        var sel = form.querySelector('input[name="fields[' + field.id + ']"]:checked');
        values[field.id] = sel ? sel.value : '';
      } else if (field.type === 'consent') {
        var box = form.querySelector('input[name="fields[' + field.id + ']"]');
        values[field.id] = box && box.checked ? 'true' : '';
      } else if (field.type === 'multiselect') {
        var multi = form.querySelector('select[name="fields[' + field.id + '][]"]');
        values[field.id] = multi
          ? Array.prototype.filter.call(multi.options, function (o) { return o.selected; }).map(function (o) { return o.value; })
          : [];
      } else if (field.type === 'repeater') {
        var repWrap = form.querySelector('.ff-repeater[data-field-id="' + field.id + '"]');
        var rows = [];
        if (repWrap) {
          var rowEls = repWrap.querySelectorAll('.ff-repeater-rows > .ff-repeater-row');
          Array.prototype.forEach.call(rowEls, function (rowEl) {
            var rowObj = {};
            var subInputs = rowEl.querySelectorAll('[data-sub-id]');
            Array.prototype.forEach.call(subInputs, function (inp) {
              var subId = inp.getAttribute('data-sub-id');
              if (subId) rowObj[subId] = inp.value || '';
            });
            rows.push(rowObj);
          });
        }
        values[field.id] = rows;
      } else {
        var el = form.querySelector('[name="fields[' + field.id + ']"]');
        values[field.id] = el ? el.value : '';
      }
    });
    return values;
  }

  function isRepeaterArray(val) {
    return Array.isArray(val) && val.length > 0 && typeof val[0] === 'object' && val[0] !== null;
  }

  function isRowFilled(row) {
    if (!row || typeof row !== 'object') return false;
    return Object.keys(row).some(function (k) { return String(row[k] || '').trim() !== ''; });
  }

  function flattenRepeaterText(rows) {
    return rows.filter(isRowFilled).map(function (row) {
      return Object.keys(row).map(function (k) { return String(row[k] || '').trim(); }).filter(Boolean).join(' ');
    }).join(' | ').toLowerCase();
  }

  function evalRule(rule, values) {
    var raw = values[rule.fieldId];
    if (isRepeaterArray(raw)) {
      var filledCount = raw.filter(isRowFilled).length;
      var repStr = flattenRepeaterText(raw);
      var repTarget = String(rule.value == null ? '' : rule.value).trim().toLowerCase();
      switch (rule.operator) {
        case 'is': return String(filledCount) === repTarget || repStr === repTarget;
        case 'is_not': return String(filledCount) !== repTarget && repStr !== repTarget;
        case 'contains': return repStr.indexOf(repTarget) !== -1;
        case 'not_contains': return repStr.indexOf(repTarget) === -1;
        case 'greater_than': return filledCount > parseFloat(repTarget);
        case 'less_than': return filledCount < parseFloat(repTarget);
        case 'is_empty': return filledCount === 0;
        case 'is_not_empty': return filledCount > 0;
        default: return true;
      }
    }
    var list = Array.isArray(raw) ? raw : [String(raw == null ? '' : raw)];
    var str = list.join(', ').trim().toLowerCase();
    var target = String(rule.value == null ? '' : rule.value).trim().toLowerCase();

    switch (rule.operator) {
      case 'is':
        return Array.isArray(raw)
          ? raw.some(function (v) { return String(v).trim().toLowerCase() === target; })
          : str === target;
      case 'is_not':
        return Array.isArray(raw)
          ? !raw.some(function (v) { return String(v).trim().toLowerCase() === target; })
          : str !== target;
      case 'contains':
        return str.indexOf(target) !== -1;
      case 'not_contains':
        return str.indexOf(target) === -1;
      case 'greater_than':
        return parseFloat(str) > parseFloat(target);
      case 'less_than':
        return parseFloat(str) < parseFloat(target);
      case 'is_empty':
        return str === '';
      case 'is_not_empty':
        return str !== '';
      default:
        return true;
    }
  }

  function isFieldVisible(field, values) {
    var cl = field.conditionalLogic;
    if (!cl || !cl.enabled || !Array.isArray(cl.rules) || !cl.rules.length) {
      return true;
    }
    var matched = cl.logicType === 'any'
      ? cl.rules.some(function (r) { return evalRule(r, values); })
      : cl.rules.every(function (r) { return evalRule(r, values); });
    return cl.action === 'hide' ? !matched : matched;
  }

  function extractNumeric(field, rawVal) {
    if (!field) return 0;
    if (field.type === 'repeater') {
      return Array.isArray(rawVal) ? rawVal.filter(isRowFilled).length : 0;
    }
    if (field.type === 'product') return parseFloat(field.unitPrice || 0) || 0;
    if (Array.isArray(field.choices) && field.choices.length) {
      var selected = Array.isArray(rawVal) ? rawVal : [String(rawVal || '')];
      var sum = 0;
      selected.forEach(function (val) {
        var match = field.choices.find(function (c) { return String(c.value) === String(val); });
        if (match && match.price !== undefined && match.price !== null && match.price !== '') {
          sum += parseFloat(match.price) || 0;
        }
      });
      return sum;
    }
    var n = parseFloat(Array.isArray(rawVal) ? rawVal[0] : rawVal);
    return isFinite(n) ? n : 0;
  }

  function updateDynamicFormState(form, schema) {
    if (!schema || !Array.isArray(schema.fields)) return;
    var values = readFormValues(form, schema);
    var fieldsById = {};
    schema.fields.forEach(function (f) { fieldsById[f.id] = f; });

    schema.fields.forEach(function (field) {
      var wrapper = form.querySelector('.ff-field[data-field-id="' + field.id + '"]');
      if (!wrapper) return;
      var visible = isFieldVisible(field, values);
      wrapper.style.display = visible ? '' : 'none';
      wrapper.setAttribute('aria-hidden', visible ? 'false' : 'true');
      var inputs = wrapper.querySelectorAll('input, select, textarea');
      Array.prototype.forEach.call(inputs, function (inp) {
        if (!visible) {
          if (inp.hasAttribute('required')) {
            inp.setAttribute('data-ff-was-required', '1');
            inp.removeAttribute('required');
          }
        } else if (inp.getAttribute('data-ff-was-required') === '1') {
          inp.setAttribute('required', 'required');
        }
      });
    });

    schema.fields.forEach(function (field) {
      if (field.type !== 'calculation' || !field.calculationFormula) return;
      var substituted = String(field.calculationFormula).replace(/\\{([^}]+)\\}/g, function (_, tok) {
        var parts = tok.split(':');
        var fid = parts[parts.length - 1].trim();
        var ref = fieldsById[fid];
        if (!ref || !isFieldVisible(ref, values)) return '0';
        return String(extractNumeric(ref, values[fid]));
      });
      var total = evalSafeMath(substituted);
      var outEl = form.querySelector('[data-ff-calc-display="' + field.id + '"]');
      var hiddenEl = form.querySelector('input[name="fields[' + field.id + ']"]');
      var prefix = field.currencyPrefix || '$';
      if (outEl) outEl.textContent = prefix + total.toFixed(2);
      if (hiddenEl) hiddenEl.value = total.toFixed(2);
    });
  }

  function setupPagination(form) {
    var pages = form.querySelectorAll('.ff-page');
    if (pages.length <= 1) return;
    var current = 0;
    var progressFill = form.querySelector('.ff-progress-fill');
    var progressLabel = form.querySelector('.ff-progress-label');

    function showPage(index) {
      current = Math.max(0, Math.min(pages.length - 1, index));
      Array.prototype.forEach.call(pages, function (page, i) {
        page.style.display = i === current ? '' : 'none';
      });
      if (progressFill) {
        progressFill.style.width = Math.round(((current + 1) / pages.length) * 100) + '%';
      }
      if (progressLabel) {
        progressLabel.textContent = 'Step ' + (current + 1) + ' of ' + pages.length;
      }
    }

    form.addEventListener('click', function (ev) {
      var nextBtn = ev.target.closest('.ff-page-next');
      if (nextBtn) {
        ev.preventDefault();
        var activePage = pages[current];
        var requiredInputs = activePage.querySelectorAll('[required]');
        for (var i = 0; i < requiredInputs.length; i++) {
          if (!requiredInputs[i].checkValidity()) {
            requiredInputs[i].reportValidity();
            return;
          }
        }
        showPage(current + 1);
      }
      var prevBtn = ev.target.closest('.ff-page-prev');
      if (prevBtn) {
        ev.preventDefault();
        showPage(current - 1);
      }
    });

    showPage(0);
  }

  function postForm(form, statusEl, submitBtn) {
    var data = new FormData(form);
    data.append('action', '${prefix}_submit');

    fetch(window.FormaForgeRuntime.ajaxUrl, {
      method: 'POST',
      credentials: 'same-origin',
      body: data,
    })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res.success && res.data && res.data.redirect_url) {
          window.location.assign(res.data.redirect_url);
          return;
        }
        if (statusEl) {
          statusEl.textContent = res.data && res.data.message ? res.data.message : 'Submitted.';
          statusEl.className = 'ff-status ' + (res.success ? 'ff-success' : 'ff-error');
        }
        if (res.success) {
          form.reset();
          if (window.grecaptcha && typeof window.grecaptcha.reset === 'function') {
            try { window.grecaptcha.reset(); } catch (e) {}
          }
        }
      })
      .catch(function () {
        if (statusEl) {
          statusEl.textContent = 'Network error. Please try again.';
          statusEl.className = 'ff-status ff-error';
        }
      })
      .finally(function () {
        if (submitBtn) submitBtn.disabled = false;
      });
  }

  function setupRepeaters(form, schema) {
    var repeaters = form.querySelectorAll('.ff-repeater');
    Array.prototype.forEach.call(repeaters, function (rep) {
      var rowsWrap = rep.querySelector('.ff-repeater-rows');
      var tpl = rep.querySelector('template.ff-repeater-tpl');
      var addBtn = rep.querySelector('.ff-repeater-add');
      var countEl = rep.querySelector('.ff-repeater-count');
      if (!rowsWrap || !tpl) return;

      var minRows = Math.max(1, parseInt(rep.getAttribute('data-min-rows') || '1', 10) || 1);
      var maxRows = Math.max(minRows, parseInt(rep.getAttribute('data-max-rows') || '20', 10) || 20);
      var nextIndex = rowsWrap.querySelectorAll('.ff-repeater-row').length;

      function syncRepeaterControls() {
        var rowEls = rowsWrap.querySelectorAll('.ff-repeater-row');
        var total = rowEls.length;
        Array.prototype.forEach.call(rowEls, function (rowEl, idx) {
          var badge = rowEl.querySelector('.ff-repeater-row-num');
          if (badge) badge.textContent = 'Row ' + (idx + 1);
          var rmBtn = rowEl.querySelector('.ff-repeater-remove');
          if (rmBtn) rmBtn.disabled = total <= minRows;
        });
        if (addBtn) addBtn.disabled = total >= maxRows;
        if (countEl) countEl.textContent = total + ' / ' + maxRows + ' rows';
      }

      if (addBtn) {
        addBtn.addEventListener('click', function () {
          if (rowsWrap.querySelectorAll('.ff-repeater-row').length >= maxRows) return;
          var idx = nextIndex++;
          var frag = tpl.content.cloneNode(true);
          var named = frag.querySelectorAll('[name], [id], [for]');
          Array.prototype.forEach.call(named, function (node) {
            if (node.hasAttribute('name')) {
              node.setAttribute('name', node.getAttribute('name').replace(/__INDEX__/g, String(idx)));
            }
            if (node.hasAttribute('id')) {
              node.setAttribute('id', node.getAttribute('id').replace(/__INDEX__/g, String(idx)));
            }
            if (node.hasAttribute('for')) {
              node.setAttribute('for', node.getAttribute('for').replace(/__INDEX__/g, String(idx)));
            }
          });
          rowsWrap.appendChild(frag);
          syncRepeaterControls();
          updateDynamicFormState(form, schema);
        });
      }

      rowsWrap.addEventListener('click', function (ev) {
        var rmBtn = ev.target.closest('.ff-repeater-remove');
        if (!rmBtn) return;
        if (rowsWrap.querySelectorAll('.ff-repeater-row').length <= minRows) return;
        var rowEl = rmBtn.closest('.ff-repeater-row');
        if (rowEl) {
          rowEl.remove();
          syncRepeaterControls();
          updateDynamicFormState(form, schema);
        }
      });

      syncRepeaterControls();
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('form.ff-form').forEach(function (form) {
      var schema = null;
      try {
        var raw = form.getAttribute('data-ff-schema');
        if (raw) schema = JSON.parse(raw);
      } catch (e) {}

      setupPagination(form);
      setupRepeaters(form, schema);
      updateDynamicFormState(form, schema);

      form.addEventListener('input', function () { updateDynamicFormState(form, schema); });
      form.addEventListener('change', function () { updateDynamicFormState(form, schema); });

      form.addEventListener('submit', function (event) {
        event.preventDefault();
        var statusEl = form.querySelector('.ff-status');
        var submitBtn = form.querySelector('.ff-submit-btn');
        var rcVersion = form.getAttribute('data-recaptcha-version') || 'none';
        var rcAction = form.getAttribute('data-recaptcha-action') || 'submit';
        if (submitBtn) submitBtn.disabled = true;

        if (rcVersion === 'v3' && window.grecaptcha && window.FormaForgeRuntime.recaptchaKey) {
          window.grecaptcha.ready(function () {
            window.grecaptcha
              .execute(window.FormaForgeRuntime.recaptchaKey, { action: rcAction })
              .then(function (token) {
                var hidden = form.querySelector('.ff-recaptcha-token');
                if (hidden) hidden.value = token;
                postForm(form, statusEl, submitBtn);
              });
          });
          return;
        }

        postForm(form, statusEl, submitBtn);
      });
    });
  });
})();
`;
}

export function generateWpFrontendCss(): string {
  return `.ff-block-wrap { --ff-accent: #2563eb; --ff-surface: transparent; --ff-radius: 8px; --ff-pad: 0px; }
.ff-block-wrap .ff-form { max-width: 100%; margin: 0; }
.ff-block-wrap.ff-theme-card { background: var(--ff-surface, #ffffff); border: 1px solid #cbd5e1; border-radius: var(--ff-radius, 8px); padding: var(--ff-pad, 24px); }
.ff-block-wrap.ff-theme-minimal { background: var(--ff-surface, transparent); padding: var(--ff-pad, 0px); }
.ff-block-wrap.ff-theme-minimal .ff-field input[type="text"],
.ff-block-wrap.ff-theme-minimal .ff-field input[type="email"],
.ff-block-wrap.ff-theme-minimal .ff-field input[type="tel"],
.ff-block-wrap.ff-theme-minimal .ff-field input[type="url"],
.ff-block-wrap.ff-theme-minimal .ff-field input[type="number"],
.ff-block-wrap.ff-theme-minimal .ff-field input[type="date"],
.ff-block-wrap.ff-theme-minimal .ff-field input[type="time"],
.ff-block-wrap.ff-theme-minimal .ff-field select,
.ff-block-wrap.ff-theme-minimal .ff-field textarea { border-top: 0; border-left: 0; border-right: 0; border-radius: 0; background: transparent; padding-left: 0; }
.ff-form { max-width: 760px; margin: 1.5rem 0; font-family: inherit; color: #0f172a; }
.ff-form-title { margin: 0 0 0.35rem; font-size: 1.5rem; font-weight: 700; }
.ff-form-desc { margin: 0 0 1.25rem; font-size: 0.9375rem; color: #475569; }
.ff-progress-wrap { margin-bottom: 1.25rem; }
.ff-progress-label { font-size: 0.75rem; font-weight: 600; color: #475569; margin-bottom: 0.375rem; }
.ff-progress-track { height: 6px; width: 100%; background: #e2e8f0; border-radius: 999px; overflow: hidden; }
.ff-progress-fill { height: 100%; background: var(--ff-accent, #2563eb); transition: width 180ms ease; }
.ff-fields-grid { display: grid; grid-template-columns: repeat(12, 1fr); gap: 1rem; }
.ff-field { grid-column: span 12; display: flex; flex-direction: column; gap: 0.375rem; }
.ff-width-half { grid-column: span 6; }
.ff-width-third { grid-column: span 4; }
.ff-field > label, .ff-field-legend { font-size: 0.875rem; font-weight: 600; color: #1e293b; }
.ff-field-desc { font-size: 0.75rem; color: #64748b; margin: 0; }
.ff-field input[type="text"], .ff-field input[type="email"], .ff-field input[type="tel"], .ff-field input[type="url"], .ff-field input[type="number"], .ff-field input[type="date"], .ff-field input[type="time"], .ff-field select, .ff-field textarea {
  padding: 0.625rem 0.75rem; border: 1px solid #cbd5e1; border-radius: var(--ff-radius, 6px); font-size: 0.9375rem; background: #fff; color: #0f172a;
}
.ff-choice-list { display: flex; flex-direction: column; gap: 0.4rem; }
.ff-choice-item { display: flex; align-items: center; gap: 0.5rem; font-size: 0.9rem; font-weight: 400; cursor: pointer; }
.ff-rating-row { display: flex; gap: 0.5rem; flex-wrap: wrap; }
.ff-rating-item { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.35rem 0.65rem; border: 1px solid #cbd5e1; border-radius: var(--ff-radius, 6px); cursor: pointer; font-size: 0.875rem; }
.ff-calc-box { padding: 0.875rem 1rem; border: 1px solid #cbd5e1; border-radius: var(--ff-radius, 8px); background: #f8fafc; }
.ff-calc-value { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 1.375rem; font-weight: 700; margin-top: 0.25rem; font-variant-numeric: tabular-nums; }
.ff-section-head { border-top: 1px solid #e2e8f0; padding-top: 1rem; margin-top: 0.25rem; }
.ff-section-head h4 { margin: 0; font-size: 1.05rem; font-weight: 700; }
.ff-html-block { padding: 0.75rem 1rem; background: #f8fafc; border-radius: var(--ff-radius, 6px); font-size: 0.875rem; color: #334155; }
.ff-recaptcha-editor-notice { padding: 0.65rem 0.85rem; border: 1px dashed #94a3b8; border-radius: var(--ff-radius, 6px); background: #f8fafc; font-size: 0.8125rem; color: #334155; }
.ff-page-actions { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; margin-top: 1.25rem; }
.ff-submit-btn, .ff-page-next { padding: 0.7rem 1.35rem; background: var(--ff-accent, #2563eb); color: #fff; border: 0; border-radius: var(--ff-radius, 6px); font-weight: 600; cursor: pointer; font-size: 0.9rem; }
.ff-page-prev { padding: 0.7rem 1.2rem; background: #fff; color: #334155; border: 1px solid #cbd5e1; border-radius: var(--ff-radius, 6px); font-weight: 600; cursor: pointer; font-size: 0.9rem; }
.ff-submit-btn:disabled { opacity: 0.65; cursor: not-allowed; }
.ff-hp { position: absolute; left: -9999px; opacity: 0; height: 0; overflow: hidden; }
.ff-repeater { display: flex; flex-direction: column; gap: 0.625rem; }
.ff-repeater-rows { display: flex; flex-direction: column; gap: 0.625rem; }
.ff-repeater-row { border: 1px solid #cbd5e1; border-radius: var(--ff-radius, 8px); padding: 0.75rem; background: #f8fafc; }
.ff-repeater-row-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem; }
.ff-repeater-row-num { font-size: 0.75rem; font-weight: 600; color: #475569; }
.ff-repeater-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.625rem; }
.ff-repeater-sub { display: flex; flex-direction: column; gap: 0.25rem; }
.ff-repeater-sub label { font-size: 0.75rem; font-weight: 600; color: #334155; }
.ff-repeater-footer { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; margin-top: 0.25rem; }
.ff-repeater-add { padding: 0.45rem 0.9rem; background: #fff; color: #1e293b; border: 1px solid #94a3b8; border-radius: var(--ff-radius, 6px); font-size: 0.8125rem; font-weight: 600; cursor: pointer; }
.ff-repeater-add:hover:not(:disabled) { background: #f1f5f9; }
.ff-repeater-add:disabled { opacity: 0.5; cursor: not-allowed; }
.ff-repeater-remove { padding: 0.2rem 0.55rem; background: #fff; color: #b91c1c; border: 1px solid #fecaca; border-radius: 4px; font-size: 0.75rem; font-weight: 600; cursor: pointer; }
.ff-repeater-remove:disabled { opacity: 0.4; cursor: not-allowed; }
.ff-repeater-count { font-size: 0.75rem; color: #64748b; font-variant-numeric: tabular-nums; }
.ff-status { margin-top: 0.875rem; font-size: 0.875rem; font-weight: 500; }
.ff-success { color: #15803d; }
.ff-error { color: #b91c1c; }
@media (max-width: 640px) { .ff-width-half, .ff-width-third { grid-column: span 12; } }
`;
}

export function generateWpBlockEditorCss(): string {
  return `.ff-block-editor-shell { border: 1px solid #dcdcde; border-radius: 6px; background: #ffffff; overflow: hidden; }
.ff-block-editor-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 12px; background: #f6f7f7; border-bottom: 1px solid #dcdcde; font-size: 12px; color: #1d2327; }
.ff-block-editor-meta { color: #50575e; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; }
.ff-block-editor-preview { position: relative; padding: 16px; }
.ff-block-editor-preview .ff-form { pointer-events: none; user-select: none; }
.ff-block-editor-loading { display: flex; align-items: center; gap: 8px; padding: 20px; font-size: 13px; color: #50575e; }
.ff-block-editor-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
`;
}

export function generateWpBlockEditorAssetPhp(version: string): string {
  return `<?php
if ( ! defined( 'ABSPATH' ) ) {
\texit;
}

return array(
\t'dependencies' => array(
\t\t'wp-blocks',
\t\t'wp-element',
\t\t'wp-block-editor',
\t\t'wp-components',
\t\t'wp-api-fetch',
\t\t'wp-server-side-render',
\t\t'wp-i18n',
\t),
\t'version'      => '${version.replace(/'/g, '')}',
);
`;
}

export function generateWpBlockEditorJs(slug: string, pluginName: string): string {
  return `(function (wp) {
  'use strict';
  if (!wp || !wp.blocks || !wp.element || !wp.blockEditor || !wp.components) return;

  var el = wp.element.createElement;
  var Fragment = wp.element.Fragment;
  var useState = wp.element.useState;
  var useEffect = wp.element.useEffect;
  var InspectorControls = wp.blockEditor.InspectorControls;
  var BlockControls = wp.blockEditor.BlockControls;
  var useBlockProps = wp.blockEditor.useBlockProps;
  var PanelBody = wp.components.PanelBody;
  var SelectControl = wp.components.SelectControl;
  var ToggleControl = wp.components.ToggleControl;
  var RangeControl = wp.components.RangeControl;
  var ColorPalette = wp.components.ColorPalette;
  var Placeholder = wp.components.Placeholder;
  var Spinner = wp.components.Spinner;
  var Notice = wp.components.Notice;
  var Button = wp.components.Button;
  var ToolbarGroup = wp.components.ToolbarGroup;
  var ToolbarButton = wp.components.ToolbarButton;
  var ServerSideRender = wp.serverSideRender || null;

  var ACCENT_SWATCHES = [
    { name: 'Cobalt Blue', color: '#2563eb' },
    { name: 'WordPress Blue', color: '#2271b1' },
    { name: 'Emerald', color: '#059669' },
    { name: 'Slate', color: '#0f172a' },
    { name: 'Indigo', color: '#4f46e5' },
    { name: 'Crimson', color: '#dc2626' },
  ];

  var SURFACE_SWATCHES = [
    { name: 'White', color: '#ffffff' },
    { name: 'Cool Slate', color: '#f8fafc' },
    { name: 'Soft Gray', color: '#f1f5f9' },
    { name: 'Warm Tint', color: '#fafaf9' },
  ];

  wp.blocks.registerBlockType('${slug}/form', {
    edit: function (props) {
      var attrs = props.attributes;
      var setAttributes = props.setAttributes;
      var blockProps = useBlockProps({ className: 'ff-block-editor-root' });

      var stateForms = useState([]);
      var forms = stateForms[0];
      var setForms = stateForms[1];

      var stateLoading = useState(true);
      var loading = stateLoading[0];
      var setLoading = stateLoading[1];

      var stateError = useState('');
      var errorMsg = stateError[0];
      var setErrorMsg = stateError[1];

      var stateRefresh = useState(0);
      var refreshKey = stateRefresh[0];
      var setRefreshKey = stateRefresh[1];

      useEffect(function () {
        if (!wp.apiFetch) {
          setLoading(false);
          return;
        }
        setLoading(true);
        setErrorMsg('');
        wp.apiFetch({ path: '/${slug}/v1/forms' })
          .then(function (data) {
            setForms(Array.isArray(data) ? data : []);
          })
          .catch(function (err) {
            setForms([]);
            setErrorMsg((err && err.message) || 'Unable to load ${pluginName} forms.');
          })
          .finally(function () {
            setLoading(false);
          });
      }, [refreshKey]);

      var options = [{ label: '— Select a ${pluginName} Form —', value: '0' }].concat(
        forms.map(function (f) {
          return {
            label: f.title + ' (ID #' + f.id + ')',
            value: String(f.id),
          };
        })
      );

      var selectedForm = forms.find(function (f) {
        return Number(f.id) === Number(attrs.formId);
      });

      var editFormUrl =
        'admin.php?page=${slug}-builder' + (attrs.formId ? '&form_id=' + encodeURIComponent(String(attrs.formId)) : '');

      var serverAttrs = {
        formId: Number(attrs.formId) || 0,
        showTitle: attrs.showTitle !== false,
        showDescription: attrs.showDescription !== false,
        themeStyle: attrs.themeStyle || 'default',
        accentColor: attrs.accentColor || '#2563eb',
        surfaceColor: attrs.surfaceColor || '',
        borderRadius: typeof attrs.borderRadius === 'number' ? attrs.borderRadius : 8,
        containerPadding: typeof attrs.containerPadding === 'number' ? attrs.containerPadding : 24,
        ajaxSubmit: attrs.ajaxSubmit !== false,
      };

      return el(
        Fragment,
        null,
        BlockControls
          ? el(
              BlockControls,
              null,
              el(
                ToolbarGroup,
                null,
                attrs.formId
                  ? el(ToolbarButton, {
                      icon: 'update',
                      label: 'Change Form',
                      onClick: function () {
                        setAttributes({ formId: 0 });
                      },
                    })
                  : null,
                attrs.formId
                  ? el(ToolbarButton, {
                      icon: 'edit',
                      label: 'Edit Form in wp-admin',
                      href: editFormUrl,
                      target: '_blank',
                    })
                  : null
              )
            )
          : null,
        el(
          InspectorControls,
          null,
          el(
            PanelBody,
            { title: '${pluginName} Form', initialOpen: true },
            el(SelectControl, {
              label: 'Select Form',
              value: String(attrs.formId || 0),
              options: options,
              onChange: function (val) {
                setAttributes({ formId: parseInt(val, 10) || 0 });
              },
            }),
            el(ToggleControl, {
              label: 'Display Form Title',
              checked: attrs.showTitle !== false,
              onChange: function (val) {
                setAttributes({ showTitle: Boolean(val) });
              },
            }),
            el(ToggleControl, {
              label: 'Display Form Description',
              checked: attrs.showDescription !== false,
              onChange: function (val) {
                setAttributes({ showDescription: Boolean(val) });
              },
            }),
            el(ToggleControl, {
              label: 'Submit via AJAX (no reload)',
              checked: attrs.ajaxSubmit !== false,
              onChange: function (val) {
                setAttributes({ ajaxSubmit: Boolean(val) });
              },
            }),
            attrs.formId
              ? el(
                  Button,
                  {
                    variant: 'secondary',
                    href: editFormUrl,
                    target: '_blank',
                  },
                  'Edit Form in wp-admin'
                )
              : null
          ),
          el(
            PanelBody,
            { title: 'Appearance & Layout', initialOpen: false },
            el(SelectControl, {
              label: 'Theme Preset',
              value: attrs.themeStyle || 'default',
              options: [
                { label: 'Default (Theme Native)', value: 'default' },
                { label: 'Card Surface', value: 'card' },
                { label: 'Minimal Borderless', value: 'minimal' },
              ],
              onChange: function (val) {
                setAttributes({ themeStyle: val });
              },
            }),
            el('div', { style: { marginBottom: '12px' } }, [
              el('p', { style: { margin: '0 0 6px', fontSize: '11px', fontWeight: '600', textTransform: 'uppercase' } }, 'Accent Color'),
              el(ColorPalette, {
                colors: ACCENT_SWATCHES,
                value: attrs.accentColor || '#2563eb',
                onChange: function (val) {
                  setAttributes({ accentColor: val || '#2563eb' });
                },
              }),
            ]),
            el('div', { style: { marginBottom: '12px' } }, [
              el('p', { style: { margin: '0 0 6px', fontSize: '11px', fontWeight: '600', textTransform: 'uppercase' } }, 'Surface Background'),
              el(ColorPalette, {
                colors: SURFACE_SWATCHES,
                value: attrs.surfaceColor || '',
                onChange: function (val) {
                  setAttributes({ surfaceColor: val || '' });
                },
              }),
            ]),
            el(RangeControl, {
              label: 'Corner Radius (px)',
              value: typeof attrs.borderRadius === 'number' ? attrs.borderRadius : 8,
              min: 0,
              max: 24,
              onChange: function (val) {
                setAttributes({ borderRadius: typeof val === 'number' ? val : 8 });
              },
            }),
            el(RangeControl, {
              label: 'Container Padding (px)',
              value: typeof attrs.containerPadding === 'number' ? attrs.containerPadding : 24,
              min: 0,
              max: 48,
              onChange: function (val) {
                setAttributes({ containerPadding: typeof val === 'number' ? val : 24 });
              },
            })
          )
        ),
        el(
          'div',
          blockProps,
          loading
            ? el('div', { className: 'ff-block-editor-loading' }, el(Spinner, null), el('span', null, 'Loading ${pluginName} forms...'))
            : errorMsg
              ? el(
                  'div',
                  { className: 'ff-block-editor-shell', style: { padding: '12px' } },
                  el(Notice, { status: 'error', isDismissible: false }, errorMsg),
                  el(
                    'div',
                    { className: 'ff-block-editor-actions' },
                    el(
                      Button,
                      {
                        variant: 'secondary',
                        onClick: function () {
                          setRefreshKey(refreshKey + 1);
                        },
                      },
                      'Retry'
                    )
                  )
                )
              : !attrs.formId
                ? el(
                    Placeholder,
                    {
                      icon: 'feedback',
                      label: '${pluginName} Form',
                      instructions: forms.length
                        ? 'Choose a form to render a live preview directly in the Block Editor.'
                        : 'No forms exist yet. Create your first form in the FormaForge Form Builder.',
                    },
                    forms.length
                      ? el(SelectControl, {
                          label: 'Form',
                          value: String(attrs.formId || 0),
                          options: options,
                          onChange: function (val) {
                            setAttributes({ formId: parseInt(val, 10) || 0 });
                          },
                        })
                      : el(
                          Button,
                          {
                            variant: 'primary',
                            href: 'admin.php?page=${slug}-builder',
                          },
                          'Open Form Builder'
                        )
                  )
                : el(
                    'div',
                    { className: 'ff-block-editor-shell' },
                    el(
                      'div',
                      { className: 'ff-block-editor-bar' },
                      el('strong', null, selectedForm ? selectedForm.title : '${pluginName} Form #' + attrs.formId),
                      el(
                        'span',
                        { className: 'ff-block-editor-meta' },
                        'ID #' + attrs.formId + ' · ' + (attrs.themeStyle || 'default') + ' · live preview'
                      )
                    ),
                    el(
                      'div',
                      { className: 'ff-block-editor-preview' },
                      ServerSideRender
                        ? el(ServerSideRender, {
                            block: '${slug}/form',
                            attributes: serverAttrs,
                          })
                        : el(
                            'p',
                            { style: { margin: 0, fontSize: '13px', color: '#50575e' } },
                            'Shortcode: [${slug.replace(/-/g, '_')} id="' + attrs.formId + '"]'
                          )
                    )
                  )
        )
      );
    },
    save: function () {
      return null;
    },
  });
})(window.wp);
`;
}

export function generateWpBlockRenderPhp(prefix: string): string {
  return `<?php
if ( ! defined( 'ABSPATH' ) ) {
\texit;
}

$form_id   = isset( $attributes['formId'] ) ? absint( $attributes['formId'] ) : 0;
$show_tit  = ! isset( $attributes['showTitle'] ) || ! empty( $attributes['showTitle'] ) ? 'true' : 'false';
$show_desc = ! isset( $attributes['showDescription'] ) || ! empty( $attributes['showDescription'] ) ? 'true' : 'false';
$ajax_flag = ! isset( $attributes['ajaxSubmit'] ) || ! empty( $attributes['ajaxSubmit'] ) ? 'true' : 'false';

if ( ! $form_id ) {
\treturn '';
}

$allowed_themes = array( 'default', 'card', 'minimal' );
$raw_theme      = sanitize_key( (string) ( $attributes['themeStyle'] ?? 'default' ) );
$theme_style    = in_array( $raw_theme, $allowed_themes, true ) ? $raw_theme : 'default';

$accent_color  = sanitize_hex_color( (string) ( $attributes['accentColor'] ?? '#2563eb' ) ) ?: '#2563eb';
$surface_color = sanitize_hex_color( (string) ( $attributes['surfaceColor'] ?? '' ) );
$border_radius = min( 24, max( 0, absint( $attributes['borderRadius'] ?? 8 ) ) );
$container_pad = min( 48, max( 0, absint( $attributes['containerPadding'] ?? 24 ) ) );

$inline_vars = array(
\t'--ff-accent:' . $accent_color,
\t'--ff-radius:' . $border_radius . 'px',
\t'--ff-pad:' . ( 'card' === $theme_style ? $container_pad : 0 ) . 'px',
);
if ( ! empty( $surface_color ) ) {
\t$inline_vars[] = '--ff-surface:' . $surface_color;
}

$wrapper_attrs = get_block_wrapper_attributes(
\tarray(
\t\t'class' => 'ff-block-wrap ff-theme-' . $theme_style,
\t\t'style' => implode( ';', $inline_vars ) . ';',
\t)
);

$rendered = FF_Renderer::render_shortcode(
\tarray(
\t\t'id'          => (string) $form_id,
\t\t'title'       => $show_tit,
\t\t'description' => $show_desc,
\t\t'ajax'        => $ajax_flag,
\t)
);

printf( '<div %s>%s</div>', $wrapper_attrs, $rendered );
`;
}

