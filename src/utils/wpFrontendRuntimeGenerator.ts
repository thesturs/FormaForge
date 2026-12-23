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
        case 'starts_with': return repStr.indexOf(repTarget) === 0;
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
      case 'starts_with':
        return str.indexOf(target) === 0;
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

  function buildFormDomCache(form, schema) {
    var fieldsById = {};
    var wrappersById = {};
    var inputsById = {};
    var calcDisplayById = {};
    var calcHiddenById = {};
    var hasDynamic = false;
    var fields = (schema && Array.isArray(schema.fields)) ? schema.fields : [];

    fields.forEach(function (field) {
      if (!field || !field.id) return;
      fieldsById[field.id] = field;
      var wrapper = form.querySelector('.ff-field[data-field-id="' + field.id + '"]');
      if (wrapper) {
        wrappersById[field.id] = wrapper;
        inputsById[field.id] = wrapper.querySelectorAll('input, select, textarea');
      }
      if (field.conditionalLogic && field.conditionalLogic.enabled) {
        hasDynamic = true;
      }
      if (field.type === 'calculation' && field.calculationFormula) {
        hasDynamic = true;
        calcDisplayById[field.id] = form.querySelector('[data-ff-calc-display="' + field.id + '"]');
        calcHiddenById[field.id] = form.querySelector('input[name="fields[' + field.id + ']"]');
      }
    });

    return {
      fieldsById: fieldsById,
      wrappersById: wrappersById,
      inputsById: inputsById,
      calcDisplayById: calcDisplayById,
      calcHiddenById: calcHiddenById,
      hasDynamic: hasDynamic,
    };
  }

  function updateDynamicFormState(form, schema, cache) {
    if (!schema || !Array.isArray(schema.fields)) return;
    if (cache && !cache.hasDynamic) return;
    var values = readFormValues(form, schema);
    var fieldsById = cache ? cache.fieldsById : {};
    if (!cache) {
      schema.fields.forEach(function (f) { fieldsById[f.id] = f; });
    }

    schema.fields.forEach(function (field) {
      var wrapper = cache ? cache.wrappersById[field.id] : form.querySelector('.ff-field[data-field-id="' + field.id + '"]');
      if (!wrapper) return;
      var visible = isFieldVisible(field, values);
      var prevHidden = wrapper.getAttribute('aria-hidden') === 'true';
      if (visible === !prevHidden && wrapper.hasAttribute('aria-hidden')) return;
      wrapper.style.display = visible ? '' : 'none';
      wrapper.setAttribute('aria-hidden', visible ? 'false' : 'true');
      var inputs = (cache && cache.inputsById[field.id]) || wrapper.querySelectorAll('input, select, textarea');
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
      var outEl = cache ? cache.calcDisplayById[field.id] : form.querySelector('[data-ff-calc-display="' + field.id + '"]');
      var hiddenEl = cache ? cache.calcHiddenById[field.id] : form.querySelector('input[name="fields[' + field.id + ']"]');
      var prefix = field.currencyPrefix || '$';
      var formatted = prefix + total.toFixed(2);
      if (outEl && outEl.textContent !== formatted) outEl.textContent = formatted;
      var numStr = total.toFixed(2);
      if (hiddenEl && hiddenEl.value !== numStr) hiddenEl.value = numStr;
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
    var rt = window.FormaForgeRuntime || {};
    var endpoint = rt.ajaxUrl || '/wp-admin/admin-ajax.php';
    var data = new FormData(form);
    data.append('action', '${prefix}_submit');

    fetch(endpoint, {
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
          if (window.turnstile && typeof window.turnstile.reset === 'function') {
            try { window.turnstile.reset(); } catch (e) {}
          }
          if (window.hcaptcha && typeof window.hcaptcha.reset === 'function') {
            try { window.hcaptcha.reset(); } catch (e) {}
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

  function setupRepeaters(form, scheduleUpdate) {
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
          scheduleUpdate();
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
          scheduleUpdate();
        }
      });

      syncRepeaterControls();
    });
  }

  function setupFloatingSelects(form) {
    var wraps = form.querySelectorAll('.ff-float-wrap');
    if (!wraps.length) return;
    Array.prototype.forEach.call(wraps, function (wrap) {
      var sel = wrap.querySelector('select');
      if (sel && sel.value !== '') {
        wrap.classList.add('ff-has-value');
      }
    });
    form.addEventListener('change', function (ev) {
      if (!ev.target || ev.target.tagName !== 'SELECT') return;
      var wrap = ev.target.closest('.ff-float-wrap');
      if (!wrap) return;
      wrap.classList.toggle('ff-has-value', ev.target.value !== '');
    });
  }

  function initSingleForm(form) {
    if (!form || form.getAttribute('data-ff-init') === '1') return;
    form.setAttribute('data-ff-init', '1');
    var schema = null;
    try {
      var raw = form.getAttribute('data-ff-schema');
      if (raw) schema = JSON.parse(raw);
    } catch (e) {}

    var domCache = buildFormDomCache(form, schema);
    var rafPending = false;
    function scheduleUpdate() {
      if (!domCache.hasDynamic || rafPending) return;
      rafPending = true;
      var run = function () {
        rafPending = false;
        updateDynamicFormState(form, schema, domCache);
      };
      if (typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(run);
      } else {
        setTimeout(run, 16);
      }
    }

    setupPagination(form);
    setupRepeaters(form, scheduleUpdate);
    setupFloatingSelects(form);
    updateDynamicFormState(form, schema, domCache);

    if (domCache.hasDynamic) {
      form.addEventListener('input', scheduleUpdate, { passive: true });
      form.addEventListener('change', scheduleUpdate, { passive: true });
    }

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var rt = window.FormaForgeRuntime || {};
      var statusEl = form.querySelector('.ff-status');
      var submitBtn = form.querySelector('.ff-submit-btn');
      var rcVersion = form.getAttribute('data-recaptcha-version') || 'none';
      var rcAction = form.getAttribute('data-recaptcha-action') || 'submit';
      if (submitBtn) submitBtn.disabled = true;

      if (rcVersion === 'v3' && window.grecaptcha && rt.recaptchaKey) {
        window.grecaptcha.ready(function () {
          window.grecaptcha
            .execute(rt.recaptchaKey, { action: rcAction })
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
  }

  function initForms(root) {
    var scope = root && typeof root.querySelectorAll === 'function' ? root : document;
    if (scope && scope.nodeType === 1 && scope.matches && scope.matches('form.ff-form')) {
      initSingleForm(scope);
    }
    var list = scope.querySelectorAll('form.ff-form:not([data-ff-init="1"])');
    Array.prototype.forEach.call(list, initSingleForm);
  }

  function watchDynamicContainers() {
    if (typeof window.MutationObserver !== 'function' || !document.body) return;
    var scanQueued = false;
    function queueScan() {
      if (scanQueued) return;
      scanQueued = true;
      var run = function () {
        scanQueued = false;
        initForms(document);
      };
      if (typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(run);
      } else {
        setTimeout(run, 16);
      }
    }
    var observer = new window.MutationObserver(function (mutations) {
      for (var i = 0; i < mutations.length; i++) {
        var added = mutations[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          var node = added[j];
          if (node.nodeType !== 1) continue;
          if (
            (node.matches && node.matches('form.ff-form:not([data-ff-init="1"])')) ||
            (node.querySelector && node.querySelector('form.ff-form:not([data-ff-init="1"])'))
          ) {
            queueScan();
            return;
          }
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  window.FormaForge = window.FormaForge || {};
  window.FormaForge.init = initForms;

  function boot() {
    initForms(document);
    watchDynamicContainers();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
`;
}

export function generateWpFrontendCss(): string {
  return `/* Block Wrapper: FSE alignwide/alignfull, Flex/Grid safety & Container Queries */
.ff-block-wrap {
  display: block;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
  container-type: inline-size;
  container-name: ff-form;
}
.ff-block-wrap .ff-form,
.ff-block-wrap.alignwide .ff-form,
.ff-block-wrap.alignfull .ff-form {
  width: 100%;
  max-width: 100%;
  margin: 0;
}
.ff-block-wrap.has-background {
  border-radius: var(--ff-radius, 8px);
}

form.ff-form {
  --ff-accent: #2563eb;
  --ff-accent-text: #ffffff;
  --ff-surface: #ffffff;
  --ff-text: #0f172a;
  --ff-muted: #64748b;
  --ff-border: #cbd5e1;
  --ff-input-bg: #ffffff;
  --ff-input-filled: #f1f5f9;
  --ff-input-border: #cbd5e1;
  --ff-notch-bg: #ffffff;
  --ff-radius: 6px;
  --ff-pad: 24px;
  display: block;
  width: 100%;
  max-width: 760px;
  min-width: 0;
  margin: 1.5rem 0;
  padding: var(--ff-pad);
  background: var(--ff-surface);
  color: var(--ff-text);
  border: 1px solid var(--ff-border);
  border-radius: var(--ff-radius);
  font-family: inherit;
  font-size: 16px;
  line-height: 1.5;
  text-align: left;
  box-sizing: border-box;
  container-type: inline-size;
  container-name: ff-form;
}
form.ff-form *,
form.ff-form *::before,
form.ff-form *::after {
  box-sizing: border-box;
}

/* 6 Preset Form Themes */
form.ff-form.ff-theme-classic { box-shadow: none; }
form.ff-form.ff-theme-card { box-shadow: 0 10px 25px -5px rgba(15, 23, 42, 0.08), 0 4px 10px -6px rgba(15, 23, 42, 0.06); }
form.ff-form.ff-theme-minimal { border-color: transparent; box-shadow: none; }
form.ff-form.ff-theme-dark { box-shadow: 0 12px 28px -8px rgba(2, 6, 23, 0.45); }
form.ff-form.ff-theme-editorial .ff-form-title,
form.ff-form.ff-theme-editorial .ff-section-head h4 { font-family: Georgia, Cambria, "Times New Roman", Times, serif; letter-spacing: -0.015em; }
form.ff-form.ff-theme-bold { border-width: 2px; box-shadow: 0 4px 0 0 var(--ff-border); }

form.ff-form h3.ff-form-title {
  margin: 0 0 0.35rem;
  padding: 0;
  border: 0;
  font-size: 1.5rem;
  font-weight: 700;
  line-height: 1.25;
  letter-spacing: -0.01em;
  text-transform: none;
  color: var(--ff-text);
}
form.ff-form p.ff-form-desc {
  margin: 0 0 1.25rem;
  padding: 0;
  font-size: 0.9375rem;
  color: var(--ff-muted);
  line-height: 1.5;
}
form.ff-form .ff-progress-wrap { margin-bottom: 1.25rem; }
form.ff-form .ff-progress-label { font-size: 0.75rem; font-weight: 600; color: var(--ff-muted); margin-bottom: 0.375rem; }
form.ff-form .ff-progress-track { height: 6px; width: 100%; background: var(--ff-border); border-radius: 999px; overflow: hidden; }
form.ff-form .ff-progress-fill { height: 100%; background: var(--ff-accent); transition: width 180ms ease; }
form.ff-form .ff-fields-grid { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 1rem; width: 100%; }
form.ff-form .ff-field { grid-column: span 12; display: flex; flex-direction: column; gap: 0.375rem; min-width: 0; margin: 0; padding: 0; }
form.ff-form .ff-width-half { grid-column: span 6; }
form.ff-form .ff-width-third { grid-column: span 4; }
form.ff-form .ff-field > label,
form.ff-form .ff-field-legend {
  display: block;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  font-size: 0.875rem;
  font-weight: 600;
  line-height: 1.35;
  letter-spacing: normal;
  text-transform: none;
  color: var(--ff-text);
}
form.ff-form .ff-field-desc { font-size: 0.75rem; line-height: 1.45; color: var(--ff-muted); margin: 0; padding: 0; }

/* Scoped Base Inputs (Isolated Against Aggressive Theme Resets) */
form.ff-form .ff-field input[type="text"],
form.ff-form .ff-field input[type="email"],
form.ff-form .ff-field input[type="tel"],
form.ff-form .ff-field input[type="url"],
form.ff-form .ff-field input[type="number"],
form.ff-form .ff-field input[type="date"],
form.ff-form .ff-field input[type="time"],
form.ff-form .ff-field select,
form.ff-form .ff-field textarea {
  display: block;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  height: auto;
  min-height: 2.75rem;
  margin: 0;
  padding: 0.625rem 0.75rem;
  border: 1px solid var(--ff-input-border);
  border-radius: var(--ff-radius);
  font-family: inherit;
  font-size: 0.9375rem;
  font-weight: 400;
  line-height: 1.45;
  letter-spacing: normal;
  text-transform: none;
  background-color: var(--ff-input-bg);
  background-image: none;
  color: var(--ff-text);
  box-shadow: none;
  transition: border-color 150ms ease, box-shadow 150ms ease, background-color 150ms ease;
}
form.ff-form .ff-field textarea {
  min-height: 6rem;
  resize: vertical;
}
form.ff-form .ff-field input[type="file"] {
  display: block;
  width: 100%;
  max-width: 100%;
  margin: 0;
  padding: 0.5rem 0.65rem;
  border: 1px solid var(--ff-input-border);
  border-radius: var(--ff-radius);
  font-family: inherit;
  font-size: 0.875rem;
  background-color: var(--ff-input-bg);
  color: var(--ff-text);
}
form.ff-form input[type="checkbox"],
form.ff-form input[type="radio"] {
  display: inline-block;
  width: 1rem;
  height: 1rem;
  min-width: 1rem;
  min-height: 1rem;
  margin: 0;
  padding: 0;
  flex-shrink: 0;
  vertical-align: middle;
  accent-color: var(--ff-accent);
  appearance: auto;
  box-shadow: none;
  background: transparent;
}
form.ff-form .ff-field input:focus,
form.ff-form .ff-field select:focus,
form.ff-form .ff-field textarea:focus {
  outline: none;
  border-color: var(--ff-accent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--ff-accent) 18%, transparent);
}
form.ff-form input[type="checkbox"]:focus-visible,
form.ff-form input[type="radio"]:focus-visible {
  outline: 2px solid var(--ff-accent);
  outline-offset: 2px;
  box-shadow: none;
}

/* Input Style Variants */
form.ff-form.ff-input-filled .ff-field input[type="text"],
form.ff-form.ff-input-filled .ff-field input[type="email"],
form.ff-form.ff-input-filled .ff-field input[type="tel"],
form.ff-form.ff-input-filled .ff-field input[type="url"],
form.ff-form.ff-input-filled .ff-field input[type="number"],
form.ff-form.ff-input-filled .ff-field input[type="date"],
form.ff-form.ff-input-filled .ff-field input[type="time"],
form.ff-form.ff-input-filled .ff-field select,
form.ff-form.ff-input-filled .ff-field textarea {
  background-color: var(--ff-input-filled);
  border-color: transparent;
  border-bottom: 2px solid var(--ff-input-border);
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
}
form.ff-form.ff-input-filled .ff-field input:focus,
form.ff-form.ff-input-filled .ff-field select:focus,
form.ff-form.ff-input-filled .ff-field textarea:focus {
  border-bottom-color: var(--ff-accent);
  box-shadow: none;
}

form.ff-form.ff-input-underline .ff-field input[type="text"],
form.ff-form.ff-input-underline .ff-field input[type="email"],
form.ff-form.ff-input-underline .ff-field input[type="tel"],
form.ff-form.ff-input-underline .ff-field input[type="url"],
form.ff-form.ff-input-underline .ff-field input[type="number"],
form.ff-form.ff-input-underline .ff-field input[type="date"],
form.ff-form.ff-input-underline .ff-field input[type="time"],
form.ff-form.ff-input-underline .ff-field select,
form.ff-form.ff-input-underline .ff-field textarea {
  background-color: transparent;
  border: 0;
  border-bottom: 1.5px solid var(--ff-input-border);
  border-radius: 0;
  padding-left: 0;
  padding-right: 0;
}
form.ff-form.ff-input-underline .ff-field input:focus,
form.ff-form.ff-input-underline .ff-field select:focus,
form.ff-form.ff-input-underline .ff-field textarea:focus {
  border-bottom-color: var(--ff-accent);
  box-shadow: none;
}

form.ff-form.ff-theme-bold .ff-field input[type="text"],
form.ff-form.ff-theme-bold .ff-field input[type="email"],
form.ff-form.ff-theme-bold .ff-field input[type="tel"],
form.ff-form.ff-theme-bold .ff-field input[type="url"],
form.ff-form.ff-theme-bold .ff-field input[type="number"],
form.ff-form.ff-theme-bold .ff-field input[type="date"],
form.ff-form.ff-theme-bold .ff-field input[type="time"],
form.ff-form.ff-theme-bold .ff-field select,
form.ff-form.ff-theme-bold .ff-field textarea {
  border-width: 2px;
}

/* Label Placement: Left Aligned */
form.ff-form.ff-label-left .ff-field:has(> label) {
  display: grid;
  grid-template-columns: minmax(120px, 32%) minmax(0, 1fr);
  align-items: start;
  column-gap: 0.875rem;
}
form.ff-form.ff-label-left .ff-field:has(> label) > label { padding-top: 0.55rem; }
form.ff-form.ff-label-left .ff-field:has(> label) > .ff-field-desc { grid-column: 2; }

/* Floating Label Base Wrapper */
form.ff-form .ff-float-wrap { position: relative; display: block; width: 100%; min-width: 0; }
form.ff-form .ff-float-label {
  position: absolute;
  left: 0.75rem;
  margin: 0;
  padding: 0;
  pointer-events: none;
  color: var(--ff-muted);
  font-size: 0.9375rem;
  font-weight: 500;
  line-height: 1.2;
  letter-spacing: normal;
  text-transform: none;
  transition: top 160ms ease, font-size 160ms ease, color 160ms ease, background-color 160ms ease;
  max-width: calc(100% - 1.5rem);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Floating Inside Label Style */
form.ff-form.ff-label-floating-inside .ff-float-wrap input,
form.ff-form.ff-label-floating-inside .ff-float-wrap select,
form.ff-form.ff-label-floating-inside .ff-float-wrap textarea {
  padding: 1.4rem 0.75rem 0.45rem;
  background-color: var(--ff-input-filled);
  border: 1px solid transparent;
  border-bottom: 2px solid var(--ff-input-border);
  border-top-left-radius: var(--ff-radius);
  border-top-right-radius: var(--ff-radius);
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
}
form.ff-form.ff-label-floating-inside .ff-float-wrap input:focus,
form.ff-form.ff-label-floating-inside .ff-float-wrap select:focus,
form.ff-form.ff-label-floating-inside .ff-float-wrap textarea:focus {
  border-bottom-color: var(--ff-accent);
  box-shadow: none;
}
form.ff-form.ff-label-floating-inside .ff-float-label { top: 1rem; }
form.ff-form.ff-label-floating-inside .ff-float-wrap input:focus + .ff-float-label,
form.ff-form.ff-label-floating-inside .ff-float-wrap input:not(:placeholder-shown) + .ff-float-label,
form.ff-form.ff-label-floating-inside .ff-float-wrap textarea:focus + .ff-float-label,
form.ff-form.ff-label-floating-inside .ff-float-wrap textarea:not(:placeholder-shown) + .ff-float-label,
form.ff-form.ff-label-floating-inside .ff-float-wrap select:focus + .ff-float-label,
form.ff-form.ff-label-floating-inside .ff-float-wrap.ff-float-always .ff-float-label,
form.ff-form.ff-label-floating-inside .ff-float-wrap.ff-has-value .ff-float-label {
  top: 0.35rem;
  font-size: 0.7rem;
  font-weight: 600;
}
form.ff-form.ff-label-floating-inside .ff-float-wrap input:focus + .ff-float-label,
form.ff-form.ff-label-floating-inside .ff-float-wrap textarea:focus + .ff-float-label,
form.ff-form.ff-label-floating-inside .ff-float-wrap select:focus + .ff-float-label {
  color: var(--ff-accent);
}

/* Floating on Border (Notch) Label Style */
form.ff-form.ff-label-floating-notch .ff-float-wrap input,
form.ff-form.ff-label-floating-notch .ff-float-wrap select,
form.ff-form.ff-label-floating-notch .ff-float-wrap textarea {
  padding: 0.78rem 0.75rem;
  background-color: var(--ff-input-bg);
  border: 1.5px solid var(--ff-input-border);
  border-radius: var(--ff-radius);
}
form.ff-form.ff-label-floating-notch .ff-float-wrap input:focus,
form.ff-form.ff-label-floating-notch .ff-float-wrap select:focus,
form.ff-form.ff-label-floating-notch .ff-float-wrap textarea:focus {
  border: 2px solid var(--ff-accent);
  padding: calc(0.78rem - 0.5px) calc(0.75rem - 0.5px);
  box-shadow: none;
}
form.ff-form.ff-label-floating-notch .ff-float-label {
  top: 0.82rem;
  left: 0.65rem;
  padding: 0 0.25rem;
  background: transparent;
}
form.ff-form.ff-label-floating-notch .ff-float-wrap input:focus + .ff-float-label,
form.ff-form.ff-label-floating-notch .ff-float-wrap input:not(:placeholder-shown) + .ff-float-label,
form.ff-form.ff-label-floating-notch .ff-float-wrap textarea:focus + .ff-float-label,
form.ff-form.ff-label-floating-notch .ff-float-wrap textarea:not(:placeholder-shown) + .ff-float-label,
form.ff-form.ff-label-floating-notch .ff-float-wrap select:focus + .ff-float-label,
form.ff-form.ff-label-floating-notch .ff-float-wrap.ff-float-always .ff-float-label,
form.ff-form.ff-label-floating-notch .ff-float-wrap.ff-has-value .ff-float-label {
  top: -0.52rem;
  left: 0.6rem;
  font-size: 0.72rem;
  font-weight: 600;
  background: var(--ff-notch-bg, var(--ff-surface, #ffffff));
}
form.ff-form.ff-label-floating-notch .ff-float-wrap input:focus + .ff-float-label,
form.ff-form.ff-label-floating-notch .ff-float-wrap textarea:focus + .ff-float-label,
form.ff-form.ff-label-floating-notch .ff-float-wrap select:focus + .ff-float-label {
  color: var(--ff-accent);
}

/* Choices, Rating, Calc, Section, HTML, Repeater */
form.ff-form .ff-choice-list { display: flex; flex-direction: column; gap: 0.45rem; }
form.ff-form label.ff-choice-item { display: flex; align-items: center; gap: 0.5rem; margin: 0; padding: 0; font-size: 0.9rem; font-weight: 400; line-height: 1.4; text-transform: none; color: var(--ff-text); cursor: pointer; }
form.ff-form .ff-rating-row { display: flex; gap: 0.5rem; flex-wrap: wrap; }
form.ff-form label.ff-rating-item { display: inline-flex; align-items: center; gap: 0.35rem; margin: 0; padding: 0.35rem 0.65rem; border: 1px solid var(--ff-input-border); border-radius: var(--ff-radius); cursor: pointer; font-size: 0.875rem; font-weight: 500; text-transform: none; color: var(--ff-text); background: var(--ff-input-bg); }
form.ff-form .ff-calc-box { padding: 0.875rem 1rem; border: 1px solid var(--ff-border); border-radius: var(--ff-radius); background: var(--ff-input-filled); }
form.ff-form .ff-calc-value { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 1.375rem; font-weight: 700; margin-top: 0.25rem; font-variant-numeric: tabular-nums; color: var(--ff-accent); }
form.ff-form .ff-section-head { border-top: 1px solid var(--ff-border); padding-top: 1rem; margin-top: 0.25rem; }
form.ff-form .ff-section-head h4 { margin: 0; padding: 0; border: 0; font-size: 1.05rem; font-weight: 700; line-height: 1.3; text-transform: none; color: var(--ff-text); }
form.ff-form .ff-html-block { padding: 0.75rem 1rem; background: var(--ff-input-filled); border-radius: var(--ff-radius); font-size: 0.875rem; color: var(--ff-text); }
form.ff-form .ff-recaptcha-editor-notice { padding: 0.65rem 0.85rem; border: 1px dashed var(--ff-border); border-radius: var(--ff-radius); background: var(--ff-input-filled); font-size: 0.8125rem; color: var(--ff-muted); }
form.ff-form .ff-math-challenge { padding: 0.75rem 0.9rem; border: 1px solid var(--ff-border); border-radius: var(--ff-radius); background: var(--ff-input-filled); max-width: 340px; }

/* Actions & Button Style Variants (Protected Against Theme Global Button Styles) */
form.ff-form .ff-page-actions { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; margin-top: 1.25rem; }
form.ff-form button.ff-submit-btn,
form.ff-form button.ff-page-next,
form.ff-form button.ff-page-prev,
form.ff-form button.ff-repeater-add,
form.ff-form button.ff-repeater-remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  font-family: inherit;
  line-height: 1.25;
  letter-spacing: normal;
  text-transform: none;
  text-decoration: none;
  text-shadow: none;
  box-shadow: none;
  background-image: none;
  cursor: pointer;
}
form.ff-form button.ff-submit-btn,
form.ff-form button.ff-page-next {
  min-height: 44px;
  padding: 0.72rem 1.4rem;
  background-color: var(--ff-accent);
  color: var(--ff-accent-text);
  border: 2px solid var(--ff-accent);
  border-radius: var(--ff-radius);
  font-weight: 600;
  font-size: 0.9rem;
  transition: opacity 150ms ease, background-color 150ms ease, color 150ms ease;
}
form.ff-form button.ff-submit-btn:hover,
form.ff-form button.ff-page-next:hover {
  background-color: var(--ff-accent);
  color: var(--ff-accent-text);
  opacity: 0.92;
}
form.ff-form button.ff-submit-btn:focus-visible,
form.ff-form button.ff-page-next:focus-visible,
form.ff-form button.ff-page-prev:focus-visible,
form.ff-form button.ff-repeater-add:focus-visible,
form.ff-form button.ff-repeater-remove:focus-visible {
  outline: 2px solid var(--ff-accent);
  outline-offset: 2px;
}
form.ff-form.ff-btn-outline button.ff-submit-btn,
form.ff-form.ff-btn-outline button.ff-submit-btn:hover {
  background-color: transparent;
  color: var(--ff-accent);
}
form.ff-form.ff-btn-full button.ff-submit-btn {
  width: 100%;
  justify-content: center;
}
form.ff-form button.ff-page-prev {
  min-height: 44px;
  padding: 0.7rem 1.2rem;
  background-color: transparent;
  color: var(--ff-text);
  border: 1px solid var(--ff-border);
  border-radius: var(--ff-radius);
  font-weight: 600;
  font-size: 0.9rem;
}
form.ff-form button.ff-page-prev:hover {
  background-color: var(--ff-input-filled);
  color: var(--ff-text);
}
form.ff-form button.ff-submit-btn:disabled { opacity: 0.65; cursor: not-allowed; }
form.ff-form .ff-hp { position: absolute; left: -9999px; opacity: 0; height: 0; overflow: hidden; }

form.ff-form .ff-repeater { display: flex; flex-direction: column; gap: 0.625rem; min-width: 0; }
form.ff-form .ff-repeater-rows { display: flex; flex-direction: column; gap: 0.625rem; }
form.ff-form .ff-repeater-row { border: 1px solid var(--ff-border); border-radius: var(--ff-radius); padding: 0.75rem; background: var(--ff-input-filled); min-width: 0; }
form.ff-form .ff-repeater-row-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem; gap: 0.5rem; }
form.ff-form .ff-repeater-row-num { font-size: 0.75rem; font-weight: 600; color: var(--ff-muted); }
form.ff-form .ff-repeater-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.625rem; }
form.ff-form .ff-repeater-sub { display: flex; flex-direction: column; gap: 0.25rem; min-width: 0; }
form.ff-form .ff-repeater-sub label { margin: 0; padding: 0; font-size: 0.75rem; font-weight: 600; text-transform: none; color: var(--ff-text); }
form.ff-form .ff-repeater-footer { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; margin-top: 0.25rem; }
form.ff-form button.ff-repeater-add { min-height: 36px; padding: 0.45rem 0.9rem; background-color: var(--ff-input-bg); color: var(--ff-accent); border: 1px dashed var(--ff-accent); border-radius: var(--ff-radius); font-size: 0.8125rem; font-weight: 600; }
form.ff-form button.ff-repeater-add:hover { background-color: var(--ff-input-filled); color: var(--ff-accent); }
form.ff-form button.ff-repeater-add:disabled { opacity: 0.5; cursor: not-allowed; }
form.ff-form button.ff-repeater-remove { min-height: 28px; padding: 0.2rem 0.55rem; background-color: transparent; color: #ef4444; border: 1px solid #ef4444; border-radius: 4px; font-size: 0.75rem; font-weight: 600; }
form.ff-form button.ff-repeater-remove:hover { background-color: rgba(239, 68, 68, 0.08); color: #dc2626; }
form.ff-form button.ff-repeater-remove:disabled { opacity: 0.4; cursor: not-allowed; }
form.ff-form .ff-repeater-count { font-size: 0.75rem; color: var(--ff-muted); font-variant-numeric: tabular-nums; }
form.ff-form .ff-status { margin-top: 0.875rem; font-size: 0.875rem; font-weight: 500; }
form.ff-form .ff-success { color: #16a34a; }
form.ff-form .ff-error { color: #dc2626; }

/* Container-Aware Responsiveness (Sidebars, Narrow Columns, Popups & Modals) */
@container ff-form (max-width: 520px) {
  form.ff-form { padding: min(var(--ff-pad, 24px), 16px); }
  form.ff-form .ff-width-half,
  form.ff-form .ff-width-third { grid-column: span 12; }
  form.ff-form.ff-label-left .ff-field:has(> label) { display: flex; flex-direction: column; }
  form.ff-form.ff-label-left .ff-field:has(> label) > label { padding-top: 0; }
  form.ff-form .ff-repeater-grid { grid-template-columns: 1fr; }
  form.ff-form .ff-repeater-footer,
  form.ff-form .ff-page-actions { flex-wrap: wrap; }
}

/* Viewport Mobile Fallback */
@media (max-width: 640px) {
  form.ff-form { padding: min(var(--ff-pad, 24px), 16px); }
  form.ff-form .ff-width-half,
  form.ff-form .ff-width-third { grid-column: span 12; }
  form.ff-form.ff-label-left .ff-field:has(> label) { display: flex; flex-direction: column; }
  form.ff-form.ff-label-left .ff-field:has(> label) > label { padding-top: 0; }
  form.ff-form .ff-repeater-grid { grid-template-columns: 1fr; }
  form.ff-form .ff-repeater-footer,
  form.ff-form .ff-page-actions { flex-wrap: wrap; }
}
`;
}

export function generateWpBlockEditorCss(): string {
  return `.ff-block-editor-root { width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box; }
.ff-block-editor-shell { width: 100%; min-width: 0; border: 1px solid #dcdcde; border-radius: 6px; background: #ffffff; overflow: hidden; box-sizing: border-box; }
.ff-block-editor-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 12px; background: #f6f7f7; border-bottom: 1px solid #dcdcde; font-size: 12px; color: #1d2327; }
.ff-block-editor-meta { color: #50575e; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; }
.ff-block-editor-preview { position: relative; padding: 16px; min-width: 0; }
.ff-block-editor-preview .ff-form { pointer-events: none; user-select: none; }
.ff-block-editor-loading { display: flex; align-items: center; gap: 8px; padding: 20px; font-size: 13px; color: #50575e; }
.ff-block-editor-fallback { padding: 14px; border: 1px dashed #c3c4c7; border-radius: 6px; background: #f8f9fa; color: #1d2327; font-size: 13px; line-height: 1.5; }
.ff-block-editor-fallback code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; background: #ffffff; padding: 2px 6px; border: 1px solid #dcdcde; border-radius: 4px; }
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
    { name: 'Amber', color: '#d97706' },
    { name: 'Crimson', color: '#dc2626' },
  ];

  var SURFACE_SWATCHES = [
    { name: 'White', color: '#ffffff' },
    { name: 'Cool Slate', color: '#f8fafc' },
    { name: 'Warm Ivory', color: '#fafaf9' },
    { name: 'Soft Gray', color: '#f1f5f9' },
    { name: 'Midnight Slate', color: '#0f172a' },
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

      var statePreviewRetry = useState(0);
      var previewRetryKey = statePreviewRetry[0];
      var setPreviewRetryKey = statePreviewRetry[1];

      useEffect(function () {
        if (!wp.apiFetch) {
          setLoading(false);
          return;
        }
        setLoading(true);
        setErrorMsg('');
        wp.apiFetch({ path: '/${slug}/v1/forms/picker' })
          .catch(function () {
            return wp.apiFetch({ path: '/${slug}/v1/forms' });
          })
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

      var activeTheme = attrs.themeStyle || 'inherit';
      var serverAttrs = {
        formId: Number(attrs.formId) || 0,
        showTitle: attrs.showTitle !== false,
        showDescription: attrs.showDescription !== false,
        themeStyle: activeTheme,
        accentColor: attrs.accentColor || '',
        surfaceColor: attrs.surfaceColor || '',
        borderRadius: typeof attrs.borderRadius === 'number' ? attrs.borderRadius : -1,
        containerPadding: typeof attrs.containerPadding === 'number' ? attrs.containerPadding : -1,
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
            { title: 'Theme & Appearance Override', initialOpen: false },
            el(SelectControl, {
              label: 'Theme Preset',
              value: activeTheme,
              options: [
                { label: 'Inherit Form Theme (Default)', value: 'inherit' },
                { label: 'Classic', value: 'classic' },
                { label: 'Card Surface', value: 'card' },
                { label: 'Minimal', value: 'minimal' },
                { label: 'Dark Mode', value: 'dark' },
                { label: 'Editorial', value: 'editorial' },
                { label: 'Bold', value: 'bold' },
              ],
              onChange: function (val) {
                setAttributes({ themeStyle: val });
              },
            }),
            el('div', { style: { marginBottom: '12px' } }, [
              el('p', { style: { margin: '0 0 6px', fontSize: '11px', fontWeight: '600', textTransform: 'uppercase' } }, 'Accent Color Override'),
              el(ColorPalette, {
                colors: ACCENT_SWATCHES,
                value: attrs.accentColor || '',
                onChange: function (val) {
                  setAttributes({ accentColor: val || '' });
                },
              }),
            ]),
            el('div', { style: { marginBottom: '12px' } }, [
              el('p', { style: { margin: '0 0 6px', fontSize: '11px', fontWeight: '600', textTransform: 'uppercase' } }, 'Surface Background Override'),
              el(ColorPalette, {
                colors: SURFACE_SWATCHES,
                value: attrs.surfaceColor || '',
                onChange: function (val) {
                  setAttributes({ surfaceColor: val || '' });
                },
              }),
            ]),
            el(RangeControl, {
              label: 'Corner Radius Override (px)',
              value: typeof attrs.borderRadius === 'number' && attrs.borderRadius >= 0 ? attrs.borderRadius : undefined,
              min: 0,
              max: 24,
              allowReset: true,
              onChange: function (val) {
                setAttributes({ borderRadius: typeof val === 'number' ? val : -1 });
              },
            }),
            el(RangeControl, {
              label: 'Container Padding Override (px)',
              value: typeof attrs.containerPadding === 'number' && attrs.containerPadding >= 0 ? attrs.containerPadding : undefined,
              min: 0,
              max: 48,
              allowReset: true,
              onChange: function (val) {
                setAttributes({ containerPadding: typeof val === 'number' ? val : -1 });
              },
            }),
            el(
              Button,
              {
                variant: 'link',
                isDestructive: false,
                onClick: function () {
                  setAttributes({
                    themeStyle: 'inherit',
                    accentColor: '',
                    surfaceColor: '',
                    borderRadius: -1,
                    containerPadding: -1,
                  });
                },
              },
              'Reset to Form Theme'
            )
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
                        'ID #' + attrs.formId + ' · theme:' + activeTheme + ' · live preview'
                      )
                    ),
                    el(
                      'div',
                      { className: 'ff-block-editor-preview' },
                      ServerSideRender
                        ? el(ServerSideRender, {
                            key: 'ssr-' + attrs.formId + '-' + previewRetryKey,
                            block: '${slug}/form',
                            attributes: serverAttrs,
                            httpMethod: 'POST',
                            skipBlockSupportAttributes: true,
                            EmptyResponsePlaceholder: function () {
                              return el(
                                'div',
                                { className: 'ff-block-editor-fallback' },
                                el('p', { style: { margin: '0 0 6px', fontWeight: '600' } }, 'Form preview unavailable'),
                                el(
                                  'p',
                                  { style: { margin: 0 } },
                                  'Verify Form #' + attrs.formId + ' is active, or embed via ',
                                  el('code', null, '[${slug.replace(/-/g, '_')} id="' + attrs.formId + '"]')
                                )
                              );
                            },
                            ErrorResponsePlaceholder: function () {
                              return el(
                                'div',
                                { className: 'ff-block-editor-fallback' },
                                el(
                                  'p',
                                  { style: { margin: '0 0 6px', fontWeight: '600' } },
                                  (selectedForm ? selectedForm.title : '${pluginName} Form #' + attrs.formId) + ' — Live Preview Paused'
                                ),
                                el(
                                  'p',
                                  { style: { margin: 0 } },
                                  'Your form will still render normally on the public page. Shortcode reference: ',
                                  el('code', null, '[${slug.replace(/-/g, '_')} id="' + attrs.formId + '"]')
                                ),
                                el(
                                  'div',
                                  { className: 'ff-block-editor-actions' },
                                  el(
                                    Button,
                                    {
                                      variant: 'secondary',
                                      onClick: function () {
                                        setPreviewRetryKey(previewRetryKey + 1);
                                      },
                                    },
                                    'Retry Preview'
                                  )
                                )
                              );
                            },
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

$allowed_themes = array( 'inherit', 'classic', 'card', 'minimal', 'dark', 'editorial', 'bold' );
$raw_theme      = sanitize_key( (string) ( $attributes['themeStyle'] ?? 'inherit' ) );
if ( 'default' === $raw_theme ) {
\t$raw_theme = 'inherit';
}
$theme_style = in_array( $raw_theme, $allowed_themes, true ) ? $raw_theme : 'inherit';

$accent_color  = sanitize_hex_color( (string) ( $attributes['accentColor'] ?? '' ) ) ?: '';
$surface_color = sanitize_hex_color( (string) ( $attributes['surfaceColor'] ?? '' ) ) ?: '';
$raw_radius    = isset( $attributes['borderRadius'] ) && is_numeric( $attributes['borderRadius'] ) ? (int) $attributes['borderRadius'] : -1;
$raw_padding   = isset( $attributes['containerPadding'] ) && is_numeric( $attributes['containerPadding'] ) ? (int) $attributes['containerPadding'] : -1;

$radius_override = $raw_radius >= 0 ? (string) min( 24, max( 0, $raw_radius ) ) : '';
$pad_override    = $raw_padding >= 0 ? (string) min( 48, max( 0, $raw_padding ) ) : '';

$inline_vars = array();
if ( '' !== $accent_color ) {
\t$inline_vars[] = '--ff-accent:' . $accent_color;
}
if ( '' !== $surface_color ) {
\t$inline_vars[] = '--ff-surface:' . $surface_color;
}
if ( '' !== $radius_override ) {
\t$inline_vars[] = '--ff-radius:' . $radius_override . 'px';
}
if ( '' !== $pad_override ) {
\t$inline_vars[] = '--ff-pad:' . $pad_override . 'px';
}

$wrapper_args = array(
\t'class' => 'ff-block-wrap' . ( 'inherit' !== $theme_style ? ' ff-block-theme-' . $theme_style : '' ),
);
if ( ! empty( $inline_vars ) ) {
\t$wrapper_args['style'] = implode( ';', $inline_vars ) . ';';
}
$wrapper_attrs = get_block_wrapper_attributes( $wrapper_args );

$rendered = FF_Renderer::render_shortcode(
\tarray(
\t\t'id'               => (string) $form_id,
\t\t'title'            => $show_tit,
\t\t'description'      => $show_desc,
\t\t'ajax'             => $ajax_flag,
\t\t'theme_override'   => 'inherit' !== $theme_style ? $theme_style : '',
\t\t'accent_override'  => $accent_color,
\t\t'surface_override' => $surface_color,
\t\t'radius_override'  => $radius_override,
\t\t'pad_override'     => $pad_override,
\t)
);

printf( '<div %s>%s</div>', $wrapper_attrs, $rendered );
`;
}


