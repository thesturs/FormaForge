import test from 'node:test';
import assert from 'node:assert/strict';
import { minifyCss, minifyJs } from './assetMinifier';

test('minifyCss strips comments, collapses whitespace, and preserves calc() operators and quoted strings', () => {
  const input = `
    /* Primary form shell */
    .ff-form {
      --ff-accent: #2563eb;
      width: calc(100% - 24px);
      content: "keep  /* not a comment */  spaces";
    }
    .ff-form > .ff-row {
      margin: 0;
    }
  `;
  const result = minifyCss(input);
  assert.equal(result.includes('Primary form shell'), false);
  assert.ok(result.includes('width:calc(100% - 24px)'));
  assert.ok(result.includes('"keep  /* not a comment */  spaces"'));
  assert.ok(result.includes('.ff-form>.ff-row{margin:0}'));
  assert.ok(result.length < input.length);
});

test('minifyJs strips comments and blank lines while preserving URLs, strings, regexes, and valid JS syntax', () => {
  const input = `
    // Leading comment
    (function () {
      /* Block comment */
      var url = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
      var pattern = /https?:\\/\\//gi;
      var msg = "/* not a comment */ // also not";
      function add(a, b) {
        return a + b;
      }
      return { url: url, pattern: pattern, msg: msg, sum: add(2, 3) };
    })();
  `;
  const result = minifyJs(input);
  assert.equal(result.includes('Leading comment'), false);
  assert.equal(result.includes('Block comment'), false);
  assert.ok(result.includes("'https://challenges.cloudflare.com/turnstile/v0/api.js'"));
  assert.ok(result.includes('/https?:\\/\\//gi'));
  assert.ok(result.includes('"/* not a comment */ // also not"'));
  assert.ok(result.length < input.length);

  assert.doesNotThrow(() => new Function(result));
  const evaluated = new Function(`return ${result}`)() as {
    url: string;
    msg: string;
    sum: number;
  };
  assert.equal(evaluated.url, 'https://challenges.cloudflare.com/turnstile/v0/api.js');
  assert.equal(evaluated.msg, '/* not a comment */ // also not');
  assert.equal(evaluated.sum, 5);
});
