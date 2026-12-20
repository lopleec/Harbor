<div align="center">
  <img src="../src-tauri/icons/128x128@2x.png" width="86" alt="Harbor">

# Harbor

**A Markdown-first desktop workspace for GitHub**

Write, preview and organize files with a commit history you can revisit.

[Download](https://github.com/lopleec/Harbor/releases/latest) · [简体中文](../README.md) · [Plugin API](plugin-api.md) · [Issues](https://github.com/lopleec/Harbor/issues)

</div>

## Choose how you write

| View | Experience |
| --- | --- |
| Merged | Reveal Markdown in the active block while surrounding blocks stay rendered |
| Visual | Edit headings, lists and tables directly and save as Markdown |
| Split | Write source alongside a live preview |
| Source | Work in plain text and preview on demand |

Type `/` on a new line, select a command with the arrow keys and press Enter. Pasted images default to inline Base64. Preview supports footnotes, task lists, definition lists, KaTeX, Mermaid and copyable code blocks. Enable external media to use `[@video](https://example.org/demo.mp4)` and `[@audio](https://example.org/demo.mp3)`.

Visual editing serializes Markdown again and may normalize whitespace or list markers. For exact formatting or specialized extensions, use Split or Source.

## Install

| Platform | Package | Credential storage |
| --- | --- | --- |
| macOS · Apple Silicon | Unzip and move Harbor to Applications. Ad hoc signed, without Apple notarization | Keychain |
| Windows · x64 | Run the unsigned Setup.exe installer | Credential Manager |
| Linux · x64 | Install the DEB on Debian-based systems or make the AppImage executable | Secret Service with an unlocked keyring |

[Releases](https://github.com/lopleec/Harbor/releases/latest) include SHA256SUMS.txt. Use Settings → Updates to check, download and verify a package. Finish installation on your system. Keep app data and use the same OS account to retain remembered sessions. Temporary sessions, revoked access and expired personal tokens require sign-in again.

## Open a workspace

1. Choose a language and theme. Start locally or add a GitHub account.
2. Click **Copy and open GitHub**, verify Harbor Desktop and enter the device code. Grant access to selected repositories. Organizations may require approval. Personal access tokens also work with Contents read access for browsing and write access for commits.
3. Click the sidebar account, find a repository or enter `owner/repo`, then choose a branch and file. The repository needs an initial commit. Click the filename above the editor to rename it.
4. Press Cmd+S or Ctrl+S to sync the active file. Text edits start as local drafts. Uploads, creation, moves, renames and deletions commit immediately.

## Files and history

- Edit UTF-8 text, Markdown and code with language detection, Markdown hints and JSON diagnostics. Spelling support depends on the system WebView.
- Preview PDF, images, CSV and TSV. macOS uses Quick Look for Office documents. Windows and Linux extract text from DOCX, PPTX and XLSX. Upload any format up to 50 MB per file. Ordinary text editing is limited to 5 MB.
- Configure read-only access, polling and auto-commit per branch. Save a copy on conflict. Restore a text revision from history. Auto-commit also applies to restored content.
- Clear the in-memory Git blob cache independently of drafts. Preloading small documents is optional.

## Privacy and extensions

GitHub App sessions refresh automatically. Signing out removes saved account credentials on this device and keeps drafts. [Revoke access on GitHub](https://github.com/settings/apps/authorizations).

**AI is off by default.** Configure the full endpoint, model, request format and API key. Open the right panel or type `/AI`. Prompts and approved data go to the configured service. The default asks before every action. Ask to write permits automatic reads. Full access permits direct commits and folder deletion. Use trusted providers and a separate branch.

**Community plugins** register insertion commands through JSON. Import and enable a manifest in Settings → Plugins. [API and example](plugin-api.md)

[Build from source](build.md) · [License](../LICENSE)
