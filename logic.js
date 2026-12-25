// Lógica pura (sin DOM ni red): búsqueda y filtros del armario.

export const TYPES = {
  top: "Arriba",
  bottom: "Abajo",
  dress: "Vestido",
  coat: "Abrigo",
  shoes: "Zapatos",
  accessory: "Accesorio",
};

export const COLORS = {
  negro: "#26252b", blanco: "#ffffff", gris: "#9a9ea8", beige: "#dccbb2",
  marron: "#7b5540", azul: "#4f74a8", celeste: "#a9c8e3", verde: "#5f8a72",
  amarillo: "#ecd06f", naranja: "#df8d55", rojo: "#b93a4b", rosa: "#e0a3b8",
  violeta: "#8d78b0", dorado: "#c5a253", plateado: "#c6cad2", estampado: "",
};

export const COLOR_LABELS = { marron: "marrón" };

export const SEASONS = {
  "": "Todo el año",
  verano: "Verano",
  invierno: "Invierno",
  entretiempo: "Entretiempo",
};

// Palabras distintas para la misma prenda.
const SYNONYMS = [
  ["jersey", "sueter", "pulover", "buzo"],
  ["vaquero", "jean", "tejano"],
  ["camiseta", "remera", "playera"],
  ["falda", "pollera"],
  ["chaqueta", "campera", "cazadora"],
  ["abrigo", "tapado"],
  ["zapatilla", "tenis", "deportiva", "sneaker"],
  ["bolso", "cartera"],
  ["marron", "cafe"],
  ["violeta", "morado", "lila", "purpura"],
  ["celeste", "azul claro"],
];

const STOP = new Set(["de", "del", "la", "el", "los", "las", "un", "una", "con", "para", "mi", "mis", "y", "en"]);

/** "Botínes Negras" -> ["botin", "negr"]: sin acentos, género ni plural. */
export function stems(text) {
  return String(text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !STOP.has(w))
    .map((w) => {
      if (w.length < 4) return w;
      const singular = w.replace(/([^aeiou])es$/, "$1").replace(/s$/, "");
      return singular.replace(/[aoe]$/, "");
    });
}

const GROUPS = SYNONYMS.map((g) => new Set(g.filter((w) => !w.includes(" ")).map((w) => stems(w)[0])));
const COLOR_STEMS = Object.keys(COLORS).map((c) => [c, stems(c)[0]]);

function alternatives(stem) {
  const out = new Set([stem]);
  for (const g of GROUPS) if (g.has(stem)) g.forEach((s) => out.add(s));
  return [...out];
}

/** Color elegido o, si no se eligió, el que diga su nombre. */
export function colorOf(item) {
  if (item.color) return item.color;
  const words = new Set(stems(`${item.name} ${item.tags ?? ""}`).flatMap(alternatives));
  return COLOR_STEMS.find(([, s]) => words.has(s))?.[0] ?? "";
}

export function matches(item, query) {
  const wanted = stems(query);
  if (!wanted.length) return true;
  const season = item.season ? SEASONS[item.season] : "";
  const words = stems(
    [item.name, item.tags, item.place, TYPES[item.type], colorOf(item), season].join(" "),
  );
  return wanted.every((q) => alternatives(q).some((a) => words.some((w) => w.startsWith(a))));
}

export const NO_PLACE = "\u0000sin-sitio";

export function filterItems(items, { query = "", type = "", color = "", season = "", place = "", favorite = false } = {}) {
  return items
    .filter(
      (i) =>
        (!type || i.type === type) &&
        (!color || colorOf(i) === color) &&
        // Lo que vale todo el año también vale para cualquier temporada.
        (!season || !i.season || i.season === season) &&
        (!place || (place === NO_PLACE ? !i.place : i.place === place)) &&
        (!favorite || i.favorite) &&
        matches(i, query),
    )
    .sort(
      (a, b) =>
        Number(!!b.favorite) - Number(!!a.favorite) ||
        String(b.addedAt ?? "").localeCompare(String(a.addedAt ?? "")),
    );
}

export function placesOf(items) {
  return [...new Set(items.map((i) => i.place).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
}

/** "El Armario de Gi" con sesión iniciada (solo el nombre de pila); si no, el nombre genérico. */
export function closetTitle({ anonymous, name }) {
  const first = anonymous ? "" : (name ?? "").trim().split(/\s+/)[0];
  return first ? `El Armario de ${first}` : "El Armario IA";
}
