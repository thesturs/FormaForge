import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDriveDownloadUrl,
  buildDriveFileViewUrl,
  buildDriveFolderViewUrl,
  buildDriveManifestUrl,
  buildMultipartRelatedBody,
  buildUpdateManifest,
  computeSha256Hex,
  extractDriveFileId,
  getReleaseFileNames,
  isValidSemver,
  normalizeDriveManifestUrl,
  sanitizePluginSlug,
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
