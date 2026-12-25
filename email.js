// Lectura de emails de compra: archivos .eml y contenido pegado.

const latin1 = (bytes) => {
  let out = "";
  for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return out;
};

function decodeBody(body, encoding, charset) {
  let binary = body;
  if (encoding === "base64") {
    try { binary = atob(body.replace(/[^A-Za-z0-9+/=]/g, "")); } catch { return ""; }
  } else if (encoding === "quoted-printable") {
    binary = body.replace(/=[ \t]*\r?\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  }
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0) & 255);
  try { return new TextDecoder(charset || "utf-8").decode(bytes); } catch { return new TextDecoder().decode(bytes); }
}

function readPart(raw, found, depth = 0) {
  const split = /\r?\n\r?\n/.exec(raw);
  if (!split || depth > 8) return;
  const head = raw.slice(0, split.index).replace(/\r?\n[ \t]+/g, " ");
  const body = raw.slice(split.index + split[0].length);
  const header = (name) => new RegExp(`^${name}:\\s*(.*)$`, "im").exec(head)?.[1].trim() ?? "";
  const type = header("content-type") || "text/plain";
  const param = (name) => new RegExp(`${name}\\s*=\\s*(?:"([^"]*)"|([^;\\s]+))`, "i").exec(type)?.slice(1).find(Boolean);

  if (/^multipart\//i.test(type)) {
    const boundary = param("boundary");
    if (boundary) `\n${body}`.split(`\n--${boundary}`).slice(1).filter((p) => !p.startsWith("--"))
      .forEach((p) => readPart(p.replace(/^[ \t]*\r?\n/, ""), found, depth + 1));
  } else if (/^message\/rfc822/i.test(type)) {
    readPart(body, found, depth + 1);
  } else if (!/^attachment/i.test(header("content-disposition"))) {
    const kind = /^text\/html/i.test(type) ? "html" : /^text\/plain/i.test(type) ? "text" : null;
    if (kind) found[kind] ||= decodeBody(body, header("content-transfer-encoding").toLowerCase(), param("charset"));
  }
}

/** Archivo .eml → { html, text }. */
export function parseEml(buffer) {
  const found = { html: "", text: "" };
  readPart(latin1(new Uint8Array(buffer)), found);
  return found;
}

/** Quita del texto lo personal que se puede detectar: correos, enlaces, teléfonos, tarjetas y números de pedido. */
export const redact = (text) =>
  text
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[correo]")
    .replace(/[*•xX]{2,}[ -]?\d{4}\b/g, "[número]")
    .replace(/\+?\d[\d .-]{7,}\d/g, "[número]");

/** HTML del email → texto con marcas [imagen N] y las direcciones de esas imágenes. */
export function htmlToText(html, firstImage = 1) {
  // DOMParser no ejecuta scripts ni descarga imágenes.
  const doc = new DOMParser().parseFromString(html, "text/html");
  const images = [];
  doc.querySelectorAll("script, style, head, title").forEach((el) => el.remove());
  doc.querySelectorAll("img").forEach((img) => {
    const src = img.getAttribute("src") ?? "";
    const small = ["width", "height"].some((a) => parseInt(img.getAttribute(a) ?? "999", 10) < 40);
    if (!/^https:\/\//i.test(src) || small) return img.remove();
    images.push(src);
    const alt = (img.alt ?? "").trim().slice(0, 100);
    img.replaceWith(` [imagen ${firstImage + images.length - 1}${alt ? `: ${alt}` : ""}] `);
  });
  doc.querySelectorAll("br, p, div, tr, table, li, h1, h2, h3, h4").forEach((el) => el.after("\n"));
  doc.querySelectorAll("td, th").forEach((el) => el.after(" "));
  return { text: tidy(doc.body.textContent), images };
}

export const tidy = (text) =>
  text.replace(/[\u200b-\u200f\u034f\u00ad\ufeff]/g, "").replace(/[^\S\n]+/g, " ").replace(/ ?\n[\s]*/g, "\n").trim();
