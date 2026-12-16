import assert from "node:assert/strict";
import test from "node:test";
import { personalMatch, preferenceScore } from "../services/personal-match.js";

test("a rating anchors the match while the prediction can move it in either direction", () => {
  assert.deepEqual(personalMatch(42, undefined), { score: 42, reason: null });
  assert.equal(personalMatch(42, 9).score, 88);
  assert.equal(personalMatch(50, 9).score, 90);
  assert.equal(personalMatch(80, 9).score, 96);
  assert.equal(personalMatch(80, 8).score, 86);
  assert.equal(personalMatch(80, 3).score, 36);
  assert.match(personalMatch(80, 8.5).reason!, /8,5\/10.*6 Prozentpunkte/);
});

test("scores stay bounded and monotonic for all predictions and half stars", () => {
  for (let prediction = 0; prediction <= 100; prediction++) {
    let previous = 0;
    for (let rating = 0.5; rating <= 10; rating += 0.5) {
      const { score } = personalMatch(prediction, rating);
      assert.ok(score >= previous && score <= 100);
      assert.ok(Math.abs(score - rating * 10) <= 10);
      previous = score;
    }
  }
});

test("high ratings help related titles even when the viewer usually rates higher", () => {
  assert.ok(preferenceScore(-1, 8, 0.25) > 50);
  assert.ok(preferenceScore(0, 9, 1) > preferenceScore(0, 8, 1));
  assert.ok(preferenceScore(-1, 4, 1) < 50);
  assert.equal(preferenceScore(5, 9, 1), 100);
});
