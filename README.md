# DesignBox

> Design Without Limits

DesignBox is a browser-based photo and graphic design editor. [Open DesignBox](https://abhinav28birajdar.github.io/DesignBOX/)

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

For production deployments, the GitHub Actions workflow builds `dist/` and publishes it to GitHub Pages on pushes to `master`. Set `DESIGNBOX_BASE_PATH` to the deployment subpath, including the leading and trailing slashes, when building for another subpath. Root deployments can use the default.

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

The editor uses [React](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), [Vite](https://vite.dev/), [Fabric.js](https://fabricjs.com/), and [Zustand](https://zustand.docs.pmnd.rs/). [localForage](https://localforage.github.io/localForage/) stores local files using browser storage. [jsPDF](https://github.com/parallax/jsPDF), [gifenc](https://github.com/mattdesl/gifenc), [UPNG.js](https://github.com/photopea/UPNG.js), and [fflate](https://github.com/101arrowz/fflate) generate downloads.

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
