import assert from "node:assert/strict";
import { test } from "node:test";
import { packContent, unpackContent } from "../js/content.js";
import { importCategories } from "../js/model.js";

test("content JSON round-trips categories without internal ids or audio", async () => {
  const categories = [
    { id: "c1", name: "History", type: "trivia", items: [{ id: "i1", question: "Q", answer: "A" }] },
    {
      id: "c2",
      name: "Music",
      type: "music",
      description: "Songs for the host",
      items: [{ id: "i2", title: "T", artist: "A", answer: "The answer", fileId: "f1", fileName: "t.mp3", start: 5, end: 12.5 }],
    },
  ];

  const packed = packContent(categories);
  assert.equal(packed.type, "application/json");
  const source = await packed.text();
  assert.match(source, /\n  "format": "quizzaiolo-content"/);
  assert.deepEqual(JSON.parse(source), {
    format: "quizzaiolo-content",
    version: 1,
    categories: [
      { name: "History", type: "trivia", items: [{ question: "Q", answer: "A" }] },
      {
        name: "Music",
        type: "music",
        description: "Songs for the host",
        items: [{ title: "T", artist: "A", answer: "The answer", fileName: "t.mp3", start: 5, end: 12.5 }],
      },
    ],
  });

  const imported = importCategories(await unpackContent(packed));
  assert.notEqual(imported[0].id, "c1");
  assert.notEqual(imported[0].items[0].id, "i1");
  assert.equal(imported[0].items[0].question, "Q");
  assert.equal(imported[1].description, "Songs for the host");
  const { id, ...track } = imported[1].items[0];
  assert.equal(typeof id, "string");
  assert.deepEqual(track, { title: "T", artist: "A", answer: "The answer", fileId: null, fileName: "t.mp3", start: 5, end: 12.5 });
});

test("content JSON refuses invalid files and invalid content", async () => {
  const valid = { format: "quizzaiolo-content", version: 1, categories: [] };
  const rejects = async (value, pattern) => {
    const source = typeof value === "string" ? value : JSON.stringify(value);
    await assert.rejects(unpackContent(new Blob([source])), pattern);
  };

  await rejects("{", /valid JSON/);
  await rejects({}, /not a Quizzaiolo JSON content file/);
  await rejects({ ...valid, version: 2 }, /version/);
  await rejects({ ...valid, categories: {} }, /no categories/);
  await rejects({ ...valid, categories: [null] }, /category 1/);
  await rejects(
    {
      ...valid,
      categories: [
        {
          name: "Bad clip",
          type: "music",
          items: [{ title: "T", artist: "", fileName: "t.mp3", start: 10, end: 5 }],
        },
      ],
    },
    /end/,
  );
});
