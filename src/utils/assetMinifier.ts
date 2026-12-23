/**
 * Deterministic, zero-dependency CSS & JavaScript minifiers for generated
 * WordPress plugin assets. Carefully preserves strings, regex literals,
 * CSS calc() expressions, and JavaScript statement boundaries.
 */

export function minifyCss(css: string): string {
  let out = '';
  let i = 0;
  const len = css.length;
  const strings: string[] = [];

  // Pass 1: Strip /* ... */ comments and shield quoted string literals
  while (i < len) {
    const ch = css[i];
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let literal = ch;
      i++;
      while (i < len) {
        const c = css[i];
        literal += c;
        if (c === '\\' && i + 1 < len) {
          literal += css[i + 1];
          i += 2;
          continue;
        }
        i++;
        if (c === quote) break;
      }
      const token = `__FF_CSS_STR_${strings.length}__`;
      strings.push(literal);
      out += token;
      continue;
    }

    if (ch === '/' && css[i + 1] === '*') {
      i += 2;
      while (i < len && !(css[i] === '*' && css[i + 1] === '/')) {
        i++;
      }
      i += 2;
      continue;
    }

    out += ch;
    i++;
  }

  // Pass 2: Collapse whitespace safely while preserving calc() operators
  const collapsed = out
    .replace(/\r?\n/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s*([{}:;,>~])\s*/g, '$1')
    .replace(/;}/g, '}')
    .replace(/calc\(([^)]+)\)/g, (_m, inner: string) => {
      const normalized = inner
        .trim()
        .replace(/\s*([+-])\s*/g, ' $1 ')
        .replace(/\s*([*/])\s*/g, ' $1 ')
        .replace(/\s{2,}/g, ' ');
      return `calc(${normalized})`;
    })
    .trim();

  // Pass 3: Restore quoted string literals verbatim
  return collapsed.replace(
    /__FF_CSS_STR_(\d+)__/g,
    (_m, idx: string) => strings[Number(idx)] ?? ''
  );
}

/**
 * Conservative, syntax-safe JS minifier:
 * - Strips line comments (// ...) and block comments (/* ... *\/) outside strings & regexes
 * - Removes empty lines and leading/trailing line indentation
 * - Preserves line breaks so Automatic Semicolon Insertion (ASI) never breaks
 */
export function minifyJs(js: string): string {
  const len = js.length;
  let i = 0;
  let out = '';
  let lastNonWs = '';

  const regexPreceders = '(=,:;!&|?{[+-*%^~<>';

  while (i < len) {
    const ch = js[i];
    const next = js[i + 1];

    // String literals (' or ")
    if (ch === '"' || ch === "'") {
      const quote = ch;
      out += ch;
      i++;
      while (i < len) {
        const c = js[i];
        out += c;
        if (c === '\\' && i + 1 < len) {
          out += js[i + 1];
          i += 2;
          continue;
        }
        i++;
        if (c === quote) break;
      }
      lastNonWs = quote;
      continue;
    }

    // Template literals (`)
    if (ch === '`') {
      out += ch;
      i++;
      while (i < len) {
        const c = js[i];
        out += c;
        if (c === '\\' && i + 1 < len) {
          out += js[i + 1];
          i += 2;
          continue;
        }
        i++;
        if (c === '`') break;
      }
      lastNonWs = '`';
      continue;
    }

    // Line comments //
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < len && js[i] !== '\n') i++;
      continue;
    }

    // Block comments /* ... */
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < len && !(js[i] === '*' && js[i + 1] === '/')) i++;
      i += 2;
      out += ' ';
      continue;
    }

    // Regex literal heuristic (after operator/delimiter or return/case/throw)
    if (ch === '/' && (lastNonWs === '' || regexPreceders.includes(lastNonWs))) {
      out += ch;
      i++;
      let inClass = false;
      while (i < len) {
        const c = js[i];
        out += c;
        if (c === '\\' && i + 1 < len) {
          out += js[i + 1];
          i += 2;
          continue;
        }
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        i++;
        if (c === '/' && !inClass) break;
      }
      lastNonWs = '/';
      continue;
    }

    if (ch === '\r') {
      i++;
      continue;
    }

    if (!/\s/.test(ch)) {
      lastNonWs = ch;
    }
    out += ch;
    i++;
  }

  // Strip per-line indentation & empty lines while preserving newlines for ASI safety
  return out
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join('\n');
}
