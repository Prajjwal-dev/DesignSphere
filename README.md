# DesignSphere

DesignSphere is a lightweight interactive system diagramming tool built with HTML, CSS, and vanilla JavaScript. It provides a simple canvas for creating shapes, connecting them, saving/loading diagrams, and exporting images.

## Features (implemented in this scaffold)
- SVG-based canvas with draggable shapes (rect, ellipse, diamond, text)
- Toolbar to choose tools and shapes
- Double-click on canvas to add shapes
- Basic properties panel for selected shape (text and fill color)
- Save/load to localStorage
- Export diagram as PNG
- Zoom/pan basic (buttons for zoom in/out are present; mouse wheel zoom can be extended)
- Grid background toggle
- Dark/light theme toggle
- Undo/Redo (basic serialized state stack)
- Templates (Flowchart, ER, DFD) to preload shapes
- Keyboard shortcuts: Ctrl+S (save), Ctrl+Z (undo), Delete (remove selected)

Additional features implemented in the improved scaffold:
- Drag-and-drop shapes from the toolbar palette onto the canvas.
- Mouse-wheel zoom and middle-button pan (space/middle-button depending on browser).
- Multi-select via marquee (click-and-drag) and delete selected.
- Resizable/rotatable handles (basic resize UI placeholder — can be extended).
- Connectors that attach to nearest edge midpoint and update when shapes move.
- Export/Import JSON (.design.json) to save/load diagrams as files.
- Autosave to localStorage every 20 seconds.
- Mini-map preview of the canvas.
- Improved dark mode contrast using CSS variables so shapes and text remain visible.

## How to run
Open `index.html` in a modern browser (Chrome/Edge/Firefox). No server required.

### Optional: Run local file server for save/load to folder
If you want the app to save diagrams as files on disk and load them by browsing a folder, run the included Node.js server.

1. Open a terminal in `e:\DesignSphere\server`
2. Install dependencies and start the server:

```powershell
cd e:\DesignSphere\server
npm install
npm start
```

The server listens on http://localhost:3000 and stores diagrams in the `diagrams/` folder at the repository root. Use the app's "Save" or "Browse Files" buttons to save to or load from that folder.

## Project structure
- `index.html` - Main page
- `styles.css` - Basic styling and theming
- `app.js` - Core application logic

## Next steps / TODO
This scaffold implements core functionality. Recommended improvements:
- Implement connectors that snap to shape edges and support labels.
- Add proper zoom/pan with transform of a container group and wheel support.
- Add alignment guides and smart snapping.
- Implement export to SVG and multi-page diagrams.
- Add mini-map and auto-layout algorithms.
- Add tests and CI.

## License
MIT
