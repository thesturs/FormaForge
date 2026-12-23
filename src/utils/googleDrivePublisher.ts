import type { PluginBundleConfig, WordPressForm } from '../types/forms';

export const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
export const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
export const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';
export const ARCHIVED_SUBFOLDER_NAME = 'Archived';

export class DriveAuthExpiredError extends Error {
  constructor(
    message = 'Your Google Drive session has expired. Please sign in with Google again to continue.'
  ) {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

export interface DriveFileSummary {
  id: string;
  name: string;
  mimeType?: string;
  modifiedTime?: string;
  webViewLink?: string;
  size?: string;
}

export interface SkippedArchiveMove {
  file: DriveFileSummary;
  reason: string;
}

export interface FolderInspectionResult {
  manifestFile: DriveFileSummary | null;
  latestZipFile: DriveFileSummary | null;
  rootVersionedFiles: DriveFileSummary[];
  archivedFolder: DriveFileSummary | null;
  archivedFiles: DriveFileSummary[];
}

export interface UpdateManifestPayload {
  name: string;
  slug: string;
  version: string;
  author: string;
  requires: string;
  tested: string;
  requires_php: string;
  download_url: string;
  sha256: string;
  zip_bytes: number;
  last_updated: string;
  changelog: string;
  sections: {
    description: string;
    changelog: string;
  };
}

export type PublishStepId =
  | 'reserve_manifest'
  | 'build_zip'
  | 'upload_zip'
  | 'publish_manifest'
  | 'archive_old_versions';

export interface PublishStepProgress {
  step: PublishStepId;
  label: string;
}

export interface PublishReleaseResult {
  manifestFileId: string;
  manifestUrl: string;
  latestZipFileId: string;
  latestZipName: string;
  archiveZipFileId?: string;
  archiveZipName?: string;
  archivedFolderId?: string;
  movedToArchive: DriveFileSummary[];
  skippedArchiveMoves: SkippedArchiveMove[];
  sha256: string;
  zipBytes: number;
  publishedAt: string;
  updatedConfig: PluginBundleConfig;
}

export function sanitizePluginSlug(rawSlug: string): string {
  return (
    rawSlug
      .replace(/[^a-z0-9-]/gi, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'formaforge'
  );
}

export function isValidSemver(version: string): boolean {
  return /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version.trim());
}

export const ALLOWED_DRIVE_HOSTS = new Set([
  'drive.google.com',
  'drive.usercontent.google.com',
  'docs.google.com',
]);

export function buildDriveManifestUrl(fileId: string): string {
  const cleanId = fileId.trim();
  return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(cleanId)}`;
}

export function buildDriveDownloadUrl(fileId: string): string {
  const cleanId = fileId.trim();
  return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(cleanId)}&confirm=t`;
}

export function buildDriveFileViewUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId.trim())}/view`;
}

export function buildDriveFolderViewUrl(folderId: string): string {
  return `https://drive.google.com/drive/folders/${encodeURIComponent(folderId.trim())}`;
}

export type DriveUrlNormalizationResult =
  | { ok: true; url: string; fileId: string | null; converted: boolean }
  | { ok: false; error: string };

export function extractDriveFileId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_DRIVE_HOSTS.has(host)) return null;
  if (/\/folders(?:\/|$)/i.test(parsed.pathname)) return null;

  const pathMatch = parsed.pathname.match(/\/(?:file\/)?d\/([A-Za-z0-9_-]{10,128})(?:\/|$)/);
  if (pathMatch?.[1]) {
    return pathMatch[1];
  }
  const queryId = parsed.searchParams.get('id')?.trim();
  if (queryId && /^[A-Za-z0-9_-]{10,128}$/.test(queryId)) {
    return queryId;
  }
  return null;
}

export function normalizeDriveManifestUrl(rawInput: string): DriveUrlNormalizationResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: true, url: '', fileId: null, converted: false };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error:
        'Enter a valid HTTPS Google Drive link (for example, https://drive.google.com/file/d/.../view).',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      error: 'Manifest URL must use HTTPS (https://drive.google.com/...).',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_DRIVE_HOSTS.has(host)) {
    return {
      ok: false,
      error:
        'Manifest URL must be hosted on drive.google.com, drive.usercontent.google.com, or docs.google.com.',
    };
  }

  if (/\/folders(?:\/|$)/i.test(parsed.pathname)) {
    return {
      ok: false,
      error:
        'That is a Google Drive folder link. Paste the manifest JSON file share link or pick the folder with Browse Drive Folders.',
    };
  }

  const fileId = extractDriveFileId(trimmed);
  if (!fileId) {
    return {
      ok: false,
      error:
        'Could not locate a valid Google Drive file ID (10–128 characters) in that link. Paste a standard file share link (https://drive.google.com/file/d/<ID>/view) or direct download URL.',
    };
  }

  const canonical = buildDriveManifestUrl(fileId);
  return {
    ok: true,
    url: canonical,
    fileId,
    converted: canonical !== trimmed,
  };
}

export function getReleaseFileNames(slug: string, version: string): {
  manifestName: string;
  latestZipName: string;
  archiveZipName: string;
} {
  const safeSlug = sanitizePluginSlug(slug);
  const cleanVer = version.trim() || '1.0.0';
  return {
    manifestName: `${safeSlug}-update-manifest.json`,
    latestZipName: `${safeSlug}.zip`,
    archiveZipName: `${safeSlug}-v${cleanVer}.zip`,
  };
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function isVersionedPluginZip(fileName: string, slug: string): boolean {
  const safeSlug = sanitizePluginSlug(slug);
  const pattern = new RegExp(
    `^${escapeRegExp(safeSlug)}-v?\\d+\\.\\d+\\.\\d+(?:-[0-9A-Za-z.-]+)?\\.zip$`,
    'i'
  );
  return pattern.test(fileName.trim());
}

export function getOlderVersionedZipsToArchive(
  rootFiles: DriveFileSummary[],
  slug: string,
  currentVersion: string
): DriveFileSummary[] {
  const safeSlug = sanitizePluginSlug(slug);
  const cleanVer = currentVersion.trim();
  const currentNames = new Set(
    cleanVer
      ? [
          `${safeSlug}-v${cleanVer}.zip`.toLowerCase(),
          `${safeSlug}-${cleanVer}.zip`.toLowerCase(),
        ]
      : []
  );

  return rootFiles.filter((file) => {
    if (file.mimeType === DRIVE_FOLDER_MIME) return false;
    if (!isVersionedPluginZip(file.name, safeSlug)) return false;
    return !currentNames.has(file.name.trim().toLowerCase());
  });
}

export function buildUpdateManifest(params: {
  config: PluginBundleConfig;
  downloadUrl: string;
  sha256: string;
  zipBytes: number;
  publishedAt?: string;
}): UpdateManifestPayload {
  const safeSlug = sanitizePluginSlug(params.config.pluginSlug);
  const publishedAt = params.publishedAt ?? new Date().toISOString();
  const changelogNotes =
    params.config.updater.releaseNotes.trim() ||
    `FormaForge v${params.config.pluginVersion} release published via FormaForge Studio.`;

  return {
    name: params.config.pluginName.trim() || 'FormaForge Forms',
    slug: safeSlug,
    version: params.config.pluginVersion.trim(),
    author: params.config.authorName.trim() || 'FormaForge Studio',
    requires: '6.4',
    tested: params.config.testedUpTo || '6.8',
    requires_php: params.config.requiresPhp || '8.0',
    download_url: params.downloadUrl,
    sha256: params.sha256.toLowerCase(),
    zip_bytes: params.zipBytes,
    last_updated: publishedAt,
    changelog: changelogNotes,
    sections: {
      description:
        'Visual WordPress form builder with 26 field types, 6 preset themes, floating labels, anti-spam suite, Mailgun/SMTP delivery, Block API v3 Gutenberg block, and Google Drive auto-updates.',
      changelog: `<h4>${params.config.pluginVersion}</h4><p>${escapeHtmlBasic(changelogNotes).replace(/\r?\n/g, '<br />')}</p>`,
    },
  };
}

function escapeHtmlBasic(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function computeSha256Hex(
  data: ArrayBuffer | Uint8Array
): Promise<string> {
  const bytes =
    data instanceof Uint8Array
      ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
      : new Uint8Array(data);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function buildMultipartRelatedBody(
  metadata: Record<string, unknown>,
  payload: Uint8Array | string,
  contentType: string,
  boundary = 'formaforge_drive_boundary'
): { body: Blob; contentTypeHeader: string } {
  const metaPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${contentType}\r\n\r\n`;
  const closing = `\r\n--${boundary}--`;
  const payloadPart: BlobPart =
    typeof payload === 'string' ? payload : new Uint8Array(payload);

  return {
    body: new Blob([metaPart, payloadPart, closing], {
      type: `multipart/related; boundary=${boundary}`,
    }),
    contentTypeHeader: `multipart/related; boundary=${boundary}`,
  };
}

async function driveFetchJson<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(url, { ...init, headers });

  if (res.status === 401) {
    throw new DriveAuthExpiredError();
  }

  if (!res.ok) {
    let detail = `Google Drive request failed (${res.status}).`;
    try {
      const errBody = (await res.json()) as { error?: { message?: string } };
      if (errBody?.error?.message) {
        detail = errBody.error.message;
      }
    } catch {
      // Ignore JSON parse errors on error response
    }
    throw new Error(detail);
  }

  return (await res.json()) as T;
}

function escapeDriveQueryLiteral(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export async function inspectDriveReleaseFolder(
  accessToken: string,
  folderId: string,
  slug: string
): Promise<FolderInspectionResult> {
  const safeSlug = sanitizePluginSlug(slug);
  const { manifestName, latestZipName } = getReleaseFileNames(safeSlug, '0.0.0');
  const q = `'${escapeDriveQueryLiteral(folderId)}' in parents and trashed = false`;
  const params = new URLSearchParams({
    q,
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink,size)',
    orderBy: 'modifiedTime desc',
    pageSize: '100',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  const data = await driveFetchJson<{ files?: DriveFileSummary[] }>(
    `${DRIVE_API_BASE}/files?${params.toString()}`,
    accessToken
  );
  const list = data.files ?? [];

  const manifestFile =
    list.find((f) => f.mimeType !== DRIVE_FOLDER_MIME && f.name === manifestName) ??
    null;
  const latestZipFile =
    list.find((f) => f.mimeType !== DRIVE_FOLDER_MIME && f.name === latestZipName) ??
    null;
  const rootVersionedFiles = list.filter(
    (f) => f.mimeType !== DRIVE_FOLDER_MIME && isVersionedPluginZip(f.name, safeSlug)
  );
  const archivedFolder =
    list.find(
      (f) => f.mimeType === DRIVE_FOLDER_MIME && f.name === ARCHIVED_SUBFOLDER_NAME
    ) ?? null;

  let archivedFiles: DriveFileSummary[] = [];
  if (archivedFolder) {
    const archiveParams = new URLSearchParams({
      q: `'${escapeDriveQueryLiteral(archivedFolder.id)}' in parents and trashed = false`,
      fields: 'files(id,name,mimeType,modifiedTime,webViewLink,size)',
      orderBy: 'modifiedTime desc',
      pageSize: '100',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });
    const archivedData = await driveFetchJson<{ files?: DriveFileSummary[] }>(
      `${DRIVE_API_BASE}/files?${archiveParams.toString()}`,
      accessToken
    );
    archivedFiles = (archivedData.files ?? []).filter(
      (f) =>
        f.mimeType !== DRIVE_FOLDER_MIME && f.name.toLowerCase().endsWith('.zip')
    );
  }

  return {
    manifestFile,
    latestZipFile,
    rootVersionedFiles,
    archivedFolder,
    archivedFiles,
  };
}

export async function createDriveReleaseFolder(
  accessToken: string,
  folderName: string,
  parentFolderId?: string
): Promise<DriveFileSummary> {
  const cleanName = folderName.trim() || 'FormaForge WordPress Releases';
  const payload: Record<string, unknown> = {
    name: cleanName,
    mimeType: DRIVE_FOLDER_MIME,
  };
  if (parentFolderId?.trim()) {
    payload.parents = [parentFolderId.trim()];
  }
  return driveFetchJson<DriveFileSummary>(
    `${DRIVE_API_BASE}/files?fields=id,name,mimeType,webViewLink&supportsAllDrives=true`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
}

export async function findOrCreateArchivedSubfolder(
  accessToken: string,
  parentFolderId: string,
  existingArchivedFolder?: DriveFileSummary | null
): Promise<DriveFileSummary> {
  if (existingArchivedFolder?.id) {
    return existingArchivedFolder;
  }

  const q =
    `'${escapeDriveQueryLiteral(parentFolderId)}' in parents ` +
    `and name = '${escapeDriveQueryLiteral(ARCHIVED_SUBFOLDER_NAME)}' ` +
    `and mimeType = '${DRIVE_FOLDER_MIME}' ` +
    `and trashed = false`;
  const params = new URLSearchParams({
    q,
    fields: 'files(id,name,mimeType,webViewLink)',
    pageSize: '5',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  const existing = await driveFetchJson<{ files?: DriveFileSummary[] }>(
    `${DRIVE_API_BASE}/files?${params.toString()}`,
    accessToken
  );
  if (existing.files && existing.files[0]) {
    return existing.files[0];
  }

  return createDriveReleaseFolder(
    accessToken,
    ARCHIVED_SUBFOLDER_NAME,
    parentFolderId
  );
}

export async function moveDriveFileToFolder(
  accessToken: string,
  fileId: string,
  fromParentId: string,
  toParentId: string
): Promise<DriveFileSummary> {
  const params = new URLSearchParams({
    addParents: toParentId,
    removeParents: fromParentId,
    fields: 'id,name,mimeType,modifiedTime,webViewLink,size',
    supportsAllDrives: 'true',
  });
  return driveFetchJson<DriveFileSummary>(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?${params.toString()}`,
    accessToken,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }
  );
}

export async function archiveOlderPluginVersions(params: {
  accessToken: string;
  rootFolderId: string;
  filesToMove: DriveFileSummary[];
  existingArchivedFolder?: DriveFileSummary | null;
}): Promise<{
  archivedFolder: DriveFileSummary | null;
  movedFiles: DriveFileSummary[];
  skippedFiles: SkippedArchiveMove[];
}> {
  const { accessToken, rootFolderId, filesToMove, existingArchivedFolder } = params;
  if (filesToMove.length === 0) {
    return {
      archivedFolder: existingArchivedFolder ?? null,
      movedFiles: [],
      skippedFiles: [],
    };
  }

  const archivedFolder = await findOrCreateArchivedSubfolder(
    accessToken,
    rootFolderId,
    existingArchivedFolder
  );

  const movedFiles: DriveFileSummary[] = [];
  const skippedFiles: SkippedArchiveMove[] = [];

  for (const file of filesToMove) {
    try {
      const moved = await moveDriveFileToFolder(
        accessToken,
        file.id,
        rootFolderId,
        archivedFolder.id
      );
      movedFiles.push(moved);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        throw err;
      }
      skippedFiles.push({
        file,
        reason:
          err instanceof Error
            ? err.message
            : 'Insufficient Google Drive permission to move this file.',
      });
    }
  }

  return {
    archivedFolder,
    movedFiles,
    skippedFiles,
  };
}

async function ensurePublicReadPermission(
  accessToken: string,
  fileId: string
): Promise<void> {
  await driveFetchJson(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}/permissions?supportsAllDrives=true`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone',
      }),
    }
  );
}

async function uploadOrUpdateDriveFile(params: {
  accessToken: string;
  existingFileId?: string;
  folderId: string;
  fileName: string;
  mimeType: string;
  payload: Uint8Array | string;
}): Promise<DriveFileSummary> {
  const isUpdate = Boolean(params.existingFileId);
  const metadata: Record<string, unknown> = isUpdate
    ? { name: params.fileName }
    : {
        name: params.fileName,
        mimeType: params.mimeType,
        parents: [params.folderId],
      };

  const { body, contentTypeHeader } = buildMultipartRelatedBody(
    metadata,
    params.payload,
    params.mimeType
  );

  const url = isUpdate
    ? `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(params.existingFileId!)}?uploadType=multipart&fields=id,name,modifiedTime,webViewLink,size&supportsAllDrives=true`
    : `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,modifiedTime,webViewLink,size&supportsAllDrives=true`;

  try {
    return await driveFetchJson<DriveFileSummary>(url, params.accessToken, {
      method: isUpdate ? 'PATCH' : 'POST',
      headers: { 'Content-Type': contentTypeHeader },
      body,
    });
  } catch (err) {
    // If the previously cached file ID was deleted or inaccessible, fall back to creating a fresh file in the folder
    if (isUpdate && !(err instanceof DriveAuthExpiredError)) {
      const createMeta = {
        name: params.fileName,
        mimeType: params.mimeType,
        parents: [params.folderId],
      };
      const fallback = buildMultipartRelatedBody(
        createMeta,
        params.payload,
        params.mimeType
      );
      return driveFetchJson<DriveFileSummary>(
        `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,modifiedTime,webViewLink,size&supportsAllDrives=true`,
        params.accessToken,
        {
          method: 'POST',
          headers: { 'Content-Type': fallback.contentTypeHeader },
          body: fallback.body,
        }
      );
    }
    throw err;
  }
}

export async function initializeDriveManifestFile(params: {
  accessToken: string;
  folderId: string;
  config: PluginBundleConfig;
}): Promise<{
  manifestFileId: string;
  manifestUrl: string;
  manifestName: string;
  alreadyExisted: boolean;
}> {
  const { accessToken, folderId, config } = params;
  const cleanFolderId = folderId.trim();
  if (!cleanFolderId) {
    throw new Error('Select a destination Google Drive folder before initializing the manifest feed.');
  }
  const safeSlug = sanitizePluginSlug(config.pluginSlug);
  const { manifestName } = getReleaseFileNames(safeSlug, config.pluginVersion);

  const existing = await inspectDriveReleaseFolder(accessToken, cleanFolderId, safeSlug);
  if (existing.manifestFile) {
    const manifestUrl = buildDriveManifestUrl(existing.manifestFile.id);
    return {
      manifestFileId: existing.manifestFile.id,
      manifestUrl,
      manifestName,
      alreadyExisted: true,
    };
  }

  const starterManifest = JSON.stringify(
    {
      name: config.pluginName.trim() || 'FormaForge Forms',
      slug: safeSlug,
      version: config.pluginVersion.trim() || '1.0.0',
      author: config.authorName.trim() || 'FormaForge Studio',
      requires: '6.4',
      tested: config.testedUpTo || '6.8',
      requires_php: config.requiresPhp || '8.0',
      status: 'initialized',
      last_updated: new Date().toISOString(),
    },
    null,
    2
  );

  const created = await uploadOrUpdateDriveFile({
    accessToken,
    folderId: cleanFolderId,
    fileName: manifestName,
    mimeType: 'application/json',
    payload: starterManifest,
  });
  await ensurePublicReadPermission(accessToken, created.id);

  return {
    manifestFileId: created.id,
    manifestUrl: buildDriveManifestUrl(created.id),
    manifestName,
    alreadyExisted: false,
  };
}

export async function publishPluginReleaseToDrive(params: {
  accessToken: string;
  config: PluginBundleConfig;
  forms: WordPressForm[];
  onProgress?: (progress: PublishStepProgress) => void;
}): Promise<PublishReleaseResult> {
  const { accessToken, config, forms, onProgress } = params;
  const folderId = config.updater.driveFolderId.trim();
  if (!folderId) {
    throw new Error('Select a destination Google Drive folder before publishing.');
  }
  if (!isValidSemver(config.pluginVersion)) {
    throw new Error('Enter a valid semantic version (for example, 1.13.0) before publishing.');
  }

  const safeSlug = sanitizePluginSlug(config.pluginSlug);
  const { manifestName, latestZipName, archiveZipName } = getReleaseFileNames(
    safeSlug,
    config.pluginVersion
  );

  // Step 1: Locate or reserve the permanent manifest file ID so its URL is baked directly into the plugin ZIP
  onProgress?.({
    step: 'reserve_manifest',
    label: `Preparing ${manifestName} in Google Drive...`,
  });

  let manifestFileId = config.updater.manifestFileId.trim();
  let latestZipFileId = config.updater.latestZipFileId.trim();
  let existingRootVersionedFiles: DriveFileSummary[] = [];
  let existingArchivedFolder: DriveFileSummary | null = null;

  try {
    const existing = await inspectDriveReleaseFolder(accessToken, folderId, safeSlug);
    if (!manifestFileId && existing.manifestFile) {
      manifestFileId = existing.manifestFile.id;
    }
    if (!latestZipFileId && existing.latestZipFile) {
      latestZipFileId = existing.latestZipFile.id;
    }
    existingRootVersionedFiles = existing.rootVersionedFiles;
    existingArchivedFolder = existing.archivedFolder;
  } catch (err) {
    if (err instanceof DriveAuthExpiredError) throw err;
  }

  if (!manifestFileId) {
    const placeholderManifest = JSON.stringify(
      {
        name: config.pluginName,
        slug: safeSlug,
        version: config.pluginVersion,
        status: 'initializing',
      },
      null,
      2
    );
    const createdManifest = await uploadOrUpdateDriveFile({
      accessToken,
      folderId,
      fileName: manifestName,
      mimeType: 'application/json',
      payload: placeholderManifest,
    });
    manifestFileId = createdManifest.id;
    await ensurePublicReadPermission(accessToken, manifestFileId);
  }

  const manifestUrl = buildDriveManifestUrl(manifestFileId);

  // Step 2: Compile the plugin ZIP with the permanent Manifest URL baked in and compute SHA-256
  onProgress?.({
    step: 'build_zip',
    label: `Compiling ${latestZipName} and computing SHA-256 checksum...`,
  });

  const configWithManifest: PluginBundleConfig = {
    ...config,
    updater: {
      ...config.updater,
      enabled: true,
      manifestFileId,
      manifestUrl,
    },
  };

  const { buildPluginZipBlob } = await import('./wpPluginGenerator');
  const zipBlob = await buildPluginZipBlob(configWithManifest, forms);
  const zipBuffer = await zipBlob.arrayBuffer();
  const zipBytes = zipBuffer.byteLength;
  const zipUint8 = new Uint8Array(zipBuffer);
  const sha256 = await computeSha256Hex(zipUint8);

  // Step 3: Upload/update stable latest ZIP (+ optional immutable versioned archive)
  onProgress?.({
    step: 'upload_zip',
    label: config.updater.keepVersionedArchives
      ? `Uploading ${latestZipName} and ${archiveZipName} to Google Drive...`
      : `Uploading ${latestZipName} to Google Drive...`,
  });

  const uploadedLatestZip = await uploadOrUpdateDriveFile({
    accessToken,
    existingFileId: latestZipFileId || undefined,
    folderId,
    fileName: latestZipName,
    mimeType: 'application/zip',
    payload: zipUint8,
  });
  latestZipFileId = uploadedLatestZip.id;
  await ensurePublicReadPermission(accessToken, latestZipFileId);

  let archiveZipFileId: string | undefined;
  if (config.updater.keepVersionedArchives) {
    const existingSameVersion = existingRootVersionedFiles.find(
      (f) => f.name.trim().toLowerCase() === archiveZipName.toLowerCase()
    );
    const uploadedArchive = await uploadOrUpdateDriveFile({
      accessToken,
      existingFileId: existingSameVersion?.id,
      folderId,
      fileName: archiveZipName,
      mimeType: 'application/zip',
      payload: zipUint8,
    });
    archiveZipFileId = uploadedArchive.id;
    await ensurePublicReadPermission(accessToken, archiveZipFileId);
  }

  // Step 4: Write verified release metadata to the permanent manifest file
  onProgress?.({
    step: 'publish_manifest',
    label: `Publishing verified release metadata to ${manifestName}...`,
  });

  const publishedAt = new Date().toISOString();
  const manifestPayload = buildUpdateManifest({
    config: configWithManifest,
    downloadUrl: buildDriveDownloadUrl(latestZipFileId),
    sha256,
    zipBytes,
    publishedAt,
  });

  const updatedManifest = await uploadOrUpdateDriveFile({
    accessToken,
    existingFileId: manifestFileId,
    folderId,
    fileName: manifestName,
    mimeType: 'application/json',
    payload: JSON.stringify(manifestPayload, null, 2),
  });
  manifestFileId = updatedManifest.id;
  await ensurePublicReadPermission(accessToken, manifestFileId);

  // Step 5: Automatically move older versioned plugin ZIPs from root folder into Archived subfolder
  const filesToArchive = getOlderVersionedZipsToArchive(
    existingRootVersionedFiles,
    safeSlug,
    config.pluginVersion
  );
  onProgress?.({
    step: 'archive_old_versions',
    label:
      filesToArchive.length > 0
        ? `Moving ${filesToArchive.length} older versioned ZIP(s) into ${ARCHIVED_SUBFOLDER_NAME}...`
        : `Checking for older plugin versions to archive...`,
  });

  const archiveOutcome = await archiveOlderPluginVersions({
    accessToken,
    rootFolderId: folderId,
    filesToMove: filesToArchive,
    existingArchivedFolder,
  });

  const finalManifestUrl = buildDriveManifestUrl(manifestFileId);

  const updatedConfig: PluginBundleConfig = {
    ...configWithManifest,
    updater: {
      ...configWithManifest.updater,
      enabled: true,
      manifestFileId,
      manifestUrl: finalManifestUrl,
      latestZipFileId,
      lastPublishedVersion: config.pluginVersion.trim(),
      lastPublishedAt: publishedAt,
      lastPublishedSha256: sha256,
      lastPublishedBytes: zipBytes,
    },
  };

  return {
    manifestFileId,
    manifestUrl: finalManifestUrl,
    latestZipFileId,
    latestZipName,
    archiveZipFileId,
    archiveZipName: config.updater.keepVersionedArchives ? archiveZipName : undefined,
    archivedFolderId: archiveOutcome.archivedFolder?.id,
    movedToArchive: archiveOutcome.movedFiles,
    skippedArchiveMoves: archiveOutcome.skippedFiles,
    sha256,
    zipBytes,
    publishedAt,
    updatedConfig,
  };
}

// --- Native Google Drive Folder Picker (Client-Side Widget, No Developer Key) ---

interface GooglePickerDocument {
  id: string;
  name: string;
  mimeType?: string;
}

interface GooglePickerResponse {
  action: string;
  docs?: GooglePickerDocument[];
}

interface GooglePickerDocsView {
  setIncludeFolders(include: boolean): GooglePickerDocsView;
  setSelectFolderEnabled(enabled: boolean): GooglePickerDocsView;
  setMode(mode: string): GooglePickerDocsView;
}

interface GooglePickerInstance {
  setVisible(visible: boolean): void;
}

interface GooglePickerBuilder {
  addView(view: GooglePickerDocsView): GooglePickerBuilder;
  setOAuthToken(token: string): GooglePickerBuilder;
  setOrigin(origin: string): GooglePickerBuilder;
  setTitle(title: string): GooglePickerBuilder;
  setCallback(cb: (data: GooglePickerResponse) => void): GooglePickerBuilder;
  build(): GooglePickerInstance;
}

interface GoogleGlobal {
  picker?: {
    Action: { PICKED: string; CANCEL: string };
    ViewId: { FOLDERS: string; DOCS: string };
    DocsViewMode: { LIST: string; GRID: string };
    DocsView: new (viewId?: string) => GooglePickerDocsView;
    PickerBuilder: new () => GooglePickerBuilder;
  };
}

interface GapiGlobal {
  load(module: string, options: { callback: () => void; onerror?: () => void }): void;
}

declare global {
  interface Window {
    gapi?: GapiGlobal;
    google?: GoogleGlobal;
  }
}

let pickerLoadPromise: Promise<void> | null = null;

function loadGooglePickerApi(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Picker is only available in a browser.'));
  }
  if (window.google?.picker) {
    return Promise.resolve();
  }
  if (pickerLoadPromise) {
    return pickerLoadPromise;
  }

  pickerLoadPromise = new Promise<void>((resolve, reject) => {
    const finishLoad = () => {
      if (!window.gapi) {
        pickerLoadPromise = null;
        reject(new Error('Google API script loaded without gapi namespace.'));
        return;
      }
      window.gapi.load('picker', {
        callback: () => resolve(),
        onerror: () => {
          pickerLoadPromise = null;
          reject(new Error('Failed to load Google Drive Folder Picker module.'));
        },
      });
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://apis.google.com/js/api.js"]'
    );
    if (existing && window.gapi) {
      finishLoad();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.async = true;
    script.defer = true;
    script.onload = finishLoad;
    script.onerror = () => {
      pickerLoadPromise = null;
      reject(new Error('Unable to load Google Picker script. Check your network connection.'));
    };
    document.head.appendChild(script);
  });

  return pickerLoadPromise;
}

export async function openGoogleDriveFolderPicker(
  accessToken: string
): Promise<{ id: string; name: string } | null> {
  await loadGooglePickerApi();
  const pickerNs = window.google?.picker;
  if (!pickerNs) {
    throw new Error('Google Drive Folder Picker did not initialize.');
  }

  const pickerOrigin =
    window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0
      ? window.location.ancestorOrigins[window.location.ancestorOrigins.length - 1]
      : window.location.origin;

  return new Promise((resolve) => {
    const folderView = new pickerNs.DocsView(pickerNs.ViewId.FOLDERS)
      .setIncludeFolders(true)
      .setSelectFolderEnabled(true)
      .setMode(pickerNs.DocsViewMode.LIST);

    const picker = new pickerNs.PickerBuilder()
      .addView(folderView)
      .setOAuthToken(accessToken)
      .setOrigin(pickerOrigin)
      .setTitle('Select Destination Folder for FormaForge Releases')
      .setCallback((data: GooglePickerResponse) => {
        if (data.action === pickerNs.Action.PICKED && data.docs && data.docs[0]) {
          resolve({
            id: data.docs[0].id,
            name: data.docs[0].name,
          });
        } else if (data.action === pickerNs.Action.CANCEL) {
          resolve(null);
        }
      })
      .build();

    picker.setVisible(true);
  });
}
