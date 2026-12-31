import assert from "node:assert/strict";
import { test } from "node:test";

const files = new Map();
const audioInstances = [];

// Minimal browser doubles let the real player and store modules run in Node.
globalThis.indexedDB = {
  open() {
    const request = {};
    queueMicrotask(() => {
      request.result = {
        transaction: () => {
          const transaction = {};
          transaction.objectStore = () => ({
            get(id) {
              const result = { result: files.get(id) };
              queueMicrotask(() => transaction.oncomplete?.());
              return result;
            },
            put(value, id) {
              files.set(id, value);
              const result = { result: id };
              queueMicrotask(() => transaction.oncomplete?.());
              return result;
            },
            delete(id) {
              files.delete(id);
              const result = { result: undefined };
              queueMicrotask(() => transaction.oncomplete?.());
              return result;
            },
          });
          return transaction;
        },
      };
      request.onsuccess?.();
    });
    return request;
  },
};

globalThis.Audio = class {
  constructor() {
    this.paused = true;
    this.currentTime = 0;
    this.duration = 100;
    this.src = "";
    this.volume = 1;
    this.loop = false;
    this.ended = false;
    this.listeners = new Map();
    audioInstances.push(this);
  }

  addEventListener(type, listener) {
    const listeners = this.listeners.get(type) ?? [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }

  emit(type) {
    for (const listener of this.listeners.get(type) ?? []) listener();
  }

  getAttribute(name) {
    return name === "src" && this.src ? this.src : null;
  }

  removeAttribute(name) {
    if (name === "src") this.src = "";
  }

  load() {}

  async play() {
    if (!this.src) throw new Error("No audio source");
    this.paused = false;
    this.ended = false;
    this.emit("play");
  }

  pause() {
    if (this.paused) return;
    this.paused = true;
    this.emit("pause");
  }
};

const player = await import("../js/player.js");
const [quizAudio, waitingAudio] = audioInstances;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("waiting music loads, updates settings and never overlaps quiz audio", async () => {
  files.set("waiting", new Blob(["waiting"], { type: "audio/mpeg" }));
  files.set("quiz", new Blob(["quiz"], { type: "audio/mpeg" }));

  await player.loadWaiting({ fileId: "waiting", volume: 0.25, loop: true });
  assert.equal(waitingAudio.volume, 0.25);
  assert.equal(waitingAudio.loop, false);
  assert.equal(player.waitingStatus().ready, true);
  assert.equal(player.waitingStatus().loading, false);

  await player.load({ id: "q", fileId: "quiz", start: 0, end: 30 });
  assert.equal(Boolean(quizAudio.src), true);

  player.toggleWaiting();
  assert.equal(waitingAudio.paused, false);
  assert.equal(quizAudio.paused, true);
  assert.equal(player.waitingStatus().playing, true);

  player.toggle();
  assert.equal(quizAudio.paused, false);
  assert.equal(waitingAudio.paused, true);

  player.toggleWaiting();
  assert.equal(quizAudio.paused, true);
  assert.equal(waitingAudio.paused, false);

  player.toggleWaiting();
  assert.equal(waitingAudio.paused, true);

  const source = waitingAudio.src;
  await player.loadWaiting({ fileId: "waiting", volume: 0.8, loop: false });
  assert.equal(waitingAudio.src, source, "settings changes must not reload the audio");
  assert.equal(waitingAudio.volume, 0.8);
  assert.equal(waitingAudio.loop, false);

  waitingAudio.ended = true;
  waitingAudio.currentTime = 100;
  player.toggleWaiting();
  assert.equal(waitingAudio.currentTime, 0, "a finished track restarts");
  assert.equal(waitingAudio.paused, false);
  player.toggleWaiting();

  player.unloadWaiting();
  await player.loadWaiting({ fileId: "missing", volume: 0.5, loop: true });
  assert.match(player.waitingStatus().error, /missing/);
  assert.equal(player.waitingStatus().ready, false);

  player.unload();
  player.unloadWaiting();
});

test("waiting playlist advances, stops, restarts and wraps", async () => {
  const songs = [
    { fileId: "waiting-one", fileName: "one.mp3" },
    { fileId: "waiting-two", fileName: "two.mp3" },
  ];
  files.set("waiting-one", new Blob(["one"], { type: "audio/mpeg" }));
  files.set("waiting-two", new Blob(["two"], { type: "audio/mpeg" }));

  await player.loadWaiting({ songs, volume: 0.5, loop: false });
  assert.equal(player.waitingStatus().track, "one.mp3");
  assert.equal(waitingAudio.loop, false);
  player.toggleWaiting();
  assert.equal(waitingAudio.paused, false);

  waitingAudio.ended = true;
  waitingAudio.emit("ended");
  await flush();
  assert.equal(player.waitingStatus().track, "two.mp3");
  assert.equal(waitingAudio.paused, false);

  waitingAudio.ended = true;
  waitingAudio.emit("ended");
  await flush();
  assert.equal(player.waitingStatus().playing, false);
  assert.equal(player.waitingStatus().track, "two.mp3");

  player.toggleWaiting();
  await flush();
  assert.equal(player.waitingStatus().track, "one.mp3");
  assert.equal(waitingAudio.paused, false);

  await player.loadWaiting({ songs, volume: 0.5, loop: true });
  waitingAudio.ended = true;
  waitingAudio.emit("ended");
  await flush();
  assert.equal(player.waitingStatus().track, "two.mp3");
  waitingAudio.ended = true;
  waitingAudio.emit("ended");
  await flush();
  assert.equal(player.waitingStatus().track, "one.mp3");
  assert.equal(waitingAudio.paused, false);

  player.unloadWaiting();
});

test("quiz clips fade out and can disable the fade", async () => {
  files.set("fade-quiz", new Blob(["fade"], { type: "audio/mpeg" }));
  player.configureFadeOut({ enabled: true, duration: 20 });
  await player.load({ id: "fade", fileId: "fade-quiz", start: 0, end: 100 });
  quizAudio.duration = 100;
  quizAudio.currentTime = 99.99;
  player.toggle();
  quizAudio.emit("timeupdate");
  await wait(70);
  assert.equal(quizAudio.volume, 0);

  quizAudio.currentTime = 100;
  quizAudio.emit("timeupdate");
  assert.equal(quizAudio.paused, true);
  assert.equal(quizAudio.volume, 1);

  player.configureFadeOut({ enabled: false, duration: 20 });
  await player.load({ id: "fade-disabled", fileId: "fade-quiz", start: 0, end: 100 });
  quizAudio.duration = 100;
  quizAudio.currentTime = 99.99;
  player.toggle();
  quizAudio.emit("timeupdate");
  await wait(70);
  assert.equal(quizAudio.volume, 1);
  quizAudio.currentTime = 100;
  quizAudio.emit("timeupdate");
  assert.equal(quizAudio.paused, true);

  player.unload();
  player.configureFadeOut({ enabled: true, duration: 800 });
});

test("waiting music fades before advancing or stopping", async () => {
  files.set("fade-waiting", new Blob(["waiting"], { type: "audio/mpeg" }));
  player.configureFadeOut({ enabled: true, duration: 20 });
  await player.loadWaiting({ songs: [{ fileId: "fade-waiting", fileName: "waiting.mp3" }], volume: 0.5, loop: false });
  waitingAudio.duration = 100;
  waitingAudio.currentTime = 99.99;
  player.toggleWaiting();
  waitingAudio.emit("timeupdate");
  await wait(70);
  assert.equal(waitingAudio.volume, 0);

  waitingAudio.ended = true;
  waitingAudio.emit("ended");
  await flush();
  assert.equal(waitingAudio.volume, 0.5);
  assert.equal(player.waitingStatus().playing, false);

  player.unloadWaiting();
  player.configureFadeOut({ enabled: true, duration: 800 });
});

test("quiz clips fade in from the start when enabled, not on mid-clip resume", async () => {
  files.set("fade-in-quiz", new Blob(["fade"], { type: "audio/mpeg" }));
  player.configureFadeIn({ enabled: true, duration: 20 });
  await player.load({ id: "fade-in", fileId: "fade-in-quiz", start: 0, end: 100 });
  quizAudio.currentTime = 0;
  player.toggle();
  await flush();
  assert.equal(quizAudio.volume, 0, "playback starts silent");
  await wait(70);
  assert.equal(quizAudio.volume, 1, "volume ramps back up");

  quizAudio.currentTime = 50;
  player.toggle(); // pause
  player.toggle(); // resume mid-clip
  await flush();
  assert.equal(quizAudio.volume, 1, "no fade-in when resuming mid-clip");

  player.configureFadeIn({ enabled: false, duration: 20 });
  await player.load({ id: "no-fade-in", fileId: "fade-in-quiz", start: 0, end: 100 });
  quizAudio.currentTime = 0;
  player.toggle();
  await flush();
  assert.equal(quizAudio.volume, 1, "disabled fade-in leaves volume untouched");

  player.unload();
  player.configureFadeIn({ enabled: false, duration: 800 });
});
