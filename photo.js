// Reducir y recortar fotos en el navegador.

/** Zona a recortar en píxeles, con algo de margen. Si la prenda ocupa casi toda la foto, se deja entera. */
export function cropArea(box, width, height, margin = 0.05) {
  const whole = { x: 0, y: 0, width, height };
  if (!box) return whole;
  const [top, left, bottom, right] = box.map((n) => n / 1000);
  if (margin && (bottom - top) * (right - left) > 0.6) return whole;
  // El margen depende de la prenda, no de la foto: en una captura larga metería textos.
  const mx = (right - left) * margin;
  const my = (bottom - top) * margin;
  const x = Math.round(Math.max(0, left - mx) * width);
  const y = Math.round(Math.max(0, top - my) * height);
  return {
    x, y,
    width: Math.max(1, Math.round(Math.min(1, right + mx) * width) - x),
    height: Math.max(1, Math.round(Math.min(1, bottom + my) * height) - y),
  };
}

const overlap = (a, b) => {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / (a.width * a.height + b.width * b.height - w * h);
};

const join = (a, b) => {
  const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
  return {
    x, y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
    pixels: a.pixels + b.pixels,
  };
};

/** Quita los bordes que son casi todo fondo: la compresión JPG ensucia el blanco junto a la foto. */
function trim(area, blank, stride) {
  let { x, y, width, height } = area;
  const empty = (x, y, w, h) => {
    let n = 0;
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) n += blank[j * stride + i];
    return n > w * h * 0.4;
  };
  for (let n = Math.ceil(height * 0.05); n && empty(x, y, width, 1); n--) { y++; height--; }
  for (let n = Math.ceil(height * 0.05); n && empty(x, y + height - 1, width, 1); n--) height--;
  for (let n = Math.ceil(width * 0.05); n && empty(x, y, 1, height); n--) { x++; width--; }
  for (let n = Math.ceil(width * 0.05); n && empty(x + width - 1, y, 1, height); n--) width--;
  return { x, y, width, height };
}

/**
 * Busca en una captura la foto de producto que mejor encaja con la zona que señaló la IA.
 * Una foto es una mancha compacta rodeada del color de fondo de la página; las letras son
 * manchas diminutas y los marcos, huecos. `data` son píxeles RGBA.
 * Devuelve null si ninguna encaja. `background` indica que es una prenda suelta sobre el fondo.
 */
export function findPhoto(data, width, height, target) {
  const total = width * height;
  const counts = new Map();
  for (let i = 0; i < total; i++) {
    const key = ((data[i * 4] >> 2) << 12) | ((data[i * 4 + 1] >> 2) << 6) | (data[i * 4 + 2] >> 2);
    const c = counts.get(key);
    if (c) c.n++;
    else counts.set(key, { n: 1, rgb: [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]] });
  }
  const backgrounds = [...counts.values()].sort((a, b) => b.n - a.n).slice(0, 3).filter((c) => c.n > total * 0.05);

  let best = null;
  for (const { rgb } of backgrounds) {
    const seen = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      seen[i] = Math.max(Math.abs(data[i * 4] - rgb[0]), Math.abs(data[i * 4 + 1] - rgb[1]), Math.abs(data[i * 4 + 2] - rgb[2])) <= 7 ? 1 : 0;
    }
    const blank = seen.slice();
    const pieces = [];
    const queue = new Int32Array(total);
    for (let start = 0; start < total; start++) {
      if (seen[start]) continue;
      let [head, tail] = [0, 1];
      let [x0, y0, x1, y1] = [width, height, 0, 0];
      queue[0] = start;
      seen[start] = 1;
      while (head < tail) {
        const i = queue[head++];
        const x = i % width;
        const y = (i - x) / width;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        for (const n of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
          if (n >= 0 && n < total && !seen[n]) { seen[n] = 1; queue[tail++] = n; }
        }
      }
      // Las letras, líneas y botones pequeños no cuentan.
      if (Math.min(x1 - x0, y1 - y0) < Math.min(target.width, target.height) * 0.15) continue;
      pieces.push({ x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1, pixels: tail });
    }
    // Un par de zapatos sobre blanco son dos manchas casi juntas: también se prueban unidas.
    const gap = Math.max(target.width, target.height) * 0.05;
    const near = (a, b) => a.x <= b.x + b.width + gap && b.x <= a.x + a.width + gap
      && a.y <= b.y + b.height + gap && b.y <= a.y + a.height + gap;
    const pairs = pieces.flatMap((a, i) => pieces.slice(i + 1).filter((b) => near(a, b)).map((b) => join(a, b)));
    for (const piece of [...pieces, ...pairs]) {
      const fill = piece.pixels / (piece.width * piece.height);
      const score = overlap(piece, target);
      if (fill > 0.15 && score > 0.2 && score > (best?.score ?? 0)) {
        best = { area: fill < 0.9 ? piece : trim(piece, blank, width), score, background: fill < 0.9 ? rgb : null };
      }
    }
  }
  if (!best) return null;
  const { x, y, width: w, height: h } = best.area;
  return { x, y, width: w, height: h, background: best.background };
}

/** Recorte de una captura o un PDF: solo la foto del producto, sin blancos ni textos de alrededor. */
function productArea(bitmap, box) {
  const target = cropArea(box, bitmap.width, bitmap.height, 0);
  // La IA no siempre acierta con la zona: se mira también alrededor.
  const x = Math.max(0, Math.floor(target.x - target.width * 0.6));
  const y = Math.max(0, Math.floor(target.y - target.height * 0.6));
  const width = Math.min(bitmap.width, Math.ceil(target.x + target.width * 1.6)) - x;
  const height = Math.min(bitmap.height, Math.ceil(target.y + target.height * 1.6)) - y;
  const scale = Math.min(1, 600 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, x, y, width, height, 0, 0, canvas.width, canvas.height);
  const found = findPhoto(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, {
    x: (target.x - x) * scale, y: (target.y - y) * scale, width: target.width * scale, height: target.height * scale,
  });
  if (!found) return target;
  // Un píxel menos por lado: el borde de la foto se mezcla con el fondo.
  const inset = found.background || found.width < 8 || found.height < 8 ? 0 : 1;
  return {
    x: Math.round(x + (found.x + inset) / scale),
    y: Math.round(y + (found.y + inset) / scale),
    width: Math.max(1, Math.round((found.width - inset * 2) / scale)),
    height: Math.max(1, Math.round((found.height - inset * 2) / scale)),
    background: found.background,
  };
}

/** Las fotos del móvil pesan varios MB: se reducen antes de guardarlas o enviarlas. */
export async function shrink(file, { box = null, page = false, maxSide = 900, maxPixels = Infinity, maxBytes = 200_000 } = {}) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("No se puede leer esa foto. Prueba con otra en JPG o PNG.");
  }
  const area = page && box ? productArea(bitmap, box) : cropArea(box, bitmap.width, bitmap.height);
  const scale = Math.min(1, maxSide / Math.max(area.width, area.height), Math.sqrt(maxPixels / (area.width * area.height)));
  const canvas = document.createElement("canvas");
  const width = Math.max(1, Math.round(area.width * scale));
  const height = Math.max(1, Math.round(area.height * scale));
  [canvas.width, canvas.height] = [width, height];
  if (area.background) {
    // Prenda suelta sobre fondo liso: se centra en 3:4, como las tarjetas, para que no se corte.
    canvas.width = Math.round(Math.max(width, height * 0.75) * 1.08);
    canvas.height = Math.round(canvas.width / 0.75);
  }
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = area.background ? `rgb(${area.background})` : "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, area.x, area.y, area.width, area.height,
    Math.round((canvas.width - width) / 2), Math.round((canvas.height - height) / 2), width, height);
  bitmap.close();
  let blob;
  for (const quality of [0.8, 0.65, 0.5, 0.3]) {
    blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob || blob.size < maxBytes) break;
  }
  if (!blob) throw new Error("No se ha podido preparar la foto. Prueba con otra.");
  return blob;
}
