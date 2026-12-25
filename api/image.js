// Función de Vercel: descarga la foto de producto enlazada en un email de compra.
// La dirección viene de fuera, así que solo se aceptan imágenes de servidores públicos por https.
import { get } from "node:https";
import { lookup } from "node:dns";
import { BlockList, isIP } from "node:net";
import { isSignedIn } from "./_shared.js";

const MAX_BYTES = 4_000_000;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"];

const blocked = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24],
  ["224.0.0.0", 3],
]) blocked.addSubnet(net, bits, "ipv4");
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
// Rangos que esconden una dirección IPv4 dentro: 6to4 y Teredo.
blocked.addSubnet("2002::", 16, "ipv6");
blocked.addSubnet("2001::", 32, "ipv6");

export function isPublicAddress(address) {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, "ipv4");
  return family === 6 && publicV6.check(address, "ipv6") && !blocked.check(address, "ipv6");
}

export function parseUrl(value, base) {
  try {
    const url = new URL(value, base);
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
    if (isIP(host) && !isPublicAddress(host)) return null;
    return url;
  } catch {
    return null;
  }
}

/** Comprueba la IP a la que se conecta de verdad, no una consulta DNS anterior. */
const publicLookup = (host, options, done) =>
  lookup(host, { ...options, all: true }, (error, found) => {
    if (error) return done(error);
    if (!found.length || !found.every((a) => isPublicAddress(a.address))) return done(new Error("Dirección no permitida"));
    return options.all ? done(null, found) : done(null, found[0].address, found[0].family);
  });

function download(url, redirects = 3) {
  return new Promise((resolve, reject) => {
    const req = get(url, {
      lookup: publicLookup,
      signal: AbortSignal.timeout(10_000),
      headers: { Accept: TYPES.join(","), "User-Agent": "wardrobe-image-fetch/1.0" },
    }, (res) => {
      const stop = (message) => { res.destroy(); reject(new Error(message)); };
      if ([301, 302, 303, 307, 308].includes(res.statusCode)) {
        const next = parseUrl(res.headers.location ?? "", url);
        if (!next || !redirects) return stop("Redirección no permitida");
        res.resume();
        return resolve(download(next, redirects - 1));
      }
      const type = (res.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
      if (res.statusCode !== 200 || !TYPES.includes(type)) return stop(`Respuesta ${res.statusCode} ${type}`);
      const chunks = [];
      let size = 0;
      res.on("data", (chunk) => {
        size += chunk.length;
        if (size > MAX_BYTES) return stop("Demasiado grande");
        chunks.push(chunk);
      });
      res.on("end", () => resolve({ type, data: Buffer.concat(chunks) }));
      res.on("error", reject);
    });
    req.on("error", reject);
  });
}

export default async function handler(request, response) {
  const fail = (status, error) => response.status(status).json({ error });

  if (request.method !== "POST") return fail(405, "Método no permitido.");
  try {
    if (!(await isSignedIn(request.headers.authorization))) {
      return fail(401, "La sesión ha caducado. Recarga la página.");
    }
    const url = parseUrl(String(request.body?.url ?? ""));
    if (!url) return fail(400, "Esa dirección no es válida.");
    const { type, data } = await download(url);
    response.setHeader("Content-Type", type);
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Cache-Control", "no-store");
    return response.status(200).send(data);
  } catch (error) {
    console.error("Error en /api/image:", error.message);
    return fail(502, "No se ha podido descargar la foto.");
  }
}
