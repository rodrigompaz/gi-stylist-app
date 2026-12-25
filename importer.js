// Añadir varias prendas a la vez desde fotos, capturas, PDF o el email de una compra.
import { COLOR_LABELS, SEASONS, TYPES } from "./logic.js";
import { htmlToText, parseEml, redact, tidy } from "./email.js";
import { shrink } from "./photo.js";

const MAX_FILES = 10;
// Vercel admite 4,5 MB por petición y el base64 ocupa un tercio más.
const MAX_TOTAL = 3_100_000;

const $ = (id) => document.getElementById(id);
const isPdf = (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
const isEmail = (f) => f.type === "message/rfc822" || /\.eml$/i.test(f.name);

const toBase64 = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(",") + 1));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export function setupImporter({ h, busy, toast, getStore, onManual }) {
  let files = [];
  let links = [];
  let found = [];
  let urls = [];
  // Cada apertura es una sesión: una respuesta que llega tras cerrar no debe pintar nada.
  let session = 0;

  const objectUrl = (blob) => {
    urls.push(URL.createObjectURL(blob));
    return urls.at(-1);
  };

  function step(review) {
    $("importForm").hidden = review;
    $("reviewForm").hidden = !review;
    $("importer").scrollTop = 0;
  }

  function reset() {
    session++;
    urls.forEach((u) => URL.revokeObjectURL(u));
    [files, links, found, urls] = [[], [], [], []];
    $("importForm").reset();
    $("foundList").replaceChildren();
    renderFiles();
    step(false);
  }

  function renderFiles() {
    $("importFiles").replaceChildren(...files.map((f) =>
      h("button", { type: "button", className: "thumb", "aria-label": `Quitar ${f.file.name || "foto"}`, onclick: () => {
        files = files.filter((x) => x !== f);
        renderFiles();
      } }, f.url ? h("img", { src: f.url, alt: "" }) : h("span", {}, "PDF"), h("span", { className: "x", "aria-hidden": "true" }, "×"))));
    $("importLabel").textContent = files.length ? "Añadir más" : "Elegir fotos, capturas o PDF";
  }

  function addText(text) {
    const box = $("importText");
    box.value = [box.value.trim(), redact(text).trim()].filter(Boolean).join("\n\n").slice(0, box.maxLength);
  }

  function addHtml(html) {
    const { text, images } = htmlToText(html, links.length + 1);
    links.push(...images);
    addText(text);
  }

  async function addFiles(list) {
    for (const file of list) {
      if (isEmail(file)) {
        const { html, text } = parseEml(await file.arrayBuffer());
        if (html) addHtml(html);
        else if (text) addText(tidy(text));
        else toast("No se puede leer ese email. Prueba a pegar su texto.");
      } else if (isPdf(file) || file.type.startsWith("image/")) {
        if (files.length >= MAX_FILES) { toast(`Máximo ${MAX_FILES} archivos cada vez.`); break; }
        files.push({ file, pdf: isPdf(file), url: isPdf(file) ? null : objectUrl(file) });
      } else {
        toast("Solo se pueden usar fotos, PDF o emails (.eml).");
      }
    }
    renderFiles();
  }

  $("importInput").addEventListener("change", async () => {
    const list = [...$("importInput").files];
    $("importInput").value = "";
    await addFiles(list);
  });

  $("importText").addEventListener("paste", (e) => {
    const pasted = [...e.clipboardData.files].filter((f) => f.type.startsWith("image/"));
    const html = e.clipboardData.getData("text/html");
    const text = e.clipboardData.getData("text/plain");
    if (!pasted.length && !html && !text) return;
    e.preventDefault();
    if (html && /<img/i.test(html) && text) addHtml(html);
    else if (text) addText(tidy(text));
    else if (pasted.length) addFiles(pasted);
    else addHtml(html);
  });

  /** Foto de la prenda: recorte de lo subido o, si no, la imagen enlazada en el email. */
  async function photoFor(item) {
    try {
      const source = files[item.photo - 1];
      if (source && !source.pdf) return await shrink(source.file, { box: item.box });
      const link = links[item.emailImage - 1];
      if (link) return await shrink(await getStore().fetchImage(link));
    } catch (e) {
      console.error(e);
    }
    return null;
  }

  function renderFound() {
    $("reviewTitle").textContent = found.length === 1 ? "1 prenda encontrada" : `${found.length} prendas encontradas`;
    $("foundList").replaceChildren(...found.map((f) => {
      const facts = [TYPES[f.type], COLOR_LABELS[f.color] ?? f.color, SEASONS[f.season]].filter(Boolean).join(" · ");
      f.check = h("input", { type: "checkbox", checked: true, "aria-label": `Guardar ${f.name}`, onchange: updateCount });
      f.nameInput = h("input", { value: f.name, maxLength: 100, "aria-label": "Nombre", autocomplete: "off" });
      f.placeInput = h("input", { maxLength: 80, placeholder: "Dónde está", "aria-label": `Dónde está ${f.name}`, autocomplete: "off" });
      f.placeInput.setAttribute("list", "places");
      f.row = h("li", { className: "found" },
        h("label", { className: "pick" }, f.check,
          h("span", { className: "pic" }, f.blob ? h("img", { src: objectUrl(f.blob), alt: "" }) : h("span", { className: "hint" }, "Sin foto"))),
        h("div", { className: "fields" }, f.nameInput, h("p", { className: "hint" }, facts), f.placeInput));
      return f.row;
    }));
    updateCount();
  }

  function updateCount() {
    const n = found.filter((f) => f.check.checked).length;
    $("saveFound").disabled = !n;
    $("saveFound").textContent = n === 1 ? "Guardar 1 prenda" : `Guardar ${n} prendas`;
  }

  $("importForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const current = session;
    busy($("recognize"), "Mirando, unos segundos…", async () => {
      const text = redact($("importText").value).trim();
      if (!files.length && !text) throw new Error("Elige una foto o pega el email de la compra.");
      const pdfBytes = files.reduce((sum, f) => sum + (f.pdf ? f.file.size : 0), 0);
      const photos = files.filter((f) => !f.pdf).length;
      const maxBytes = Math.min(700_000, (MAX_TOTAL - pdfBytes) / Math.max(1, photos));
      if (maxBytes < 60_000) throw new Error("El PDF pesa demasiado. Prueba con una captura de pantalla.");
      const blobs = await Promise.all(files.map((f) =>
        f.pdf ? f.file : shrink(f.file, { maxSide: 4000, maxPixels: photos > 3 ? 1_200_000 : 3_000_000, maxBytes })));
      if (blobs.reduce((sum, b) => sum + b.size, 0) > MAX_TOTAL) throw new Error("Son demasiadas fotos juntas. Prueba con menos.");
      const { items } = await getStore().recognize({
        text,
        files: await Promise.all(blobs.map(async (b, i) => ({
          type: files[i].pdf ? "application/pdf" : "image/jpeg",
          data: await toBase64(b),
        }))),
      });
      if (current !== session) return;
      if (!items.length) throw new Error("No he encontrado ninguna prenda. Prueba con otra foto o añádela a mano.");
      const ready = await Promise.all(items.map(async (item) => ({ ...item, blob: await photoFor(item) })));
      if (current !== session) return;
      found = ready;
      renderFound();
      step(true);
    });
  });

  $("reviewForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const chosen = found.filter((f) => f.check.checked);
    if (chosen.some((f) => !f.nameInput.value.trim())) return toast("Ponle un nombre a cada prenda.");
    let saved = 0;
    await busy($("saveFound"), "Guardando…", async () => {
      for (const f of chosen) {
        await getStore().save({
          name: f.nameInput.value.trim(), place: f.placeInput.value.trim(),
          type: f.type, color: f.color, season: f.season, tags: f.tags,
        }, f.blob, null);
        saved++;
        // Si falla a medias, al repetir no se duplica lo ya guardado.
        found = found.filter((x) => x !== f);
        f.row.remove();
      }
    });
    if (saved === chosen.length) {
      $("importer").close();
      toast(saved === 1 ? "1 prenda guardada" : `${saved} prendas guardadas`);
    } else {
      updateCount();
    }
  });

  $("reviewBack").addEventListener("click", () => step(false));
  $("importManual").addEventListener("click", () => {
    $("importer").close();
    onManual();
  });
  $("importer").addEventListener("close", reset);

  return () => {
    reset();
    $("importer").showModal();
  };
}
