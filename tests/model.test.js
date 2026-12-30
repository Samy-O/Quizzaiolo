import assert from "node:assert/strict";
import { test } from "node:test";
import { pack, unpack } from "../js/bundle.js";
import { addPoints, emptyGame, formatTime, guessTrack, importCategories, move, parseTime, standings } from "../js/model.js";

test("parseTime reads seconds and minutes:seconds", () => {
  assert.equal(parseTime("75"), 75);
  assert.equal(parseTime(" 1:15.5 "), 75.5);
  assert.equal(parseTime("0:05"), 5);
  for (const bad of ["", "1:75", "abc", "-3", "1:2:3"]) assert.equal(parseTime(bad), null, bad);
});

test("formatTime writes what parseTime reads", () => {
  assert.equal(formatTime(0), "0:00");
  assert.equal(formatTime(75.5), "1:15.5");
  assert.equal(formatTime(59.97), "1:00");
  assert.equal(parseTime(formatTime(3723.4)), 3723.4);
});

test("guessTrack splits artist and title", () => {
  assert.deepEqual(guessTrack("03 - Queen - Bohemian Rhapsody.mp3"), { artist: "Queen", title: "Bohemian Rhapsody" });
  assert.deepEqual(guessTrack("Nena - 99 Luftballons.ogg"), { artist: "Nena", title: "99 Luftballons" });
  assert.deepEqual(guessTrack("99 Luftballons.mp3"), { artist: "", title: "99 Luftballons" });
});

test("move swaps neighbours and stops at the ends", () => {
  const list = ["a", "b", "c"];
  move(list, 0, 1);
  assert.deepEqual(list, ["b", "a", "c"]);
  move(list, 0, -1);
  move(list, 2, 1);
  assert.deepEqual(list, ["b", "a", "c"]);
});

test("standings add up points and share ranks", () => {
  const game = emptyGame([{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }]);
  addPoints(game, "q1", "a", 1);
  addPoints(game, "q1", "b", 1);
  addPoints(game, "q2", "a", 1);
  addPoints(game, "q2", "a", -1);
  assert.deepEqual(standings(game).map(({ total, rank }) => [total, rank]), [[1, 1], [1, 1], [0, 3]]);
});

test("an export can be imported, with its audio and new ids", async () => {
  const categories = [
    { id: "c1", name: "Été", type: "music", description: "Summer covers", items: [{ id: "i1", title: "T", artist: "A", fileId: "f2", fileName: "t.mp3", start: 5, end: null }] },
    { id: "c2", name: "History", type: "trivia", items: [{ id: "i2", question: "Q", answer: "A" }] },
  ];
  const packed = pack(categories, [
    { id: "f1", blob: new Blob(["one"], { type: "audio/mpeg" }) },
    { id: "f2", blob: new Blob(["second"], { type: "audio/ogg" }) },
  ]);
  const result = await unpack(packed);
  assert.equal(await result.files[1].blob.text(), "second");
  assert.equal(result.files[1].blob.type, "audio/ogg");

  const [music, trivia] = importCategories(result.categories, new Map([["f2", "new"]]));
  assert.notEqual(music.id, "c1");
  assert.equal(music.name, "Été");
  assert.equal(music.description, "Summer covers");
  assert.deepEqual({ ...music.items[0], id: 0 }, { id: 0, title: "T", artist: "A", fileId: "new", fileName: "t.mp3", start: 5, end: null });
  assert.equal(trivia.items[0].answer, "A");
});

test("unpack refuses other files and cut-off files", async () => {
  await assert.rejects(unpack(new Blob(["hello, not a quiz"])), /not a Quizzaiolo file/);
  const packed = pack([], [{ id: "f", blob: new Blob(["abcdef"]) }]);
  await assert.rejects(unpack(packed.slice(0, packed.size - 2)), /incomplete/);
});
