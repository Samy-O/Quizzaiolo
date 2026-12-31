// The Prepare view: create categories and fill them with questions or tracks.

import { DEFAULT_FADE_OUT_DURATION, formatTime, guessTrack, move, newCategory, newId, parseTime } from "./model.js";
import { cancelFade, fadeOut, isFading } from "./fade.js";
import { deleteFile, getFile, putFile } from "./store.js";
import { confirmDialog, formDialog, h, icon, iconButton } from "./ui.js";

export const TYPE_ICON = { trivia: "circle-question", music: "music" };
const TYPE_LABEL = { trivia: "Trivia", music: "Music" };

const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const itemCount = (category) => count(category.items.length, category.type === "music" ? "track" : "question");

let selectedId = null;

export function renderPrepare(app) {
  const { categories } = app.state;
  const selected = categories.find((category) => category.id === selectedId) ?? categories[0];

  return h(
    "div",
    { class: "columns" },
    h(
      "section",
      { class: "wa-stack wa-gap-s" },
      h("h2", { class: "wa-heading-s" }, "Categories"),
      categories.map((category) =>
        h(
          "button",
          {
            type: "button",
            class: "pick",
            "data-key": `category-${category.id}`,
            "aria-pressed": String(category === selected),
            onclick: () => {
              selectedId = category.id;
              app.render();
            },
          },
          icon(TYPE_ICON[category.type], { label: TYPE_LABEL[category.type] }),
          h("span", { class: "grow" }, category.name),
          h("span", { class: "wa-caption-s" }, String(category.items.length)),
        ),
      ),
      h(
        "wa-button",
        { appearance: "outlined", onclick: () => addCategory(app) },
        icon("plus", { slot: "start" }),
        "New category",
      ),
    ),
    selected
      ? renderCategory(app, selected)
      : h("p", { class: "empty" }, "Create a trivia or music category to get started."),
  );
}

function renderCategory(app, category) {
  const { categories } = app.state;
  const index = categories.indexOf(category);
  const shift = (delta) => {
    move(categories, index, delta);
    app.commit();
  };
  return h(
    "section",
    { class: "wa-stack wa-gap-m" },
    h(
      "div",
      { class: "wa-split" },
      h(
        "div",
        {},
        h("h2", { class: "wa-heading-m" }, category.name),
        h("span", { class: "wa-caption-m" }, `${TYPE_LABEL[category.type]} · ${itemCount(category)}`),
        category.type === "music" && category.description && h("p", { class: "wa-caption-m" }, category.description),
      ),
      h(
        "div",
        { class: "wa-cluster wa-gap-2xs" },
        iconButton("arrow-up", "Play this category earlier", () => shift(-1), {
          "data-key": "category-up",
          disabled: index === 0,
        }),
        iconButton("arrow-down", "Play this category later", () => shift(1), {
          "data-key": "category-down",
          disabled: index === categories.length - 1,
        }),
        iconButton("pen", "Rename category", () => renameCategory(app, category)),
        iconButton("trash", "Delete category", () => removeCategory(app, category), { variant: "danger" }),
      ),
    ),
    category.items.length > 0 &&
      h(
        "ol",
        { class: "items" },
        category.items.map((item, position) => renderItem(app, category, item, position)),
      ),
    category.type === "music" ? addTracksButton(app, category) : addQuestionButton(app, category),
  );
}

function renderItem(app, category, item, position) {
  const music = category.type === "music";
  const name = music ? item.title : item.question;
  const details = music
    ? [
        item.artist,
        item.answer && `Answer: ${item.answer}`,
        `${formatTime(item.start)} to ${item.end === null ? "the end" : formatTime(item.end)}`,
      ]
        .filter(Boolean)
        .join(" · ")
    : item.answer;
  const shift = (delta) => {
    move(category.items, position, delta);
    app.commit();
  };
  return h(
    "li",
    {},
    h("span", { class: "number" }, String(position + 1)),
    h(
      "div",
      { class: "grow" },
      h(
        "div",
        {},
        name,
        music &&
          !item.fileId &&
          h("span", { title: "Audio track missing" }, icon("circle-exclamation", { label: "Audio track missing" })),
      ),
      h("div", { class: "wa-caption-m" }, details),
    ),
    h(
      "div",
      { class: "row-actions wa-cluster wa-gap-2xs" },
      iconButton("arrow-up", `Move up: ${name}`, () => shift(-1), {
        "data-key": `up-${item.id}`,
        disabled: position === 0,
      }),
      iconButton("arrow-down", `Move down: ${name}`, () => shift(1), {
        "data-key": `down-${item.id}`,
        disabled: position === category.items.length - 1,
      }),
      iconButton("pen", `Edit: ${name}`, () => (music ? editTrack(app, item) : editQuestion(app, category, item))),
      iconButton("trash", `Delete: ${name}`, () =>
        confirmDialog(music ? "Delete track" : "Delete question", `Delete “${name}”?`, "Delete", async () => {
          category.items.splice(category.items.indexOf(item), 1);
          await app.commit();
          if (item.fileId) await deleteFile(item.fileId);
        }),
      { variant: "danger" }),
    ),
  );
}

// Categories

function addCategory(app) {
  const name = h("wa-input", { label: "Name", required: true, autofocus: true, autocomplete: "off" });
  const description = h("wa-textarea", { label: "Description (music categories)", rows: 2, resize: "auto" });
  description.hidden = true;
  const type = h(
    "wa-radio-group",
    {
      label: "Type",
      value: "trivia",
      orientation: "horizontal",
      onchange: () => {
        description.hidden = type.value !== "music";
      },
    },
    Object.entries(TYPE_LABEL).map(([value, label]) => h("wa-radio", { value, appearance: "button" }, label)),
  );
  formDialog({
    label: "New category",
    body: [name, type, description],
    actions: h("wa-button", { type: "submit", variant: "brand" }, "Create"),
    onsubmit: () => {
      if (!name.value.trim()) return false;
      const category = newCategory(name.value.trim(), type.value);
      if (category.type === "music") category.description = description.value.trim();
      app.state.categories.push(category);
      selectedId = category.id;
      navigator.storage?.persist?.(); // ask the browser not to clear the quiz when disk space is low
      return app.commit();
    },
  });
}

function renameCategory(app, category) {
  const name = h("wa-input", { label: "Name", value: category.name, required: true, autofocus: true, autocomplete: "off" });
  const description =
    category.type === "music"
      ? h("wa-textarea", { label: "Description", value: category.description ?? "", rows: 2, resize: "auto" })
      : null;
  formDialog({
    label: "Rename category",
    body: [name, description],
    actions: h("wa-button", { type: "submit", variant: "brand" }, "Save"),
    onsubmit: () => {
      if (!name.value.trim()) return false;
      category.name = name.value.trim();
      if (description) category.description = description.value.trim();
      return app.commit();
    },
  });
}

function removeCategory(app, category) {
  confirmDialog(
    "Delete category",
    `Delete “${category.name}” and its ${itemCount(category)}? This can't be undone.`,
    "Delete",
    async () => {
      app.state.categories.splice(app.state.categories.indexOf(category), 1);
      await app.commit();
      for (const item of category.items) if (item.fileId) await deleteFile(item.fileId);
    },
  );
}

// Trivia questions

const addQuestionButton = (app, category) =>
  h(
    "wa-button",
    { class: "add", variant: "brand", onclick: () => editQuestion(app, category, null) },
    icon("plus", { slot: "start" }),
    "Add question",
  );

function editQuestion(app, category, item) {
  const question = h("wa-textarea", {
    label: "Question",
    value: item?.question ?? "",
    rows: 3,
    resize: "auto",
    required: true,
    autofocus: true,
  });
  const answer = h("wa-input", { label: "Answer", value: item?.answer ?? "", required: true, autocomplete: "off" });

  const save = async () => {
    const values = { question: question.value.trim(), answer: answer.value.trim() };
    if (!values.question || !values.answer) return false;
    if (item) Object.assign(item, values);
    else category.items.push({ id: newId(), ...values });
    await app.commit();
  };

  formDialog({
    label: item ? "Edit question" : "New question",
    body: [question, answer],
    actions: [
      !item && h("wa-button", { type: "submit", appearance: "outlined", name: "then", value: "another" }, "Save and add another"),
      h("wa-button", { type: "submit", variant: "brand" }, "Save"),
    ],
    onsubmit: async (event) => {
      const another = event.submitter?.value === "another";
      if ((await save()) === false) return false;
      if (!another) return true;
      question.value = "";
      answer.value = "";
      question.focus();
      return false;
    },
  });
}

// Music tracks

function addTracksButton(app, category) {
  const input = h("input", {
    type: "file",
    accept: "audio/*",
    multiple: true,
    hidden: true,
    onchange: async () => {
      const files = [...input.files];
      await app.attempt("Could not add the tracks", async () => {
        for (const file of files) {
          const fileId = newId();
          await putFile(fileId, file);
          category.items.push({
            id: newId(),
            ...guessTrack(file.name),
            fileId,
            fileName: file.name,
            start: 0,
            end: null,
          });
        }
      });
      await app.commit();
    },
  });
  return h(
    "div",
    { class: "add" },
    input,
    h(
      "wa-button",
      { variant: "brand", onclick: () => input.click() },
      icon("plus", { slot: "start" }),
      "Add audio files",
    ),
  );
}

async function editTrack(app, item) {
  const title = h("wa-input", { label: "Title", value: item.title, required: true, autofocus: true, autocomplete: "off" });
  const artist = h("wa-input", { label: "Artist", value: item.artist, autocomplete: "off" });
  const answer = h("wa-textarea", { label: "Answer (optional)", value: item.answer ?? "", rows: 2, resize: "auto" });
  const start = h("wa-input", { label: "Clip start", value: formatTime(item.start), autocomplete: "off" });
  const end = h("wa-input", {
    label: "Clip end",
    value: item.end === null ? "" : formatTime(item.end),
    placeholder: "End of track",
    autocomplete: "off",
  });
  const problem = h("p", { class: "problem", role: "alert" });
  const audio = h("audio", { controls: true });
  const fileName = h("span", { class: "wa-caption-m grow" }, item.fileName);
  let replacement = null;

  const show = (blob) => {
    cancelFade(audio);
    if (audio.src) URL.revokeObjectURL(audio.src);
    if (blob) audio.src = URL.createObjectURL(blob);
    problem.textContent = blob ? "" : "The audio file is missing.";
  };
  audio.addEventListener("error", () => {
    problem.textContent = "This browser can't play this audio file.";
  });
  const picker = h("input", {
    type: "file",
    accept: "audio/*",
    hidden: true,
    onchange: () => {
      if (!picker.files[0]) return;
      replacement = picker.files[0];
      fileName.textContent = replacement.name;
      show(replacement);
    },
  });

  /** The clip typed in the fields, or null after saying what is wrong with it. */
  const readClip = () => {
    const from = parseTime(start.value);
    const to = end.value.trim() ? parseTime(end.value) : null;
    problem.textContent = "";
    if (from === null || (to === null && end.value.trim())) problem.textContent = "Write times as minutes:seconds, such as 1:15.";
    else if (to !== null && to <= from) problem.textContent = "The clip must end after it starts.";
    else return { start: from, end: to };
    return null;
  };

  let previewEnd = null;
  let previewing = false;
  const previewFadeSeconds = () => {
    const settings = app.state.parameters.fadeOut;
    if (settings?.enabled === false) return 0;
    return (settings?.duration ?? DEFAULT_FADE_OUT_DURATION) / 1000;
  };
  audio.addEventListener("timeupdate", () => {
    if (!previewing || audio.paused) return;
    const end = previewEnd ?? audio.duration;
    if (!Number.isFinite(end)) return;
    const remaining = end - audio.currentTime;
    const fade = previewFadeSeconds();
    if (remaining <= 0) {
      previewing = false;
      previewEnd = null;
      cancelFade(audio);
      audio.pause();
    } else if (fade > 0 && remaining <= fade) {
      if (!isFading(audio)) fadeOut(audio, remaining);
    } else if (isFading(audio)) {
      cancelFade(audio);
    }
  });
  audio.addEventListener("ended", () => {
    previewing = false;
    previewEnd = null;
    cancelFade(audio);
  });
  audio.addEventListener("pause", () => {
    previewing = false;
    previewEnd = null;
    cancelFade(audio);
  });
  const preview = () => {
    const clip = readClip();
    if (!clip) return;
    cancelFade(audio);
    audio.currentTime = clip.start;
    previewEnd = clip.end;
    previewing = true;
    audio.play().catch(() => {});
  };

  const small = (label, onclick) => h("wa-button", { size: "s", appearance: "outlined", onclick }, label);

  formDialog({
    label: "Edit track",
    body: [
      title,
      artist,
      answer,
      h("div", { class: "wa-cluster wa-gap-xs" }, fileName, picker, small("Replace file", () => picker.click())),
      audio,
      h("div", { class: "pair" }, start, end),
      h(
        "div",
        { class: "wa-cluster wa-gap-xs" },
        small("Start at current position", () => (start.value = formatTime(audio.currentTime))),
        small("End at current position", () => (end.value = formatTime(audio.currentTime))),
        small("Preview clip", preview),
      ),
      problem,
    ],
    actions: h("wa-button", { type: "submit", variant: "brand" }, "Save"),
    onsubmit: async () => {
      const clip = readClip();
      if (!clip || !title.value.trim()) return false;
      const oldFileId = item.fileId;
      if (replacement) {
        const fileId = newId();
        const stored = await app.attempt("Could not save the audio file", () => putFile(fileId, replacement));
        if (!stored) return false;
        Object.assign(item, { fileId, fileName: replacement.name });
      }
      Object.assign(item, clip, { title: title.value.trim(), artist: artist.value.trim(), answer: answer.value.trim() });
      await app.commit();
      if (replacement && oldFileId) await deleteFile(oldFileId);
    },
    onclose: () => {
      audio.pause();
      if (audio.src) URL.revokeObjectURL(audio.src);
    },
  });
  if (item.fileId) show(await getFile(item.fileId));
  else show(null);
}
