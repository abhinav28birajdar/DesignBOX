# DesignBox

![DesignBox icon](public/designbox-logo.svg)

> Design Without Limits

DesignBox is a browser-based photo and graphic design editor. [Open the editor](https://abhinav28birajdar.github.io/DesignBOX/) · [Download a release](https://github.com/abhinav28birajdar/DesignBOX/releases)

## Quick start

1. Choose **New Project** for a blank canvas or **Open Project** to import an image, a PSD, or a DesignBox project.
2. Select a layer in Layers. Use the left toolbar to draw, select, transform, or add text and shapes. Use Assets for presets and saved templates.
3. Choose **File → Save As** for a portable `.designbox` file. Choose **Export** for PNG, JPEG, WebP, SVG, PDF, or layered PSD.

## Photoshop files

DesignBox opens standard `.psd` files as editable raster layers. Import preserves supported layer groups, names, visibility, opacity, and blend modes. A composite-only document opens as a single image. PSD export keeps top-level layers at their document positions and rasterizes their contents. Use `.designbox` to preserve editable text, paths, notes, and animation tracks.

PSD compatibility is partial. Advanced Photoshop masks, effects, smart objects, adjustment layers, and editable Photoshop text may render differently or lose their original editing properties. PSB is outside the supported file formats.

## Editing and exporting

- [x] Open browser-supported images or a layered `.designbox` project from Home or the File menu. Drop an image onto the editor to add it as a layer.
- [x] Create independent document tabs. Use **File → Save** for browser-local storage and **File → Save As** for a portable project. Recent Projects includes saved files and the latest recoverable autosave.
- [x] Edit with the layer stack, selection tools, brush, eraser, shape and text tools, adjustments, guides, and the navigator. The layer panel also exposes groups, blending, and layer styling.
- [x] Draw straight and Bézier segments with the Pen tool. Click to place a corner, drag to pull a curve, and press Enter to finish an open path.
- [x] Copy and paste layers between tabs, paste in place, and paste browser-supported images, SVG markup, or image URLs that allow cross-origin access.
- [x] Import reusable SVG shapes, drag library shapes onto the canvas, extract a palette from an image, and save reusable local project templates.
- [x] Export the full document as PNG, JPEG, WebP, PDF, or SVG. PNG can omit the document background. Use the scale control for raster and PDF exports.
- [x] Add and manage artboard regions in the Artboards panel. Export a selected region as PNG or all visible regions as a ZIP.
- [x] Animate layer transforms and opacity in **View → Animation Timeline**. Scrub the playhead, add keyframes, and export GIF, APNG, WebM, or a ZIP of PNG frames. WebM depends on browser MediaRecorder support.
- [x] Cache the production application locally after a successful online visit. Editing and local files can then be used offline. External typefaces require connectivity when they are unavailable locally.
- [ ] Remaining brief items include Unsplash search, the full requested asset catalog, model-backed selection and upscaling, complete responsive overrides, advanced vector and layer-effect parity, and advanced timeline editing.

## Local development

Use Node.js 22 and npm.

```sh
npm ci
npm run dev
npm run build
npm run preview
```

## Cloudflare Pages

Connect this GitHub repository to a Cloudflare **Pages** project using the following settings. Git integration builds production on pushes to the production branch. [Cloudflare Pages Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/)

| Setting | Value |
| --- | --- |
| Project name | `desingbox` |
| Production branch | `master` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node version | `22` |

The Cloudflare build uses Vite's default root path. For a subpath deployment, set `DESIGNBOX_BASE_PATH` with leading and trailing slashes. The GitHub Pages workflow uses that setting for the existing GitHub Pages address.

## Releases

Each release records the supported features and known limits. The static ZIP contains the built app and can be published to a static web server. The release also includes the DesignBox icon. [GitHub Releases](https://github.com/abhinav28birajdar/DesignBOX/releases)

## Architecture

| Directory | Responsibility |
| --- | --- |
| `src/canvas` | Fabric.js canvas, canvas events, guides, and rulers |
| `src/components` | Menus, dialogs, editor panels, and timeline |
| `src/hooks` | File commands, keyboard shortcuts, history, recovery, and adjustment worker integration |
| `src/store` | Zustand document and editor state |
| `src/tools` | Selection, drawing, transformation, raster, text, and navigation tools |
| `src/utils` | Project serialization, asset definitions, image processing, and export |
| `src/workers` | Pixel adjustment work outside the UI thread |
| `public` | Application icons and web app manifest |
| `.github/workflows` | Production deployment |

The editor uses [React](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), [Vite](https://vite.dev/), [Fabric.js](https://fabricjs.com/), and [Zustand](https://zustand.docs.pmnd.rs/). [localForage](https://localforage.github.io/localForage/) stores local files using browser storage. [ag-psd](https://github.com/Agamnentzar/ag-psd) reads and writes PSDs. [jsPDF](https://github.com/parallax/jsPDF), [gifenc](https://github.com/mattdesl/gifenc), [UPNG.js](https://github.com/photopea/UPNG.js), and [fflate](https://github.com/101arrowz/fflate) generate other downloads.

## Keyboard shortcuts

| Action | Shortcut |
| --- | --- |
| Move, rectangular selection, lasso, magic wand | `V`, `M`, `L`, `W` |
| Crop, brush, eraser | `C`, `B`, `E` |
| Fill, eyedropper, shape, text | `G`, `I`, `U`, `T` |
| Clone stamp, pen | `S`, `P` |
| Undo, redo | `Ctrl+Z`, `Ctrl+Shift+Z` |
| Save project to this browser | `Ctrl+S` |
| Delete selected object | `Delete` or `Backspace` |

The keyboard shortcuts dialog lists the bindings available in the running editor.

## Project file format

A version 1.1 project is a JSON object with an app identifier and canvas data.

| Field | Contents |
| --- | --- |
| `app`, `version` | `DesignBox` and the file format version |
| `name`, `created`, `modified` | Project name and ISO 8601 timestamps |
| `width`, `height`, `dpi`, `background` | Document settings |
| `fabricJSON` | Fabric canvas serialization, including object data and embedded local image sources |
| `guides`, `artboards`, `notes` | Optional document metadata |
| `animation` | Optional duration in milliseconds and keyed layer tracks |

The reader accepts earlier project files that omit dimensions or place them in a nested `canvas` field.

## Browser and performance notes

Use a current desktop browser. Export capacity depends on canvas dimensions, frame count, and browser memory. Large animated exports may require a lower frame rate or smaller canvas. The production service worker caches the application shell, and adjustment processing uses a Web Worker.

## License

[MIT](LICENSE)
