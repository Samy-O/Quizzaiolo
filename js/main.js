import { setIconPath } from "../vendor/webawesome/webawesome.loader.js";
import { pack, unpack } from "./bundle.js";
import { emptyState, importCategories, newId } from "./model.js";
import * as player from "./player.js";
import { playShortcut, renderPlay } from "./play.js";
import { renderPrepare } from "./prepare.js";
import { getFile, loadState, putFile, saveState } from "./store.js";
import { h } from "./ui.js";

setIconPath("vendor/fontawesome/svgs");

const $ = (id) => document.getElementById(id);
const otherTabs = new BroadcastChannel("quizzaiolo");
let mode = "prepare";

const app = {
  state: emptyState(),

  render() {
    const focused = document.activeElement?.dataset.key;
    if (mode !== "play") player.unload();
    $("view").replaceChildren(mode === "play" ? renderPlay(app) : renderPrepare(app));
    for (const button of document.querySelectorAll("[data-mode]")) {
      const active = button.dataset.mode === mode;
      button.setAttribute("appearance", active ? "accent" : "plain");
      button.setAttribute("aria-pressed", String(active));
    }
    $("export").toggleAttribute("disabled", !app.state.categories.length);
    // Drawing replaces the buttons, so give the focus back to the one that was pressed.
    const again = focused && document.querySelector(`[data-key="${CSS.escape(focused)}"]`);
    if (again) Promise.resolve(again.updateComplete).then(() => again.focus());
  },

  /** Redraws and saves. Call it after any change to the state. */
  async commit() {
    app.render();
    if (await app.attempt("Could not save", () => saveState(app.state))) otherTabs.postMessage("saved");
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

async function exportQuiz() {
  await app.attempt("Could not export", async () => {
    const files = [];
    for (const item of app.state.categories.flatMap((category) => category.items)) {
      const blob = item.fileId && (await getFile(item.fileId));
      if (blob) files.push({ id: item.fileId, blob });
    }
    const url = URL.createObjectURL(pack(app.state.categories, files));
    const day = new Date().toLocaleDateString("sv"); // yyyy-mm-dd, local time
    h("a", { href: url, download: `quiz-${day}.quizzaiolo` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  });
}

async function importQuiz(file) {
  const done = await app.attempt("Could not import", async () => {
    const { categories, files } = await unpack(file);
    const fileIds = new Map(files.map(({ id }) => [id, newId()]));
    const added = importCategories(categories, fileIds);
    for (const { id, blob } of files) await putFile(fileIds.get(id), blob);
    app.state.categories.push(...added);
  });
  if (done) await app.commit();
}

function setTheme(dark) {
  document.documentElement.classList.toggle("wa-dark", dark);
  document.documentElement.classList.toggle("wa-light", !dark);
  const icon = $("theme").querySelector("wa-icon");
  icon.setAttribute("name", dark ? "sun" : "moon");
  icon.setAttribute("label", dark ? "Switch to light mode" : "Switch to dark mode");
}

for (const button of document.querySelectorAll("[data-mode]")) {
  button.addEventListener("click", () => {
    mode = button.dataset.mode;
    app.render();
  });
}
$("export").addEventListener("click", exportQuiz);
$("import").addEventListener("click", () => $("import-file").click());
$("import-file").addEventListener("change", (event) => {
  const [file] = event.target.files;
  event.target.value = ""; // so the same file can be picked again
  if (file) importQuiz(file);
});
$("theme").addEventListener("click", () => {
  const dark = !document.documentElement.classList.contains("wa-dark");
  localStorage.setItem("quizzaiolo-theme", dark ? "dark" : "light");
  setTheme(dark);
});
document.addEventListener("keydown", (event) => {
  if (mode === "play") playShortcut(app, event);
});
otherTabs.addEventListener("message", async () => {
  app.state = (await loadState()) ?? emptyState();
  app.render();
});

const theme = localStorage.getItem("quizzaiolo-theme");
setTheme(theme ? theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches);
await app.attempt("Could not open the saved quiz", async () => {
  app.state = (await loadState()) ?? emptyState();
});
app.render();
