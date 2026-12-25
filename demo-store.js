// Modo de prueba (?demo): prendas de ejemplo en memoria, sin Firebase ni IA.
const sample = [
  ["Falda de cuero negra", "bottom", "", "rockero, noche", "", "Armario dormitorio, barra izquierda", true],
  ["Jersey de lana celeste", "top", "celeste", "suave, oficina", "invierno", "Cómoda, cajón 2"],
  ["Camisa blanca de lino", "top", "blanco", "básico", "verano", "Armario dormitorio, barra derecha"],
  ["Vaqueros rectos", "bottom", "azul", "casual, diario", "", "Cómoda, cajón 3"],
  ["Vestido midi violeta", "dress", "violeta", "boda, fiesta", "entretiempo", "Armario pasillo"],
  ["Abrigo largo gris", "coat", "gris", "elegante", "invierno", "Armario pasillo"],
  ["Botines negros", "shoes", "negro", "tacón bajo", "invierno", "Zapatero, balda 1"],
  ["Zapatillas blancas", "shoes", "blanco", "diario", "", "Zapatero, balda 2"],
  ["Pañuelo de seda rosa", "accessory", "rosa", "regalo", "", ""],
];

export function createStore({ onUser, onItems }) {
  let next = sample.length;
  let about = "";
  let items = sample.map(([name, type, color, tags, season, place, favorite], i) => ({
    id: `d${i}`, name, type, color, tags, season, place, favorite: !!favorite,
    imageUrl: null, addedAt: `2026-01-0${9 - i}`,
  }));
  const emit = () => onItems(items);
  queueMicrotask(() => {
    onUser({ anonymous: true, demo: true });
    emit();
  });
  return {
    async save(data, photo, existing) {
      const image = photo ? { imageUrl: URL.createObjectURL(photo) } : {};
      items = existing
        ? items.map((i) => (i.id === existing.id ? { ...i, ...data, ...image } : i))
        : [...items, { imageUrl: null, ...data, ...image, id: `d${next++}`, addedAt: new Date().toISOString() }];
      emit();
    },
    async remove(item) {
      items = items.filter((i) => i.id !== item.id);
      emit();
    },
    getProfile: async () => about,
    setProfile: async (value) => { about = value; },
    linkGoogle: async () => { throw new Error("En modo de prueba no hay cuentas."); },
    signOut: async () => {},
    async suggest({ baseId, wardrobe }) {
      const pick = (type) => wardrobe.find((i) => i.type === type && i.id !== baseId);
      const chosen = wardrobe.find((i) => i.id === baseId);
      const rest = ["top", "bottom", "shoes", "coat"].filter((t) => t !== chosen?.type).map(pick);
      return {
        outfits: [{
          title: "Ejemplo de outfit",
          itemIds: [chosen, ...rest].filter(Boolean).map((i) => i.id),
          why: "Texto de ejemplo: en modo de prueba no se consulta a la IA.",
          tip: "",
        }],
        sources: [],
      };
    },
  };
}
