<div align="center">
  <img src="../src-tauri/icons/128x128@2x.png" width="76" alt="">
  <h1>Harbor</h1>
  <p><strong>A Markdown-first desktop workspace for GitHub</strong></p>
  <p>Write a draft, preview your changes and commit to GitHub in one window.</p>

**[macOS](https://github.com/lopleec/Harbor/releases/latest/download/Harbor-macOS-arm64.zip)**　·　**[Windows](https://github.com/lopleec/Harbor/releases/latest/download/Harbor-Windows-x64-Setup.exe)**　·　**[Linux DEB](https://github.com/lopleec/Harbor/releases/latest/download/Harbor-Linux-amd64.deb)**　·　**[AppImage](https://github.com/lopleec/Harbor/releases/latest/download/Harbor-Linux-x86_64.AppImage)**

[简体中文](../README.md) · English　 /　 [Release notes](https://github.com/lopleec/Harbor/releases/latest)　 /　 [Plugin API](plugin-api.md)　 /　 [Issues](https://github.com/lopleec/Harbor/issues)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/harbor-en-dark.png">
  <img src="images/harbor-en-light.png" width="100%" alt="Harbor editing a coastal sound map with a file tree, Markdown source and live preview of a route diagram and checklist">
</picture>

<details>
<summary><strong>Installation and updates · Apple Silicon for macOS, x64 for Windows and Linux</strong></summary>

| Platform | Package | Credential storage |
| --- | --- | --- |
| macOS · Apple Silicon | Unzip and move Harbor to Applications. Ad hoc signed, without Apple notarization | Keychain |
| Windows · x64 | Run the unsigned Setup.exe installer | Credential Manager |
| Linux · x64 | Install the DEB on Debian-based systems or make the AppImage executable | Secret Service with an unlocked keyring |

[Releases](https://github.com/lopleec/Harbor/releases/latest) include `SHA256SUMS.txt`. Use Settings → Updates to check, download and verify a package. Finish installation on your system. Keep app data and use the same OS account to retain remembered sessions. Temporary sessions, revoked access and expired personal tokens require sign-in again.

</details>

## Four ways to write Markdown

Switch views in **Settings → Editor** at any time. Your work stays in the same `.md` file.

| View | Experience |
| --- | --- |
| Live | Reveal Markdown in the active block while surrounding blocks stay rendered |
| Visual | Edit headings, lists and tables directly and save as Markdown |
| Split | Write source alongside a live preview |
| Source | Work in plain text and preview on demand |

**Try a slash command**　Type <kbd>/</kbd> on a blank line, select a table, formula or diagram with <kbd>↑</kbd> <kbd>↓</kbd>, then press <kbd>Enter</kbd>.

<details>
<summary><strong>Images, math, diagrams and external media</strong></summary>

Pasted images default to inline Base64. Preview supports footnotes, task lists, definition lists, KaTeX, Mermaid and copyable code blocks. Enable external media to use `[@video](https://example.org/demo.mp4)` and `[@audio](https://example.org/demo.mp3)`.

Visual editing serializes Markdown again and may normalize whitespace or list markers. For exact formatting or specialized extensions, use Split or Source.

</details>

## Your first GitHub commit

1. **Sign in**　Choose **Copy and open GitHub**, verify Harbor Desktop and paste the device code. You can also skip sign-in and write locally.
2. **Pick a repository**　Grant access on GitHub, then click your sidebar account and search or enter `owner/repo`. Choose a repository with an initial commit, select a branch and open a file.
3. **Commit**　Text edits start as local drafts. Press <kbd>⌘</kbd> + <kbd>S</kbd> or <kbd>Ctrl</kbd> + <kbd>S</kbd> to enter a commit message and sync.

> [!IMPORTANT]
> Click the filename above the editor to rename it. In a connected repository, renaming, moving, creating, uploading and deleting files commit immediately to the current branch.

<details>
<summary><strong>Accounts, tokens and permissions</strong></summary>

Organizations may require administrator approval. For personal tokens, grant Contents read access for browsing and write access for commits.

GitHub App sessions refresh automatically. Signing out removes saved account credentials on this device and keeps drafts. [Revoke access on GitHub](https://github.com/settings/apps/authorizations).

</details>

## Files and sync

<details>
<summary><strong>Editing, previews and file size limits</strong></summary>

- Edit UTF-8 text, Markdown and code with language detection, Markdown hints and JSON diagnostics. Spelling support depends on the system WebView.
- Preview PDF, images, CSV and TSV. macOS uses Quick Look for Office documents. Windows and Linux extract text from DOCX, PPTX and XLSX. Upload any format up to 50 MB per file. Ordinary text editing is limited to 5 MB.

</details>

<details>
<summary><strong>Branch permissions, history and caching</strong></summary>

- Configure read-only access, polling and auto-commit per branch. Save a copy on conflict. Restore a text revision from history. Auto-commit also applies to restored content.
- Clear the in-memory Git blob cache independently of drafts. Preloading small documents is optional.

</details>

## Extend your workspace

**Community plugins** register insertion commands through JSON. Preview templates and grant access to file names, paths, repositories, branches and selected text in Settings → Plugins. [API and example](plugin-api.md)

**AI is off by default.** Configure the full endpoint, model, request format and API key. Open the right panel or type `/AI`. Prompts and approved data go to the configured service. The default asks before every action. Ask to write permits automatic reads. Full access permits direct commits and folder deletion. Use trusted providers and a separate branch.

---

<div align="center">

[Build from source](build.md) · [License](../LICENSE) · [All downloads](https://github.com/lopleec/Harbor/releases)

</div>
