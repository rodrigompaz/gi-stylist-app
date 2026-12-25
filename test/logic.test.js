import test from "node:test";
import assert from "node:assert/strict";
import { filterItems, colorOf, matches, placesOf, NO_PLACE } from "../logic.js";

const skirt = { id: "1", name: "Falda de cuero negra", type: "bottom", tags: "rockero", addedAt: "2025-11-01" };
const items = [
  skirt,
  { id: "2", name: "Vaqueros rectos", type: "bottom", color: "azul", place: "Cómoda, cajón 2", addedAt: "2026-01-01" },
  { id: "3", name: "Botines", type: "shoes", color: "negro", season: "invierno", favorite: true, addedAt: "2025-01-01" },
];
const ids = (f) => filterItems(items, f).map((i) => i.id).join();

test("busca sin acentos, género, plural ni palabras vacías", () => {
  assert.equal(ids({ query: "faldas negro" }), "1");
  assert.equal(ids({ query: "la falda de CUERO" }), "1");
  assert.equal(ids({ query: "comoda cajon 2" }), "2");
  assert.equal(ids({ query: "negras" }), "3,1");
  assert.equal(ids({ query: "bufanda" }), "");
});
test("entiende sinónimos", () => {
  assert.equal(ids({ query: "jeans" }), "2");
  assert.equal(ids({ query: "pollera" }), "1");
  assert.ok(matches({ name: "Sweater", tags: "suéter", type: "top" }, "jersey"));
});
test("encuentra mientras se escribe", () => {
  for (const q of ["f", "fal", "fald", "falda", "vaq", "boti"]) assert.notEqual(ids({ query: q }), "", q);
});
test("sin color ni sitio apuntados también se encuentran", () => {
  assert.equal(colorOf(skirt), "negro");
  assert.equal(ids({ color: "negro" }), "3,1");
  assert.equal(ids({ place: NO_PLACE }), "3,1");
});
test("combina filtros y ordena favoritas primero", () => {
  assert.equal(ids({}), "3,2,1");
  assert.equal(ids({ type: "bottom", query: "azul" }), "2");
  assert.equal(ids({ season: "verano" }), "2,1");
  assert.deepEqual(placesOf(items), ["Cómoda, cajón 2"]);
});
