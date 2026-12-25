import { TYPES, COLORS, COLOR_LABELS, SEASONS, NO_PLACE, colorOf, filterItems, matches, placesOf } from "./logic.js";
import { SAMPLES } from "./samples.js";
import { firebaseConfig } from "./firebase-config.js";

const $ = (id) => document.getElementById(id);

/** Crea elementos sin innerHTML: los nombres que escribe Gi nunca se interpretan como HTML. */
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "style") el.style.setProperty("--c", v);
    else if (k in el) el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...children.filter((c) => c != null && c !== false));
  return el;
}

// Figurines para las prendas sin foto: [silueta, costuras].
const FIGURES = {
  top: ["M38 26C42 33 58 33 62 26L74 31C79 33 81 37 82 42L88 84L78 86L72 54V98H28V54L22 86L12 84L18 42C19 37 21 33 26 31Z", "M28 92H72"],
  bottom: ["M33 20H67L72 106H55L50 48L45 106H28Z", "M32.5 27H67.5M50 27V48"],
  skirt: ["M36 32H64L66 40L78 94C60 99 40 99 22 94L34 40Z", "M34 40H66"],
  dress: ["M37 16H40C42 30 58 30 60 16H63L66 34C64 42 63 46 64 52L80 108C60 113 40 113 20 108L36 52C37 46 36 42 34 34Z", "M36 52H64"],
  coat: ["M40 18H60L76 26C80 29 82 33 83 38L88 82L78 84L73 56L76 110H24L27 56L22 84L12 82L17 38C18 33 20 29 24 26Z", "M40 18L50 46L60 18M50 46V110M32 76H42M58 76H68"],
  shoes: ["M34 30H58L59 62C64 70 84 72 88 84V92H52L48 85L44 92H34L32 70Z", "M34 36H58"],
  accessory: ["M24 54H76L82 100H18Z", "M36 54C36 26 64 26 64 54"],
};
const DARK = ["negro", "marron", "azul", "rojo", "violeta", "verde"];

const isSkirt = (item) => item.type === "bottom" && (matches(item, "falda") || matches(item, "minifalda"));

function svg(tag, attrs, ...children) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
}

function picture(item) {
  const box = h("span", { className: "pic" });
  if (item.imageUrl) {
    box.append(h("img", { src: item.imageUrl, alt: "", loading: "lazy" }));
    return box;
  }
  const color = colorOf(item);
  const [shape, seams] = FIGURES[isSkirt(item) ? "skirt" : item.type] ?? FIGURES.top;
  const line = { fill: "none", "stroke-width": "1", "stroke-linejoin": "round", "stroke-linecap": "round" };
  const onDark = DARK.includes(color) && item.type !== "accessory";
  box.append(
    svg("svg", { viewBox: "5 8 90 110", "aria-hidden": "true" },
      svg("path", { ...line, d: shape, fill: COLORS[color] || "#e4e1dc", stroke: "#111" }),
      svg("path", { ...line, d: seams, stroke: onDark ? "#ffffff99" : "#111" })),
  );
  return box;
}

const card = (item) =>
  h("button", { type: "button", className: "item", onclick: () => openDetail(item.id) },
    picture(item),
    h("span", { className: "text" },
      h("strong", {}, h("span", {}, item.name),
        item.favorite && h("span", { className: "fav", role: "img", "aria-label": "Favorita" }, "\u2665\uFE0E")),
      h("span", { className: "where" }, item.place || "Sin sitio apuntado")));

const colorName = (c) => COLOR_LABELS[c] ?? c;
const dot = (c) => h("span", { className: `dot ${c}`, ...(COLORS[c] ? { style: COLORS[c] } : {}) });

// ---------- Estado ----------
let store;
let items = [];
// Con el armario vacío, `items` son las prendas de ejemplo.
let sampling = false;
let user = { anonymous: true };
let loaded = false;
let editing = null;
let photoUrl = null;
const filters = { query: "", type: "", color: "", season: "", place: "", favorite: false };

let toastTimer;
function toast(message) {
  const el = $("toast");
  el.textContent = message;
  // Reabrir lo coloca por encima de cualquier ventana abierta.
  if (el.matches(":popover-open")) el.hidePopover();
  el.showPopover();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.hidePopover(), 4500);
}

function explain(error) {
  console.error(error);
  const code = error?.code ?? "";
  if (/permission-denied|unauthorized/.test(code)) return "La base de datos no da permiso. Hay que revisar Firebase.";
  if (/unavailable|network|retry-limit/.test(code)) return "No hay conexión. Prueba otra vez.";
  if (/popup-closed|cancelled-popup/.test(code)) return "No se ha completado el acceso con Google.";
  if (/popup-blocked/.test(code)) return "El navegador ha bloqueado la ventana de Google. Permítela y prueba otra vez.";
  if (/operation-not-allowed|unauthorized-domain|admin-restricted/.test(code)) return "Falta activar este acceso en Firebase.";
  return code || !error?.message ? "Algo ha fallado. Prueba otra vez." : error.message;
}

async function busy(button, label, task) {
  const before = button.textContent;
  button.disabled = true;
  button.textContent = label;
  try {
    return await task();
  } catch (e) {
    toast(explain(e));
  } finally {
    button.disabled = false;
    button.textContent = before;
  }
}

// ---------- Armario ----------
function fillSelect(select, options, value) {
  select.replaceChildren(...options.map(([v, text]) => h("option", { value: v }, text)));
  select.value = value;
  if (select.selectedIndex < 0) select.selectedIndex = 0;
}

function toggleChip(text, active, onclick, className = "") {
  return h("button", { type: "button", className, "aria-pressed": String(active), onclick }, ...[text].flat());
}

function setFilter(change) {
  Object.assign(filters, change);
  render();
}

function render() {
  if (!loaded) return;
  // Al borrar o mover la última prenda de un sitio, ese filtro deja de existir.
  const places = placesOf(items);
  if (filters.place && filters.place !== NO_PLACE && !places.includes(filters.place)) filters.place = "";

  const focused = document.activeElement?.closest?.(".chips, #colorChips");
  const focusIndex = focused ? [...focused.children].indexOf(document.activeElement) : -1;

  $("typeChips").replaceChildren(
    toggleChip("Todo", !filters.type && !filters.favorite, () => setFilter({ type: "", favorite: false })),
    toggleChip("Favoritas", filters.favorite, () => setFilter({ favorite: !filters.favorite })),
    ...Object.entries(TYPES).map(([k, label]) =>
      toggleChip(label, filters.type === k, () => setFilter({ type: filters.type === k ? "" : k }))),
  );
  const used = new Set(items.map(colorOf));
  if (filters.color) used.add(filters.color);
  $("colorChips").replaceChildren(
    ...Object.keys(COLORS).filter((c) => used.has(c)).map((c) =>
      toggleChip([dot(c), colorName(c)], filters.color === c, () => setFilter({ color: filters.color === c ? "" : c }), "swatch")),
  );
  if (focusIndex >= 0) focused.children[focusIndex]?.focus({ preventScroll: true });

  fillSelect($("placeFilter"), [["", "En cualquier sitio"], ...places.map((p) => [p, p]), [NO_PLACE, "Sin sitio apuntado"]], filters.place);
  fillSelect($("seasonFilter"), [["", "Cualquiera"], ...Object.entries(SEASONS).filter(([k]) => k)], filters.season);
  $("places").replaceChildren(...(sampling ? [] : places).map((p) => h("option", { value: p })));

  const shown = filterItems(items, filters);
  const extra = [filters.color, filters.place, filters.season].filter(Boolean).length;
  const active = extra || filters.type || filters.favorite || filters.query;
  $("filterCount").textContent = extra ? `(${extra})` : "";
  $("clearFilters").hidden = !active;
  const plural = (n) => `${n} ${n === 1 ? "prenda" : "prendas"}${sampling ? " de ejemplo" : ""}`;
  $("count").textContent = active ? `${shown.length} de ${plural(items.length)}` : plural(items.length);

  $("grid").replaceChildren(...(shown.length ? shown.map(card) : [emptyState()]));

  fillSelect($("baseItem"), [["", "Sorpréndeme"], ...filterItems(items).map((i) => [i.id, i.name])], $("baseItem").value);
}

function emptyState() {
  return items.length
    ? h("div", { className: "empty" }, h("p", {}, "No hay ninguna prenda así. Prueba con menos palabras o quita filtros."))
    : h("div", { className: "empty" },
        h("h2", {}, "Aquí va a estar toda tu ropa"),
        h("p", {}, "Hazle una foto a una prenda y apunta dónde la guardas."),
        h("button", { type: "button", className: "primary", onclick: () => openEditor() }, "Añadir la primera"));
}

function clearFilters() {
  $("search").value = "";
  setFilter({ query: "", type: "", color: "", season: "", place: "", favorite: false });
}

// ---------- Ficha ----------
function openDetail(id) {
  const item = items.find((i) => i.id === id);
  if (!item) return;
  const dialog = $("detail");
  const color = colorOf(item);
  const facts = [TYPES[item.type], color && colorName(color), SEASONS[item.season ?? ""], item.tags].filter(Boolean).join(" · ");

  const favorite = h("button", { type: "button" }, item.favorite ? "Quitar favorita" : "Favorita");
  favorite.onclick = () =>
    busy(favorite, "Guardando…", async () => {
      await store.save({ favorite: !item.favorite }, null, item);
      dialog.close();
    });

  const remove = h("button", { type: "button", className: "quiet danger" }, "Borrar");
  remove.onclick = () => {
    if (!remove.dataset.sure) {
      remove.dataset.sure = "1";
      remove.textContent = "Sí, borrar para siempre";
      return;
    }
    busy(remove, "Borrando…", async () => {
      await store.remove(item);
      dialog.close();
      toast(`${item.name}: borrada`);
    });
  };

  dialog.replaceChildren(
    h("div", { className: "detail" },
      h("button", { type: "button", className: "close", "aria-label": "Cerrar", onclick: () => dialog.close() }, "×"),
      picture(item),
      h("div", { className: "body" },
        h("h2", { id: "detailName" }, item.name),
        h("p", { className: "location" }, h("small", {}, "Está en"), item.place || "Sin sitio apuntado"),
        h("p", { className: "hint" }, facts),
        h("div", { className: "row" },
          h("button", { type: "button", className: "primary", onclick: () => {
            dialog.close();
            showTab("outfit");
            $("baseItem").value = item.id;
            $("occasion").focus();
          } }, "Combinar"),
          !sampling && h("button", { type: "button", onclick: () => { dialog.close(); openEditor(item); } }, "Editar"),
          !sampling && favorite),
        sampling
          ? h("p", { className: "hint" }, "Prenda de ejemplo. Desaparece al añadir la primera tuya.")
          : h("div", { className: "actions" }, remove))),
  );
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

// ---------- Añadir y editar ----------
function showPhoto(src) {
  $("photoPreview").hidden = !src;
  if (src) $("photoPreview").src = src;
  else $("photoPreview").removeAttribute("src");
  $("photoLabel").textContent = src ? "Cambiar foto" : "Añadir foto";
}

function releasePhoto() {
  if (photoUrl) URL.revokeObjectURL(photoUrl);
  photoUrl = null;
}

function openEditor(item = null) {
  editing = item;
  $("editorForm").reset();
  releasePhoto();
  $("editorTitle").textContent = item ? "Editar prenda" : "Nueva prenda";
  showPhoto(item?.imageUrl);
  $("name").value = item?.name ?? "";
  $("place").value = item?.place ?? "";
  $("tags").value = item?.tags ?? "";
  $("type").value = item?.type ?? "top";
  $("season").value = item?.season ?? "";
  const color = item ? colorOf(item) : "";
  $("colorPicker").querySelector(`[value="${color}"]`).checked = true;
  $("editor").showModal();
}

/** Las fotos del móvil pesan varios MB: se reducen antes de guardarlas. */
async function shrink(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("No se puede leer esa foto. Prueba con otra en JPG o PNG.");
  }
  const scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
  const canvas = h("canvas", { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  // Cada prenda es un documento de Firestore (máximo 1 MB): la foto debe quedar muy por debajo.
  let blob;
  for (const quality of [0.8, 0.65, 0.5, 0.3]) {
    blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob || blob.size < 200_000) break;
  }
  if (!blob) throw new Error("No se ha podido preparar la foto. Prueba con otra.");
  return blob;
}

$("photo").addEventListener("change", () => {
  const file = $("photo").files[0];
  releasePhoto();
  if (file) photoUrl = URL.createObjectURL(file);
  showPhoto(photoUrl ?? editing?.imageUrl);
});

$("editorForm").addEventListener("submit", (e) => {
  e.preventDefault();
  busy($("save"), "Guardando…", async () => {
    const name = $("name").value.trim();
    if (!name) throw new Error("Ponle un nombre a la prenda.");
    const file = $("photo").files[0];
    await store.save(
      {
        name,
        place: $("place").value.trim(),
        tags: $("tags").value.trim(),
        type: $("type").value,
        season: $("season").value,
        color: new FormData($("editorForm")).get("color") ?? "",
      },
      file ? await shrink(file) : null,
      editing,
    );
    $("editor").close();
    toast(editing ? "Cambios guardados" : `${name}: guardada`);
  });
});

// ---------- Outfits ----------
function showTab(tab) {
  const outfit = tab === "outfit";
  $("closetView").hidden = outfit;
  $("outfitView").hidden = !outfit;
  $("tabCloset").toggleAttribute("aria-current", !outfit);
  $("tabOutfit").toggleAttribute("aria-current", outfit);
  $(outfit ? "tabOutfit" : "tabCloset").setAttribute("aria-current", "page");
  scrollTo(0, 0);
}

$("outfitForm").addEventListener("submit", (e) => {
  e.preventDefault();
  busy($("suggest"), "Combinando, unos segundos…", async () => {
    if (items.length < 2) throw new Error("Añade al menos dos prendas para combinar.");
    const { outfits, sources } = await store.suggest({
      occasion: $("occasion").value,
      baseId: $("baseItem").value,
      about: await store.getProfile(),
      // La prenda elegida va primero para que nunca quede fuera del límite del servidor.
      wardrobe: [...items]
        .sort((a, b) => Number(b.id === $("baseItem").value) - Number(a.id === $("baseItem").value))
        .map((i) => ({ id: i.id, name: i.name, type: i.type, color: colorOf(i), season: i.season ?? "", tags: i.tags ?? "" })),
    });
    $("outfits").replaceChildren(
      ...outfits.map((o) =>
        h("article", { className: "outfit" },
          h("h3", {}, o.title),
          h("div", { className: "pieces" }, ...o.itemIds.map((id) => items.find((i) => i.id === id)).filter(Boolean).map(card)),
          h("p", {}, o.why),
          o.tip && h("p", { className: "hint" }, o.tip))),
      ...(sources.length
        ? [h("div", { className: "sources" }, h("p", {}, "Tendencias consultadas"),
            h("ul", {}, ...sources.filter((s) => /^https?:/.test(s.uri)).map((s) =>
              h("li", {}, h("a", { href: s.uri, target: "_blank", rel: "noopener" }, s.title)))))]
        : []),
    );
    $("outfits").scrollIntoView({ block: "start" });
  });
});

// ---------- Perfil y cuenta ----------
function renderUser() {
  $("demoNote").hidden = !user.demo;
  $("sampleNote").hidden = !loaded || !sampling;
  $("linkNote").hidden = !user.anonymous || !!user.demo || !items.length || sampling;
  $("link").hidden = !user.anonymous || !!user.demo;
  $("signOut").hidden = user.anonymous;
  $("accountState").textContent = user.anonymous
    ? "Sin cuenta, el armario solo se ve en este navegador."
    : `Armario guardado en ${user.email}. Entra con esa cuenta en cualquier dispositivo.`;
}

$("openAccount").addEventListener("click", () =>
  busy($("openAccount"), "Abriendo…", async () => {
    $("about").value = await store.getProfile();
    $("account").showModal();
  }));

$("accountForm").addEventListener("submit", (e) => {
  e.preventDefault();
  busy(e.submitter, "Guardando…", async () => {
    await store.setProfile($("about").value.trim());
    $("account").close();
    toast("Perfil guardado");
  });
});

for (const id of ["link", "linkNoteButton"]) {
  $(id).addEventListener("click", () =>
    busy($(id), "Conectando…", async () => {
      await store.linkGoogle();
      $("account").close();
      toast("Armario guardado en tu cuenta de Google");
    }));
}
$("signOut").addEventListener("click", () =>
  busy($("signOut"), "Cerrando…", async () => {
    await store.signOut();
    $("account").close();
  }));

// ---------- Arranque ----------
fillSelect($("type"), Object.entries(TYPES), "top");
fillSelect($("season"), Object.entries(SEASONS), "");
$("colorPicker").replaceChildren(
  ...["", ...Object.keys(COLORS)].map((c) =>
    h("label", { className: "swatch" }, h("input", { type: "radio", name: "color", value: c }), dot(c), c ? colorName(c) : "sin color")),
);
$("search").addEventListener("input", (e) => setFilter({ query: e.target.value }));
$("placeFilter").addEventListener("change", (e) => setFilter({ place: e.target.value }));
$("seasonFilter").addEventListener("change", (e) => setFilter({ season: e.target.value }));
$("clearFilters").addEventListener("click", clearFilters);
for (const id of ["add", "sampleAdd"]) $(id).addEventListener("click", () => openEditor());
$("tabCloset").addEventListener("click", () => showTab("closet"));
$("tabOutfit").addEventListener("click", () => showTab("outfit"));
document.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => b.closest("dialog").close()));

const loadError = (e) => {
  $("count").textContent = `No se puede abrir el armario. ${explain(e)}`;
};
// Firestore reintenta en silencio cuando el servicio no responde: hay que avisar.
setTimeout(() => {
  if (!loaded && $("count").textContent.startsWith("Abriendo")) {
    $("count").textContent = "La base de datos no responde. Recarga la página; si sigue igual, hay que revisar Firebase.";
  }
}, 12000);

try {
  const demo = new URLSearchParams(location.search).has("demo");
  if (!demo && !firebaseConfig.apiKey) {
    throw new Error("Falta conectar Firebase: sigue los pasos del README.");
  }
  const { createStore } = await import(demo ? "./demo-store.js" : "./store.js");
  store = createStore({
    config: firebaseConfig,
    onUser(next) {
      user = next;
      loaded = false;
      $("outfits").replaceChildren();
      renderUser();
      if (items.length) render();
    },
    onItems(next) {
      const empty = !next.length && !user.demo;
      // Al pasar de los ejemplos a la ropa real, sus outfits y filtros ya no valen.
      if (sampling && !empty) {
        $("outfits").replaceChildren();
        clearFilters();
      }
      sampling = empty;
      items = empty ? SAMPLES : next;
      loaded = true;
      render();
      renderUser();
    },
    onError: loadError,
  });
} catch (e) {
  loadError(e);
}
