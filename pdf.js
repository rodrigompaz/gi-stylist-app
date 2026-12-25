// Convertir las páginas de un PDF en imágenes, para leerlas y recortar las fotos de las prendas.
const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/legacy/build";
const WIDTH = 1600;
const MAX_PIXELS = 12_000_000;

/** Devuelve hasta `max` páginas como imágenes PNG y el total de páginas del PDF. */
export async function pdfPages(file, max) {
  // La librería pesa bastante: solo se descarga al usar un PDF.
  const pdfjs = await import(`${PDFJS}/pdf.min.mjs`);
  pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS}/pdf.worker.min.mjs`;
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  try {
    const pdf = await task.promise;
    const pages = [];
    for (let n = 1; n <= Math.min(pdf.numPages, max); n++) {
      const page = await pdf.getPage(n);
      const size = page.getViewport({ scale: 1 });
      const scale = Math.min(WIDTH / size.width, Math.sqrt(MAX_PIXELS / (size.width * size.height)));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      await page.render({ canvas, viewport }).promise;
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("No se ha podido dibujar la página.");
      pages.push(blob);
      page.cleanup();
    }
    return { pages, total: pdf.numPages };
  } finally {
    await task.destroy();
  }
}
