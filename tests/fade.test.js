import assert from "node:assert/strict";
import { test } from "node:test";
import { cancelFade, fadeIn, fadeOut, isFading } from "../js/fade.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("fadeOut lowers volume and cancelFade restores it", async () => {
  const element = { volume: 0.8 };
  fadeOut(element, 0.01);
  assert.equal(isFading(element), true);
  await wait(70);
  assert.equal(element.volume, 0);
  cancelFade(element);
  assert.equal(element.volume, 0.8);
  assert.equal(isFading(element), false);
});

test("cancelFade stops an active fade immediately", () => {
  const element = { volume: 0.5 };
  fadeOut(element, 1);
  cancelFade(element);
  assert.equal(element.volume, 0.5);
  assert.equal(isFading(element), false);
});

test("fadeIn raises volume from silence and cancelFade restores it", async () => {
  const element = { volume: 0.8 };
  fadeIn(element, 0.01);
  assert.equal(element.volume, 0);
  assert.equal(isFading(element), true);
  await wait(70);
  assert.equal(element.volume, 0.8);
  cancelFade(element);
  assert.equal(element.volume, 0.8);
  assert.equal(isFading(element), false);
});

test("cancelFade stops an active fade-in and restores full volume", () => {
  const element = { volume: 0.5 };
  fadeIn(element, 1);
  assert.equal(element.volume, 0);
  cancelFade(element);
  assert.equal(element.volume, 0.5);
  assert.equal(isFading(element), false);
});
