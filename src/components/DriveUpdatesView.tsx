import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  Archive,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudUpload,
  Copy,
  ExternalLink,
  FilePlus2,
  FolderOpen,
  FolderPlus,
  GitBranch,
  LogOut,
  Pencil,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  PluginBundleConfig,
  PluginUpdateSource,
  PluginUpdaterConfig,
  WordPressForm,
} from '../types/forms';
import { GitHubReleasesSection } from './GitHubReleasesSection';
import {
  initGoogleAuth,
  invalidateGoogleAccessToken,
  signInWithGoogleDrive,
  signOutGoogleDrive,
} from '../utils/googleAuth';
import {
  ARCHIVED_SUBFOLDER_NAME,
  buildDriveFileViewUrl,
  buildDriveFolderViewUrl,
  buildDriveManifestUrl,
  createDriveReleaseFolder,
  DriveAuthExpiredError,
  getOlderVersionedZipsToArchive,
  getReleaseFileNames,
  initializeDriveManifestFile,
  inspectDriveReleaseFolder,
  isValidSemver,
  normalizeDriveManifestUrl,
  openGoogleDriveFolderPicker,
  publishPluginReleaseToDrive,
  sanitizePluginSlug,
  type FolderInspectionResult,
  type PublishStepId,
  type PublishStepProgress,
} from '../utils/googleDrivePublisher';

interface DriveUpdatesViewProps {
  config: PluginBundleConfig;
  forms: WordPressForm[];
  onUpdateConfig: (next: PluginBundleConfig) => void;
  onOpenPluginBundle: () => void;
}

const PUBLISH_STEPS: Array<{ id: PublishStepId; label: string }> = [
  { id: 'reserve_manifest', label: 'Reserve stable manifest file ID in Drive' },
  { id: 'build_zip', label: 'Compile plugin ZIP & compute SHA-256 digest' },
  { id: 'upload_zip', label: 'Upload plugin archive(s) to Drive folder' },
  { id: 'publish_manifest', label: 'Publish verified update manifest & sharing' },
  { id: 'archive_old_versions', label: 'Move older versioned ZIPs into Archived subfolder' },
];

function GoogleSignInButton({
  onClick,
  disabled,
  loading,
}: {
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      className="inline-flex min-h-[44px] items-center justify-center gap-3 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 shadow-xs transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 48 48"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
      </svg>
      <span>{loading ? 'Connecting to Google...' : 'Sign in with Google'}</span>
    </button>
  );
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DriveUpdatesView({
  config,
  forms,
  onUpdateConfig,
  onOpenPluginBundle,
}: DriveUpdatesViewProps) {
  const [activeChannel, setActiveChannel] = useState<PluginUpdateSource>(
    config.updater.source === 'github' ? 'github' : 'google_drive'
  );
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [pickingFolder, setPickingFolder] = useState(false);
  const [inspectingFolder, setInspectingFolder] = useState(false);
  const [folderInspection, setFolderInspection] =
    useState<FolderInspectionResult | null>(null);
  const [showCreateFolder, setShowCreateFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('FormaForge WordPress Releases');
  const [creatingFolder, setCreatingFolder] = useState(false);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [initConfirmOpen, setInitConfirmOpen] = useState(false);
  const [initializingManifest, setInitializingManifest] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishProgress, setPublishProgress] =
    useState<PublishStepProgress | null>(null);
  const [publishSuccess, setPublishSuccess] = useState<string | null>(null);
  const [archiveWarning, setArchiveWarning] = useState<string | null>(null);
  const [folderAutoFillNotice, setFolderAutoFillNotice] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [copiedManifest, setCopiedManifest] = useState(false);
  const [copiedSha, setCopiedSha] = useState(false);

  const [manualOverrideOpen, setManualOverrideOpen] = useState(
    Boolean(config.updater.manualManifestOverride)
  );
  const [manualDraftUrl, setManualDraftUrl] = useState(
    config.updater.manifestUrl || ''
  );
  const [manualError, setManualError] = useState<string | null>(null);
  const [manualConvertedNotice, setManualConvertedNotice] = useState<string | null>(
    null
  );

  const safeSlug = sanitizePluginSlug(config.pluginSlug);
  const { manifestName, latestZipName, archiveZipName } = getReleaseFileNames(
    safeSlug,
    config.pluginVersion
  );
  const semverValid = isValidSemver(config.pluginVersion);
  const isManualOverride = Boolean(config.updater.manualManifestOverride);
  const pendingArchiveFiles = getOlderVersionedZipsToArchive(
    folderInspection?.rootVersionedFiles ?? [],
    safeSlug,
    config.pluginVersion
  );
  const existingSameVersionArchive = folderInspection?.rootVersionedFiles.find(
    (file) => file.name.trim().toLowerCase() === archiveZipName.toLowerCase()
  );

  const updateUpdater = useCallback(
    (patch: Partial<PluginUpdaterConfig>) => {
      onUpdateConfig({
        ...config,
        updater: {
          ...config.updater,
          ...patch,
        },
      });
    },
    [config, onUpdateConfig]
  );

  useEffect(() => {
    setManualDraftUrl(config.updater.manifestUrl || '');
  }, [config.updater.manifestUrl]);

  const handleAuthExpired = useCallback((message?: string) => {
    invalidateGoogleAccessToken();
    setToken(null);
    setNeedsAuth(true);
    setAuthNotice(
      message ||
        'Your Google Drive session expired. Sign in with Google again to continue.'
    );
  }, []);

  const runFolderInspection = useCallback(
    async (accessToken: string, folderId: string, slug: string) => {
      if (!folderId) {
        setFolderInspection(null);
        return;
      }
      setInspectingFolder(true);
      setErrorBanner(null);
      try {
        const result = await inspectDriveReleaseFolder(accessToken, folderId, slug);
        setFolderInspection(result);
        const patch: Partial<PluginUpdaterConfig> = {};
        if (result.manifestFile) {
          const detectedUrl = buildDriveManifestUrl(result.manifestFile.id);
          if (result.manifestFile.id !== config.updater.manifestFileId) {
            patch.manifestFileId = result.manifestFile.id;
          }
          if (!config.updater.manualManifestOverride) {
            if (!config.updater.enabled) {
              patch.enabled = true;
            }
            if (detectedUrl !== config.updater.manifestUrl) {
              patch.manifestUrl = detectedUrl;
              setFolderAutoFillNotice(
                `Auto-filled Google Drive Update Manifest URL from "${result.manifestFile.name}" and enabled the embedded WordPress updater.`
              );
            }
          }
        }
        if (result.latestZipFile && result.latestZipFile.id !== config.updater.latestZipFileId) {
          patch.latestZipFileId = result.latestZipFile.id;
        }
        if (Object.keys(patch).length > 0) {
          updateUpdater(patch);
        }
      } catch (err) {
        if (err instanceof DriveAuthExpiredError) {
          handleAuthExpired(err.message);
        } else {
          setErrorBanner(
            err instanceof Error
              ? err.message
              : 'Unable to inspect files in the selected Google Drive folder.'
          );
        }
      } finally {
        setInspectingFolder(false);
      }
    },
    [
      config.updater.enabled,
      config.updater.latestZipFileId,
      config.updater.manifestFileId,
      config.updater.manifestUrl,
      config.updater.manualManifestOverride,
      handleAuthExpired,
      updateUpdater,
    ]
  );

  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!needsAuth && token && config.updater.driveFolderId) {
      void runFolderInspection(token, config.updater.driveFolderId, safeSlug);
    }
  }, [needsAuth, token, config.updater.driveFolderId, safeSlug, runFolderInspection]);

  useEffect(() => {
    if (!confirmOpen && !initConfirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmOpen && !publishing) {
          setConfirmOpen(false);
        }
        if (initConfirmOpen && !initializingManifest) {
          setInitConfirmOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmOpen, publishing, initConfirmOpen, initializingManifest]);

  const handleSignIn = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    setErrorBanner(null);
    try {
      const result = await signInWithGoogleDrive();
      setUser(result.user);
      setToken(result.accessToken);
      setNeedsAuth(false);
    } catch (err) {
      setAuthNotice(
        err instanceof Error
          ? err.message
          : 'Sign-in was cancelled or blocked. Please allow pop-ups and try again.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOutGoogleDrive();
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
    setFolderInspection(null);
    setPublishSuccess(null);
    setArchiveWarning(null);
    setErrorBanner(null);
  };

  const handleBrowseFolders = async () => {
    if (!token) {
      handleAuthExpired();
      return;
    }
    setPickingFolder(true);
    setErrorBanner(null);
    setPublishSuccess(null);
    setArchiveWarning(null);
    try {
      const picked = await openGoogleDriveFolderPicker(token);
      if (picked) {
        const folderChanged = picked.id !== config.updater.driveFolderId;
        if (folderChanged) {
          setFolderAutoFillNotice(null);
          setManualError(null);
          setManualConvertedNotice(null);
          setManualOverrideOpen(false);
        }
        updateUpdater({
          driveFolderId: picked.id,
          driveFolderName: picked.name,
          ...(folderChanged
            ? {
                manifestFileId: '',
                manifestUrl: '',
                latestZipFileId: '',
                manualManifestOverride: false,
              }
            : {}),
        });
      }
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        handleAuthExpired(err.message);
      } else {
        setErrorBanner(
          err instanceof Error
            ? err.message
            : 'Unable to open Google Drive Folder Picker.'
        );
      }
    } finally {
      setPickingFolder(false);
    }
  };

  const handleCreateFolder = async () => {
    if (!token) {
      handleAuthExpired();
      return;
    }
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      setErrorBanner('Enter a folder name before creating a Google Drive folder.');
      return;
    }
    setCreatingFolder(true);
    setErrorBanner(null);
    setArchiveWarning(null);
    setFolderAutoFillNotice(null);
    setManualError(null);
    setManualConvertedNotice(null);
    setManualOverrideOpen(false);
    try {
      const created = await createDriveReleaseFolder(token, trimmed);
      updateUpdater({
        driveFolderId: created.id,
        driveFolderName: created.name,
        manifestFileId: '',
        manifestUrl: '',
        latestZipFileId: '',
        manualManifestOverride: false,
      });
      setShowCreateFolder(false);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        handleAuthExpired(err.message);
      } else {
        setErrorBanner(
          err instanceof Error
            ? err.message
            : 'Unable to create a new folder in Google Drive.'
        );
      }
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleConfirmInitializeManifest = async () => {
    if (!token) {
      setInitConfirmOpen(false);
      handleAuthExpired();
      return;
    }
    if (!config.updater.driveFolderId) {
      setInitConfirmOpen(false);
      return;
    }
    setInitConfirmOpen(false);
    setInitializingManifest(true);
    setErrorBanner(null);
    setManualError(null);
    setManualConvertedNotice(null);
    try {
      const result = await initializeDriveManifestFile({
        accessToken: token,
        folderId: config.updater.driveFolderId,
        config,
      });
      updateUpdater({
        enabled: true,
        manifestFileId: result.manifestFileId,
        manifestUrl: result.manifestUrl,
        manualManifestOverride: false,
      });
      setManualOverrideOpen(false);
      setManualDraftUrl(result.manifestUrl);
      setFolderAutoFillNotice(
        result.alreadyExisted
          ? `Found existing ${result.manifestName} in "${config.updater.driveFolderName}", auto-filled the HTTPS manifest URL, and enabled the embedded updater.`
          : `Initialized ${result.manifestName} in "${config.updater.driveFolderName}" with unlisted read-only sharing, auto-filled the HTTPS manifest URL, and enabled the embedded updater.`
      );
      await runFolderInspection(token, config.updater.driveFolderId, safeSlug);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        handleAuthExpired(err.message);
      } else {
        setErrorBanner(
          err instanceof Error
            ? err.message
            : 'Unable to initialize the update manifest in Google Drive.'
        );
      }
    } finally {
      setInitializingManifest(false);
    }
  };

  const applyManualManifestUrl = (rawValue: string) => {
    const res = normalizeDriveManifestUrl(rawValue);
    if (!res.ok) {
      setManualError(res.error);
      setManualConvertedNotice(null);
      return;
    }
    setManualError(null);
    setManualDraftUrl(res.url);
    if (res.converted) {
      setManualConvertedNotice(
        'Converted Google Drive share link to direct download URL.'
      );
    } else if (!res.url) {
      setManualConvertedNotice(null);
    }
    updateUpdater({
      manifestUrl: res.url,
      manualManifestOverride: Boolean(res.url),
      ...(res.url ? { enabled: true } : {}),
      ...(res.fileId ? { manifestFileId: res.fileId } : {}),
    });
  };

  const handleResetToAutoManaged = () => {
    setManualError(null);
    setManualConvertedNotice(null);
    const autoId =
      folderInspection?.manifestFile?.id || config.updater.manifestFileId || '';
    const autoUrl = autoId ? buildDriveManifestUrl(autoId) : '';
    setManualDraftUrl(autoUrl);
    setManualOverrideOpen(false);
    updateUpdater({
      manualManifestOverride: false,
      manifestUrl: autoUrl,
    });
  };

  const handleConfirmPublish = async () => {
    if (!token) {
      setConfirmOpen(false);
      handleAuthExpired();
      return;
    }
    setConfirmOpen(false);
    setPublishing(true);
    setErrorBanner(null);
    setPublishSuccess(null);
    setArchiveWarning(null);
    setManualError(null);
    setManualConvertedNotice(null);

    try {
      const result = await publishPluginReleaseToDrive({
        accessToken: token,
        config,
        forms,
        onProgress: (step) => setPublishProgress(step),
      });
      onUpdateConfig({
        ...result.updatedConfig,
        updater: {
          ...result.updatedConfig.updater,
          enabled: true,
          manualManifestOverride: false,
        },
      });
      setManualOverrideOpen(false);
      setFolderAutoFillNotice(null);
      const movedNote =
        result.movedToArchive.length > 0
          ? ` Moved ${result.movedToArchive.length} older versioned ${
              result.movedToArchive.length === 1 ? 'ZIP' : 'ZIPs'
            } into the "${ARCHIVED_SUBFOLDER_NAME}" subfolder.`
          : '';
      setPublishSuccess(
        `Published v${config.pluginVersion.trim()} to "${config.updater.driveFolderName}" (${formatBytes(result.zipBytes)}).${movedNote} Installed WordPress sites connected to this manifest will detect the update automatically.`
      );
      if (result.skippedArchiveMoves.length > 0) {
        const skippedNames = result.skippedArchiveMoves
          .map((item) => item.file.name)
          .join(', ');
        setArchiveWarning(
          `Release published, but ${result.skippedArchiveMoves.length} older versioned ${
            result.skippedArchiveMoves.length === 1 ? 'file' : 'files'
          } (${skippedNames}) could not be moved into "${ARCHIVED_SUBFOLDER_NAME}". Files uploaded manually outside FormaForge may need to be moved directly in Google Drive.`
        );
      }
      await runFolderInspection(token, config.updater.driveFolderId, safeSlug);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        handleAuthExpired(err.message);
      } else {
        setErrorBanner(
          err instanceof Error
            ? err.message
            : 'Publishing to Google Drive failed. Please retry.'
        );
      }
    } finally {
      setPublishing(false);
      setPublishProgress(null);
    }
  };

  const handleCopy = (value: string, target: 'manifest' | 'sha') => {
    if (!value) return;
    navigator.clipboard?.writeText(value).catch(() => {});
    if (target === 'manifest') {
      setCopiedManifest(true);
      setTimeout(() => setCopiedManifest(false), 2000);
    } else {
      setCopiedSha(true);
      setTimeout(() => setCopiedSha(false), 2000);
    }
  };

  const activeStepIndex = publishProgress
    ? PUBLISH_STEPS.findIndex((s) => s.id === publishProgress.step)
    : -1;

  const canPublish =
    !needsAuth &&
    Boolean(token) &&
    Boolean(config.updater.driveFolderId) &&
    semverValid &&
    !publishing;

  const primarySource: PluginUpdateSource =
    config.updater.source === 'github' ? 'github' : 'google_drive';
  const fallbackEnabled = config.updater.fallbackToSecondary !== false;
  const secondarySource: PluginUpdateSource =
    primarySource === 'github' ? 'google_drive' : 'github';
  const hasDriveFeed = Boolean(config.updater.manifestUrl?.trim());
  const hasGitHubFeed = Boolean(config.updater.githubRepo?.trim());

  const handleSelectPrimarySource = (next: PluginUpdateSource) => {
    updateUpdater({ source: next });
    setActiveChannel(next);
  };

  return (
    <div className="space-y-6">
      {/* Top Intro Header */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1.5">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Releases &amp; WordPress Auto-Updater
            </h2>
            <p className="max-w-3xl text-sm text-slate-600">
              Deliver compiled FormaForge WordPress plugin ZIP releases through{' '}
              <strong>Google Drive</strong>, <strong>GitHub Releases</strong> (public or private repositories), or both with automatic failover so installed WordPress {config.testedUpTo} sites verify SHA-256 integrity and upgrade natively from{' '}
              <strong>Plugins &rarr; Installed Plugins</strong>.
            </p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-xs text-slate-500 tabular-nums">
              <span>Plugin v{config.pluginVersion}</span>
              <span aria-hidden="true">·</span>
              <span>WordPress {config.testedUpTo} Compatible</span>
              <span aria-hidden="true">·</span>
              <span>SHA-256 Verified Packages</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenPluginBundle}
            className="inline-flex min-h-[40px] items-center justify-center rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Back to WP Plugin Bundle
          </button>
        </div>

        {/* Primary Update Source & Automatic Failover Policy */}
        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-200 pt-5 lg:grid-cols-12 lg:items-center">
          <div className="space-y-2 lg:col-span-6">
            <span
              id="ff-primary-source-label"
              className="block text-xs font-semibold text-slate-800"
            >
              Primary WordPress Update Source
            </span>
            <div
              role="group"
              aria-labelledby="ff-primary-source-label"
              className="inline-flex w-full max-w-md rounded-lg border border-slate-200 bg-slate-100 p-1"
            >
              <button
                type="button"
                aria-pressed={primarySource === 'google_drive'}
                onClick={() => handleSelectPrimarySource('google_drive')}
                className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  primarySource === 'google_drive'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CloudUpload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Google Drive</span>
              </button>
              <button
                type="button"
                aria-pressed={primarySource === 'github'}
                onClick={() => handleSelectPrimarySource('github')}
                className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  primarySource === 'github'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <GitBranch className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>GitHub Releases</span>
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Drive Manifest: <strong className="text-slate-700">{hasDriveFeed ? 'Configured' : 'Not set'}</strong>
              <span aria-hidden="true"> · </span>
              GitHub Repo:{' '}
              <strong className="font-mono text-slate-700">
                {hasGitHubFeed ? config.updater.githubRepo : 'Not set'}
              </strong>
            </p>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-md border border-slate-200 bg-slate-50/80 px-4 py-3 lg:col-span-6">
            <div className="space-y-0.5 pr-2">
              <span
                id="ff-fallback-switch-label"
                className="block text-xs font-semibold text-slate-900"
              >
                Automatic Fallback to Secondary Source
              </span>
              <span className="block text-[11px] leading-relaxed text-slate-600">
                {fallbackEnabled
                  ? `If ${primarySource === 'github' ? 'GitHub Releases' : 'Google Drive'} is unreachable or rate-limited, WordPress automatically checks ${secondarySource === 'github' ? 'GitHub Releases' : 'Google Drive'} when configured.`
                  : `WordPress checks only ${primarySource === 'github' ? 'GitHub Releases' : 'Google Drive'} without failing over.`}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={fallbackEnabled}
              aria-labelledby="ff-fallback-switch-label"
              onClick={() => updateUpdater({ fallbackToSecondary: !fallbackEnabled })}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-end focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              <span
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  fallbackEnabled ? 'bg-blue-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                    fallbackEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Channel Tabs: Google Drive vs. GitHub Releases */}
      <div
        role="tablist"
        aria-label="Release publishing channels"
        className="flex w-full flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 sm:inline-flex sm:w-auto"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeChannel === 'google_drive'}
          onClick={() => setActiveChannel('google_drive')}
          className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition-colors sm:flex-initial whitespace-nowrap ${
            activeChannel === 'google_drive'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <CloudUpload className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Google Drive</span>
          <span className="font-normal text-slate-400">
            · {primarySource === 'google_drive' ? 'Primary' : fallbackEnabled ? 'Fallback' : 'Standby'}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeChannel === 'github'}
          onClick={() => setActiveChannel('github')}
          className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition-colors sm:flex-initial whitespace-nowrap ${
            activeChannel === 'github'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <GitBranch className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>GitHub Releases</span>
          <span className="font-normal text-slate-400">
            · {primarySource === 'github' ? 'Primary' : fallbackEnabled ? 'Fallback' : 'Standby'}
          </span>
        </button>
      </div>

      {/* GitHub Releases Workspace */}
      {activeChannel === 'github' && (
        <GitHubReleasesSection
          config={config}
          forms={forms}
          onUpdateConfig={onUpdateConfig}
          updateUpdater={updateUpdater}
        />
      )}

      {/* Auth Loading State (Google Drive Channel) */}
      {activeChannel === 'google_drive' && isCheckingAuth && (
        <section
          aria-busy="true"
          aria-label="Checking Google Drive connection status"
          className="rounded-lg border border-slate-200 bg-white p-6 animate-pulse space-y-4"
        >
          <div className="h-5 w-64 rounded bg-slate-200" />
          <div className="h-4 w-96 max-w-full rounded bg-slate-100" />
          <div className="h-11 w-52 rounded bg-slate-200" />
        </section>
      )}

      {/* Signed-Out Connect Screen (No Fake/Seeded Drive Data) */}
      {activeChannel === 'google_drive' && !isCheckingAuth && needsAuth && (
        <section
          aria-label="Connect Google Drive"
          className="rounded-lg border border-slate-200 bg-white p-6 sm:p-8"
        >
          <div className="max-w-2xl space-y-4">
            <div className="flex items-center gap-2.5 text-slate-900">
              <CloudUpload className="h-5 w-5 text-blue-600 shrink-0" aria-hidden="true" />
              <h3 className="font-display text-base font-semibold">
                Connect Google Drive to Publish Plugin Updates
              </h3>
            </div>

            <p className="text-sm leading-relaxed text-slate-600">
              Sign in with Google to browse your Google Drive folders, upload compiled FormaForge plugin ZIP archives, and maintain a permanent{' '}
              <code className="font-mono text-xs text-slate-800">{manifestName}</code> feed for your installed WordPress sites. Access tokens stay strictly in browser memory for this session and are never saved to browser storage or exported inside your plugin.
            </p>

            <ul className="space-y-1.5 text-xs text-slate-600">
              <li>
                <strong className="text-slate-800">Google Drive access:</strong> Browse existing folders via Google Drive Folder Picker and manage only the plugin release files FormaForge publishes.
              </li>
              <li>
                <strong className="text-slate-800">Explicit confirmation:</strong> Every upload, manifest update, and read-only link-sharing change asks for confirmation before touching Drive.
              </li>
              <li>
                <strong className="text-slate-800">GitHub Releases always available:</strong> Switch to the <strong>GitHub Releases</strong> tab above anytime to publish or inspect releases without signing into Google.
              </li>
            </ul>

            {authNotice && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                <span>{authNotice}</span>
              </div>
            )}

            <div className="pt-1">
              <GoogleSignInButton onClick={handleSignIn} loading={isLoggingIn} />
            </div>
          </div>
        </section>
      )}

      {/* Signed-In Workspace (Google Drive Channel) */}
      {activeChannel === 'google_drive' && !isCheckingAuth && !needsAuth && (
        <div className="space-y-6">
          {/* Account Connection Bar */}
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-5 py-3.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span className="font-semibold text-slate-900">Google Drive Connected</span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>{user?.displayName || 'Google Account'}</span>
              {user?.email && (
                <>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="font-mono text-slate-600">{user.email}</span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </section>

          {errorBanner && (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                <span>{errorBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                aria-label="Dismiss error message"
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

          {archiveWarning && (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                <div className="space-y-1">
                  <p>{archiveWarning}</p>
                  {config.updater.driveFolderId && (
                    <a
                      href={buildDriveFolderViewUrl(config.updater.driveFolderId)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-amber-900 underline underline-offset-2 hover:text-amber-950"
                    >
                      <span>Open release folder in Google Drive</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setArchiveWarning(null)}
                aria-label="Dismiss archiving notice"
                className="text-amber-700 hover:text-amber-950"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Left Column: Destination Folder + Release Composer */}
            <div className="space-y-6 xl:col-span-7">
              {/* Step 1: Destination Drive Folder */}
              <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      1. Destination Google Drive Folder
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Pick an existing folder in your Google Drive or create a dedicated release folder.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleBrowseFolders}
                      disabled={pickingFolder || publishing}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
                    >
                      <FolderOpen className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {pickingFolder
                          ? 'Opening Picker...'
                          : config.updater.driveFolderId
                            ? 'Change Folder'
                            : 'Browse Drive Folders'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCreateFolder((v) => !v)}
                      disabled={publishing}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <FolderPlus className="h-4 w-4" aria-hidden="true" />
                      <span>New Folder</span>
                    </button>
                  </div>
                </div>

                {showCreateFolder && (
                  <div className="flex flex-col gap-2 rounded-md border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <label
                        htmlFor="ff-new-drive-folder"
                        className="block text-xs font-medium text-slate-700"
                      >
                        New Google Drive Folder Name
                      </label>
                      <input
                        id="ff-new-drive-folder"
                        type="text"
                        value={newFolderName}
                        onChange={(e) => setNewFolderName(e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCreateFolder}
                        disabled={creatingFolder}
                        className="min-h-[40px] rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                      >
                        {creatingFolder ? 'Creating...' : 'Create Folder'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCreateFolder(false)}
                        className="min-h-[40px] rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {!config.updater.driveFolderId ? (
                  <div className="rounded-md border border-dashed border-slate-300 bg-slate-50/70 p-5 text-center">
                    <p className="text-sm font-medium text-slate-800">
                      No Google Drive folder selected yet
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      Choose any existing folder via <strong>Browse Drive Folders</strong> or create a dedicated release folder to begin publishing.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 border-t border-slate-200 pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs text-slate-500">Selected Folder</p>
                        <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">
                          {config.updater.driveFolderName || 'Google Drive Folder'}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500 truncate">
                          ID: {config.updater.driveFolderId}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            token &&
                            runFolderInspection(token, config.updater.driveFolderId, safeSlug)
                          }
                          disabled={inspectingFolder}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${inspectingFolder ? 'animate-spin' : ''}`}
                            aria-hidden="true"
                          />
                          <span>Refresh</span>
                        </button>
                        <a
                          href={buildDriveFolderViewUrl(config.updater.driveFolderId)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        >
                          <span>Open in Drive</span>
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                        {folderInspection?.archivedFolder && (
                          <a
                            href={buildDriveFolderViewUrl(folderInspection.archivedFolder.id)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <Archive className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                            <span>Open {ARCHIVED_SUBFOLDER_NAME} Folder</span>
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </div>

                    {inspectingFolder ? (
                      <div className="space-y-2 animate-pulse" aria-busy="true">
                        <div className="h-8 rounded bg-slate-100" />
                        <div className="h-8 rounded bg-slate-100" />
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
                          <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
                            <dt className="text-slate-500">Update Manifest</dt>
                            <dd className="mt-0.5 font-medium text-slate-900 truncate">
                              {folderInspection?.manifestFile || config.updater.manifestFileId
                                ? 'Found (auto-filled)'
                                : 'Not initialized yet'}
                            </dd>
                          </div>
                          <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
                            <dt className="text-slate-500">Stable Plugin ZIP</dt>
                            <dd className="mt-0.5 font-medium text-slate-900 truncate">
                              {folderInspection?.latestZipFile || config.updater.latestZipFileId
                                ? `${latestZipName} (in place)`
                                : 'Will create on publish'}
                            </dd>
                          </div>
                          <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
                            <dt className="text-slate-500">Archived Releases</dt>
                            <dd className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
                              {folderInspection?.archivedFiles.length ?? 0} in {ARCHIVED_SUBFOLDER_NAME}
                            </dd>
                            {pendingArchiveFiles.length > 0 && (
                              <dd className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                                {pendingArchiveFiles.length} older in root
                              </dd>
                            )}
                          </div>
                        </dl>

                        {folderAutoFillNotice && !publishSuccess && (
                          <div
                            role="status"
                            className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900"
                          >
                            <CheckCircle2
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600"
                              aria-hidden="true"
                            />
                            <span>{folderAutoFillNotice}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Step 2: Release Composer & Publish */}
              <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    2. Release Package &amp; Auto-Updater Options
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Configure the release version, changelog displayed inside WordPress&apos;s update details modal, and ZIP retention options.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="ff-release-version"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Release Version (SemVer)
                    </label>
                    <input
                      id="ff-release-version"
                      type="text"
                      value={config.pluginVersion}
                      onChange={(e) =>
                        onUpdateConfig({ ...config, pluginVersion: e.target.value })
                      }
                      aria-invalid={!semverValid}
                      className={`mt-1 min-h-[40px] w-full rounded-md border px-3 py-2 font-mono text-sm tabular-nums ${
                        semverValid
                          ? 'border-slate-300 text-slate-900'
                          : 'border-red-400 bg-red-50 text-red-900'
                      }`}
                    />
                    {!semverValid && (
                      <p className="mt-1 text-xs text-red-700">
                        Use semantic versioning such as 1.13.3 or 1.14.0.
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="ff-release-slug"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Plugin Package Slug
                    </label>
                    <input
                      id="ff-release-slug"
                      type="text"
                      value={safeSlug}
                      readOnly
                      className="mt-1 min-h-[40px] w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-600"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="ff-release-notes"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Release Notes / Changelog (shown in WordPress &ldquo;View version details&rdquo;)
                  </label>
                  <textarea
                    id="ff-release-notes"
                    rows={3}
                    value={config.updater.releaseNotes}
                    onChange={(e) => updateUpdater({ releaseNotes: e.target.value })}
                    placeholder="Summarize what changed in this release..."
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>

                <div className="space-y-2.5 border-t border-slate-200 pt-3 text-xs text-slate-700">

                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.updater.keepVersionedArchives}
                      onChange={(e) =>
                        updateUpdater({ keepVersionedArchives: e.target.checked })
                      }
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                    />
                    <span>
                      <strong className="text-slate-900">
                        Also save immutable versioned archive (<code className="font-mono">{archiveZipName}</code>)
                      </strong>
                      <span className="block text-slate-500">
                        Keeps a version-stamped rollback copy alongside the stable <code className="font-mono">{latestZipName}</code> package.
                      </span>
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.updater.verifySha256}
                      onChange={(e) => updateUpdater({ verifySha256: e.target.checked })}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                    />
                    <span>
                      <strong className="text-slate-900">
                        Enforce SHA-256 checksum verification before WordPress extracts updates
                      </strong>
                      <span className="block text-slate-500">
                        Compares the downloaded ZIP&apos;s cryptographic hash against the manifest before WordPress replaces any plugin files.
                      </span>
                    </span>
                  </label>
                </div>

                {/* Live Publish Progress */}
                {publishing && (
                  <div
                    aria-live="polite"
                    className="rounded-md border border-blue-200 bg-blue-50/70 p-4 space-y-2.5"
                  >
                    <p className="text-xs font-semibold text-blue-900">
                      {publishProgress?.label || 'Publishing release to Google Drive...'}
                    </p>
                    <ol className="space-y-1.5 text-xs">
                      {PUBLISH_STEPS.map((step, idx) => {
                        const done = activeStepIndex > idx;
                        const current = activeStepIndex === idx;
                        return (
                          <li
                            key={step.id}
                            className={`flex items-center gap-2 ${
                              done
                                ? 'text-emerald-800'
                                : current
                                  ? 'font-semibold text-blue-900'
                                  : 'text-slate-500'
                            }`}
                          >
                            <span className="font-mono tabular-nums">
                              {done ? '✓' : current ? '→' : `${idx + 1}.`}
                            </span>
                            <span>{step.label}</span>
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                  <p className="text-xs text-slate-500">
                    {config.updater.driveFolderId
                      ? `Ready to publish ${latestZipName} + ${manifestName} to "${config.updater.driveFolderName}".`
                      : 'Select a destination Drive folder above to enable publishing.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setConfirmOpen(true)}
                    disabled={!canPublish}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                  >
                    <CloudUpload className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {publishing
                        ? 'Publishing...'
                        : `Publish v${config.pluginVersion.trim() || '1.13.3'} to Drive`}
                    </span>
                  </button>
                </div>
              </section>

              {/* Archived Releases Subfolder Card */}
              {config.updater.driveFolderId && (
                <section
                  aria-labelledby="ff-archived-releases-heading"
                  className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Archive className="h-4 w-4 text-slate-600 shrink-0" aria-hidden="true" />
                        <h3
                          id="ff-archived-releases-heading"
                          className="font-display text-sm font-semibold text-slate-900"
                        >
                          Archived Releases
                        </h3>
                      </div>
                      <p className="text-xs text-slate-600">
                        Older versioned plugin ZIPs are automatically moved into the{' '}
                        <code className="font-mono text-slate-800">{ARCHIVED_SUBFOLDER_NAME}</code>{' '}
                        subfolder whenever you publish a new release.
                      </p>
                    </div>
                    {folderInspection?.archivedFolder && (
                      <a
                        href={buildDriveFolderViewUrl(folderInspection.archivedFolder.id)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        <span>Open {ARCHIVED_SUBFOLDER_NAME} Folder</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </div>

                  {inspectingFolder ? (
                    <div className="space-y-2 animate-pulse" aria-busy="true">
                      <div className="h-11 rounded bg-slate-100" />
                      <div className="h-11 rounded bg-slate-100" />
                    </div>
                  ) : folderInspection && folderInspection.archivedFiles.length > 0 ? (
                    <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-white">
                      {folderInspection.archivedFiles.map((file) => {
                        const fileSize = file.size ? Number(file.size) : undefined;
                        const modifiedLabel = file.modifiedTime
                          ? new Date(file.modifiedTime).toLocaleDateString(undefined, {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                            })
                          : '—';
                        return (
                          <li
                            key={file.id}
                            className="flex flex-col gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-mono text-xs font-medium text-slate-900">
                                {file.name}
                              </p>
                              <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                                {formatBytes(fileSize)} · {modifiedLabel}
                              </p>
                            </div>
                            <a
                              href={file.webViewLink || buildDriveFileViewUrl(file.id)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 self-start rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:self-auto whitespace-nowrap shrink-0"
                            >
                              <span>Open in Drive</span>
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <div className="rounded-md border border-dashed border-slate-300 bg-slate-50/70 p-4 text-xs text-slate-600 space-y-1">
                      <p className="font-medium text-slate-800">
                        No archived releases in <code className="font-mono">{ARCHIVED_SUBFOLDER_NAME}</code> yet
                      </p>
                      <p>
                        {pendingArchiveFiles.length > 0
                          ? `${pendingArchiveFiles.length} older versioned ${
                              pendingArchiveFiles.length === 1 ? 'ZIP' : 'ZIPs'
                            } in the root folder will move into "${ARCHIVED_SUBFOLDER_NAME}" automatically when you publish v${config.pluginVersion.trim() || '1.13.3'}.`
                          : `When you publish a newer version, previous versioned ZIP archives will be moved into "${ARCHIVED_SUBFOLDER_NAME}" and listed here.`}
                      </p>
                    </div>
                  )}
                </section>
              )}
            </div>

            {/* Right Column: Embedded WordPress Plugin Updater & Setup */}
            <div className="space-y-6 xl:col-span-5">
              <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      Embedded WordPress Plugin Updater
                    </h3>
                  </div>
                </div>

                {/* Auto-Managed by Google Drive Status Header */}
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">
                      {isManualOverride
                        ? 'Manual Override Feed'
                        : 'Auto-Managed by Google Drive'}
                    </span>
                    {config.updater.manifestUrl && !isManualOverride ? (
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#16A34A]">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Auto-Filled from Drive</span>
                      </span>
                    ) : config.updater.manifestUrl && isManualOverride ? (
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#D97706]">
                        <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Manual Override Active</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#475569]">
                        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Awaiting First Publish</span>
                      </span>
                    )}
                  </div>

                  {config.updater.driveFolderName && (
                    <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-2.5 text-[11px]">
                      <span className="text-slate-500">Linked Drive Folder</span>
                      <span className="truncate font-medium text-slate-900">
                        {config.updater.driveFolderName}
                      </span>
                    </div>
                  )}

                  {/* Read-only Manifest HTTPS Link Preview + Copy */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-slate-600">
                        Google Drive Update Manifest URL (HTTPS)
                      </span>
                      {config.updater.manifestUrl && (
                        <button
                          type="button"
                          onClick={() => handleCopy(config.updater.manifestUrl, 'manifest')}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50 whitespace-nowrap"
                        >
                          {copiedManifest ? (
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

                    {config.updater.manifestUrl ? (
                      <code className="block break-all rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-[11px] text-slate-800 select-all">
                        {config.updater.manifestUrl}
                      </code>
                    ) : (
                      <div className="space-y-2.5 rounded-md border border-dashed border-slate-300 bg-white p-3">
                        <p className="text-[11px] leading-relaxed text-slate-600">
                          {config.updater.driveFolderId
                            ? 'Manifest link will be auto-filled automatically when you click Publish to Drive.'
                            : 'Select a Google Drive folder on the left to auto-detect an existing manifest or prepare your first release.'}
                        </p>
                        {config.updater.driveFolderId && (
                          <button
                            type="button"
                            onClick={() => setInitConfirmOpen(true)}
                            disabled={initializingManifest || publishing}
                            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                          >
                            <FilePlus2 className="h-4 w-4 text-blue-600" aria-hidden="true" />
                            <span>
                              {initializingManifest
                                ? 'Initializing Manifest Link...'
                                : 'Initialize Manifest Link Now'}
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Accessible Enable Self-Hosted Plugin Updater Switch */}
                <div className="flex items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-3.5 py-2.5">
                  <div className="space-y-0.5 pr-2">
                    <span
                      id="ff-updater-switch-label"
                      className="block text-xs font-semibold text-slate-900"
                    >
                      Enable Self-Hosted Plugin Updater
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      Embeds <code className="font-mono">FF_Updater</code>, <code className="font-mono">Update URI</code> header, and native WP Auto-Updates for Drive &amp; GitHub.
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={config.updater.enabled}
                    aria-labelledby="ff-updater-switch-label"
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

                {/* Collapsible Manual Override Disclosure */}
                <div className="border-t border-slate-200 pt-3 text-xs">
                  <button
                    type="button"
                    aria-expanded={manualOverrideOpen}
                    aria-controls="ff-manual-override-panel"
                    onClick={() => setManualOverrideOpen((open) => !open)}
                    className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-md px-1 text-left font-medium text-slate-700 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Pencil className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      <span>Manual Override</span>
                    </span>
                    {manualOverrideOpen ? (
                      <ChevronUp className="h-4 w-4 text-slate-500" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden="true" />
                    )}
                  </button>

                  {manualOverrideOpen && (
                    <div
                      id="ff-manual-override-panel"
                      className="mt-2 space-y-2.5 rounded-md border border-slate-200 bg-slate-50 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="ff-studio-manifest-url"
                          className="text-[11px] font-medium text-slate-700"
                        >
                          Custom Manifest HTTPS URL or Drive Share Link
                        </label>
                        {isManualOverride && (
                          <button
                            type="button"
                            onClick={handleResetToAutoManaged}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline whitespace-nowrap"
                          >
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            <span>Use Auto-Managed URL</span>
                          </button>
                        )}
                      </div>

                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          id="ff-studio-manifest-url"
                          type="url"
                          value={manualDraftUrl}
                          onChange={(e) => {
                            setManualDraftUrl(e.target.value);
                            setManualError(null);
                            setManualConvertedNotice(null);
                          }}
                          onPaste={(e) => {
                            const pasted = e.clipboardData.getData('text');
                            if (pasted) {
                              e.preventDefault();
                              applyManualManifestUrl(pasted);
                            }
                          }}
                          onBlur={() => applyManualManifestUrl(manualDraftUrl)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              applyManualManifestUrl(manualDraftUrl);
                            }
                          }}
                          aria-invalid={Boolean(manualError)}
                          placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
                          className={`min-h-[44px] flex-1 rounded-md border px-3 py-2 font-mono text-[11px] ${
                            manualError
                              ? 'border-amber-400 bg-amber-50 text-amber-950'
                              : 'border-slate-300 bg-white text-slate-900'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => applyManualManifestUrl(manualDraftUrl)}
                          className="min-h-[44px] shrink-0 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                        >
                          Apply URL
                        </button>
                      </div>

                      {manualConvertedNotice && (
                        <p
                          role="status"
                          className="flex items-center gap-1.5 text-[11px] text-[#16A34A]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{manualConvertedNotice}</span>
                        </p>
                      )}

                      {manualError && (
                        <p
                          role="alert"
                          className="flex items-start gap-1.5 text-[11px] text-amber-800"
                        >
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97706]" aria-hidden="true" />
                          <span>{manualError}</span>
                        </p>
                      )}

                      <p className="text-[11px] leading-relaxed text-slate-500">
                        Standard Google Drive share links (<code className="font-mono">/file/d/&lt;ID&gt;/view</code>, <code className="font-mono">/edit</code>, <code className="font-mono">/open?id=</code>) convert automatically to canonical direct-download HTTPS URLs.
                      </p>
                    </div>
                  )}
                </div>

                {(config.updater.lastPublishedVersion ||
                  config.updater.lastPublishedSha256 ||
                  config.updater.manifestFileId ||
                  config.updater.latestZipFileId) && (
                  <div className="space-y-3.5 text-xs">
                    {config.updater.lastPublishedVersion && (
                      <dl className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-3">
                        <div>
                          <dt className="text-slate-500">Published Version</dt>
                          <dd className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                            v{config.updater.lastPublishedVersion}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Package Size</dt>
                          <dd className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                            {formatBytes(config.updater.lastPublishedBytes)}
                          </dd>
                        </div>
                        <div className="col-span-2">
                          <dt className="text-slate-500">Last Published</dt>
                          <dd className="mt-0.5 font-mono text-slate-800 tabular-nums">
                            {config.updater.lastPublishedAt
                              ? new Date(config.updater.lastPublishedAt).toLocaleString()
                              : '—'}
                          </dd>
                        </div>
                      </dl>
                    )}

                    {config.updater.lastPublishedSha256 && (
                      <div className="border-t border-slate-200 pt-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-700">
                            ZIP SHA-256 Digest
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(config.updater.lastPublishedSha256 || '', 'sha')
                            }
                            className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline whitespace-nowrap"
                          >
                            {copiedSha ? (
                              <>
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Copy Hash</span>
                              </>
                            )}
                          </button>
                        </div>
                        <code className="mt-1 block break-all rounded-md border border-slate-200 bg-slate-50 p-2 font-mono text-[11px] text-slate-700 tabular-nums">
                          {config.updater.lastPublishedSha256}
                        </code>
                      </div>
                    )}

                    {(config.updater.manifestFileId || config.updater.latestZipFileId) && (
                      <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-3">
                        {config.updater.manifestFileId && (
                          <a
                            href={buildDriveFileViewUrl(config.updater.manifestFileId)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <span>View Manifest</span>
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        )}
                        {config.updater.latestZipFileId && (
                          <a
                            href={buildDriveFileViewUrl(config.updater.latestZipFileId)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <span>View Latest ZIP</span>
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </section>

              <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  How Installed WordPress Sites Update Automatically
                </h3>
                <ol className="list-decimal space-y-2 pl-4 text-xs leading-relaxed text-slate-600">
                  <li>
                    Install the published <code className="font-mono text-slate-800">{latestZipName}</code> once on each WordPress site (or paste the Manifest URL into{' '}
                    <strong>WP Admin &rarr; FormaForge &rarr; Updates</strong> on existing sites).
                  </li>
                  <li>
                    On <strong>Plugins &rarr; Installed Plugins</strong>, click <strong>Enable auto-updates</strong> next to {config.pluginName}—or click <strong>Check for updates</strong> anytime for an immediate check.
                  </li>
                  <li>
                    Each time you increment the version and click <strong>Publish to Drive</strong> here, WordPress detects the new release, verifies the ZIP&apos;s <code className="font-mono text-slate-800">SHA-256</code> hash, and upgrades the plugin in place while preserving all forms and entries.
                  </li>
                </ol>
              </section>
            </div>
          </div>
        </div>
      )}

      {/* Mandatory Pre-Write Confirmation Dialog */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drive-publish-confirm-title"
        >
          <button
            type="button"
            aria-label="Cancel publish dialog"
            onClick={() => !publishing && setConfirmOpen(false)}
            className="fixed inset-0 bg-slate-950/60"
          />
          <div className="relative z-10 w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="drive-publish-confirm-title"
                  className="font-display text-base font-bold text-slate-900"
                >
                  Confirm Publish to Google Drive
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Review the exact Google Drive files and sharing permissions before publishing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                aria-label="Close publish confirmation"
                className="flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <dl className="space-y-2.5 rounded-md border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Destination Folder</dt>
                <dd className="font-semibold text-slate-900 truncate">
                  {config.updater.driveFolderName}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Plugin Version</dt>
                <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                  v{config.pluginVersion.trim()}
                </dd>
              </div>
              <div className="border-t border-slate-200 pt-2">
                <dt className="text-slate-500">Files Written to Drive</dt>
                <dd className="mt-1.5 space-y-1 font-mono text-[11px] text-slate-800">
                  <div>
                    • {latestZipName}{' '}
                    <span className="font-sans text-slate-500">
                      ({folderInspection?.latestZipFile || config.updater.latestZipFileId ? 'update in place' : 'create new'})
                    </span>
                  </div>
                  <div>
                    • {manifestName}{' '}
                    <span className="font-sans text-slate-500">
                      ({folderInspection?.manifestFile || config.updater.manifestFileId ? 'update in place' : 'create new'})
                    </span>
                  </div>
                  {config.updater.keepVersionedArchives && (
                    <div>
                      • {archiveZipName}{' '}
                      <span className="font-sans text-slate-500">
                        ({existingSameVersionArchive ? 'update in place' : 'create versioned archive'})
                      </span>
                    </div>
                  )}
                </dd>
              </div>
              <div className="border-t border-slate-200 pt-2">
                <dt className="text-slate-500">
                  Moved to <code className="font-mono text-slate-700">{ARCHIVED_SUBFOLDER_NAME}</code> Subfolder
                </dt>
                {pendingArchiveFiles.length > 0 ? (
                  <dd className="mt-1.5 space-y-1">
                    <div className="space-y-1 font-mono text-[11px] text-slate-800">
                      {pendingArchiveFiles.map((file) => (
                        <div key={file.id} className="truncate">
                          • {file.name}
                        </div>
                      ))}
                    </div>
                    <p className="pt-0.5 text-[11px] text-slate-500">
                      {folderInspection?.archivedFolder
                        ? `Files will move into the existing "${ARCHIVED_SUBFOLDER_NAME}" subfolder after upload verification.`
                        : `A new "${ARCHIVED_SUBFOLDER_NAME}" subfolder will be created inside "${config.updater.driveFolderName}" after upload verification.`}
                    </p>
                  </dd>
                ) : (
                  <dd className="mt-1 text-[11px] text-slate-600">
                    No older versioned ZIPs in the root folder need moving.
                  </dd>
                )}
              </div>
            </dl>

            <p className="text-xs leading-relaxed text-slate-600">
              <strong className="text-slate-900">Link Sharing Notice:</strong> Unlisted read-only access (<em>Anyone with the link can view</em>) will be set on these release files so installed WordPress sites can fetch the update manifest and verified ZIP package.
            </p>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="min-h-[44px] rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmPublish}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
              >
                <CloudUpload className="h-4 w-4" aria-hidden="true" />
                <span>Confirm &amp; Publish to Drive</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Initialize Manifest Confirmation Dialog */}
      {initConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drive-init-manifest-title"
        >
          <button
            type="button"
            aria-label="Cancel initialize manifest dialog"
            onClick={() => !initializingManifest && setInitConfirmOpen(false)}
            className="fixed inset-0 bg-slate-950/60"
          />
          <div className="relative z-10 w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="drive-init-manifest-title"
                  className="font-display text-base font-bold text-slate-900"
                >
                  Initialize Manifest Link Now
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Create the permanent manifest file now so Studio can auto-fill your HTTPS update URL and enable the embedded WordPress updater immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInitConfirmOpen(false)}
                aria-label="Close initialize manifest confirmation"
                className="flex h-10 w-10 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <dl className="space-y-2.5 rounded-md border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Destination Folder</dt>
                <dd className="font-semibold text-slate-900 truncate">
                  {config.updater.driveFolderName}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Manifest File</dt>
                <dd className="font-mono font-semibold text-slate-900 truncate">
                  {manifestName}
                </dd>
              </div>
            </dl>

            <p className="text-xs leading-relaxed text-slate-600">
              <strong className="text-slate-900">Link Sharing Notice:</strong> Unlisted read-only access (<em>Anyone with the link can view</em>) will be enabled on <code className="font-mono text-slate-800">{manifestName}</code> so WordPress sites can read the feed once you publish a release package.
            </p>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setInitConfirmOpen(false)}
                className="min-h-[44px] rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmInitializeManifest}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                <span>Initialize Manifest Link</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
