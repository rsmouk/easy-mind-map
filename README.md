# Easy Mind Map

A browser-based mind map editor by [mohamed asfar](https://hesdev.com/). It supports tree, outline and interactive 3D views, tasks, optional AI, and tiled PDF export.

[English](https://rsmouk.github.io/easy-mind-map/) · [العربية](https://rsmouk.github.io/easy-mind-map/ar/) · [Français](https://rsmouk.github.io/easy-mind-map/fr/)

## Publish to GitHub Pages

1. Extract this archive into the root of the [easy-mind-map repository](https://github.com/rsmouk/easy-mind-map). Keep index.html at the root alongside app.js and sw.js.
2. Commit the files to main. In Settings → Pages, select Deploy from a branch, main, /(root). Save.
3. Open the HTTPS site after deployment. Check each language and use your browser's install command if available. No build or backend is required.
4. When changing the public URL, update the canonical, alternate, social and JSON-LD URLs in each HTML page, sitemap.xml and robots.txt. A project-level robots.txt is provided as a reference. Crawlers consult the host-level /robots.txt. Submit the project sitemap directly to Search Console.

## Local testing

From the parent of the easy-mind-map directory run `python3 -m http.server 8080`, then visit http://localhost:8080/easy-mind-map/. Service workers need localhost or HTTPS.

## Files and updates

- index.html, ar/index.html and fr/index.html contain localized markup and SEO metadata.
- locales/ provides the runtime strings for the shared app.js. Update both HTML and locale strings when changing interface text.
- styles.css and vendor/ contain local styles, Tailwind browser runtime and jsPDF.
- manifest.webmanifest, icons/, pwa.js and sw.js implement the installable offline shell. Increment cacheName in sw.js after asset changes, update the asset list for new files and close old app tabs to activate an update.

## Privacy and backups

Maps stay in browser storage. Download JSON backups before moving between origins, clearing browser storage or switching devices. Use Import to migrate a previous HTML map. The language switch reloads the page, so temporary AI keys must be entered again. Never commit API keys. Remembered keys are stored unencrypted and can be read by scripts sharing the same origin. For a shared or public service, use a separate origin and a secured server-side proxy for credentials.

AI requires internet, provider API access and browser CORS support. Selected branch context is sent only when you request AI features. A custom provider must support OpenAI-compatible chat completions. The service worker caches the application assets only.

## Version 9

Drag a point to a node or another point, then choose Link or Move. Link preserves the tree. Select several nodes and drag from one of them to link the selection to one destination. Existing links are skipped. Move reparents the selected branches. When dragging from a single occupied point, select the branches checkbox to move only its outgoing branches. Escape or Cancel leaves the map unchanged.

AI settings now include default generation instructions per provider, stored locally. Review or edit them in the expansion dialog before selecting Generate (Ctrl/Cmd + Enter). Enter inserts a line break. Opening the dialog sends no generation request.
