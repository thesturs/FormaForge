import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  GitBranch,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  UploadCloud,
  X,
} from 'lucide-react';
import type { PluginBundleConfig, PluginUpdaterConfig, WordPressForm } from '../types/forms';
import {
  getReleaseFileNames,
  isValidSemver,
  sanitizePluginSlug,
} from '../utils/googleDrivePublisher';
import {
  buildGitHubHtmlUrl,
  buildGitHubLatestApiUrl,
  compileGitHubReleaseBundle,
  fetchGitHubReleasesSummary,
  normalizeGitHubRepo,
  publishPluginReleaseToGitHub,
  validateGitHubAssetName,
  type CompiledGitHubReleaseBundle,
  type GitHubPublishProgress,
  type GitHubPublishStepId,
  type GitHubRepoInspectionResult,
} from '../utils/githubReleasePublisher';

interface GitHubReleasesSectionProps {
  config: PluginBundleConfig;
  forms: WordPressForm[];
  onUpdateConfig: (next: PluginBundleConfig) => void;
  updateUpdater: (patch: Partial<PluginUpdaterConfig>) => void;
}

const GH_PUBLISH_STEPS: Array<{ id: GitHubPublishStepId; label: string }> = [
  { id: 'build_zip', label: 'Compile plugin ZIP & compute SHA-256 digest' },
  { id: 'create_release', label: 'Create or update GitHub Release tag & notes' },
  { id: 'upload_assets', label: 'Upload plugin ZIP asset(s) to GitHub Release' },
];

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function GitHubReleasesSection({
  config,
  forms,
  onUpdateConfig,
  updateUpdater,
}: GitHubReleasesSectionProps) {
  const [repoDraft, setRepoDraft] = useState(config.updater.githubRepo || '');
  const [repoError, setRepoError] = useState<string | null>(null);
  const [repoNotice, setRepoNotice] = useState<string | null>(null);

  const [assetDraft, setAssetDraft] = useState(config.updater.githubAssetName || '');
  const [assetError, setAssetError] = useState<string | null>(null);

  // Held strictly in React memory for this session; never persisted or exported.
  const [sessionToken, setSessionToken] = useState('');
  const [publishAsPrerelease, setPublishAsPrerelease] = useState(false);

  const [checkingReleases, setCheckingReleases] = useState(false);
  const [inspection, setInspection] = useState<GitHubRepoInspectionResult | null>(null);
  const [inspectError, setInspectError] = useState<string | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishProgress, setPublishProgress] = useState<GitHubPublishProgress | null>(null);
  const [publishSuccess, setPublishSuccess] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);

  const [downloadingBundle, setDownloadingBundle] = useState(false);
  const [compiledManualBundle, setCompiledManualBundle] =
    useState<CompiledGitHubReleaseBundle | null>(null);

  const [copiedTarget, setCopiedTarget] = useState<'api' | 'sha' | 'notes' | 'const' | null>(null);

  const safeSlug = sanitizePluginSlug(config.pluginSlug);
  const constPrefix = safeSlug.replace(/-/g, '_').toUpperCase();
  const { latestZipName, archiveZipName } = getReleaseFileNames(safeSlug, config.pluginVersion);
  const semverValid = isValidSemver(config.pluginVersion);

  const canonicalRepo = config.updater.githubRepo || '';
  const apiLatestUrl = canonicalRepo ? buildGitHubLatestApiUrl(canonicalRepo) : '';
  const repoHtmlUrl = canonicalRepo ? buildGitHubHtmlUrl(canonicalRepo) : '';
  const isPrimary = config.updater.source === 'github';
  const isFallback = !isPrimary && config.updater.fallbackToSecondary;

  useEffect(() => {
    setRepoDraft(config.updater.githubRepo || '');
  }, [config.updater.githubRepo]);

  useEffect(() => {
    setAssetDraft(config.updater.githubAssetName || '');
  }, [config.updater.githubAssetName]);

  const handleCopy = (value: string, target: 'api' | 'sha' | 'notes' | 'const') => {
    if (!value) return;
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedTarget(target);
    setTimeout(() => setCopiedTarget((cur) => (cur === target ? null : cur)), 2000);
  };

  const applyRepoInput = useCallback(
    (raw: string): string | null => {
      const res = normalizeGitHubRepo(raw);
      if (!res.ok) {
        setRepoError(res.error || 'Enter a valid GitHub repository (owner/repo).');
        setRepoNotice(null);
        return null;
      }
      setRepoError(null);
      setRepoDraft(res.repo);
      if (res.repo !== config.updater.githubRepo) {
        updateUpdater({ githubRepo: res.repo });
      }
      if (res.converted && res.repo) {
        setRepoNotice(`Normalized repository URL to ${res.repo}.`);
      } else {
        setRepoNotice(null);
      }
      return res.repo;
    },
    [config.updater.githubRepo, updateUpdater]
  );

  const applyAssetInput = useCallback(
    (raw: string): boolean => {
      const res = validateGitHubAssetName(raw);
      if (!res.ok) {
        setAssetError(res.error || 'Invalid asset filename.');
        return false;
      }
      setAssetError(null);
      setAssetDraft(res.assetName);
      if (res.assetName !== config.updater.githubAssetName) {
        updateUpdater({ githubAssetName: res.assetName });
      }
      return true;
    },
    [config.updater.githubAssetName, updateUpdater]
  );

  const handleFetchReleases = async (overrideRepo?: string) => {
    const repoToUse = overrideRepo ?? applyRepoInput(repoDraft);
    if (!repoToUse) {
      if (!repoError) {
        setInspectError('Enter a GitHub repository (owner/repo) first to check releases.');
      }
      return;
    }
    setCheckingReleases(true);
    setInspectError(null);
    try {
      const res = await fetchGitHubReleasesSummary(repoToUse, safeSlug, {
        preferredAssetName: config.updater.githubAssetName,
        includePrereleases: config.updater.githubIncludePrereleases,
        token: sessionToken,
      });
      setInspection(res);
    } catch (err) {
      setInspection(null);
      setInspectError(
        err instanceof Error ? err.message : 'Unable to fetch releases from GitHub.'
      );
    } finally {
      setCheckingReleases(false);
    }
  };

  const handleDownloadReleaseBundle = async () => {
    const repoToUse = applyRepoInput(repoDraft);
    if (!repoToUse) return;
    if (!applyAssetInput(assetDraft)) return;
    if (!semverValid) {
      setPublishError('Enter a valid SemVer version (e.g. 1.13.5) before building a release bundle.');
      return;
    }
    setDownloadingBundle(true);
    setPublishError(null);
    try {
      const bundle = await compileGitHubReleaseBundle(
        {
          ...config,
          updater: {
            ...config.updater,
            githubRepo: repoToUse,
          },
        },
        forms
      );
      setCompiledManualBundle(bundle);
      const url = URL.createObjectURL(bundle.zipBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = bundle.latestZipName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setPublishSuccess(
        `Downloaded ${bundle.latestZipName} (${formatBytes(bundle.zipBytes)}) with SHA-256 digest ready for GitHub Release ${bundle.tagName}.`
      );
    } catch (err) {
      setPublishError(
        err instanceof Error ? err.message : 'Could not build GitHub Release bundle.'
      );
    } finally {
      setDownloadingBundle(false);
    }
  };

  const handleConfirmPublish = async () => {
    setConfirmOpen(false);
    const repoToUse = applyRepoInput(repoDraft);
    if (!repoToUse) return;
    if (!applyAssetInput(assetDraft)) return;

    setPublishing(true);
    setPublishError(null);
    setPublishSuccess(null);
    setPublishProgress({
      step: 'build_zip',
      message: 'Preparing WordPress plugin archive...',
    });

    try {
      const result = await publishPluginReleaseToGitHub({
        token: sessionToken,
        config: {
          ...config,
          updater: {
            ...config.updater,
            githubRepo: repoToUse,
          },
        },
        forms,
        isPrerelease: publishAsPrerelease,
        onProgress: setPublishProgress,
      });
      onUpdateConfig(result.updatedConfig);
      setPublishSuccess(
        `Published ${result.tagName} (${result.uploadedAssets.join(', ')} · ${formatBytes(result.zipBytes)}) to ${repoToUse}. WordPress sites checking GitHub Releases will detect v${result.version} automatically.`
      );
      await handleFetchReleases(repoToUse);
    } catch (err) {
      setPublishError(
        err instanceof Error ? err.message : 'Publishing to GitHub Releases failed.'
      );
    } finally {
      setPublishing(false);
      setPublishProgress(null);
    }
  };

  const canDirectPublish =
    Boolean(canonicalRepo) &&
    Boolean(sessionToken.trim()) &&
    semverValid &&
    !publishing;

  const activeStepIndex = publishProgress
    ? GH_PUBLISH_STEPS.findIndex((s) => s.id === publishProgress.step)
    : -1;

  const wpConfigSnippet = [
    `define( '${constPrefix}_UPDATE_SOURCE', 'github' );`,
    `define( '${constPrefix}_GITHUB_REPO', '${canonicalRepo || `your-org/${safeSlug}`}' );`,
    `// Optional: only required for private GitHub repositories`,
    `define( '${constPrefix}_GITHUB_TOKEN', 'github_pat_your_read_only_token' );`,
  ].join('\n');

  return (
    <div className="space-y-6">
      {publishError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{publishError}</span>
          </div>
          <button
            type="button"
            onClick={() => setPublishError(null)}
            aria-label="Dismiss GitHub error message"
            className="text-red-700 hover:text-red-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {publishSuccess && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{publishSuccess}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Column: Repository Setup, Live Releases & Release Composer */}
        <div className="space-y-6 xl:col-span-7">
          {/* Step 1: GitHub Repository & Live Releases */}
          <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  1. GitHub Repository &amp; Releases Feed
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Works out of the box with public GitHub repositories. Add an optional session token below to inspect or publish to private repositories.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleFetchReleases()}
                  disabled={checkingReleases || !repoDraft.trim()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${checkingReleases ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{checkingReleases ? 'Checking Releases...' : 'Check Releases'}</span>
                </button>
                {repoHtmlUrl && (
                  <a
                    href={`${repoHtmlUrl}/releases`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <span>Open Releases</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
              <div className="sm:col-span-7">
                <label
                  htmlFor="ff-github-repo-input"
                  className="block text-xs font-medium text-slate-700"
                >
                  GitHub Repository (<code className="font-mono">owner/repo</code> or URL)
                </label>
                <input
                  id="ff-github-repo-input"
                  type="text"
                  value={repoDraft}
                  onChange={(e) => {
                    setRepoDraft(e.target.value);
                    setRepoError(null);
                    setRepoNotice(null);
                  }}
                  onPaste={(e) => {
                    const pasted = e.clipboardData.getData('text');
                    if (pasted) {
                      e.preventDefault();
                      applyRepoInput(pasted);
                    }
                  }}
                  onBlur={() => applyRepoInput(repoDraft)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      applyRepoInput(repoDraft);
                    }
                  }}
                  aria-invalid={Boolean(repoError)}
                  placeholder={`your-org/${safeSlug}`}
                  className={`mt-1 min-h-[42px] w-full rounded-md border px-3 py-2 font-mono text-sm ${
                    repoError
                      ? 'border-red-300 bg-red-50 text-red-900'
                      : 'border-slate-300 bg-white text-slate-900'
                  }`}
                />
                {repoNotice && (
                  <p role="status" className="mt-1 text-[11px] text-[#16A34A]">
                    {repoNotice}
                  </p>
                )}
                {repoError && (
                  <p role="alert" className="mt-1 text-[11px] text-red-700">
                    {repoError}
                  </p>
                )}
              </div>

              <div className="sm:col-span-5">
                <label
                  htmlFor="ff-github-asset-input"
                  className="block text-xs font-medium text-slate-700"
                >
                  ZIP Asset Name <span className="font-normal text-slate-500">(optional)</span>
                </label>
                <input
                  id="ff-github-asset-input"
                  type="text"
                  value={assetDraft}
                  onChange={(e) => {
                    setAssetDraft(e.target.value);
                    setAssetError(null);
                  }}
                  onBlur={() => applyAssetInput(assetDraft)}
                  aria-invalid={Boolean(assetError)}
                  placeholder={`${safeSlug}.zip (auto)`}
                  className={`mt-1 min-h-[42px] w-full rounded-md border px-3 py-2 font-mono text-sm ${
                    assetError
                      ? 'border-red-300 bg-red-50 text-red-900'
                      : 'border-slate-300 bg-white text-slate-900'
                  }`}
                />
                {assetError ? (
                  <p role="alert" className="mt-1 text-[11px] text-red-700">
                    {assetError}
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Leave blank to auto-match <code className="font-mono">{safeSlug}.zip</code>.
                  </p>
                )}
              </div>
            </div>

            <label className="flex min-h-[36px] items-center gap-2.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={config.updater.githubIncludePrereleases}
                onChange={(e) =>
                  updateUpdater({ githubIncludePrereleases: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              <span>
                Allow WordPress to track GitHub <strong>pre-releases</strong> (beta / RC tags)
              </span>
            </label>

            {/* Optional Session-Only GitHub Token */}
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="ff-github-session-token"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-800"
                >
                  <KeyRound className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>Session GitHub Token (Optional — Private Repos &amp; Direct Publish)</span>
                </label>
                {sessionToken && (
                  <button
                    type="button"
                    onClick={() => setSessionToken('')}
                    className="text-[11px] font-medium text-slate-600 hover:text-slate-900 underline"
                  >
                    Clear Token
                  </button>
                )}
              </div>
              <input
                id="ff-github-session-token"
                type="password"
                autoComplete="off"
                value={sessionToken}
                onChange={(e) => setSessionToken(e.target.value)}
                placeholder="github_pat_... (Fine-grained PAT with Contents: Read & Write)"
                className="min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
              />
              <p className="text-[11px] leading-relaxed text-slate-500">
                Held strictly in browser memory for this session—never saved to browser storage or bundled into exported plugin ZIPs. Configure private-repo read tokens separately inside WordPress Admin or <code className="font-mono">wp-config.php</code>.
              </p>
            </div>

            {inspectError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                <span>{inspectError}</span>
              </div>
            )}

            {/* Live GitHub Releases Inspection Table */}
            {inspection && (
              <div className="space-y-2.5 border-t border-slate-200 pt-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900">
                    Recent Releases in <code className="font-mono">{inspection.repo}</code>
                  </span>
                  <span className="text-slate-500 tabular-nums">
                    {inspection.latestRelease
                      ? `Latest eligible: ${inspection.latestRelease.tagName}`
                      : 'No eligible releases found'}
                  </span>
                </div>

                {inspection.releases.length === 0 ? (
                  <p className="rounded-md border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-600">
                    No published GitHub Releases exist in this repository yet. Use Step 2 below to publish your first release.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-md border border-slate-200">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-600">
                        <tr>
                          <th className="px-3 py-2">Tag</th>
                          <th className="px-3 py-2">ZIP Asset</th>
                          <th className="px-3 py-2 text-right">Size</th>
                          <th className="px-3 py-2">SHA-256</th>
                          <th className="px-3 py-2 text-right">Published</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white">
                        {inspection.releases.map((rel) => (
                          <tr key={rel.id} className="hover:bg-slate-50/70">
                            <td className="px-3 py-2 font-mono font-medium text-slate-900 whitespace-nowrap">
                              <a
                                href={rel.htmlUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                              >
                                <span>{rel.tagName}</span>
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                              {rel.prerelease && (
                                <span className="ml-1.5 font-sans text-[10px] font-normal text-amber-700">
                                  pre-release
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 font-mono text-slate-700">
                              {rel.matchedAsset ? rel.matchedAsset.name : 'Source zipball'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                              {formatBytes(rel.matchedAsset?.size)}
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                              {rel.sha256 ? `${rel.sha256.slice(0, 12)}…` : 'Not found'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                              {rel.publishedAt
                                ? new Date(rel.publishedAt).toLocaleDateString()
                                : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Step 2: Compose & Publish Release */}
          <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                2. Compose &amp; Publish GitHub Release
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Compile a WordPress-ready ZIP with embedded SHA-256 verification and either publish directly to GitHub Releases or download the release bundle for manual upload.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="ff-gh-release-version"
                  className="block text-xs font-medium text-slate-700"
                >
                  Release Version (SemVer)
                </label>
                <input
                  id="ff-gh-release-version"
                  type="text"
                  value={config.pluginVersion}
                  onChange={(e) =>
                    onUpdateConfig({ ...config, pluginVersion: e.target.value })
                  }
                  placeholder="1.13.5"
                  aria-invalid={!semverValid}
                  className={`mt-1 min-h-[42px] w-full rounded-md border px-3 py-2 font-mono text-sm tabular-nums ${
                    semverValid
                      ? 'border-slate-300 bg-white text-slate-900'
                      : 'border-red-300 bg-red-50 text-red-900'
                  }`}
                />
                {!semverValid && (
                  <p className="mt-1 text-[11px] text-red-700">
                    Use semantic versioning such as <code className="font-mono">1.13.5</code>.
                  </p>
                )}
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700">
                  Release Tag &amp; Primary Asset
                </span>
                <div className="mt-1 flex min-h-[42px] items-center rounded-md border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-700 tabular-nums">
                  v{config.pluginVersion.trim() || '1.0.0'} · {latestZipName}
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="ff-gh-release-notes"
                className="block text-xs font-medium text-slate-700"
              >
                Release Notes (displayed in GitHub Releases &amp; WordPress &ldquo;View details&rdquo;)
              </label>
              <textarea
                id="ff-gh-release-notes"
                rows={3}
                value={config.updater.releaseNotes}
                onChange={(e) => updateUpdater({ releaseNotes: e.target.value })}
                placeholder="Summarize fixes, new features, or compatibility updates..."
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="space-y-2 border-t border-slate-200 pt-3">
              <label className="flex min-h-[34px] items-center gap-2.5 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={config.updater.keepVersionedArchives}
                  onChange={(e) =>
                    updateUpdater({ keepVersionedArchives: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                <span>
                  Also upload versioned archive asset{' '}
                  <code className="font-mono text-slate-900">{archiveZipName}</code> alongside{' '}
                  <code className="font-mono text-slate-900">{latestZipName}</code>
                </span>
              </label>

              <label className="flex min-h-[34px] items-center gap-2.5 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={publishAsPrerelease}
                  onChange={(e) => setPublishAsPrerelease(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                <span>Mark this GitHub Release as a pre-release</span>
              </label>

              <label className="flex min-h-[34px] items-center gap-2.5 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={config.updater.verifySha256}
                  onChange={(e) => updateUpdater({ verifySha256: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                <span>
                  Require SHA-256 checksum verification before WordPress installs updates
                </span>
              </label>
            </div>

            {publishing && publishProgress && (
              <div
                aria-live="polite"
                className="rounded-md border border-blue-200 bg-blue-50/70 p-3.5 space-y-2.5"
              >
                <p className="text-xs font-semibold text-blue-950">{publishProgress.message}</p>
                <ol className="space-y-1.5 text-xs">
                  {GH_PUBLISH_STEPS.map((step, idx) => {
                    const done = idx < activeStepIndex;
                    const current = idx === activeStepIndex;
                    return (
                      <li
                        key={step.id}
                        className={`flex items-center gap-2 ${
                          done
                            ? 'text-emerald-800'
                            : current
                              ? 'font-medium text-blue-900'
                              : 'text-slate-500'
                        }`}
                      >
                        <span className="font-mono text-[11px] tabular-nums">
                          {done ? '✓' : current ? '→' : `${idx + 1}.`}
                        </span>
                        <span>{step.label}</span>
                      </li>
                    );
                  })}
                </ol>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={handleDownloadReleaseBundle}
                disabled={downloadingBundle || !canonicalRepo || !semverValid}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>
                  {downloadingBundle ? 'Compiling ZIP...' : 'Download Release Bundle (.zip)'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                disabled={!canDirectPublish}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
              >
                <UploadCloud className="h-4 w-4" aria-hidden="true" />
                <span>{publishing ? 'Publishing to GitHub...' : 'Publish to GitHub Releases'}</span>
              </button>
            </div>

            {!sessionToken.trim() && canonicalRepo && (
              <p className="text-[11px] text-slate-500">
                Provide a session GitHub token above for one-click direct publishing, or click <strong>Download Release Bundle (.zip)</strong> to upload manually to GitHub Releases with the pre-formatted SHA-256 notes.
              </p>
            )}

            {compiledManualBundle && (
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">
                    Manual Upload Ready · Tag <code className="font-mono">{compiledManualBundle.tagName}</code> ({formatBytes(compiledManualBundle.zipBytes)})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(compiledManualBundle.releaseBody, 'notes')}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50 whitespace-nowrap"
                  >
                    {copiedTarget === 'notes' ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copied Notes</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy Release Notes + SHA-256</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap break-all rounded border border-slate-200 bg-white p-2.5 font-mono text-[11px] text-slate-800">
                  {compiledManualBundle.releaseBody}
                </pre>
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Embedded WordPress Plugin Updater (GitHub Releases) */}
        <div className="space-y-6 xl:col-span-5">
          <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Embedded GitHub Releases Updater
              </h3>
            </div>

            <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">
                  {isPrimary
                    ? 'Primary WordPress Update Feed'
                    : isFallback
                      ? 'Automatic Fallback Feed'
                      : 'Standby Feed'}
                </span>
                {canonicalRepo ? (
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#16A34A]">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Configured</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#475569]">
                    <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Repository Needed</span>
                  </span>
                )}
              </div>

              <div className="space-y-1.5 border-t border-slate-200 pt-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-slate-600">
                    GitHub Releases API Endpoint (HTTPS)
                  </span>
                  {apiLatestUrl && (
                    <button
                      type="button"
                      onClick={() => handleCopy(apiLatestUrl, 'api')}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50 whitespace-nowrap"
                    >
                      {copiedTarget === 'api' ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {apiLatestUrl ? (
                  <code className="block break-all rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-[11px] text-slate-800 select-all">
                    {apiLatestUrl}
                  </code>
                ) : (
                  <p className="rounded-md border border-dashed border-slate-300 bg-white p-3 text-[11px] text-slate-600">
                    Enter your GitHub repository (<code className="font-mono">owner/repo</code>) on the left to embed the GitHub Releases feed inside your exported WordPress plugin.
                  </p>
                )}
              </div>
            </div>

            {/* Accessible Enable Self-Hosted Updater Switch */}
            <div className="flex items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-3.5 py-2.5">
              <div className="space-y-0.5 pr-2">
                <span
                  id="ff-gh-updater-switch-label"
                  className="block text-xs font-semibold text-slate-900"
                >
                  Enable Self-Hosted Plugin Updater
                </span>
                <span className="block text-[11px] text-slate-500">
                  Embeds <code className="font-mono">FF_Updater</code> with Google Drive &amp; GitHub Releases support.
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={config.updater.enabled}
                aria-labelledby="ff-gh-updater-switch-label"
                onClick={() => updateUpdater({ enabled: !config.updater.enabled })}
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-end focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                <span
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    config.updater.enabled ? 'bg-blue-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                      config.updater.enabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>
            </div>

            {/* wp-config.php Constants Reference */}
            <div className="space-y-2 border-t border-slate-200 pt-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">
                  WordPress <code className="font-mono">wp-config.php</code> Constants (Optional)
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(wpConfigSnippet, 'const')}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-50 whitespace-nowrap"
                >
                  {copiedTarget === 'const' ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy Snippet</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-md bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100">
                <code>{wpConfigSnippet}</code>
              </pre>
              <p className="text-[11px] leading-relaxed text-slate-500">
                Private repositories also support entering a read-only token inside <strong>WP Admin &rarr; {config.pluginName} &rarr; Updates</strong>. WordPress sends the token only to <code className="font-mono">api.github.com</code> and never forwards it to CDN download hosts.
              </p>
            </div>

            {(config.updater.githubLastReleaseTag || config.updater.lastPublishedSha256) && (
              <div className="space-y-3 border-t border-slate-200 pt-3 text-xs">
                {config.updater.githubLastReleaseTag && (
                  <dl className="grid grid-cols-2 gap-3">
                    <div>
                      <dt className="text-slate-500">Last GitHub Tag</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                        {config.updater.githubLastReleaseTag}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Package Size</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                        {formatBytes(config.updater.lastPublishedBytes)}
                      </dd>
                    </div>
                  </dl>
                )}

                {config.updater.lastPublishedSha256 && (
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Last SHA-256 Digest</span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(config.updater.lastPublishedSha256 || '', 'sha')
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline"
                      >
                        {copiedTarget === 'sha' ? (
                          <>
                            <Check className="h-3 w-3" aria-hidden="true" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" aria-hidden="true" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                    <code className="mt-1 block break-all rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[10px] text-slate-700">
                      {config.updater.lastPublishedSha256}
                    </code>
                  </div>
                )}

                {config.updater.githubLastReleaseUrl && (
                  <a
                    href={config.updater.githubLastReleaseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                  >
                    <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>View Latest Release on GitHub</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Explicit Confirmation Modal before Publishing to GitHub */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ff-gh-publish-confirm-title"
        >
          <button
            type="button"
            aria-label="Cancel publish dialog"
            onClick={() => setConfirmOpen(false)}
            className="fixed inset-0 bg-slate-950/60"
          />
          <div className="relative z-10 w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="ff-gh-publish-confirm-title"
                  className="font-display text-base font-bold text-slate-900"
                >
                  Confirm GitHub Release Publish
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Review the repository and release assets before creating or updating the GitHub Release.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                aria-label="Close confirmation dialog"
                className="flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <dl className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-slate-50 text-xs">
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                <dt className="text-slate-600">Repository</dt>
                <dd className="font-mono font-semibold text-slate-900">{canonicalRepo}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                <dt className="text-slate-600">Release Tag</dt>
                <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                  v{config.pluginVersion.trim()}
                  {publishAsPrerelease ? ' (pre-release)' : ''}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                <dt className="text-slate-600">ZIP Assets</dt>
                <dd className="font-mono text-slate-900">
                  {config.updater.keepVersionedArchives
                    ? `${latestZipName}, ${archiveZipName}`
                    : latestZipName}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                <dt className="text-slate-600">Integrity Footer</dt>
                <dd className="text-slate-800">SHA-256 digest appended to release notes</dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="min-h-[40px] rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmPublish}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                <UploadCloud className="h-4 w-4" aria-hidden="true" />
                <span>Confirm &amp; Publish to GitHub</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
