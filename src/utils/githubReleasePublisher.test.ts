import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGitHubReleaseBody,
  extractSha256FromGitHubRelease,
  fetchGitHubReleasesSummary,
  normalizeGitHubRepo,
  pickMatchingReleaseZipAsset,
  publishPluginReleaseToGitHub,
  validateGitHubAssetName,
} from './githubReleasePublisher';
import { DEFAULT_PLUGIN_CONFIG, SEED_FORMS } from './seedData';

test('normalizeGitHubRepo normalizes owner/repo, HTTPS URLs, API URLs, and SSH URLs while rejecting invalid hosts', () => {
  const plain = normalizeGitHubRepo('acme-studio/formaforge-wp');
  assert.equal(plain.ok, true);
  assert.equal(plain.repo, 'acme-studio/formaforge-wp');
  assert.equal(plain.converted, false);
  assert.equal(plain.apiLatestUrl, 'https://api.github.com/repos/acme-studio/formaforge-wp/releases/latest');

  const webUrl = normalizeGitHubRepo('https://github.com/acme-studio/formaforge-wp/releases/latest');
  assert.equal(webUrl.ok, true);
  assert.equal(webUrl.repo, 'acme-studio/formaforge-wp');
  assert.equal(webUrl.converted, true);

  const sshUrl = normalizeGitHubRepo('git@github.com:acme-studio/formaforge-wp.git');
  assert.equal(sshUrl.ok, true);
  assert.equal(sshUrl.repo, 'acme-studio/formaforge-wp');
  assert.equal(sshUrl.converted, true);

  const apiUrl = normalizeGitHubRepo('https://api.github.com/repos/acme-studio/formaforge-wp/releases');
  assert.equal(apiUrl.ok, true);
  assert.equal(apiUrl.repo, 'acme-studio/formaforge-wp');

  const badHost = normalizeGitHubRepo('https://evil.example.com/acme/formaforge');
  assert.equal(badHost.ok, false);

  const httpOnly = normalizeGitHubRepo('http://github.com/acme/formaforge');
  assert.equal(httpOnly.ok, false);

  const incomplete = normalizeGitHubRepo('only-owner');
  assert.equal(incomplete.ok, false);
});

test('validateGitHubAssetName enforces safe .zip filenames and allows empty auto-detect', () => {
  assert.equal(validateGitHubAssetName('').ok, true);
  assert.equal(validateGitHubAssetName('formaforge.zip').ok, true);
  assert.equal(validateGitHubAssetName('formaforge-v1.13.5.zip').ok, true);
  assert.equal(validateGitHubAssetName('../evil.zip').ok, false);
  assert.equal(validateGitHubAssetName('formaforge.tar.gz').ok, false);
  assert.equal(validateGitHubAssetName('bad name.zip').ok, false);
});

test('extractSha256FromGitHubRelease prefers GitHub asset digest and falls back to release body', () => {
  const hexA = 'a'.repeat(64);
  const hexB = 'b'.repeat(64);
  assert.equal(
    extractSha256FromGitHubRelease(`sha256:${hexA}`, `SHA-256: \`${hexB}\``),
    hexA
  );
  assert.equal(
    extractSha256FromGitHubRelease(undefined, `Notes\nSHA-256: \`${hexB}\``),
    hexB
  );
  assert.equal(extractSha256FromGitHubRelease('sha256:short', 'no checksum'), '');
});

test('pickMatchingReleaseZipAsset matches preferred filename, then slug.zip, then versioned zip', () => {
  const assets = [
    { id: 1, name: 'formaforge-v1.13.5.zip', size: 1200, browserDownloadUrl: 'u1', apiUrl: 'a1' },
    { id: 2, name: 'formaforge.zip', size: 1200, browserDownloadUrl: 'u2', apiUrl: 'a2' },
    { id: 3, name: 'custom-bundle.zip', size: 1200, browserDownloadUrl: 'u3', apiUrl: 'a3' },
  ];
  assert.equal(pickMatchingReleaseZipAsset(assets, 'formaforge', 'custom-bundle.zip')?.id, 3);
  assert.equal(pickMatchingReleaseZipAsset(assets, 'formaforge')?.id, 2);
  assert.equal(pickMatchingReleaseZipAsset([assets[0]], 'formaforge')?.id, 1);
});

test('buildGitHubReleaseBody appends normalized SHA-256 footer without duplicating prior footers', () => {
  const hex1 = '1'.repeat(64);
  const hex2 = '2'.repeat(64);
  const first = buildGitHubReleaseBody('Added GitHub updater.', hex1, 'formaforge.zip');
  assert.ok(first.includes(`SHA-256: \`${hex1}\``));
  const second = buildGitHubReleaseBody(first, hex2, 'formaforge.zip');
  assert.ok(second.includes(`SHA-256: \`${hex2}\``));
  assert.equal(second.includes(hex1), false);
});

test('fetchGitHubReleasesSummary parses releases, skips drafts, and respects prerelease toggle', async () => {
  const hex = 'c'.repeat(64);
  const mockFetch = (async () =>
    new Response(
      JSON.stringify([
        {
          id: 10,
          tag_name: 'v1.14.0-beta.1',
          name: 'Beta',
          html_url: 'https://github.com/acme/formaforge/releases/tag/v1.14.0-beta.1',
          published_at: '2026-12-23T10:00:00Z',
          prerelease: true,
          draft: false,
          body: 'Beta notes',
          assets: [
            {
              id: 101,
              name: 'formaforge.zip',
              size: 42000,
              browser_download_url: 'https://github.com/acme/formaforge/releases/download/v1.14.0-beta.1/formaforge.zip',
              url: 'https://api.github.com/repos/acme/formaforge/releases/assets/101',
              digest: `sha256:${hex}`,
            },
          ],
        },
        {
          id: 9,
          tag_name: 'v1.13.5',
          name: 'Stable',
          html_url: 'https://github.com/acme/formaforge/releases/tag/v1.13.5',
          published_at: '2026-12-22T10:00:00Z',
          prerelease: false,
          draft: false,
          body: `Stable notes\nSHA-256: \`${hex}\``,
          assets: [
            {
              id: 100,
              name: 'formaforge.zip',
              size: 41000,
              browser_download_url: 'https://github.com/acme/formaforge/releases/download/v1.13.5/formaforge.zip',
              url: 'https://api.github.com/repos/acme/formaforge/releases/assets/100',
            },
          ],
        },
      ]),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )) as typeof fetch;

  const stableOnly = await fetchGitHubReleasesSummary(
    'acme/formaforge',
    'formaforge',
    { includePrereleases: false },
    mockFetch
  );
  assert.equal(stableOnly.latestRelease?.tagName, 'v1.13.5');
  assert.equal(stableOnly.latestRelease?.sha256, hex);

  const withPre = await fetchGitHubReleasesSummary(
    'acme/formaforge',
    'formaforge',
    { includePrereleases: true },
    mockFetch
  );
  assert.equal(withPre.latestRelease?.tagName, 'v1.14.0-beta.1');
  assert.equal(withPre.latestRelease?.sha256, hex);
});

test('publishPluginReleaseToGitHub creates release, embeds SHA-256, and uploads latest and versioned ZIP assets', async () => {
  const calls: Array<{ url: string; method: string; body?: unknown }> = [];
  const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || 'GET';
    calls.push({ url, method, body: init?.body });

    if (url.includes('/releases/tags/v')) {
      return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    }
    if (url.endsWith('/releases') && method === 'POST') {
      return new Response(
        JSON.stringify({
          id: 555,
          html_url: 'https://github.com/acme/formaforge/releases/tag/v1.13.5',
        }),
        { status: 201 }
      );
    }
    if (url.startsWith('https://uploads.github.com/repos/acme/formaforge/releases/555/assets')) {
      return new Response(JSON.stringify({ id: 900 }), { status: 201 });
    }
    return new Response('Unexpected call', { status: 500 });
  }) as typeof fetch;

  const result = await publishPluginReleaseToGitHub({
    token: 'github_pat_test_token_1234567890',
    config: {
      ...DEFAULT_PLUGIN_CONFIG,
      pluginVersion: '1.13.5',
      updater: {
        ...DEFAULT_PLUGIN_CONFIG.updater,
        source: 'github',
        githubRepo: 'acme/formaforge',
        keepVersionedArchives: true,
      },
    },
    forms: SEED_FORMS,
    fetchImpl: mockFetch,
  });

  assert.equal(result.releaseId, 555);
  assert.equal(result.tagName, 'v1.13.5');
  assert.match(result.sha256, /^[a-f0-9]{64}$/);
  assert.deepEqual(result.uploadedAssets, ['formaforge.zip', 'formaforge-v1.13.5.zip']);
  assert.equal(result.updatedConfig.updater.source, 'github');
  assert.equal(result.updatedConfig.updater.githubRepo, 'acme/formaforge');
  assert.equal(calls.filter((c) => c.url.includes('uploads.github.com')).length, 2);
});
