import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { SAMPLES } from "../samples.js";
import { COLORS, SEASONS, TYPES } from "../logic.js";

test("los ejemplos usan fotos, tipos, colores y temporadas que existen", () => {
  for (const s of SAMPLES) {
    assert.ok(existsSync(new URL(`../${s.imageUrl}`, import.meta.url)), s.imageUrl);
    assert.ok(s.type in TYPES && s.color in COLORS && s.season in SEASONS, s.name);
  }
});
