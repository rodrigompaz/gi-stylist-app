import test from "node:test";
import assert from "node:assert/strict";
import handler, { clean } from "../api/recognize.js";
import imageHandler, { isPublicAddress, parseUrl } from "../api/image.js";
import { parseEml, redact } from "../email.js";
import { cropArea, findPhoto } from "../photo.js";

const found = { name: "Falda negra", type: "bottom", color: "negro", season: "todo", tags: "noche", file: 1, page: true, box: [100, 100, 500, 500], emailImage: 0 };

async function call(fn, { auth = "Bearer ok", body = {}, items = [found], status = 200 } = {}) {
  process.env.GEMINI_API_KEY = "test";
  const sent = [];
  globalThis.fetch = async (url, options) => {
    if (url.includes("identitytoolkit")) return { ok: options.body.includes('"ok"') };
    sent.push(JSON.parse(options.body));
    const code = [status].flat()[Math.min(sent.length, [status].flat().length) - 1];
    return {
      ok: code === 200, status: code, text: async () => "detalle interno",
      json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ items }) }] } }] }),
    };
  };
  const out = {};
  const response = { status: (s) => ((out.status = s), response), json: (j) => ((out.json = j), response) };
  await fn({ method: "POST", headers: { authorization: auth }, body }, response);
  return { ...out, sent };
}
const jpeg = { type: "image/jpeg", data: "AAAA" };

test("reconocer exige sesión y contenido válido", async () => {
  assert.equal((await call(handler, { auth: "", body: { files: [jpeg] } })).status, 401);
  assert.equal((await call(handler)).status, 400);
  const r = await call(handler, { body: { files: [{ type: "text/html", data: "x" }] } });
  assert.equal(r.status, 400);
  assert.equal(r.sent.length, 0);
});
test("reconocer envía fotos y texto, y devuelve prendas limpias", async () => {
  const r = await call(handler, { body: { files: [jpeg], text: "Falda [imagen 1]" } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.items[0], { name: "Falda negra", type: "bottom", color: "negro", season: "", tags: "noche", photo: 1, page: true, box: [100, 100, 500, 500], emailImage: 0 });
  assert.equal(r.sent[0].contents[0].parts[1].inlineData.data, "AAAA");
  const limit = await call(handler, { body: { files: [jpeg] }, status: 429 });
  assert.equal(limit.status, 502);
  assert.ok(!limit.json.error.includes("interno"));
});
test("si Gemini está saturado, reintenta", async () => {
  const r = await call(handler, { body: { text: "Falda" }, status: [503, 200] });
  assert.equal(r.status, 200);
  assert.equal(r.sent.length, 2);
});
test("la respuesta de la IA se limpia", () => {
  const [a] = clean([{ ...found, type: "constructor", color: "raro", file: 7, box: [500, 0, 100, 10], emailImage: -1 }, { name: " " }], 1);
  assert.deepEqual([a.type, a.color, a.photo, a.box, a.emailImage], ["top", "", 0, null, 0]);
  assert.equal(clean([{ name: "" }], 1).length, 0);
  assert.deepEqual(clean(null, 1), []);
});
test("la descarga de fotos solo admite servidores públicos", async () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.1.1", "172.20.0.1", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "2002:7f00:1::", "0.0.0.0"]) {
    assert.equal(isPublicAddress(ip), false, ip);
  }
  assert.ok(isPublicAddress("151.101.1.1") && isPublicAddress("2606:4700::1111"));
  for (const u of ["http://a.com/x.jpg", "https://127.0.0.1/", "https://0x7f000001/", "https://[::1]/", "https://a.com:8443/", "https://u:p@a.com/", "file:///etc/passwd", ""]) {
    assert.equal(parseUrl(u), null, u);
  }
  assert.equal((await call(imageHandler, { auth: "", body: { url: "https://a.com/x.jpg" } })).status, 401);
  // localhost se resuelve a una IP privada: se corta al conectar.
  assert.equal((await call(imageHandler, { body: { url: "https://localhost/x.jpg" } })).status, 502);
});
test("lee un .eml con varias partes y acentos", () => {
  const eml = [
    "From: tienda@x.test", "Content-Type: multipart/alternative;", ' boundary="b1"', "",
    "--b1", "Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64", "", Buffer.from("Falda de algodón").toString("base64"),
    "--b1", "Content-Type: text/html; charset=iso-8859-1", "Content-Transfer-Encoding: quoted-printable", "", "<p>Pantal=F3n lar=", "go</p>",
    "--b1--", "",
  ].join("\r\n");
  const r = parseEml(new TextEncoder().encode(eml).buffer);
  assert.equal(r.text, "Falda de algodón");
  assert.equal(r.html.trim(), "<p>Pantalón largo</p>");
});
test("quita datos personales del texto", () => {
  const r = redact("Pedido 40012345678 de ana@x.es, tel +34 600 11 22 33, visa **** 1234. Falda talla 38, 39,95 € https://t.co/abc");
  for (const secret of ["40012345678", "ana@x.es", "600 11", "1234", "t.co"]) assert.ok(!r.includes(secret), secret);
  assert.ok(r.includes("Falda talla 38, 39,95 €"));
});
test("recorta con margen y deja enteras las fotos llenas", () => {
  assert.deepEqual(cropArea([0, 0, 1000, 900], 100, 200), { x: 0, y: 0, width: 100, height: 200 });
  assert.deepEqual(cropArea([500, 0, 1000, 500], 1000, 1000), { x: 0, y: 475, width: 525, height: 525 });
});
test("el margen no crece con el largo de la captura", () => {
  const a = cropArea([500, 100, 550, 300], 800, 8000);
  assert.ok(a.height <= 440 && a.y >= 3980);
});

/** Página blanca de 200×200 con rectángulos de color. */
function drawPage(...rects) {
  const data = new Uint8ClampedArray(200 * 200 * 4).fill(255);
  for (const [x, y, w, h, c] of rects) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) data.set([c, c, c, 255], (j * 200 + i) * 4);
  }
  return data;
}
test("en una captura se queda solo con la foto del producto", () => {
  const letters = Array.from({ length: 12 }, (_, i) => [90 + i * 8, 50, 5, 9, 0]);
  const data = drawPage([20, 40, 50, 70, 235], [35, 55, 20, 40, 30], [20, 130, 50, 60, 200], [0, 120, 200, 1, 220], ...letters);
  // La zona señalada está desplazada e incluye blanco y texto.
  const { x, y, width, height, background } = findPhoto(data, 200, 200, { x: 15, y: 25, width: 75, height: 80 });
  assert.deepEqual([x, y, width, height, background], [20, 40, 50, 70, null]);
  assert.equal(findPhoto(drawPage(...letters), 200, 200, { x: 20, y: 40, width: 50, height: 70 }), null);
});
