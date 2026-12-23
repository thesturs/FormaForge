# Google Drive Release Publishing & WordPress Auto-Updater (v2.1.0)

Connect BlockCraft Pro Studio directly to a chosen folder in your Google Drive to publish versioned plugin packages alongside an update manifest, and embed a native WordPress updater inside every compiled plugin so installed WordPress sites automatically detect, verify, and install updates right from the WordPress Plugins page.

## User Review & Critical Decisions

> [!IMPORTANT]
> **Confirmed Preferences & Recommended Defaults**
> - **Target Folder Selection (Confirmed):** Browse and pick any existing Google Drive folder using the native Google Drive Folder Picker, with the option to switch folders or create a dedicated release folder at any time.
> - **Publish Trigger (Confirmed):** Dedicated **Publish to Drive** action in Studio with an explicit confirmation modal detailing the destination folder, version number, release notes, and files to be created or updated before anything is written to Drive.
> - **WordPress Update Delivery (Confirmed):** Native WordPress **Plugins** page update notices, "View version details" changelog modal, **Check for Updates Now** control inside WordPress Admin, and full support for WordPress's built-in **Enable auto-updates** toggle.
> - **File Retention & Sharing (Recommended Default):** Keep a single stable plugin ZIP and update manifest updated in place for seamless WordPress updates, plus optionally save a versioned archive ZIP (`v2.1.0`) in the same folder. Uploaded release files use unlisted read-only link sharing paired with strict **SHA-256 cryptographic checksum verification** inside WordPress before installation.
> - **Google Account Authorization (Required Next Step on Approval):** After you approve this plan, you will see a one-time Google Drive connection card to grant permission for browsing folders and managing the plugin files Studio publishes to Drive. All local Studio editing continues to work even while signed out.

---

## 1. Overview & Core Concept

- **What It Does:** Adds a unified **Drive Releases & Auto-Updater** workflow spanning both BlockCraft Pro Studio and the compiled WordPress plugin. Inside Studio, you sign in with Google, choose a destination folder in your Google Drive, enter release notes, and publish a compiled plugin ZIP plus a tiny JSON update manifest. Inside WordPress, installed copies of the plugin periodically check that manifest (or check on demand), verify the ZIP's SHA-256 integrity hash, and let WordPress update the plugin cleanly—either manually or automatically via WordPress Auto-Updates.
- **Target Audience:** WordPress agencies, theme/plugin builders, and site owners maintaining BlockCraft Pro across one or many WordPress sites who want a zero-server, zero-hosting-cost distribution pipeline powered by their own Google Drive.
- **Key Value:** Eliminates manually downloading ZIPs, logging into every WordPress site, and re-uploading plugins via *Plugins → Add New*, while keeping full control over your releases in a folder you own and maintaining complete parity between Studio and WordPress Admin.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **First-Time Connect & Folder Selection (Studio)**
   - Open the new **Drive & Updates** workspace section in the Studio sidebar (and quick-jump shortcut from Package Inspector).
   - While signed out, a clean single-elevation connect panel explains exactly what connecting Google Drive unlocks (browsing Drive folders and publishing compiled plugin ZIPs + update manifests), lists the Google Drive service clearly, and displays an official-style **Sign in with Google** button. Local plugin authoring remains completely unrestricted while signed out.
   - Once signed in, your Google profile name/email and sign-out action appear cleanly in the connection bar. Click **Browse Drive Folders** to open the native Google Drive Folder Picker, select any existing folder, and see its name, Drive link, and live release status immediately.

2. **Publishing a Release to Google Drive (Studio)**
   - Review the release version (synced with the Studio plugin version or editable for patch bumps), write optional changelog notes, and toggle whether to also keep a versioned backup ZIP alongside the stable latest ZIP.
   - Click **Publish to Drive**. A dedicated confirmation modal lists the exact destination folder name, plugin version, which existing Drive files will be updated vs. newly created, and the unlisted read-only link-sharing setting required for WordPress downloads.
   - Upon clicking **Confirm & Publish**, Studio runs a clear step-by-step progress indicator:
     1. Initializes/locates the stable update manifest file ID in Drive so the manifest URL is baked directly into the compiled plugin ZIP on the very first publish.
     2. Compiles the plugin ZIP and computes its browser-native `SHA-256` digest.
     3. Uploads/updates the stable plugin ZIP (and optional versioned archive ZIP) in your chosen folder.
     4. Publishes the signed metadata (`version`, `download_url`, `sha256`, `tested`, `requires`, `requires_php`, `changelog`, `last_updated`) to the manifest file and displays a verified release card with copyable Manifest URL and direct Drive links.

3. **Receiving & Applying Updates in WordPress**
   - Install the published plugin ZIP once on any WordPress site (or paste the Drive Manifest URL into **WP Admin → BlockCraft Pro → Updates** on already-installed sites).
   - On the WordPress **Plugins** page, WordPress displays the native **Enable auto-updates** toggle and automatically checks the Drive manifest on its standard update schedule.
   - When a newer version is published from Studio, WordPress displays the standard yellow update banner (*"There is a new version of BlockCraft Pro available. View version X.Y.Z details or update now."*). Clicking **View details** opens WordPress's native thickbox changelog modal; clicking **Update now** (or letting WordPress Auto-Updates run) downloads the ZIP from Drive, verifies its `SHA-256` checksum, and upgrades the plugin in place without losing settings or deactivating the plugin.
   - Inside **WP Admin → BlockCraft Pro → Updates**, admins can also view the active Manifest URL, last check timestamp, cached remote version, SHA-256 verification state, and click **Check for Updates Now** to force an immediate refresh.

### Visual Identity & Theme

- **Aesthetic Direction:** Precision developer release console matching BlockCraft Pro Studio's existing crisp light-mode SaaS dashboard aesthetic—flat single-elevation surfaces (`1px` subtle `slate-200` borders, zero nested card sandwiches), ample whitespace, and clear visual hierarchy.
- **Color Palette & Mood:** Crisp white cards (`#FFFFFF`) on subtle slate canvas (`#F8FAFC`), deep slate typography (`#0F172A` / `#475569`), primary action blue (`#2563EB`), and strict semantic status indicators only for real connection/release state: green (`#16A34A`) for connected/up-to-date, amber (`#D97706`) for update available or unlinked folder, and crimson (`#DC2626`) for auth expiry or verification failure.
- **Typography & Hierarchy:** Inherits Studio's clean sans-serif display/body hierarchy paired with strict monospace tabular numerals (`font-mono tabular-nums`) for version numbers, SHA-256 digests, ZIP byte sizes, and UTC/local release timestamps.
- **State Completeness & Accessibility:**
  - *Signed-Out State:* Styled connect card with official-style **Sign in with Google** button and zero mocked/fake Drive folders or fake release logs.
  - *Connected Empty State:* Clear prompt to pick a target Google Drive folder via the Google Drive Folder Picker.
  - *Loading & Error States:* Skeleton loaders while checking Drive files or WordPress update status, inline session-expiry reconnect prompt on `401`, and constructive actionable error banners with retry controls.
  - *Mobile & Tablet Parity:* Responsive single-column stacking below `768px`, `>= 44px` touch targets across Studio and WordPress Admin, and keyboard-accessible Escape-dismissible confirmation modal.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Least-Privilege Google Drive Access via Google Picker**
  - *Chosen Approach:* Request only the minimal Drive file-management and metadata-read permissions needed for Google Picker and app-managed release files, rather than requesting unrestricted read/write access to the user's entire Google Drive.
  - *Why:* Selecting an existing folder through the native Google Drive Folder Picker securely grants Studio permission to publish and update files inside that specific folder while respecting strict least-privilege boundaries.
  - *Alternatives Considered:* Requesting full Drive read/write scope and building a custom folder tree from scratch—rejected because it asks for far broader permissions than needed.

- **Decision 2: Pre-Allocating the Manifest File ID Before Building the ZIP**
  - *Chosen Approach:* On a folder's first publish, Studio reserves the manifest file in Google Drive first so its permanent Drive download URL is embedded right inside the compiled plugin before the ZIP is generated and hashed.
  - *Why:* Eliminates the chicken-and-egg setup step—even the very first plugin ZIP exported or published already knows where to check for future updates with zero manual pasting required on WordPress.
  - *Alternatives Considered:* Publishing the ZIP first and making the user manually copy-paste a manifest URL into every WordPress site afterward—kept only as an optional override in WP Admin for previously installed copies.

- **Decision 3: Self-Contained WordPress Updater Using Native Core Hooks & `Update URI`**
  - *Chosen Approach:* Embed a lightweight WordPress updater module using WordPress's `Update URI` header, `pre_set_site_transient_update_plugins`, `plugins_api`, `no_update` registration (required for native Auto-Updates), and `upgrader_pre_download` SHA-256 verification.
  - *Why:* Prevents slug collisions with wordpress.org, requires zero third-party updater plugins, adds zero frontend overhead (loads in admin/cron contexts only), caches remote manifest lookups for 6 hours, and works seamlessly with WordPress's built-in Plugins page and automatic background updates.
  - *Alternatives Considered:* Adding an external server or webhook relay—rejected to keep the architecture serverless, private, and maintenance-free.

- **Decision 4: Update Stable Files In Place + Optional Versioned Backups**
  - *Chosen Approach:* Keep stable Drive File IDs for `{slug}-pro.zip` and `{slug}-update-manifest.json` updated in place via Drive API `PATCH`, while optionally writing an immutable `{slug}-pro-v{version}.zip` archive file in the same folder.
  - *Why:* Keeps the Manifest URL permanent forever across all installed WordPress sites while preserving easy rollback copies inside your Drive folder.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    BLOCKCRAFT PRO STUDIO (Browser SPA)                  │
│                                                                         │
│  ┌──────────────────────┐    ┌───────────────────────────────────────┐  │
│  │  Google Auth Service │    │  Drive Releases & Auto-Updater View   │  │
│  │  (Firebase Auth +    │───▶│  • Connect / Account Status Bar       │  │
│  │   In-Memory Token)   │    │  • Google Drive Folder Picker         │  │
│  └──────────┬───────────┘    │  • Release Version & Changelog Form   │  │
│             │                │  • Explicit Publish Confirm Modal     │  │
│             ▼                └──────────────────┬────────────────────┘  │
│  ┌──────────────────────┐                       │                       │
│  │  Drive Publisher     │◀──────────────────────┘                       │
│  │  • Reserve Manifest  │───▶ Compiles Plugin ZIP with Manifest URL     │
│  │  • Web Crypto SHA256 │───▶ Computes Integrity Digest                 │
│  │  • Multipart Upload  │───▶ Updates Stable ZIP, Archive & Manifest    │
│  └──────────┬───────────┘                                               │
└─────────────┼───────────────────────────────────────────────────────────┘
              │ HTTPS (Bearer Access Token — Client-Side Only)
              ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                     GOOGLE DRIVE (User's Chosen Folder)                 │
│                                                                         │
│  ┌──────────────────────────────┐  ┌─────────────────────────────────┐  │
│  │ {slug}-update-manifest.json  │  │ {slug}-pro.zip (stable latest)  │  │
│  │ • version, changelog, tested │  │ + {slug}-pro-vX.Y.Z.zip archive │  │
│  │ • download_url + sha256      │  │ (read-only unlisted link share) │  │
│  └──────────────┬───────────────┘  └────────────────┬────────────────┘  │
└─────────────────┼───────────────────────────────────┼───────────────────┘
                  │ HTTPS (6h Transient Cache)        │ Verified Download
                  ▼                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                INSTALLED WORDPRESS SITES (WP 6.6–7.2)                   │
│                                                                         │
│  ┌───────────────────────────────────────────────────────────────────┐  │
│  │ Embedded Plugin Updater (Admin & Cron Only — Zero Frontend Cost)  │  │
│  │ • Update URI header prevents wordpress.org conflicts              │  │
│  │ • Hooks update_plugins transient + no_update (Auto-Updates ready) │  │
│  │ • Hooks plugins_api for native "View version details" modal       │  │
│  │ • Validates Drive HTTPS host + SHA-256 hash before ZIP extraction │  │
│  │ • Normalizes extracted folder slug to preserve plugin activation  │  │
│  └──────────────────────────────┬────────────────────────────────────┘  │
│                                 ▼                                       │
│  ┌───────────────────────────────────────────────────────────────────┐  │
│  │ WP Admin -> BlockCraft Pro -> Updates Tab & REST Endpoint         │  │
│  │ • View/edit Manifest URL, enable/disable auto-update checks       │  │
│  │ • "Check for Updates Now" (requires update_plugins capability)    │  │
│  └───────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────┘
```

### Data Model & State

- **Studio Release & Updater Settings (persisted in Studio config, schema v11, zero tokens stored):**
  - `updater.enabled`: Enables or disables the embedded WordPress updater module (enabled automatically when a Drive release is published, or toggleable manually).
  - `updater.driveFolderId` & `updater.driveFolderName`: Selected Google Drive target folder metadata.
  - `updater.manifestFileId` & `updater.manifestUrl`: Permanent Google Drive file ID and direct download URL for the update manifest.
  - `updater.latestZipFileId`: Stable Google Drive file ID updated on each publish.
  - `updater.keepVersionedArchives`: Boolean toggle (default `true`) controlling whether a versioned backup ZIP is also uploaded on each publish.
  - `updater.releaseNotes`: Plain-text changelog notes included in the manifest and displayed inside WordPress's "View version details" modal.
  - `updater.lastPublishedVersion`, `updater.lastPublishedAt`, `updater.lastPublishedSha256`: Read-only audit metadata of the most recent verified Drive publish.
- **Auth Token State (strictly in-memory):**
  - Google OAuth access token is held exclusively in JavaScript memory via Firebase Auth sign-in popup and cleared automatically on sign-out, page refresh, or `401` response—never written to `localStorage`, `sessionStorage`, or exported plugin files.
- **WordPress Plugin Settings & Cache:**
  - Stores `updater.enabled` and `updater.manifestUrl` in the existing non-autoloaded plugin settings option so existing installations can update or clear their feed URL directly from WP Admin.
  - Caches fetched Drive manifest metadata in a WordPress site transient (`6 hours`) to avoid repeated network calls during admin browsing.

### Interactive Component & State Mapping

- **Google Auth Control Bar:** Manages `isCheckingAuth`, `user`, `accessToken`, `isSigningIn`, and `authError` states; renders the official-style Google Sign-In button when signed out and account badge + Sign Out action when authenticated; automatically resets to signed-out with a clear reconnect notice if any Drive API call returns `401`.
- **Folder Selection Control:** Opens Google Picker configured for Drive folders (`DocsView(FOLDERS)` with folder selection enabled), updates `driveFolderId` and `driveFolderName` in Studio config, and inspects whether an existing manifest or latest ZIP is already present in that folder so reconnecting seamlessly resumes updating existing files.
- **Release Composer & Confirmation Modal:** Validates semantic version format (`X.Y.Z`) and selected folder before opening the confirmation modal; modal displays exact destination folder, files to be created/updated, and sharing scope, requiring an explicit **Confirm & Publish** click (with **Cancel** aborting cleanly with zero network requests).
- **WordPress Admin Updates Panel:** Mirrors Studio's updater configuration inside WP Admin, lets administrators edit/save the Manifest URL via authenticated REST API, triggers an immediate manifest fetch via **Check for Updates Now** (strictly gated by `current_user_can('update_plugins')`), and links directly to the WordPress Plugins page to manage updates or toggle WordPress Auto-Updates.

### Security Safeguards

- **Strict Token & Credential Hygiene:** Google OAuth access tokens stay strictly in browser memory during the active Studio session and are never persisted to browser storage or embedded into the exported WordPress plugin.
- **Cryptographic Integrity Verification Before Installation:** Every plugin ZIP published to Drive has its `SHA-256` hash computed and recorded in the manifest; the WordPress updater strictly validates that the manifest and package URLs resolve over HTTPS to trusted Google Drive hosts and verifies the downloaded ZIP's `SHA-256` checksum before WordPress extracts or replaces any plugin files.
- **Explicit User Confirmation & Privilege Checks:** Studio requires an explicit confirmation dialog before creating or overwriting any file in Google Drive, and WordPress update checks and configuration saves enforce `update_plugins` / `manage_options` capability checks and WordPress REST nonces.
- **Version & Documentation Sync:** Studio and WordPress plugin versions bump cleanly to **v2.1.0**, with updated Portal Documentation and plugin `readme.txt` instructions covering Drive publishing, folder switching, and WordPress auto-update management.
