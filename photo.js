// Reducir y recortar fotos en el navegador.

/** Zona a recortar en píxeles, con algo de margen. Si la prenda ocupa casi toda la foto, se deja entera. */
export function cropArea(box, width, height) {
  const whole = { x: 0, y: 0, width, height };
  if (!box) return whole;
  const [top, left, bottom, right] = box.map((n) => n / 1000);
  if ((bottom - top) * (right - left) > 0.6) return whole;
  const margin = 0.03;
  const x = Math.round(Math.max(0, left - margin) * width);
  const y = Math.round(Math.max(0, top - margin) * height);
  return {
    x, y,
    width: Math.max(1, Math.round(Math.min(1, right + margin) * width) - x),
    height: Math.max(1, Math.round(Math.min(1, bottom + margin) * height) - y),
  };
}

/** Las fotos del móvil pesan varios MB: se reducen antes de guardarlas o enviarlas. */
export async function shrink(file, { box = null, maxSide = 900, maxPixels = Infinity, maxBytes = 200_000 } = {}) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("No se puede leer esa foto. Prueba con otra en JPG o PNG.");
  }
  const area = cropArea(box, bitmap.width, bitmap.height);
  const scale = Math.min(1, maxSide / Math.max(area.width, area.height), Math.sqrt(maxPixels / (area.width * area.height)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(area.width * scale));
  canvas.height = Math.max(1, Math.round(area.height * scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let blob;
  for (const quality of [0.8, 0.65, 0.5, 0.3]) {
    blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob || blob.size < maxBytes) break;
  }
  if (!blob) throw new Error("No se ha podido preparar la foto. Prueba con otra.");
  return blob;
}
