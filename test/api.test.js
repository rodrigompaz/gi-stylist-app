import test from "node:test";
import assert from "node:assert/strict";
import handler from "../api/generate.js";

const wardrobe = [{ id: "a", name: "Falda", type: "bottom" }, { id: "b", name: "Jersey", type: "top" }];

async function call({ method = "POST", auth = "Bearer ok", body = { wardrobe }, gemini, status = 200 } = {}) {
  process.env.GEMINI_API_KEY = "test";
  const sent = [];
  globalThis.fetch = async (url, options) => {
    if (url.includes("identitytoolkit")) return { ok: options.body.includes('"ok"') };
    sent.push({ url, body: JSON.parse(options.body) });
    return { ok: status === 200, status, json: async () => gemini, text: async () => "detalle interno" };
  };
  const out = {};
  const response = { status: (s) => ((out.status = s), response), json: (j) => ((out.json = j), response) };
  await handler({ method, headers: { authorization: auth }, body }, response);
  return { ...out, sent };
}
const reply = (value, extra = {}) => ({
  candidates: [{ content: { parts: [{ text: "pensando", thought: true }, { text: JSON.stringify(value) }] }, ...extra }],
});

test("rechaza sin sesión, sin llamar a Gemini", async () => {
  for (const auth of [undefined, "Bearer falso"]) {
    const r = await call({ auth: auth ?? "" });
    assert.equal(r.status, 401);
    assert.equal(r.sent.length, 0);
  }
});
test("rechaza otros métodos y armarios vacíos", async () => {
  assert.equal((await call({ method: "GET" })).status, 405);
  assert.equal((await call({ body: {} })).status, 400);
});
test("devuelve outfits, quita prendas inventadas y lee las fuentes", async () => {
  const r = await call({
    body: { wardrobe, baseId: "a", systemPrompt: "otra cosa" },
    gemini: reply(
      { outfits: [{ title: "T", itemIds: ["a", "b", "b", "inventada"], why: "w", tip: "" }] },
      { groundingMetadata: { groundingChunks: [{ web: { uri: "https://x.test", title: "X" } }, {}] } },
    ),
  });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.outfits[0].itemIds, ["a", "b"]);
  assert.deepEqual(r.json.sources, [{ uri: "https://x.test", title: "X" }]);
  assert.ok(!JSON.stringify(r.sent[0].body).includes("otra cosa"));
});
test("no filtra errores internos", async () => {
  const r = await call({ status: 429 });
  assert.equal(r.status, 502);
  assert.ok(!r.json.error.includes("interno"));
  assert.equal((await call({ gemini: { candidates: [] } })).status, 500);
});
