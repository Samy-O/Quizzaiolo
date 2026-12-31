// The Play view: go through the quiz, play the clips and keep the scores.

import { addPoints, emptyGame, newId, playlist, standings, waitingMusicSongs } from "./model.js";
import * as player from "./player.js";
import { TYPE_ICON } from "./prepare.js";
import { confirmDialog, formDialog, h, icon, iconButton } from "./ui.js";

export function renderPlay(app) {
  player.configureFadeOut(app.state.parameters.fadeOut);
  player.configureFadeIn(app.state.parameters.fadeIn);
  const entries = playlist(app.state);
  if (!entries.length) {
    player.unload();
    return h(
      "div",
      { class: "wa-stack wa-gap-m" },
      waitingBar(app),
      h("p", { class: "empty" }, "Nothing to play yet. Add questions or tracks in Prepare."),
    );
  }
  const entry = currentEntry(app, entries);
  return h(
    "div",
    { class: "wa-stack wa-gap-m" },
    waitingBar(app),
    h(
      "div",
      { class: "columns play" },
      renderOverview(app, entry),
      renderEntry(app, entries, entry),
      renderTeams(app, entry),
    ),
  );
}

function waitingBar(app) {
  return h(
    "div",
    { class: "wa-split waiting-bar" },
    h("span", { class: "wa-caption-m" }, "Between questions"),
    renderWaiting(app),
  );
}

function renderWaiting(app) {
  const settings = app.state.parameters.waitingMusic;
  const hasSongs = waitingMusicSongs(settings).length > 0;
  const problem = h("p", { class: "problem", role: "alert" });
  const button = h(
    "wa-button",
    {
      appearance: "outlined",
      size: "s",
      disabled: !hasSongs,
      "aria-pressed": "false",
      "data-key": "waiting-toggle",
      onclick: () => player.toggleWaiting(),
    },
    icon("hourglass", { slot: "start" }),
    "Waiting music",
  );
  const update = ({ playing, ready, loading, error }) => {
    const label = playing ? "Pause waiting music" : "Play waiting music";
    button.setAttribute("appearance", playing ? "accent" : "outlined");
    button.setAttribute("aria-pressed", String(playing));
    button.setAttribute("aria-label", label);
    button.setAttribute("title", hasSongs ? label : "Choose waiting music in Parameters");
    button.toggleAttribute("disabled", !hasSongs || loading || !ready);
    problem.textContent = error;
  };
  player.onWaitingChange(update);
  player.loadWaiting(settings);
  update(player.waitingStatus());
  return h("div", { class: "waiting-control wa-stack wa-gap-2xs" }, button, problem);
}

const currentEntry = (app, entries) => entries.find(({ item }) => item.id === app.state.game.current) ?? entries[0];

function goTo(app, entry) {
  app.state.game.current = entry.item.id;
  return app.commit();
}

function step(app, delta) {
  const entries = playlist(app.state);
  if (!entries.length) return;
  const entry = currentEntry(app, entries);
  if (delta > 0) app.state.game.asked[entry.item.id] = true;
  const next = entries[entries.indexOf(entry) + delta];
  return next ? goTo(app, next) : app.commit();
}

/** Left and right arrows change question, P plays or pauses. */
export function playShortcut(app, event) {
  if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector("wa-dialog[open]")) return;
  if (event.composedPath()[0].matches?.("input, textarea")) return;
  if (event.key === "ArrowRight") step(app, 1);
  else if (event.key === "ArrowLeft") step(app, -1);
  else if (event.key.toLowerCase() === "p") player.toggle();
}

function renderOverview(app, current) {
  const { categories, game } = app.state;
  return h(
    "section",
    { class: "wa-stack wa-gap-m" },
    categories
      .filter((category) => category.items.length)
      .map((category) =>
        h(
          "div",
          { class: "wa-stack wa-gap-2xs" },
          h("h2", { class: "wa-heading-xs" }, icon(TYPE_ICON[category.type]), " ", category.name),
          category.type === "music" && category.description && h("p", { class: "wa-caption-m" }, category.description),
          h(
            "div",
            { class: "wa-cluster wa-gap-2xs" },
            category.items.map((item, index) =>
              h(
                "button",
                {
                  type: "button",
                  class: game.asked[item.id] ? "jump asked" : "jump",
                  "data-key": `jump-${item.id}`,
                  "aria-label": `${category.name}, number ${index + 1}${game.asked[item.id] ? ", already asked" : ""}`,
                  "aria-current": item === current.item ? "true" : null,
                  onclick: () => goTo(app, { item }),
                },
                String(index + 1),
              ),
            ),
          ),
        ),
      ),
  );
}

function renderEntry(app, entries, entry) {
  const { category, item, index } = entry;
  const position = entries.indexOf(entry);
  const music = category.type === "music";
  if (!music) player.unload();
  return h(
    "section",
    { class: "card wa-stack wa-gap-l" },
    h("span", { class: "wa-caption-m" }, `${category.name} · ${index + 1} of ${category.items.length}`),
    music && category.description && h("p", { class: "wa-caption-m" }, category.description),
    music
      ? [
          h(
            "p",
            { class: "question" },
            item.title,
            !item.fileId &&
              h("span", { title: "Audio track missing" }, icon("circle-exclamation", { label: "Audio track missing" })),
            item.artist && h("span", { class: "artist" }, item.artist),
          ),
          item.answer &&
            h("div", {}, h("span", { class: "wa-caption-m" }, "Answer"), h("p", { class: "answer" }, item.answer)),
          renderPlayer(item),
        ]
      : [
          h("p", { class: "question" }, item.question),
          h("div", {}, h("span", { class: "wa-caption-m" }, "Answer"), h("p", { class: "answer" }, item.answer)),
        ],
    h(
      "div",
      { class: "wa-split" },
      h(
        "wa-button",
        { appearance: "outlined", "data-key": "previous", disabled: position === 0, onclick: () => step(app, -1) },
        icon("chevron-left", { slot: "start" }),
        "Previous",
      ),
      h(
        "wa-button",
        {
          variant: "brand",
          "data-key": "next",
          disabled: position === entries.length - 1 && Boolean(app.state.game.asked[item.id]),
          onclick: () => step(app, 1),
        },
        position === entries.length - 1 ? "Finish" : "Next",
        icon("chevron-right", { slot: "end" }),
      ),
    ),
  );
}

function renderPlayer(item) {
  const playIcon = icon("play", { slot: "start" });
  const playText = h("span", {}, "Play");
  const bar = h("wa-progress-bar", { value: 0, label: "Clip progress" });
  const problem = h("p", { class: "problem", role: "alert" });
  const keep = h(
    "wa-button",
    { appearance: "outlined", "data-key": "keep", title: "Continue past the end of the clip", onclick: player.keepPlaying },
    icon("forward", { slot: "start" }),
    "Keep playing",
  );
  const update = ({ playing, progress, error, pastEnd }) => {
    playIcon.setAttribute("name", playing ? "pause" : "play");
    playText.textContent = playing ? "Pause" : "Play";
    bar.setAttribute("value", String(Math.round(progress * 100)));
    keep.toggleAttribute("disabled", pastEnd && playing);
    problem.textContent = error;
  };
  player.onPlayerChange(update);
  player.load(item);
  update(player.status());
  return h(
    "div",
    { class: "wa-stack wa-gap-s" },
    bar,
    h(
      "div",
      { class: "wa-cluster wa-gap-xs" },
      h("wa-button", { variant: "brand", "data-key": "toggle", onclick: player.toggle }, playIcon, playText),
      h(
        "wa-button",
        { appearance: "outlined", "data-key": "restart", onclick: player.restart },
        icon("rotate-left", { slot: "start" }),
        "Replay clip",
      ),
      keep,
    ),
    problem,
  );
}

// Teams

function renderTeams(app, { item }) {
  const { game } = app.state;
  const give = (team, delta) => {
    addPoints(game, item.id, team.id, delta);
    app.commit();
  };
  return h(
    "section",
    { class: "wa-stack wa-gap-s" },
    h("h2", { class: "wa-heading-s" }, "Teams"),
    standings(game).map((team) => {
      const here = game.points[item.id]?.[team.id] ?? 0;
      return h(
        "div",
        { class: "team" },
        h(
          "button",
          { type: "button", class: "team-name", title: "Rename or remove", onclick: () => editTeam(app, team.id) },
          team.name,
          h("span", { class: "wa-caption-s" }, `No. ${team.rank}`),
        ),
        iconButton("minus", `Take a point from ${team.name}`, () => give(team, -1), { "data-key": `minus-${team.id}` }),
        h("span", { class: "here", title: "Points on this question" }, here > 0 ? `+${here}` : String(here)),
        iconButton("plus", `Give a point to ${team.name}`, () => give(team, 1), { "data-key": `plus-${team.id}` }),
        h("strong", { class: "total", title: "Total" }, String(team.total)),
      );
    }),
    h(
      "wa-button",
      { appearance: "outlined", onclick: () => editTeam(app, null) },
      icon("users", { slot: "start" }),
      "Add team",
    ),
    h(
      "wa-button",
      {
        appearance: "plain",
        onclick: () =>
          confirmDialog("New game", "Set every score to zero and start from the first question? Teams are kept.", "New game", () => {
            app.state.game = emptyGame(game.teams);
            return app.commit();
          }),
      },
      icon("rotate-left", { slot: "start" }),
      "New game",
    ),
  );
}

function editTeam(app, teamId) {
  const { teams } = app.state.game;
  const team = teams.find(({ id }) => id === teamId);
  const name = h("wa-input", { label: "Name", value: team?.name ?? "", required: true, autofocus: true, autocomplete: "off" });
  const close = formDialog({
    label: team ? "Edit team" : "New team",
    body: name,
    actions: [
      team &&
        h(
          "wa-button",
          {
            variant: "danger",
            appearance: "outlined",
            onclick: () => {
              close();
              confirmDialog("Remove team", `Remove “${team.name}” and its points?`, "Remove", () => {
                teams.splice(teams.indexOf(team), 1);
                return app.commit();
              });
            },
          },
          "Remove",
        ),
      h("wa-button", { type: "submit", variant: "brand" }, team ? "Save" : "Add"),
    ],
    onsubmit: () => {
      const value = name.value.trim();
      if (!value) return false;
      if (team) team.name = value;
      else teams.push({ id: newId(), name: value });
      return app.commit();
    },
  });
}
