import { setIconPath } from "../vendor/webawesome/webawesome.loader.js";
import { pack, unpack } from "./bundle.js";
import { packContent, unpackContent } from "./content.js";
import { emptyState, importCategories, importWaitingMusic, newId, normalizeFadeIn, normalizeFadeOut, normalizeState, waitingMusicSongs } from "./model.js";
import { renderParameters } from "./parameters.js";
import * as player from "./player.js";
import { playShortcut, renderPlay } from "./play.js";
import { renderPrepare } from "./prepare.js";
import { getFile, loadState, putFile, saveState } from "./store.js";
import { h } from "./ui.js";

setIconPath("vendor/fontawesome/svgs");

const $ = (id) => document.getElementById(id);
const otherTabs = new BroadcastChannel("quizzaiolo");
let mode = "prepare";
const views = { prepare: renderPrepare, play: renderPlay, parameters: renderParameters };

const app = {
  state: emptyState(),
  palette: "default",

  render() {
    const focused = document.activeElement?.dataset.key;
    if (mode !== "play") {
      player.unload();
      player.unloadWaiting();
    }
    $("view").replaceChildren(views[mode](app));
    for (const button of document.querySelectorAll("[data-mode]")) {
      const active = button.dataset.mode === mode;
      button.setAttribute("appearance", active ? "accent" : "plain");
      button.setAttribute("aria-pressed", String(active));
    }
    // Drawing replaces the buttons, so give the focus back to the one that was pressed.
    const again = focused && document.querySelector(`[data-key="${CSS.escape(focused)}"]`);
    if (again) Promise.resolve(again.updateComplete).then(() => again.focus());
  },

  /** Redraws and saves. Call it after any change to the state. */
  async commit() {
    app.render();
    const saved = await app.attempt("Could not save", () => saveState(app.state));
    if (saved) otherTabs.postMessage("saved");
    return saved;
  },

  /** Runs an action and shows a message if it fails. Returns whether it worked. */
  async attempt(what, action) {
    try {
      await action();
      $("notice").hidden = true;
      return true;
    } catch (error) {
      console.error(error);
      const reason = error.name === "QuotaExceededError" ? "The browser's storage is full." : error.message;
      $("notice-text").textContent = `${what}. ${reason}`;
      $("notice").hidden = false;
      return false;
    }
  },
};

const today = () => new Date().toLocaleDateString("sv"); // yyyy-mm-dd, local time

function download(blob, fileName) {
  const url = URL.createObjectURL(blob);
  h("a", { href: url, download: fileName }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function exportQuiz() {
  await app.attempt("Could not export", async () => {
    const files = [];
    for (const item of app.state.categories.flatMap((category) => category.items)) {
      const blob = item.fileId && (await getFile(item.fileId));
      if (blob) files.push({ id: item.fileId, blob });
    }
    const waiting = app.state.parameters.waitingMusic;
    for (const song of waitingMusicSongs(waiting)) {
      if (!song.fileId || files.some(({ id }) => id === song.fileId)) continue;
      const blob = await getFile(song.fileId);
      if (blob) files.push({ id: song.fileId, blob });
    }
    download(pack(app.state.categories, files, app.state.parameters), `quiz-${today()}.quizzaiolo`);
  });
}

function exportContent() {
  app.attempt("Could not export JSON", () => {
    download(packContent(app.state.categories), `quiz-content-${today()}.json`);
  });
}

async function importQuiz(file) {
  const done = await app.attempt("Could not import", async () => {
    const { categories, parameters, files } = await unpack(file);
    const waiting = parameters?.waitingMusic;
    const addWaiting = !waitingMusicSongs(app.state.parameters.waitingMusic).length && waitingMusicSongs(waiting).length > 0;
    const items = (Array.isArray(categories) ? categories : []).flatMap((category) =>
      Array.isArray(category.items) ? category.items : [],
    );
    const neededFileIds = new Set(items.map((item) => item.fileId).filter(Boolean));
    if (addWaiting) {
      for (const song of waitingMusicSongs(waiting)) if (song.fileId) neededFileIds.add(song.fileId);
    }

    const importedFiles = files.filter(({ id }) => neededFileIds.has(id));
    const fileIds = new Map(importedFiles.map(({ id }) => [id, newId()]));
    const added = importCategories(categories, fileIds);
    for (const { id, blob } of importedFiles) await putFile(fileIds.get(id), blob);
    app.state.categories.push(...added);
    if (addWaiting) app.state.parameters.waitingMusic = importWaitingMusic(waiting, fileIds);
    if (parameters?.fadeOut) app.state.parameters.fadeOut = normalizeFadeOut(parameters.fadeOut);
    if (parameters?.fadeIn) app.state.parameters.fadeIn = normalizeFadeIn(parameters.fadeIn);
  });
  if (done) await app.commit();
}

async function importContent(file) {
  const done = await app.attempt("Could not import JSON", async () => {
    const categories = await unpackContent(file);
    app.state.categories.push(...importCategories(categories));
  });
  if (done) await app.commit();
}

function setTheme(dark) {
  document.documentElement.classList.toggle("wa-dark", dark);
  document.documentElement.classList.toggle("wa-light", !dark);
}

function setPalette(palette) {
  // Hue scales stay in place so tokens the palette does not override keep working.
  document.documentElement.classList.toggle("wa-palette-catppuccin", palette === "catppuccin");
}

for (const button of document.querySelectorAll("[data-mode]")) {
  button.addEventListener("click", () => {
    mode = button.dataset.mode;
    app.render();
  });
}
// Actions used by the Parameters view.
app.actions = {
  exportQuiz,
  exportContent,
  pickBackup: () => $("import-file").click(),
  pickJson: () => $("import-json-file").click(),
  toggleTheme: () => {
    const dark = !document.documentElement.classList.contains("wa-dark");
    localStorage.setItem("quizzaiolo-theme", dark ? "dark" : "light");
    setTheme(dark);
  },
  setPalette: (palette) => {
    app.palette = palette;
    localStorage.setItem("quizzaiolo-palette", palette);
    setPalette(palette);
  },
};

$("import-file").addEventListener("change", (event) => {
  const [file] = event.target.files;
  event.target.value = ""; // so the same file can be picked again
  if (file) importQuiz(file);
});
$("import-json-file").addEventListener("change", (event) => {
  const [file] = event.target.files;
  event.target.value = ""; // so the same file can be picked again
  if (file) importContent(file);
});
document.addEventListener("keydown", (event) => {
  if (mode === "play") playShortcut(app, event);
});
otherTabs.addEventListener("message", async () => {
  app.state = normalizeState(await loadState());
  app.render();
});

const theme = localStorage.getItem("quizzaiolo-theme");
setTheme(theme ? theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches);
app.palette = localStorage.getItem("quizzaiolo-palette") === "catppuccin" ? "catppuccin" : "default";
setPalette(app.palette);
await app.attempt("Could not open the saved quiz", async () => {
  app.state = normalizeState(await loadState());
});
app.render();
