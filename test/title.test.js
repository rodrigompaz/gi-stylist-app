import test from "node:test";
import assert from "node:assert/strict";
import { closetTitle } from "../logic.js";

test("el título usa el nombre de quien ha entrado", () => {
  assert.equal(closetTitle({ anonymous: false, name: " Gi Pérez " }), "El Armario de Gi");
  assert.equal(closetTitle({ anonymous: true, name: "Gi" }), "El Armario IA");
  assert.equal(closetTitle({ anonymous: false, name: undefined }), "El Armario IA");
});
