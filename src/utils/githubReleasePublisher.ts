import JSZip from 'jszip';
import type { PluginBundleConfig, WordPressForm } from '../types/forms';
import { generateWordPressPluginFiles } from './wpPluginGenerator';
import {
  computeSha256Hex,
  getReleaseFileNames,
  isValidSemver,
  sanitizePluginSlug,
} from './googleDrivePublisher';

export interface GitHubRepoNormalizationResult {
  ok: boolean;
  repo: string;
  owner: string;
  name: string;
  htmlUrl: string;
  apiLatestUrl: string;
  converted: boolean;
  error?: string;
}

export interface GitHubAssetSummary {
  id: number;
  name: string;
  size: number;
  browserDownloadUrl: string;
  apiUrl: string;
  digest?: string;
}

export interface GitHubReleaseSummary {
  id: number;
  tagName: string;
  name: string;
  htmlUrl: string;
  publishedAt: string;
  prerelease: boolean;
  draft: boolean;
  body: string;
  matchedAsset: GitHubAssetSummary | null;
  sha256: string;
}

export interface GitHubRepoInspectionResult {
  repo: string;
  releases: GitHubReleaseSummary[];
  latestRelease: GitHubReleaseSummary | null;
}

export type GitHubPublishStepId =
  | 'build_zip'
  | 'create_release'
  | 'upload_assets';

export interface GitHubPublishProgress {
  step: GitHubPublishStepId;
  message: string;
}

export interface GitHubPublishResult {
  releaseId: number;
  tagName: string;
  releaseUrl: string;
  version: string;
  sha256: string;
  zipBytes: number;
  uploadedAssets: string[];
  updatedConfig: PluginBundleConfig;
}

export interface CompiledGitHubReleaseBundle {
  zipBlob: Blob;
  zipBytes: number;
  sha256: string;
  tagName: string;
  latestZipName: string;
  archiveZipName: string;
  releaseBody: string;
}

const GITHUB_API_BASE = 'https://api.github.com';
const GITHUB_UPLOADS_BASE = 'https://uploads.github.com';
const GITHUB_API_VERSION = '2022-11-28';
const GITHUB_OWNER_REGEX = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const GITHUB_REPO_REGEX = /^[A-Za-z0-9._-]{1,100}$/;
const GITHUB_ASSET_NAME_REGEX = /^[A-Za-z0-9._-]{1,120}\.zip$/i;
const SHA256_REGEX = /^[a-f0-9]{64}$/i;

export function buildGitHubHtmlUrl(repo: string): string {
  return `https://github.com/${repo}`;
}

export function buildGitHubLatestApiUrl(repo: string): string {
  return `${GITHUB_API_BASE}/repos/${repo}/releases/latest`;
}

export function normalizeGitHubRepo(raw: string): GitHubRepoNormalizationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      ok: true,
      repo: '',
      owner: '',
      name: '',
      htmlUrl: '',
      apiLatestUrl: '',
      converted: false,
    };
  }

  let candidate = trimmed;

  // Support git@github.com:owner/repo.git
  const sshMatch = candidate.match(/^git@github\.com:([^/]+)\/([^/]+?)(?:\.git)?$/i);
  if (sshMatch) {
    candidate = `${sshMatch[1]}/${sshMatch[2]}`;
  } else if (/^https?:\/\//i.test(candidate)) {
    let parsed: URL;
    try {
      parsed = new URL(candidate);
    } catch {
      return {
        ok: false,
        repo: '',
        owner: '',
        name: '',
        htmlUrl: '',
        apiLatestUrl: '',
        converted: false,
        error: 'Enter a valid GitHub repository (owner/repo or https://github.com/owner/repo).',
      };
    }

    if (parsed.protocol !== 'https:') {
      return {
        ok: false,
        repo: '',
        owner: '',
        name: '',
        htmlUrl: '',
        apiLatestUrl: '',
        converted: false,
        error: 'GitHub repository URL must use HTTPS.',
      };
    }

    const host = parsed.hostname.toLowerCase();
    if (host !== 'github.com' && host !== 'www.github.com' && host !== 'api.github.com') {
      return {
        ok: false,
        repo: '',
        owner: '',
        name: '',
        htmlUrl: '',
        apiLatestUrl: '',
        converted: false,
        error: 'Only github.com repository URLs are supported.',
      };
    }

    const segments = parsed.pathname.split('/').filter(Boolean);
    if (host === 'api.github.com') {
      if (segments[0] !== 'repos' || segments.length < 3) {
        return {
          ok: false,
          repo: '',
          owner: '',
          name: '',
          htmlUrl: '',
          apiLatestUrl: '',
          converted: false,
          error: 'GitHub API URL must follow https://api.github.com/repos/owner/repo.',
        };
      }
      candidate = `${segments[1]}/${segments[2]}`;
    } else {
      if (segments.length < 2) {
        return {
          ok: false,
          repo: '',
          owner: '',
          name: '',
          htmlUrl: '',
          apiLatestUrl: '',
          converted: false,
          error: 'Include both owner and repository name (e.g. your-org/formaforge).',
        };
      }
      candidate = `${segments[0]}/${segments[1]}`;
    }
  } else {
    candidate = candidate.replace(/^\/+|\/+$/g, '');
  }

  candidate = candidate.replace(/\.git$/i, '');
  const parts = candidate.split('/').filter(Boolean);
  if (parts.length !== 2) {
    return {
      ok: false,
      repo: '',
      owner: '',
      name: '',
      htmlUrl: '',
      apiLatestUrl: '',
      converted: false,
      error: 'Format must be owner/repo (for example: acme-web/formaforge).',
    };
  }

  const [owner, name] = parts;
  if (!GITHUB_OWNER_REGEX.test(owner) || !GITHUB_REPO_REGEX.test(name) || name === '.' || name === '..') {
    return {
      ok: false,
      repo: '',
      owner: '',
      name: '',
      htmlUrl: '',
      apiLatestUrl: '',
      converted: false,
      error: 'Repository owner or name contains unsupported characters.',
    };
  }

  const canonical = `${owner}/${name}`;
  return {
    ok: true,
    repo: canonical,
    owner,
    name,
    htmlUrl: buildGitHubHtmlUrl(canonical),
    apiLatestUrl: buildGitHubLatestApiUrl(canonical),
    converted: canonical !== trimmed,
  };
}

export function validateGitHubAssetName(raw: string): {
  ok: boolean;
  assetName: string;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, assetName: '' };
  }
  if (!GITHUB_ASSET_NAME_REGEX.test(trimmed) || trimmed.includes('..')) {
    return {
      ok: false,
      assetName: '',
      error: 'Asset filename must end in .zip and use only letters, numbers, dots, hyphens, or underscores.',
    };
  }
  return { ok: true, assetName: trimmed };
}

export function extractSha256FromGitHubRelease(
  assetDigest?: string | null,
  releaseBody?: string | null
): string {
  if (typeof assetDigest === 'string') {
    const match = assetDigest.trim().match(/^sha256:([a-f0-9]{64})$/i);
    if (match) {
      return match[1].toLowerCase();
    }
  }
  if (typeof releaseBody === 'string') {
    const bodyMatch = releaseBody.match(/SHA-?256\s*[:=]\s*`?([a-f0-9]{64})`?/i);
    if (bodyMatch && SHA256_REGEX.test(bodyMatch[1])) {
      return bodyMatch[1].toLowerCase();
    }
  }
  return '';
}

export function pickMatchingReleaseZipAsset(
  assets: GitHubAssetSummary[],
  slug: string,
  preferredAssetName?: string
): GitHubAssetSummary | null {
  const safeSlug = sanitizePluginSlug(slug);
  const preferred = (preferredAssetName || '').trim().toLowerCase();
  if (preferred) {
    const exact = assets.find((a) => a.name.trim().toLowerCase() === preferred);
    if (exact) return exact;
  }

  const defaultLatest = `${safeSlug}.zip`.toLowerCase();
  const bySlug = assets.find((a) => a.name.trim().toLowerCase() === defaultLatest);
  if (bySlug) return bySlug;

  const versioned = assets.find((a) =>
    a.name.trim().toLowerCase().startsWith(`${safeSlug}-`) &&
    a.name.trim().toLowerCase().endsWith('.zip')
  );
  if (versioned) return versioned;

  return assets.find((a) => a.name.trim().toLowerCase().endsWith('.zip')) ?? null;
}

export function buildGitHubReleaseBody(
  releaseNotes: string,
  sha256: string,
  latestZipName: string
): string {
  const cleanedNotes = releaseNotes.trim() || 'Maintenance and stability update.';
  const withoutExistingChecksum = cleanedNotes
    .replace(/\n*---\n\*\*Package Integrity \(SHA-256\)\*\*[\s\S]*$/i, '')
    .trim();
  return [
    withoutExistingChecksum,
    '',
    '---',
    '**Package Integrity (SHA-256)**',
    `Asset: \`${latestZipName}\``,
    `SHA-256: \`${sha256}\``,
  ].join('\n');
}

function buildGitHubHeaders(token?: string, extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': GITHUB_API_VERSION,
    ...extra,
  };
  const trimmedToken = (token || '').trim();
  if (trimmedToken) {
    headers.Authorization = `Bearer ${trimmedToken}`;
  }
  return headers;
}

async function parseGitHubError(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as {
      message?: string;
      errors?: Array<{ message?: string; code?: string; field?: string }>;
    };
    if (res.status === 401) {
      return 'GitHub rejected the access token (401 Unauthorized). Check that your token is active and not expired.';
    }
    if (res.status === 403) {
      if (res.headers.get('x-ratelimit-remaining') === '0') {
        return 'GitHub API rate limit reached. Wait a moment or provide a Personal Access Token for higher limits.';
      }
      return data.message
        ? `GitHub permission denied (403): ${data.message}`
        : 'GitHub permission denied (403). Ensure your token includes Contents: Read & Write permission.';
    }
    if (res.status === 404) {
      return 'Repository or release not found (404). Verify owner/repo spelling, or provide a token if the repository is private.';
    }
    if (data.errors && data.errors.length > 0) {
      const detail = data.errors
        .map((e) => e.message || `${e.field || 'field'}: ${e.code || 'invalid'}`)
        .join('; ');
      return `${data.message || fallback} (${detail})`;
    }
    if (data.message) {
      return `${fallback}: ${data.message}`;
    }
  } catch {
    // Ignore JSON parse failures on non-JSON responses
  }
  return `${fallback} (HTTP ${res.status}).`;
}

export async function fetchGitHubReleasesSummary(
  repoRaw: string,
  slug: string,
  options?: {
    preferredAssetName?: string;
    includePrereleases?: boolean;
    token?: string;
  },
  fetchImpl: typeof fetch = fetch
): Promise<GitHubRepoInspectionResult> {
  const normalized = normalizeGitHubRepo(repoRaw);
  if (!normalized.ok || !normalized.repo) {
    throw new Error(normalized.error || 'Enter a valid GitHub repository (owner/repo).');
  }

  const res = await fetchImpl(
    `${GITHUB_API_BASE}/repos/${normalized.repo}/releases?per_page=8`,
    {
      headers: buildGitHubHeaders(options?.token),
    }
  );
  if (!res.ok) {
    throw new Error(await parseGitHubError(res, 'Could not load GitHub releases'));
  }

  const rawList = (await res.json()) as Array<{
    id: number;
    tag_name?: string;
    name?: string;
    html_url?: string;
    published_at?: string;
    created_at?: string;
    prerelease?: boolean;
    draft?: boolean;
    body?: string;
    assets?: Array<{
      id: number;
      name?: string;
      size?: number;
      browser_download_url?: string;
      url?: string;
      digest?: string;
    }>;
  }>;

  const releases: GitHubReleaseSummary[] = (Array.isArray(rawList) ? rawList : [])
    .filter((rel) => !rel.draft)
    .map((rel) => {
      const assets: GitHubAssetSummary[] = (rel.assets ?? []).map((a) => ({
        id: a.id,
        name: a.name || '',
        size: Number(a.size || 0),
        browserDownloadUrl: a.browser_download_url || '',
        apiUrl: a.url || '',
        digest: a.digest,
      }));
      const matchedAsset = pickMatchingReleaseZipAsset(
        assets,
        slug,
        options?.preferredAssetName
      );
      const body = rel.body || '';
      return {
        id: rel.id,
        tagName: rel.tag_name || '',
        name: rel.name || rel.tag_name || 'Untitled Release',
        htmlUrl: rel.html_url || `${normalized.htmlUrl}/releases`,
        publishedAt: rel.published_at || rel.created_at || '',
        prerelease: Boolean(rel.prerelease),
        draft: Boolean(rel.draft),
        body,
        matchedAsset,
        sha256: extractSha256FromGitHubRelease(matchedAsset?.digest, body),
      };
    });

  const eligible = options?.includePrereleases
    ? releases
    : releases.filter((r) => !r.prerelease);

  return {
    repo: normalized.repo,
    releases,
    latestRelease: eligible[0] ?? null,
  };
}

export async function compileGitHubReleaseBundle(
  config: PluginBundleConfig,
  forms: WordPressForm[]
): Promise<CompiledGitHubReleaseBundle> {
  const version = config.pluginVersion.trim();
  if (!isValidSemver(version)) {
    throw new Error('Plugin version must use semantic versioning (e.g. 1.13.5).');
  }
  const normalizedRepo = normalizeGitHubRepo(config.updater.githubRepo || '');
  if (!normalizedRepo.ok || !normalizedRepo.repo) {
    throw new Error(normalizedRepo.error || 'Enter a valid GitHub repository (owner/repo).');
  }

  const safeSlug = sanitizePluginSlug(config.pluginSlug);
  const { latestZipName, archiveZipName } = getReleaseFileNames(safeSlug, version);
  const effectiveConfig: PluginBundleConfig = {
    ...config,
    pluginSlug: safeSlug,
    pluginVersion: version,
    updater: {
      ...config.updater,
      enabled: true,
      source: 'github',
      githubRepo: normalizedRepo.repo,
    },
  };

  const files = generateWordPressPluginFiles(effectiveConfig, forms);
  const zip = new JSZip();
  for (const file of files) {
    zip.file(file.path, file.content);
  }

  const zipBytesUint8 = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  const sha256 = await computeSha256Hex(zipBytesUint8);
  const zipBlob = new Blob([new Uint8Array(zipBytesUint8)], { type: 'application/zip' });
  const tagName = `v${version}`;
  const releaseBody = buildGitHubReleaseBody(
    config.updater.releaseNotes,
    sha256,
    latestZipName
  );

  return {
    zipBlob,
    zipBytes: zipBytesUint8.byteLength,
    sha256,
    tagName,
    latestZipName,
    archiveZipName,
    releaseBody,
  };
}

export async function publishPluginReleaseToGitHub(params: {
  token: string;
  config: PluginBundleConfig;
  forms: WordPressForm[];
  isPrerelease?: boolean;
  onProgress?: (progress: GitHubPublishProgress) => void;
  fetchImpl?: typeof fetch;
}): Promise<GitHubPublishResult> {
  const { token, config, forms, isPrerelease = false, onProgress } = params;
  const fetchImpl = params.fetchImpl ?? fetch;

  const trimmedToken = token.trim();
  if (!trimmedToken) {
    throw new Error('Enter a GitHub Personal Access Token (with Contents: Read & Write permission) to publish directly.');
  }

  const normalizedRepo = normalizeGitHubRepo(config.updater.githubRepo || '');
  if (!normalizedRepo.ok || !normalizedRepo.repo) {
    throw new Error(normalizedRepo.error || 'Enter a valid GitHub repository (owner/repo).');
  }

  const version = config.pluginVersion.trim();
  if (!isValidSemver(version)) {
    throw new Error('Plugin version must use semantic versioning (e.g. 1.13.5).');
  }

  onProgress?.({
    step: 'build_zip',
    message: 'Compiling WordPress plugin ZIP & computing SHA-256 digest...',
  });

  const bundle = await compileGitHubReleaseBundle(config, forms);
  const repo = normalizedRepo.repo;
  const releaseTitle = `${config.pluginName} ${bundle.tagName}`;

  onProgress?.({
    step: 'create_release',
    message: `Creating or updating GitHub Release ${bundle.tagName} on ${repo}...`,
  });

  // Check if a release already exists for this tag so re-publishes update cleanly instead of failing with 422.
  let releaseId = 0;
  let releaseUrl = `${normalizedRepo.htmlUrl}/releases/tag/${encodeURIComponent(bundle.tagName)}`;
  let existingAssets: Array<{ id: number; name: string }> = [];

  const existingRes = await fetchImpl(
    `${GITHUB_API_BASE}/repos/${repo}/releases/tags/${encodeURIComponent(bundle.tagName)}`,
    { headers: buildGitHubHeaders(trimmedToken) }
  );

  if (existingRes.ok) {
    const existingData = (await existingRes.json()) as {
      id: number;
      html_url?: string;
      assets?: Array<{ id: number; name: string }>;
    };
    releaseId = existingData.id;
    existingAssets = existingData.assets ?? [];

    const patchRes = await fetchImpl(
      `${GITHUB_API_BASE}/repos/${repo}/releases/${releaseId}`,
      {
        method: 'PATCH',
        headers: buildGitHubHeaders(trimmedToken, {
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({
          name: releaseTitle,
          body: bundle.releaseBody,
          prerelease: isPrerelease,
          draft: false,
        }),
      }
    );
    if (!patchRes.ok) {
      throw new Error(await parseGitHubError(patchRes, 'Failed to update existing GitHub Release'));
    }
    const patched = (await patchRes.json()) as { html_url?: string };
    if (patched.html_url) releaseUrl = patched.html_url;
  } else if (existingRes.status === 404) {
    const createRes = await fetchImpl(
      `${GITHUB_API_BASE}/repos/${repo}/releases`,
      {
        method: 'POST',
        headers: buildGitHubHeaders(trimmedToken, {
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({
          tag_name: bundle.tagName,
          name: releaseTitle,
          body: bundle.releaseBody,
          draft: false,
          prerelease: isPrerelease,
        }),
      }
    );
    if (!createRes.ok) {
      throw new Error(await parseGitHubError(createRes, 'Failed to create GitHub Release'));
    }
    const created = (await createRes.json()) as { id: number; html_url?: string };
    releaseId = created.id;
    if (created.html_url) releaseUrl = created.html_url;
  } else {
    throw new Error(await parseGitHubError(existingRes, 'Failed to check existing GitHub tag'));
  }

  onProgress?.({
    step: 'upload_assets',
    message: `Uploading ${bundle.latestZipName} to GitHub Release ${bundle.tagName}...`,
  });

  const assetNamesToUpload = [bundle.latestZipName];
  if (
    config.updater.keepVersionedArchives &&
    bundle.archiveZipName.toLowerCase() !== bundle.latestZipName.toLowerCase()
  ) {
    assetNamesToUpload.push(bundle.archiveZipName);
  }

  const uploadedAssets: string[] = [];
  for (const assetName of assetNamesToUpload) {
    const duplicate = existingAssets.find(
      (a) => a.name.toLowerCase() === assetName.toLowerCase()
    );
    if (duplicate) {
      const delRes = await fetchImpl(
        `${GITHUB_API_BASE}/repos/${repo}/releases/assets/${duplicate.id}`,
        {
          method: 'DELETE',
          headers: buildGitHubHeaders(trimmedToken),
        }
      );
      if (!delRes.ok && delRes.status !== 404) {
        throw new Error(
          await parseGitHubError(delRes, `Failed to replace existing asset ${assetName}`)
        );
      }
    }

    const uploadRes = await fetchImpl(
      `${GITHUB_UPLOADS_BASE}/repos/${repo}/releases/${releaseId}/assets?name=${encodeURIComponent(assetName)}`,
      {
        method: 'POST',
        headers: buildGitHubHeaders(trimmedToken, {
          'Content-Type': 'application/zip',
        }),
        body: bundle.zipBlob,
      }
    );
    if (!uploadRes.ok) {
      throw new Error(
        await parseGitHubError(uploadRes, `Failed to upload ${assetName} to GitHub Release`)
      );
    }
    uploadedAssets.push(assetName);
  }

  const nowIso = new Date().toISOString();
  const updatedConfig: PluginBundleConfig = {
    ...config,
    pluginVersion: version,
    updater: {
      ...config.updater,
      enabled: true,
      source: 'github',
      githubRepo: repo,
      githubLastReleaseUrl: releaseUrl,
      githubLastReleaseTag: bundle.tagName,
      lastPublishedVersion: version,
      lastPublishedAt: nowIso,
      lastPublishedSha256: bundle.sha256,
      lastPublishedBytes: bundle.zipBytes,
    },
  };

  return {
    releaseId,
    tagName: bundle.tagName,
    releaseUrl,
    version,
    sha256: bundle.sha256,
    zipBytes: bundle.zipBytes,
    uploadedAssets,
    updatedConfig,
  };
}
