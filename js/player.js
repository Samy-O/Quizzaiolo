// Plays one clip of a track. There is one player for the whole app, so redrawing the page never cuts the music.

import { getFile } from "./store.js";

const audio = new Audio();
let item = null;
let pastEnd = false; // "Keep playing": ignore the end of the clip
let error = "";
let onChange = () => {};

const clipEnd = () => Math.min(item?.end ?? Infinity, audio.duration || Infinity);

function changed() {
  onChange(status());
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
  try {
    await audio.play();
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
  play();
}

audio.addEventListener("timeupdate", () => {
  if (item && !pastEnd && !audio.paused && audio.currentTime >= clipEnd()) audio.pause();
  changed();
});
audio.addEventListener("play", changed);
audio.addEventListener("pause", changed);
audio.addEventListener("error", () => {
  if (!audio.getAttribute("src")) return;
  error = "This browser can't play this audio file.";
  changed();
});
