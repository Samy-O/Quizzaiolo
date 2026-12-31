import assert from "node:assert/strict";
import { test } from "node:test";
import { pack, unpack } from "../js/bundle.js";
import { emptyGame, importWaitingMusic, normalizeState } from "../js/model.js";

test("older saved states gain waiting-music defaults without losing quiz data", () => {
  const categories = [{ id: "c", name: "Trivia", type: "trivia", items: [] }];
  const game = emptyGame([{ id: "t", name: "Team" }]);
  const state = normalizeState({ categories, game });
  assert.equal(state.categories, categories);
  assert.equal(state.game, game);
  assert.deepEqual(state.parameters, {
    waitingMusic: { songs: [], volume: 0.5, loop: true },
    fadeOut: { enabled: true, duration: 800 },
    fadeIn: { enabled: false, duration: 800 },
  });

  const partial = normalizeState({ parameters: { waitingMusic: { fileId: "f", fileName: "old.mp3", volume: 0.2 } } });
  assert.deepEqual(partial.parameters.waitingMusic, {
    songs: [{ fileId: "f", fileName: "old.mp3" }],
    volume: 0.2,
    loop: true,
  });
  assert.deepEqual(partial.parameters.fadeOut, { enabled: true, duration: 800 });

  const custom = normalizeState({ parameters: { fadeOut: { enabled: false, duration: 1250 } } });
  assert.deepEqual(custom.parameters.fadeOut, { enabled: false, duration: 1250 });
  assert.deepEqual(custom.parameters.fadeIn, { enabled: false, duration: 800 });

  const withFadeIn = normalizeState({ parameters: { fadeIn: { enabled: true, duration: 4000 } } });
  assert.deepEqual(withFadeIn.parameters.fadeIn, { enabled: true, duration: 4000 });
  assert.deepEqual(normalizeState({ parameters: { fadeIn: { duration: -5 } } }).parameters.fadeIn, {
    enabled: false,
    duration: 0,
  });
});

test("waiting-music import maps every file id and sanitizes settings", () => {
  const imported = importWaitingMusic(
    {
      songs: [
        { fileId: "old", fileName: "waiting.ogg" },
        { fileId: "second", fileName: "second.mp3" },
      ],
      volume: 4,
      loop: false,
    },
    new Map([
      ["old", "new"],
      ["second", "next"],
    ]),
  );
  assert.deepEqual(imported, {
    songs: [
      { fileId: "new", fileName: "waiting.ogg" },
      { fileId: "next", fileName: "second.mp3" },
    ],
    volume: 1,
    loop: false,
  });
  assert.deepEqual(importWaitingMusic(null), { songs: [], volume: 0.5, loop: true });
  assert.deepEqual(importWaitingMusic({ fileId: "old", fileName: "legacy.mp3" }, new Map([["old", "new"]])).songs, [
    { fileId: "new", fileName: "legacy.mp3" },
  ]);
});

test("full backups round-trip waiting playlists and remain compatible with older exports", async () => {
  const parameters = {
    waitingMusic: {
      songs: [
        { fileId: "w", fileName: "waiting.mp3" },
        { fileId: "x", fileName: "next.mp3" },
      ],
      volume: 0.35,
      loop: false,
    },
    fadeOut: { enabled: false, duration: 1250 },
    fadeIn: { enabled: true, duration: 500 },
  };
  const packed = pack(
    [],
    [
      { id: "w", blob: new Blob(["music"], { type: "audio/mpeg" }) },
      { id: "x", blob: new Blob(["next"], { type: "audio/mpeg" }) },
    ],
    parameters,
  );
  const result = await unpack(packed);
  assert.deepEqual(result.parameters, parameters);
  assert.equal(await result.files[0].blob.text(), "music");
  assert.equal(await result.files[1].blob.text(), "next");
  assert.deepEqual(importWaitingMusic(result.parameters.waitingMusic, new Map([["w", "new"], ["x", "next"]])).songs, [
    { fileId: "new", fileName: "waiting.mp3" },
    { fileId: "next", fileName: "next.mp3" },
  ]);

  const older = await unpack(pack([], []));
  assert.equal(older.parameters, undefined);
});
