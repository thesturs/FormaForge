# Automatic Google Drive Manifest Link Fill & Share-Link Normalization (v2.1.1)

Eliminate manually entering the Google Drive Update Manifest HTTPS link by automatically populating it as soon as you pick a Google Drive folder or publish a release, offering a confirmed one-click initializer for brand-new empty folders, and auto-converting any pasted Google Drive share link across both Studio and WordPress Admin.

## User Review & Critical Decisions

> [!IMPORTANT]
> **Confirmed Preferences**
> - **Automatic Link Population (Confirmed):** Selecting or refreshing a Google Drive folder automatically fills the Manifest HTTPS link immediately whenever an existing manifest is found in that folder; for empty folders with no manifest yet, Studio shows an inline **Initialize Manifest Link Now** action (with confirmation before creating the file in Drive) and also auto-fills automatically during **Publish to Drive**.
> - **Drive Share Link Auto-Conversion (Confirmed):** Pasting any standard Google Drive share URL (such as `/file/d/<ID>/view?usp=sharing` or `/open?id=<ID>`) in Studio or WordPress Admin automatically normalizes it into the canonical HTTPS direct-download manifest URL (`https://drive.google.com/uc?export=download&id=<ID>`), with matching server-side normalization inside the WordPress updater.
> - **Auto-Managed Studio Display (Confirmed):** The Embedded WordPress Plugin Updater section displays the manifest link as **Auto-Managed by Google Drive** (showing active link status, copy button, and linked folder) with a collapsible **Manual Override** toggle for advanced users who want to edit or paste a custom Drive link manually.
> - **Release Version:** Patch bump for both Studio and the compiled WordPress plugin to **v2.1.1** (updates WordPress Admin and PHP updater link normalization alongside Studio).

---

## 1. Overview & Core Concept

- **What It Does:** Makes the WordPress updater's Google Drive Manifest HTTPS link completely zero-touch. When you pick a folder in Google Drive, Studio checks if an update manifest already exists there and fills the HTTPS link and enables the updater immediately. If the chosen folder is empty, Studio clearly states that the link will be generated automatically on your first **Publish to Drive**—or lets you click **Initialize Manifest Link Now** if you want the permanent HTTPS link generated right away (for example, to export a ZIP before your first Drive publish).
- **Target Audience:** WordPress plugin builders and site owners using BlockCraft Pro Studio's Google Drive release workflow who want zero manual URL copying or formatting errors.
- **Key Value:** Removes the confusion of a blank "Google Drive HTTPS link" input and guarantees that any standard Google Drive share link pasted manually in either Studio or WordPress Admin is converted cleanly to a valid direct-download URL.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Picking an Existing Release Folder (Instant Auto-Fill)**
   - Click **Browse Drive Folders** (or **Refresh**) on a folder that already contains your plugin's update manifest.
   - Studio immediately detects the manifest file ID, populates the canonical `https://drive.google.com/uc?export=download&id=...` URL, enables the embedded WordPress updater, and updates the Auto-Managed status bar with a green **Auto-Filled from Drive** indicator and one-click **Copy** button.

2. **Picking a Brand-New / Empty Folder (Zero Confusion + Optional One-Click Init)**
   - When the chosen folder has no manifest file yet, the Auto-Managed updater card clearly explains: *"Manifest link will be auto-filled automatically when you click Publish to Drive"* alongside a secondary **Initialize Manifest Link Now** button.
   - Clicking **Initialize Manifest Link Now** opens a crisp confirmation modal detailing the exact manifest file to be created in the selected folder and its read-only link-sharing setting. Confirming creates the initial manifest in Google Drive, fills the HTTPS link immediately, and enables the WordPress updater right away.

3. **Auto-Managed Display with Optional Manual Override**
   - The **Embedded WordPress Plugin Updater Settings** card shows:
     - **Auto-Managed** badge and current link status (linked folder name, active HTTPS link preview, and **Copy** action).
     - An **Enable Self-Hosted Drive Updater** switch.
     - A collapsed **Manual Override** toggle button. Expanding it reveals the editable URL input with live Google Drive share-link auto-conversion feedback (e.g., *"Converted Google Drive share link to direct download URL"*).

4. **Pasting Standard Google Drive Links in WordPress Admin**
   - Inside **WP Admin → BlockCraft Pro → Updates**, pasting a standard Google Drive share link (`https://drive.google.com/file/d/.../view?usp=sharing`) into the Manifest URL field automatically converts it on blur/save into the direct-download URL and shows a confirmation hint. Even if saved programmatically, the WordPress PHP updater normalizes valid Google Drive share URLs on the server too.

### Visual Identity & Theme

- **Aesthetic Direction:** Matches Studio's crisp single-elevation light-mode SaaS developer console (`1px` `slate-200` borders, clean white cards, zero nested shadows).
- **Typography & Semantic Status:** Monospace tabular formatting (`font-mono tabular-nums`) for manifest URLs and file IDs; semantic emerald badge (`#16A34A`) when auto-filled and active, subtle slate badge when awaiting first publish, and amber warning only if an unrecognized non-Drive URL is entered in Manual Override.
- **Accessibility & Touch Parity:** `>= 44px` touch targets on confirmation buttons and toggle controls, Escape-dismissible confirmation modal, and clear inline feedback banners when share links are auto-converted.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Never Write to Google Drive Silently on Folder Pick**
  - *Chosen Approach:* Automatically fill the Manifest HTTPS link immediately (read-only) when an existing manifest is found in the picked folder; when the folder is empty, offer an explicit **Initialize Manifest Link Now** button gated by a confirmation modal (or let **Publish to Drive** create and fill it automatically).
  - *Why:* Respects user consent by never silently creating or sharing Drive files just from browsing folders, while still offering one-click immediate link generation whenever desired.
  - *Alternatives Considered:* Silently creating a Drive file immediately upon picking an empty folder—rejected because Drive write mutations must always be explicitly confirmed.

- **Decision 2: Normalize Google Drive Share Links Across All Three Layers**
  - *Chosen Approach:* Implement the same strict Drive file-ID extraction and canonical URL builder in Studio UI, WordPress Admin JS, and WordPress PHP (`Updater` & `AdminPage` save sanitization).
  - *Why:* Ensures pasting any standard Google Drive share link ("Copy link" from Google Drive web UI) works reliably everywhere without users ever needing to manually construct `uc?export=download&id=...` URLs.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Flow & Component Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    STUDIO: DRIVE & UPDATES WORKSPACE                    │
│                                                                         │
│  [Browse Drive Folders] ──▶ Inspects Folder (Read-Only Drive API)       │
│         │                                                               │
│         ├── Manifest Found ──▶ Instant Auto-Fill manifestUrl & enabled  │
│         │                                                               │
│         └── Folder Empty   ──▶ Shows Auto-Managed Pending State         │
│                                  ├── [Publish to Drive] (auto-fills)    │
│                                  └── [Initialize Manifest Link Now]     │
│                                         └── Confirmation Modal ──▶      │
│                                             Creates Manifest + Auto-Fill│
│                                                                         │
│  [Embedded Updater Card]                                                │
│   • Auto-Managed status badge + read-only URL preview + Copy            │
│   • Collapsed [Manual Override] toggle ──▶ Editable input with live     │
│     Drive share-link auto-conversion (/file/d/ID/view -> uc?id=ID)      │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ Baked into compiled plugin ZIP
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│             INSTALLED WORDPRESS SITES (WP Admin & Updater PHP)          │
│                                                                         │
│  • WP Admin -> Updates: Auto-converts pasted Drive share links live     │
│  • AdminPage save & Updater PHP: Validates Drive host + extracts strict │
│    file ID ([a-zA-Z0-9_-]{10,128}) -> canonical HTTPS download URL      │
└─────────────────────────────────────────────────────────────────────────┘
```

### Data Model & State

- **No Breaking Schema Changes:** Reuses existing `updater.manifestUrl`, `updater.manifestFileId`, `updater.driveFolderId`, `updater.driveFolderName`, and `updater.enabled` fields in Studio and WordPress settings.
- **Local UI Disclosure State:** `manualOverrideOpen` boolean (defaults to `false`) controls whether the manual editable URL field is expanded; `initConfirmOpen` and `isInitializingManifest` manage the optional one-click manifest initializer modal cleanly.

### Interactive Component & State Mapping

- **Folder Picker & Refresh Sync:** Both `handleBrowseFolders` and `refreshFolderStatus` sync `manifestFileId`, `latestZipFileId`, `manifestUrl`, and `enabled: true` automatically whenever the inspected Drive folder contains an existing manifest file.
- **Manifest Initializer Modal:** Validates an active Google session and selected folder, displays the exact filename and read-only link-sharing scope, creates the initial manifest file on confirmation, sets `manifestFileId` + `manifestUrl` + `enabled: true`, and refreshes the live folder file list.
- **Drive Share-Link Normalizer:** Accepts `/file/d/<ID>/view`, `/file/d/<ID>/edit`, `/open?id=<ID>`, `/uc?id=<ID>`, and `/uc?export=download&id=<ID>` on `drive.google.com` / `drive.usercontent.google.com` / `docs.google.com`, rewriting them into `https://drive.google.com/uc?export=download&id=<ID>` while leaving invalid/non-Drive URLs flagged cleanly.

### Security Safeguards

- **Strict Drive Host & File ID Validation:** Auto-conversion only rewrites HTTPS URLs on trusted Google Drive domains (`drive.google.com`, `drive.usercontent.google.com`, `docs.google.com`) with strictly validated alphanumeric/hyphen/underscore file IDs (`10–128` characters), rejecting arbitrary domains or malformed inputs.
- **Confirmed Drive Mutations:** Initializing a manifest file in an empty Drive folder requires explicit confirmation in a dedicated modal before any file is created or shared.
- **Version & Documentation Sync:** Bumps Studio and compiled WordPress plugin versions to **v2.1.1** and updates Portal Documentation and plugin `readme.txt`.
