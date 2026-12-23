import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCHIVED_SUBFOLDER_NAME,
  archiveOlderPluginVersions,
  buildDriveDownloadUrl,
  buildDriveFileViewUrl,
  buildDriveFolderViewUrl,
  buildDriveManifestUrl,
  buildMultipartRelatedBody,
  buildUpdateManifest,
  computeSha256Hex,
  DRIVE_FOLDER_MIME,
  extractDriveFileId,
  getOlderVersionedZipsToArchive,
  getReleaseFileNames,
  inspectDriveReleaseFolder,
  isValidSemver,
  isVersionedPluginZip,
  normalizeDriveManifestUrl,
  sanitizePluginSlug,
  type DriveFileSummary,
} from './googleDrivePublisher';
import { DEFAULT_PLUGIN_CONFIG } from './seedData';

test('isValidSemver validates semantic versions accurately', () => {
  assert.equal(isValidSemver('1.13.3'), true);
  assert.equal(isValidSemver('2.0.1-beta.1'), true);
  assert.equal(isValidSemver('0.1.0'), true);
  assert.equal(isValidSemver('1.13'), false);
  assert.equal(isValidSemver('v1.13.3'), false);
  assert.equal(isValidSemver(''), false);
});

test('sanitizePluginSlug normalizes folder and artifact slugs safely', () => {
  assert.equal(sanitizePluginSlug('FormaForge Pro!'), 'formaforge-pro');
  assert.equal(sanitizePluginSlug('  ---  '), 'formaforge');
  assert.equal(sanitizePluginSlug('my__forms_2026'), 'my-forms-2026');
});

test('Google Drive URL builders and release artifact filenames are deterministic', () => {
  assert.equal(
    buildDriveManifestUrl('1AbC_dEf-99'),
    'https://drive.google.com/uc?export=download&id=1AbC_dEf-99'
  );
  assert.equal(
    buildDriveDownloadUrl('1AbC_dEf-99'),
    'https://drive.google.com/uc?export=download&id=1AbC_dEf-99&confirm=t'
  );
  assert.equal(
    buildDriveFileViewUrl('1AbC_dEf-99'),
    'https://drive.google.com/file/d/1AbC_dEf-99/view'
  );
  assert.equal(
    buildDriveFolderViewUrl('folder_123'),
    'https://drive.google.com/drive/folders/folder_123'
  );

  const names = getReleaseFileNames('FormaForge Forms', '1.13.3');
  assert.equal(names.latestZipName, 'formaforge-forms.zip');
  assert.equal(names.archiveZipName, 'formaforge-forms-v1.13.3.zip');
  assert.equal(names.manifestName, 'formaforge-forms-update-manifest.json');
});

test('extractDriveFileId and normalizeDriveManifestUrl convert standard Drive share links and enforce 10-128 char ID bounds', () => {
  const fileId = '1AbCdEfGhIjKlMnOpQrSt';
  const canonical = `https://drive.google.com/uc?export=download&id=${fileId}`;

  assert.equal(
    extractDriveFileId(`https://drive.google.com/file/d/${fileId}/view?usp=sharing`),
    fileId
  );
  assert.equal(
    extractDriveFileId(`https://drive.google.com/file/d/${fileId}/edit?usp=sharing`),
    fileId
  );
  assert.equal(
    extractDriveFileId(`https://drive.google.com/open?id=${fileId}`),
    fileId
  );
  assert.equal(
    extractDriveFileId(`https://drive.usercontent.google.com/download?id=${fileId}&export=download`),
    fileId
  );
  assert.equal(
    extractDriveFileId(`https://drive.google.com/drive/folders/${fileId}`),
    null
  );
  assert.equal(
    extractDriveFileId('https://drive.google.com/file/d/short1234/view'),
    null
  );
  assert.equal(
    extractDriveFileId(`https://drive.google.com/file/d/${'A'.repeat(129)}/view`),
    null
  );

  const fromShare = normalizeDriveManifestUrl(
    `https://drive.google.com/file/d/${fileId}/view?usp=sharing`
  );
  assert.equal(fromShare.ok, true);
  if (fromShare.ok) {
    assert.equal(fromShare.url, canonical);
    assert.equal(fromShare.fileId, fileId);
    assert.equal(fromShare.converted, true);
  }

  const fromEdit = normalizeDriveManifestUrl(
    `https://drive.google.com/file/d/${fileId}/edit?usp=sharing`
  );
  assert.equal(fromEdit.ok, true);
  if (fromEdit.ok) {
    assert.equal(fromEdit.url, canonical);
    assert.equal(fromEdit.fileId, fileId);
    assert.equal(fromEdit.converted, true);
  }

  const fromOpen = normalizeDriveManifestUrl(
    `https://drive.google.com/open?id=${fileId}`
  );
  assert.equal(fromOpen.ok, true);
  if (fromOpen.ok) {
    assert.equal(fromOpen.url, canonical);
    assert.equal(fromOpen.converted, true);
  }

  const fromCanonical = normalizeDriveManifestUrl(canonical);
  assert.equal(fromCanonical.ok, true);
  if (fromCanonical.ok) {
    assert.equal(fromCanonical.url, canonical);
    assert.equal(fromCanonical.converted, false);
  }

  const fromEmpty = normalizeDriveManifestUrl('   ');
  assert.equal(fromEmpty.ok, true);
  if (fromEmpty.ok) {
    assert.equal(fromEmpty.url, '');
    assert.equal(fromEmpty.converted, false);
  }

  const fromHttp = normalizeDriveManifestUrl(
    `http://drive.google.com/file/d/${fileId}/view`
  );
  assert.equal(fromHttp.ok, false);

  const fromOtherHost = normalizeDriveManifestUrl(
    `https://example.com/file/d/${fileId}/view`
  );
  assert.equal(fromOtherHost.ok, false);

  const fromFolder = normalizeDriveManifestUrl(
    `https://drive.google.com/drive/folders/${fileId}`
  );
  assert.equal(fromFolder.ok, false);

  const fromTooShort = normalizeDriveManifestUrl(
    'https://drive.google.com/file/d/short1234/view'
  );
  assert.equal(fromTooShort.ok, false);

  const fromTooLong = normalizeDriveManifestUrl(
    `https://drive.google.com/open?id=${'A'.repeat(129)}`
  );
  assert.equal(fromTooLong.ok, false);

  const fromGarbage = normalizeDriveManifestUrl('not-a-valid-url');
  assert.equal(fromGarbage.ok, false);
});

test('computeSha256Hex matches canonical SHA-256 test vector', async () => {
  const bytes = new TextEncoder().encode('abc');
  const digest = await computeSha256Hex(bytes);
  assert.equal(
    digest,
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
  );
});

test('buildUpdateManifest produces a WordPress-compatible release manifest', () => {
  const config = {
    ...DEFAULT_PLUGIN_CONFIG,
    pluginVersion: '1.13.3',
    updater: {
      ...DEFAULT_PLUGIN_CONFIG.updater,
      releaseNotes: 'Added Google Drive auto-updates.',
    },
  };
  const manifest = buildUpdateManifest({
    config,
    downloadUrl: 'https://drive.google.com/uc?export=download&id=zipFileId123&confirm=t',
    sha256: 'A'.repeat(64),
    zipBytes: 123456,
    publishedAt: '2026-12-23T15:00:00.000Z',
  });

  assert.equal(manifest.name, config.pluginName);
  assert.equal(manifest.slug, 'formaforge');
  assert.equal(manifest.version, '1.13.3');
  assert.equal(
    manifest.download_url,
    'https://drive.google.com/uc?export=download&id=zipFileId123&confirm=t'
  );
  assert.equal(manifest.sha256, 'a'.repeat(64));
  assert.equal(manifest.zip_bytes, 123456);
  assert.equal(manifest.requires, '6.4');
  assert.equal(manifest.tested, config.testedUpTo);
  assert.equal(manifest.requires_php, config.requiresPhp);
  assert.equal(manifest.last_updated, '2026-12-23T15:00:00.000Z');
  assert.equal(manifest.changelog, 'Added Google Drive auto-updates.');
  assert.ok(manifest.sections.changelog.includes('Added Google Drive auto-updates.'));
});

test('buildMultipartRelatedBody formats RFC-compliant Drive upload multipart payload', async () => {
  const media = new TextEncoder().encode('{"version":"1.13.3"}');
  const { contentTypeHeader, body } = buildMultipartRelatedBody(
    { name: 'formaforge-update-manifest.json', parents: ['folder_1'] },
    media,
    'application/json',
    'test_boundary_123'
  );

  assert.equal(contentTypeHeader, 'multipart/related; boundary=test_boundary_123');
  const text = await body.text();
  assert.ok(text.includes('--test_boundary_123\r\nContent-Type: application/json; charset=UTF-8'));
  assert.ok(text.includes('"name":"formaforge-update-manifest.json"'));
  assert.ok(text.includes('Content-Type: application/json\r\n\r\n{"version":"1.13.3"}'));
  assert.ok(text.endsWith('\r\n--test_boundary_123--'));
});

test('isVersionedPluginZip matches versioned plugin archives and excludes stable/manifest/unrelated files', () => {
  assert.equal(isVersionedPluginZip('formaforge-v1.13.2.zip', 'formaforge'), true);
  assert.equal(isVersionedPluginZip('formaforge-1.13.2.zip', 'formaforge'), true);
  assert.equal(isVersionedPluginZip('formaforge-v2.0.0-beta.1.zip', 'formaforge'), true);
  assert.equal(isVersionedPluginZip('FORMAFORGE-V1.9.0.ZIP', 'FormaForge'), true);

  assert.equal(isVersionedPluginZip('formaforge.zip', 'formaforge'), false);
  assert.equal(isVersionedPluginZip('formaforge-update-manifest.json', 'formaforge'), false);
  assert.equal(isVersionedPluginZip('other-plugin-v1.0.0.zip', 'formaforge'), false);
  assert.equal(isVersionedPluginZip('formaforge-v1.13.zip', 'formaforge'), false);
  assert.equal(isVersionedPluginZip('formaforge-backup.zip', 'formaforge'), false);
});

test('getOlderVersionedZipsToArchive returns only older root versioned ZIPs and skips current release and folders', () => {
  const rootFiles: DriveFileSummary[] = [
    { id: '1', name: 'formaforge-update-manifest.json', mimeType: 'application/json' },
    { id: '2', name: 'formaforge.zip', mimeType: 'application/zip' },
    { id: '3', name: 'formaforge-v1.13.3.zip', mimeType: 'application/zip' },
    { id: '4', name: 'formaforge-1.13.3.zip', mimeType: 'application/zip' },
    { id: '5', name: 'formaforge-v1.13.2.zip', mimeType: 'application/zip' },
    { id: '6', name: 'formaforge-1.12.0.zip', mimeType: 'application/zip' },
    { id: '7', name: 'formaforge-v1.10.0.zip', mimeType: DRIVE_FOLDER_MIME },
    { id: '8', name: 'notes-v1.0.0.zip', mimeType: 'application/zip' },
  ];

  const toArchive = getOlderVersionedZipsToArchive(rootFiles, 'formaforge', '1.13.3');
  assert.deepEqual(
    toArchive.map((f) => f.id),
    ['5', '6']
  );
});

test('inspectDriveReleaseFolder partitions root files and inspects Archived subfolder', async () => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);

    if (calls.length === 1) {
      return new Response(
        JSON.stringify({
          files: [
            { id: 'manifest_1', name: 'formaforge-update-manifest.json', mimeType: 'application/json' },
            { id: 'latest_1', name: 'formaforge.zip', mimeType: 'application/zip' },
            { id: 'ver_old', name: 'formaforge-v1.13.2.zip', mimeType: 'application/zip' },
            { id: 'ver_curr', name: 'formaforge-v1.13.3.zip', mimeType: 'application/zip' },
            { id: 'archived_dir', name: ARCHIVED_SUBFOLDER_NAME, mimeType: DRIVE_FOLDER_MIME },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        files: [
          {
            id: 'arc_1',
            name: 'formaforge-v1.13.1.zip',
            mimeType: 'application/zip',
            size: '104857',
            modifiedTime: '2026-12-20T10:00:00.000Z',
          },
          { id: 'nested_dir', name: 'Old', mimeType: DRIVE_FOLDER_MIME },
          { id: 'readme_txt', name: 'readme.txt', mimeType: 'text/plain' },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const result = await inspectDriveReleaseFolder('tok_123', 'root_folder', 'formaforge');
    assert.equal(calls.length, 2);
    assert.ok(new URL(calls[0]).searchParams.get('q')?.includes("'root_folder' in parents"));
    assert.ok(new URL(calls[1]).searchParams.get('q')?.includes("'archived_dir' in parents"));
    assert.equal(result.manifestFile?.id, 'manifest_1');
    assert.equal(result.latestZipFile?.id, 'latest_1');
    assert.deepEqual(
      result.rootVersionedFiles.map((f) => f.id),
      ['ver_old', 'ver_curr']
    );
    assert.equal(result.archivedFolder?.id, 'archived_dir');
    assert.deepEqual(
      result.archivedFiles.map((f) => f.id),
      ['arc_1']
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('archiveOlderPluginVersions skips folder creation when no files need moving', async () => {
  const originalFetch = globalThis.fetch;
  let fetchCount = 0;

  globalThis.fetch = (async () => {
    fetchCount += 1;
    return new Response('{}', { status: 200 });
  }) as typeof fetch;

  try {
    const res = await archiveOlderPluginVersions({
      accessToken: 'tok_123',
      rootFolderId: 'root_1',
      filesToMove: [],
    });
    assert.equal(fetchCount, 0);
    assert.equal(res.archivedFolder, null);
    assert.deepEqual(res.movedFiles, []);
    assert.deepEqual(res.skippedFiles, []);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('archiveOlderPluginVersions creates Archived folder when absent, moves files, and skips 403 items gracefully', async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; method: string; body?: string }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method || 'GET';
    const body = typeof init?.body === 'string' ? init.body : undefined;
    requests.push({ url, method, body });

    // 1. Query for existing Archived folder -> none
    if (method === 'GET') {
      return new Response(JSON.stringify({ files: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 2. Create Archived subfolder
    if (method === 'POST') {
      return new Response(
        JSON.stringify({
          id: 'archived_new',
          name: ARCHIVED_SUBFOLDER_NAME,
          mimeType: DRIVE_FOLDER_MIME,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // 3. PATCH moves: first succeeds, second returns 403 (externally uploaded file)
    if (method === 'PATCH' && url.includes('/files/old_1?')) {
      return new Response(
        JSON.stringify({ id: 'old_1', name: 'formaforge-v1.13.1.zip', mimeType: 'application/zip' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ error: { message: 'Insufficient File Permissions' } }),
      { status: 403, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const res = await archiveOlderPluginVersions({
      accessToken: 'tok_123',
      rootFolderId: 'root_1',
      filesToMove: [
        { id: 'old_1', name: 'formaforge-v1.13.1.zip', mimeType: 'application/zip' },
        { id: 'old_2', name: 'formaforge-v1.13.0.zip', mimeType: 'application/zip' },
      ],
    });

    assert.equal(res.archivedFolder?.id, 'archived_new');
    assert.deepEqual(
      res.movedFiles.map((f) => f.id),
      ['old_1']
    );
    assert.equal(res.skippedFiles.length, 1);
    assert.equal(res.skippedFiles[0].file.id, 'old_2');
    assert.match(res.skippedFiles[0].reason, /Insufficient File Permissions/);

    const createReq = requests.find((r) => r.method === 'POST');
    assert.ok(createReq);
    assert.deepEqual(JSON.parse(createReq.body || '{}'), {
      name: ARCHIVED_SUBFOLDER_NAME,
      mimeType: DRIVE_FOLDER_MIME,
      parents: ['root_1'],
    });

    const patchReqs = requests.filter((r) => r.method === 'PATCH');
    assert.equal(patchReqs.length, 2);
    assert.ok(patchReqs[0].url.includes('addParents=archived_new'));
    assert.ok(patchReqs[0].url.includes('removeParents=root_1'));
    assert.ok(patchReqs[0].url.includes('supportsAllDrives=true'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('archiveOlderPluginVersions reuses existing Archived folder without extra lookup or create calls', async () => {
  const originalFetch = globalThis.fetch;
  const methods: string[] = [];

  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    methods.push(init?.method || 'GET');
    return new Response(
      JSON.stringify({ id: 'old_3', name: 'formaforge-v1.12.9.zip', mimeType: 'application/zip' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const res = await archiveOlderPluginVersions({
      accessToken: 'tok_123',
      rootFolderId: 'root_1',
      existingArchivedFolder: {
        id: 'archived_existing',
        name: ARCHIVED_SUBFOLDER_NAME,
        mimeType: DRIVE_FOLDER_MIME,
      },
      filesToMove: [
        { id: 'old_3', name: 'formaforge-v1.12.9.zip', mimeType: 'application/zip' },
      ],
    });
    assert.deepEqual(methods, ['PATCH']);
    assert.equal(res.archivedFolder?.id, 'archived_existing');
    assert.equal(res.movedFiles.length, 1);
    assert.equal(res.skippedFiles.length, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
