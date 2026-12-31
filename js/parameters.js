// The Parameters view: application-wide settings, starting with waiting music.

import { newId, waitingMusicSongs } from "./model.js";
import { deleteFile, putFile } from "./store.js";
import { confirmDialog, h, icon, iconButton } from "./ui.js";

export function renderParameters(app) {
  const waiting = app.state.parameters.waitingMusic;
  const fade = app.state.parameters.fadeOut;
  const picker = h("input", {
    type: "file",
    accept: "audio/*",
    multiple: true,
    hidden: true,
    onchange: async () => {
      const files = [...picker.files];
      picker.value = ""; // so the same files can be picked again
      const added = [];
      for (const file of files) {
        const fileId = newId();
        const stored = await app.attempt("Could not save waiting music", () => putFile(fileId, file));
        if (stored) added.push({ fileId, fileName: file.name });
      }
      if (!added.length) return;
      waiting.songs.push(...added);
      await app.commit();
    },
  });

  const volumeValue = h("span", { class: "wa-caption-s volume-value" }, `${Math.round(waiting.volume * 100)}%`);
  const volume = h("wa-slider", {
    label: "Waiting music volume",
    min: 0,
    max: 100,
    step: 1,
    value: Math.round(waiting.volume * 100),
    "data-key": "waiting-volume",
    oninput: () => {
      waiting.volume = Number(volume.value) / 100;
      volumeValue.textContent = `${volume.value}%`;
    },
    onchange: () => app.commit(),
  });
  const loop = h(
    "wa-checkbox",
    {
      checked: waiting.loop,
      "data-key": "waiting-loop",
      onchange: () => {
        waiting.loop = loop.checked;
        return app.commit();
      },
    },
    "Loop waiting music playlist",
  );

  /** A checkbox and a compact millisecond input for one fade direction. */
  const fadeControl = (settings, key, label) => {
    const duration = h("wa-input", {
      type: "number",
      size: "s",
      class: "fade-duration",
      min: 0,
      max: 5000,
      step: 100,
      value: settings.duration,
      disabled: !settings.enabled,
      "data-key": `${key}-duration`,
      "aria-label": `${label} duration in milliseconds`,
      onchange: () => {
        const value = Number(duration.value);
        if (Number.isFinite(value) && value >= 0 && value <= 5000) settings.duration = value;
        return app.commit();
      },
    });
    const enabled = h(
      "wa-checkbox",
      {
        checked: settings.enabled,
        "data-key": `${key}-enabled`,
        onchange: () => {
          settings.enabled = enabled.checked;
          duration.disabled = !settings.enabled;
          return app.commit();
        },
      },
      label,
    );
    return h("div", { class: "wa-cluster wa-gap-xs" }, enabled, duration, h("span", { class: "wa-caption-s" }, "ms"));
  };

  const songRows = waiting.songs.map((song) =>
    h(
      "div",
      { class: "wa-cluster wa-gap-xs" },
      h("span", { class: "grow" }, song.fileName || "Missing audio file"),
      iconButton("trash", `Remove ${song.fileName}`, () => removeWaitingSong(app, waiting, song), { variant: "danger" }),
    ),
  );

  const dark = document.documentElement.classList.contains("wa-dark");
  const hasContent = app.state.categories.length > 0;
  const hasBackup = hasContent || waitingMusicSongs(waiting).length > 0;

  /** A selectable card naming a palette and showing its main colors and card background. */
  const paletteCard = (value, name, colors) =>
    h(
      "button",
      {
        type: "button",
        class: "palette-card",
        "aria-pressed": String(app.palette === value),
        onclick: () => {
          app.actions.setPalette(value);
          app.render();
        },
      },
      h("span", { class: "wa-heading-s" }, name),
      h(
        "span",
        { class: "palette-dots" },
        [...colors, "var(--wa-color-surface-raised)"].map((color) =>
          h("span", { class: "palette-dot", style: `background: ${color}` }),
        ),
      ),
    );

  return h(
    "section",
    { class: "card parameters wa-stack wa-gap-l" },
    h("h2", { class: "wa-heading-l" }, "Parameters"),
    h(
      "div",
      { class: "wa-stack wa-gap-m" },
      h("h3", { class: "wa-heading-m" }, icon("file-import"), " Backup and content"),
      h(
        "div",
        { class: "wa-stack wa-gap-xs" },
        h("h4", { class: "wa-heading-s" }, "Full backup (.quizzaiolo)"),
        h("p", { class: "wa-caption-s" }, "Categories, audio, teams, scores and parameters."),
        h(
          "div",
          { class: "wa-cluster wa-gap-xs" },
          h(
            "wa-button",
            { appearance: "outlined", onclick: () => app.actions.pickBackup() },
            icon("file-import", { slot: "start" }),
            "Import",
          ),
          h(
            "wa-button",
            { appearance: "outlined", disabled: !hasBackup, onclick: () => app.actions.exportQuiz() },
            icon("file-export", { slot: "start" }),
            "Export",
          ),
        ),
      ),
      h(
        "div",
        { class: "wa-stack wa-gap-xs" },
        h("h4", { class: "wa-heading-s" }, "JSON content"),
        h("p", { class: "wa-caption-s" }, "Categories and questions only, without audio, teams or scores."),
        h(
          "div",
          { class: "wa-cluster wa-gap-xs" },
          h(
            "wa-button",
            { appearance: "outlined", onclick: () => app.actions.pickJson() },
            icon("file-import", { slot: "start" }),
            "Import",
          ),
          h(
            "wa-button",
            { appearance: "outlined", disabled: !hasContent, onclick: () => app.actions.exportContent() },
            icon("file-export", { slot: "start" }),
            "Export",
          ),
        ),
      ),
    ),
    h("wa-divider"),
    h(
      "div",
      { class: "wa-stack wa-gap-m" },
      h("h3", { class: "wa-heading-m" }, icon(dark ? "sun" : "moon"), " Appearance"),
      h(
        "div",
        { class: "palette-options" },
        paletteCard("default", "Default", ["#00883c", "#ffffff", "#1b1d26"]),
        paletteCard("catppuccin", "Catppuccin Mocha", ["#cba6f7", "#1e1e2e", "#cdd6f4"]),
      ),
      h("p", { class: "wa-caption-s" }, "Catppuccin pairs Mocha colors in dark mode with Latte in light mode."),
      h(
        "div",
        { class: "wa-cluster wa-gap-xs" },
        h(
          "wa-button",
          {
            appearance: "outlined",
            onclick: () => {
              app.actions.toggleTheme();
              app.render();
            },
          },
          icon(dark ? "sun" : "moon", { slot: "start" }),
          dark ? "Switch to light mode" : "Switch to dark mode",
        ),
      ),
    ),
    h("wa-divider"),
    h(
      "div",
      { class: "wa-stack wa-gap-m" },
      h("h3", { class: "wa-heading-m" }, icon("hourglass"), " Waiting music"),
      h(
        "p",
        { class: "wa-caption-s" },
        "Background music for breaks between questions. Choose one or more songs; they play in order, and looping repeats the playlist. Use the hourglass button in Play to start or pause it. Changes are saved automatically.",
      ),
      picker,
      h("div", { class: "wa-stack wa-gap-xs" }, songRows.length ? songRows : h("span", { class: "grow" }, "No audio files selected.")),
      h(
        "div",
        { class: "wa-cluster wa-gap-xs" },
        h(
          "wa-button",
          { appearance: "outlined", onclick: () => picker.click() },
          icon("music", { slot: "start" }),
          waiting.songs.length ? "Add songs" : "Choose audio",
        ),
      ),
      h("div", { class: "volume-control" }, volume, volumeValue),
      loop,
    ),
    h("wa-divider"),
    h(
      "div",
      { class: "wa-stack wa-gap-m" },
      h("h3", { class: "wa-heading-m" }, icon("music"), " Music playback"),
      h(
        "div",
        { class: "wa-cluster wa-gap-l" },
        fadeControl(fade, "fade-out", "Fade out"),
        fadeControl(app.state.parameters.fadeIn, "fade-in", "Fade in"),
      ),
    ),
  );
}

function removeWaitingSong(app, waiting, song) {
  confirmDialog("Remove waiting music", `Remove “${song.fileName}” from the waiting-music playlist?`, "Remove", async () => {
    const index = waiting.songs.indexOf(song);
    if (index < 0) return;
    waiting.songs.splice(index, 1);
    const saved = await app.commit();
    if (saved && song.fileId && !waiting.songs.some((other) => other.fileId === song.fileId)) {
      await app.attempt("Could not remove waiting music", () => deleteFile(song.fileId));
    }
  });
}
