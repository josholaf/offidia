# Offidia for Windows (.exe)

Offidia as a native Windows app: the same editor as the single `offidia.html` file, wrapped with
[Tauri 2](https://tauri.app) (WebView2) instead of opened in a browser. No account, no server.

## Build

Prerequisites: [Node.js](https://nodejs.org) 20+, [Rust](https://rustup.rs) (stable), and the
Tauri prerequisites for Windows (WebView2 is built into Windows 11; its runtime is bundled by the
installer on older systems).

```powershell
git clone https://github.com/josholaf/offidia.git
cd offidia\desktop
npm install

# installer + portable exe → src-tauri\target\release\
npm run build

# development (serves the built frontend on http://localhost:8080, then opens the window)
npm run dev

# or just preview the frontend in a browser (bridge falls back to localStorage storage)
npm run build-frontend
npm run serve
```

Outputs:

| File | What |
| --- | --- |
| `src-tauri\target\release\bundle\nsis\Offidia_<version>_x64-setup.exe` | NSIS installer (Start menu + uninstall entry) |
| `src-tauri\target\release\offidia.exe` | the portable app binary itself, no install needed |

## Icon

The window/taskbar/installer icon is the README logo as-is — `docs/media/logo.svg`, rendered at
1024×1024 and never redrawn. Regenerate it (after changing that SVG) with:

```powershell
npm run icons          # logo.svg → src-tauri\icons\icon.png (1024×1024)
npm run icons -- --all # + tauri icon: .ico and the PNG sizes in src-tauri\icons\
```

## How it works

`build-desktop.mjs` assembles `../src` the same way `mobile/build.mjs` does and rewrites the
`boot()` entry to hand the editor's internals to `bridge.js`. The bridge implements the same
embedded contract as the Android viewer (`window.offidiaMobile`, which the editor's save hooks
already call), backed by Tauri commands instead of Capacitor:

- **Auto-save.** Every edit writes a snapshot to `%APPDATA%\com.josholaf.offidia\notes.json`
  (`{doc, page, path}`) via the `save_notes` command (temp file + rename, so a crash mid-write
  keeps the previous copy). Reopening the app restores the document, the last page and edit mode.
- **Link an HTML file.** *More → 파일 / …* (or *문서 설정* in the status bar) **파일을 새 문서로 열기…**
  opens an existing `offidia.html`/`offidia.json`; for an HTML file the app then writes every edit
  back to that file too, exactly like connecting the file in a browser. Use
  **HTML 파일로 내보내기…** to save the current document to a new `.html` file (and link to it).
- First run shows the starter document; press **편집** and start writing — it becomes your
  auto-saved document.

`shell.html` in `dist/` is the pristine assembled `offidia.html`; exports are that shell with your
document block swapped in, so exported files open in any browser as a normal Offidia file.

## Limitations (desktop v1)

- Cloud (Dropbox/Google Drive) and WebDAV *connect* flows are not wired up on desktop yet; the
  connection menu offers file open/export instead. Document export/import inside the editor
  (Markdown, Notion, …) works as on the web.
- In-app self-update (downloading a new `offidia.html`) is turned off in the embedded boot path;
  rebuild with `npm run build` after pulling changes.
- One auto-saved document at a time (plus the file you linked). Copy/export the file to keep
  separate notebooks, like the web version.

## Layout

```
desktop/
├── bridge.js          embedded-contract bridge (storage, import/export, menus)
├── build-desktop.mjs  ../src → dist/ (index.html entry surgery + shell.html)
├── make-icons.mjs     docs/media/logo.svg → icons/icon.png (1024×1024, unmodified artwork)
├── serve.mjs          static preview server for dist/ (dev + browser fallback)
└── src-tauri/         Rust shell: notes.json + file dialog commands, tauri.conf.json (NSIS)
```
