// Plays quiz clips and waiting music. Separate audio elements let either one pause the other without unloading it.

import { DEFAULT_FADE_IN_DURATION, DEFAULT_FADE_OUT_DURATION, DEFAULT_WAITING_VOLUME, normalizeFadeIn, normalizeFadeOut } from "./model.js";
import { cancelFade, fadeIn, fadeOut, isFading } from "./fade.js";
import { getFile } from "./store.js";

const audio = new Audio();
const waitingAudio = new Audio();
let item = null;
let pastEnd = false; // "Keep playing": ignore the end of the clip
let error = "";
let onChange = () => {};
let waitingItem = null;
let waitingIndex = 0;
let waitingError = "";
let waitingRequest = 0;
let waitingListener = () => {};
let waitingPlayRequested = false;
let waitingFinished = false;
let fadeSettings = { enabled: true, duration: DEFAULT_FADE_OUT_DURATION };
let fadeInSettings = { enabled: false, duration: DEFAULT_FADE_IN_DURATION };

const clipEnd = () => Math.min(item?.end ?? Infinity, audio.duration || Infinity);
const playbackEnd = () => (pastEnd ? audio.duration || Infinity : clipEnd());
const fadeSeconds = () => (fadeSettings.enabled ? fadeSettings.duration / 1000 : 0);

/** Applies the global fade setting without interrupting unchanged playback. */
export function configureFadeOut(settings) {
  const next = normalizeFadeOut(settings);
  if (next.enabled === fadeSettings.enabled && next.duration === fadeSettings.duration) return;
  fadeSettings = next;
  cancelFade(audio);
  cancelFade(waitingAudio);
}

/** Applies the global fade-in setting without interrupting unchanged playback. */
export function configureFadeIn(settings) {
  const next = normalizeFadeIn(settings);
  if (next.enabled === fadeInSettings.enabled && next.duration === fadeInSettings.duration) return;
  fadeInSettings = next;
  cancelFade(audio);
  cancelFade(waitingAudio);
}

function changed() {
  onChange(status());
}

function waitingChanged() {
  waitingListener(waitingStatus());
}

export function status() {
  const start = item?.start ?? 0;
  const end = clipEnd();
  const time = audio.currentTime;
  return {
    playing: !audio.paused,
    pastEnd,
    error,
    time,
    progress: Number.isFinite(end) && end > start ? Math.min(1, Math.max(0, (time - start) / (end - start))) : 0,
  };
}

export function onPlayerChange(listener) {
  onChange = listener;
}

export function waitingStatus() {
  const ready = Boolean(waitingAudio.src);
  const songs = waitingItem?.songs ?? [];
  return {
    playing: ready && !waitingAudio.paused && !waitingAudio.ended,
    ready,
    loading: songs.length > 0 && !ready && !waitingError,
    error: waitingError,
    track: songs[waitingIndex]?.fileName ?? "",
    trackIndex: waitingIndex,
    trackCount: songs.length,
  };
}

export function onWaitingChange(listener) {
  waitingListener = listener;
}

/** Gets a music item ready to play. Does nothing if it is already the loaded one. */
export async function load(next) {
  if (item?.id === next.id && item.fileId === next.fileId && item.start === next.start && item.end === next.end) return;
  unload();
  item = { ...next };
  const wanted = item;
  const blob = next.fileId && (await getFile(next.fileId));
  if (item !== wanted) return; // another clip was asked for while this one was read
  if (!blob) {
    error = "The audio file is missing. Edit this track to add it again.";
    return changed();
  }
  audio.src = URL.createObjectURL(blob);
  audio.currentTime = item.start;
  changed();
}

export function unload() {
  cancelFade(audio);
  audio.pause();
  if (audio.src) {
    URL.revokeObjectURL(audio.src);
    audio.removeAttribute("src");
    audio.load();
  }
  item = null;
  pastEnd = false;
  error = "";
}

async function play() {
  cancelFade(audio);
  stopWaiting();
  try {
    await audio.play();
    // Fade in only when the clip starts from its beginning, not when resuming mid-clip.
    if (fadeInSettings.enabled && item && audio.currentTime < item.start + 0.25) {
      fadeIn(audio, fadeInSettings.duration / 1000);
    }
  } catch (problem) {
    if (problem.name !== "AbortError") changed(); // a pause right after play is not a problem
  }
}

export function toggle() {
  if (!audio.src) return;
  if (!audio.paused) return audio.pause();
  if (!pastEnd && audio.currentTime >= clipEnd()) audio.currentTime = item.start;
  play();
}

export function restart() {
  if (!audio.src) return;
  pastEnd = false;
  audio.currentTime = item.start;
  play();
}

/** Carries on past the end of the clip, for when the answer is out. */
export function keepPlaying() {
  if (!audio.src) return;
  pastEnd = true;
  cancelFade(audio);
  play();
}

const waitingSettings = (next) => ({
  songs: (Array.isArray(next?.songs) ? next.songs : next?.fileId ? [next] : []).map((song) => ({
    fileId: song?.fileId ?? null,
    fileName: typeof song?.fileName === "string" ? song.fileName : "",
  })),
  volume: Number.isFinite(next?.volume) ? Math.min(1, Math.max(0, next.volume)) : DEFAULT_WAITING_VOLUME,
  loop: next?.loop !== false,
});

function clearWaitingSource() {
  cancelFade(waitingAudio);
  waitingAudio.pause();
  if (waitingAudio.src) {
    URL.revokeObjectURL(waitingAudio.src);
    waitingAudio.removeAttribute("src");
    waitingAudio.load();
  }
}

/** Loads the current waiting-music song, then optionally continues playing. */
async function loadWaitingTrack(autoplay = false) {
  const settings = waitingItem;
  if (!settings) return;
  const index = waitingIndex;
  const song = settings.songs[index];
  const request = ++waitingRequest;
  waitingError = "";
  waitingFinished = false;
  clearWaitingSource();
  waitingChanged();
  if (!song?.fileId) {
    waitingError = "The waiting music file is missing. Choose it again in Parameters.";
    waitingPlayRequested = false;
    waitingChanged();
    return;
  }

  let blob;
  try {
    blob = await getFile(song.fileId);
  } catch {
    if (request !== waitingRequest) return;
    waitingError = "The waiting music could not be loaded.";
    waitingPlayRequested = false;
    waitingChanged();
    return;
  }
  if (request !== waitingRequest || waitingItem !== settings || waitingIndex !== index) return;
  if (!blob) {
    waitingError = "The waiting music file is missing. Choose it again in Parameters.";
    waitingPlayRequested = false;
    waitingChanged();
    return;
  }

  waitingAudio.src = URL.createObjectURL(blob);
  waitingAudio.volume = settings.volume;
  // The ended handler advances or repeats the playlist, including a single-song loop.
  waitingAudio.loop = false;
  waitingChanged();
  if (autoplay) playWaiting();
}

/** Loads waiting music ahead of the button press and applies volume and loop changes without reloading unchanged songs. */
export async function loadWaiting(next) {
  const settings = waitingSettings(next);
  const sameSongs =
    waitingItem &&
    waitingItem.songs.length === settings.songs.length &&
    waitingItem.songs.every((song, index) => song.fileId === settings.songs[index].fileId);

  if (sameSongs) {
    // Keep the object identity so an in-flight track load is not cancelled by a redraw.
    Object.assign(waitingItem, settings);
    waitingAudio.volume = settings.volume;
    waitingAudio.loop = false;
    return;
  }

  const resume = waitingPlayRequested;
  waitingRequest++;
  clearWaitingSource();
  waitingItem = settings;
  waitingIndex = 0;
  waitingError = "";
  waitingFinished = false;
  waitingPlayRequested = resume;
  waitingChanged();
  if (settings.songs.length) await loadWaitingTrack(resume);
}

export function unloadWaiting() {
  waitingRequest++;
  waitingPlayRequested = false;
  waitingFinished = false;
  waitingIndex = 0;
  waitingItem = null;
  waitingError = "";
  clearWaitingSource();
  waitingChanged();
}

function stopWaiting() {
  waitingPlayRequested = false;
  cancelFade(waitingAudio);
  if (waitingAudio.src && !waitingAudio.paused) waitingAudio.pause();
}

export function toggleWaiting() {
  if (!waitingItem?.songs.length || !waitingAudio.src) return;
  if (!waitingAudio.paused && !waitingAudio.ended) {
    waitingPlayRequested = false;
    waitingAudio.pause();
    return;
  }
  audio.pause(); // waiting music and quiz clips never play together
  if (waitingFinished) {
    waitingFinished = false;
    waitingIndex = 0;
    waitingPlayRequested = true;
    loadWaitingTrack(true);
    return;
  }
  if (waitingAudio.ended) waitingAudio.currentTime = 0;
  waitingError = "";
  waitingPlayRequested = true;
  waitingChanged();
  playWaiting();
}

async function playWaiting() {
  if (!waitingAudio.src) return;
  cancelFade(waitingAudio);
  if (waitingItem) waitingAudio.volume = waitingItem.volume;
  if (!audio.paused) {
    waitingPlayRequested = false;
    return;
  }
  waitingPlayRequested = true;
  try {
    await waitingAudio.play();
    if (fadeInSettings.enabled && waitingAudio.currentTime < 0.25) {
      fadeIn(waitingAudio, fadeInSettings.duration / 1000);
    }
  } catch (problem) {
    if (problem.name !== "AbortError") {
      waitingPlayRequested = false;
      waitingError = "The waiting music could not be played.";
      waitingChanged();
    }
  }
}

function updateClipFade() {
  if (!item || audio.paused) return;
  const end = playbackEnd();
  const remaining = end - audio.currentTime;
  const fade = fadeSeconds();
  if (!Number.isFinite(end)) {
    if (isFading(audio)) cancelFade(audio);
    return;
  }
  if (remaining <= 0) {
    cancelFade(audio);
    audio.pause();
    return;
  }
  if (fade > 0 && remaining <= fade) {
    if (!isFading(audio)) fadeOut(audio, remaining);
  } else if (isFading(audio)) {
    cancelFade(audio);
  }
}

function updateWaitingFade() {
  if (!waitingItem || waitingAudio.paused || waitingAudio.ended) return;
  const duration = waitingAudio.duration;
  const fade = fadeSeconds();
  if (!Number.isFinite(duration) || duration <= 0) {
    if (isFading(waitingAudio)) cancelFade(waitingAudio);
    return;
  }
  const remaining = duration - waitingAudio.currentTime;
  if (remaining <= 0) {
    cancelFade(waitingAudio);
    return;
  }
  if (fade > 0 && remaining <= fade) {
    if (!isFading(waitingAudio)) fadeOut(waitingAudio, remaining);
  } else if (isFading(waitingAudio)) {
    cancelFade(waitingAudio);
  }
}

audio.addEventListener("timeupdate", () => {
  updateClipFade();
  changed();
});
audio.addEventListener("play", () => {
  cancelFade(audio);
  changed();
});
audio.addEventListener("pause", () => {
  cancelFade(audio);
  changed();
});
audio.addEventListener("ended", () => {
  cancelFade(audio);
  changed();
});
audio.addEventListener("error", () => {
  cancelFade(audio);
  if (!audio.getAttribute("src")) return;
  error = "This browser can't play this audio file.";
  changed();
});

waitingAudio.addEventListener("timeupdate", updateWaitingFade);
waitingAudio.addEventListener("play", () => {
  cancelFade(waitingAudio);
  waitingChanged();
});
waitingAudio.addEventListener("pause", () => {
  cancelFade(waitingAudio);
  waitingChanged();
});
waitingAudio.addEventListener("ended", () => {
  cancelFade(waitingAudio);
  if (!waitingItem || waitingFinished) {
    waitingChanged();
    return;
  }
  const songs = waitingItem.songs;
  const hasNext = waitingIndex < songs.length - 1;
  if (!hasNext && !waitingItem.loop) {
    waitingPlayRequested = false;
    waitingFinished = true;
    waitingChanged();
    return;
  }
  if (songs.length === 1) {
    waitingAudio.currentTime = 0;
    if (waitingPlayRequested) playWaiting();
    else waitingChanged();
    return;
  }
  waitingIndex = (waitingIndex + 1) % songs.length;
  loadWaitingTrack(waitingPlayRequested);
});
waitingAudio.addEventListener("error", () => {
  cancelFade(waitingAudio);
  if (!waitingAudio.getAttribute("src")) return;
  waitingPlayRequested = false;
  waitingError = "This browser can't play the waiting music file.";
  waitingChanged();
});
