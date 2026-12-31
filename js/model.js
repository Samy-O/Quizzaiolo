// The quiz data and the rules on it. No DOM and no storage here, so it can be unit tested.
//
// state = {
//   categories: [{ id, name, type: "trivia" | "music", description?, items: [...] }],
//   game: { teams: [{ id, name }], points: { itemId: { teamId: n } }, asked: { itemId: true }, current: itemId | null },
//   parameters: { waitingMusic: { songs: [{ fileId, fileName }], volume, loop },
//                 fadeOut: { enabled, duration }, fadeIn: { enabled, duration } },
//   fadeOut/fadeIn.duration are in milliseconds.
// }
// trivia item = { id, question, answer }
// music item  = { id, title, artist, answer?, fileId, fileName, start, end }   (seconds; end null = to the end of the track)

export const DEFAULT_WAITING_VOLUME = 0.5;
export const DEFAULT_FADE_OUT_DURATION = 800; // milliseconds
export const DEFAULT_FADE_IN_DURATION = 800; // milliseconds

export const newId = () => crypto.randomUUID();
const text = (value) => (typeof value === "string" ? value : "");

export const emptyGame = (teams = []) => ({ teams, points: {}, asked: {}, current: null });

export const emptyWaitingMusic = () => ({ songs: [], volume: DEFAULT_WAITING_VOLUME, loop: true });

export const emptyParameters = () => ({
  waitingMusic: emptyWaitingMusic(),
  fadeOut: { enabled: true, duration: DEFAULT_FADE_OUT_DURATION },
  fadeIn: { enabled: false, duration: DEFAULT_FADE_IN_DURATION },
});

export const emptyState = () => ({ categories: [], game: emptyGame(), parameters: emptyParameters() });

/** Returns the songs in either the current playlist format or the older single-file format. */
export function waitingMusicSongs(waiting) {
  if (Array.isArray(waiting?.songs)) return waiting.songs;
  return waiting?.fileId ? [waiting] : [];
}

const normalizeSong = (song) => ({
  fileId: text(song?.fileId) || null,
  fileName: text(song?.fileName),
});

const volume = (value) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : DEFAULT_WAITING_VOLUME);

const normalizeFade = (value, defaultEnabled, defaultDuration) => ({
  enabled: typeof value?.enabled === "boolean" ? value.enabled : defaultEnabled,
  duration: Number.isFinite(value?.duration) ? Math.max(0, value.duration) : defaultDuration,
});

export const normalizeFadeOut = (value) => normalizeFade(value, true, DEFAULT_FADE_OUT_DURATION);
export const normalizeFadeIn = (value) => normalizeFade(value, false, DEFAULT_FADE_IN_DURATION);

/** Adds newly introduced settings to state saved by an older version. */
export function normalizeState(state) {
  const defaults = emptyState();
  if (!state) return defaults;
  const waiting = state.parameters?.waitingMusic;
  const fadeOut = state.parameters?.fadeOut;
  const fadeIn = state.parameters?.fadeIn;
  const songs = waitingMusicSongs(waiting)
    .map(normalizeSong)
    .filter((song) => song.fileId || song.fileName);
  return {
    ...defaults,
    ...state,
    categories: state.categories ?? defaults.categories,
    game: state.game ?? defaults.game,
    parameters: {
      ...defaults.parameters,
      ...state.parameters,
      waitingMusic: {
        songs,
        volume: volume(waiting?.volume),
        loop: typeof waiting?.loop === "boolean" ? waiting.loop : true,
      },
      fadeOut: normalizeFadeOut(fadeOut),
      fadeIn: normalizeFadeIn(fadeIn),
    },
  };
}

export const newCategory = (name, type) => ({
  id: newId(),
  name,
  type,
  ...(type === "music" ? { description: "" } : {}),
  items: [],
});

/** Moves the entry at `index` by `delta` places, in place. Does nothing at either end. */
export function move(list, index, delta) {
  const target = index + delta;
  if (index < 0 || target < 0 || target >= list.length) return;
  [list[index], list[target]] = [list[target], list[index]];
}

/** Every item in playing order, with its category and its position in it. */
export const playlist = (state) =>
  state.categories.flatMap((category) => category.items.map((item, index) => ({ category, item, index })));

export function addPoints(game, itemId, teamId, delta) {
  const row = (game.points[itemId] ??= {});
  row[teamId] = (row[teamId] ?? 0) + delta;
  game.asked[itemId] = true;
}

/** Teams in their own order, with each one's total and rank (equal totals share a rank). */
export function standings(game) {
  const rows = game.teams.map((team) => ({
    ...team,
    total: Object.values(game.points).reduce((sum, row) => sum + (row[team.id] ?? 0), 0),
  }));
  return rows.map((row) => ({ ...row, rank: 1 + rows.filter((other) => other.total > row.total).length }));
}

/** Reads "75", "1:15" or "1:15.5" as seconds. Returns null when it is not a time. */
export function parseTime(text) {
  const match = /^(?:(\d+):([0-5]?\d(?:\.\d+)?)|(\d+(?:\.\d+)?))$/.exec(text.trim());
  if (!match) return null;
  return match[3] !== undefined ? Number(match[3]) : Number(match[1]) * 60 + Number(match[2]);
}

/** 75.5 → "1:15.5" */
export function formatTime(seconds) {
  const tenths = Math.round(seconds * 10);
  const minutes = Math.floor(tenths / 600);
  const rest = tenths % 600;
  const decimals = rest % 10 ? `.${rest % 10}` : "";
  return `${minutes}:${String(Math.floor(rest / 10)).padStart(2, "0")}${decimals}`;
}

/** Guesses artist and title from names such as "03 - Queen - Bohemian Rhapsody.mp3". */
export function guessTrack(fileName) {
  const name = fileName
    .replace(/\.[^.]+$/, "")
    .replace(/^\d{1,3}\s*[.\-_]\s*/, "")
    .replaceAll("_", " ")
    .trim();
  const [first, ...rest] = name.split(/\s+[-–]\s+/);
  return rest.length ? { artist: first, title: rest.join(" - ") } : { artist: "", title: name };
}

const seconds = (value) => (Number.isFinite(value) && value >= 0 ? value : null);

/** Reads waiting-music settings from a full backup, mapping its audio to new storage ids. */
export function importWaitingMusic(waiting, fileIds = new Map()) {
  const value = waiting && typeof waiting === "object" ? waiting : {};
  const songs = waitingMusicSongs(value)
    .map((song) => {
      const id = text(song?.fileId);
      return { fileId: id ? fileIds.get(id) ?? null : null, fileName: text(song?.fileName) };
    })
    .filter((song) => song.fileId || song.fileName);
  return {
    songs,
    volume: volume(value.volume),
    loop: typeof value.loop === "boolean" ? value.loop : true,
  };
}

/**
 * Categories read from a file, with new ids so that importing never overwrites anything.
 * Optional `fileIds` maps the file ids used in the import to the new ones.
 */
export function importCategories(categories, fileIds = new Map()) {
  if (!Array.isArray(categories)) throw new Error("This file has no categories.");
  return categories.map((category) => {
    const type = category.type === "music" ? "music" : "trivia";
    const items = (Array.isArray(category.items) ? category.items : []).map((item) => {
      if (type === "trivia") return { id: newId(), question: text(item.question), answer: text(item.answer) };
      const answer = text(item.answer);
      return {
        id: newId(),
        title: text(item.title),
        artist: text(item.artist),
        ...(answer ? { answer } : {}),
        fileId: fileIds.get(item.fileId) ?? null,
        fileName: text(item.fileName),
        start: seconds(item.start) ?? 0,
        end: seconds(item.end),
      };
    });
    return {
      id: newId(),
      name: text(category.name) || "Untitled",
      type,
      ...(type === "music" ? { description: text(category.description) } : {}),
      items,
    };
  });
}
