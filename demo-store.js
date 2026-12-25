// Modo de prueba (?demo): prendas de ejemplo en memoria, sin Firebase ni IA.
import { SAMPLES } from "./samples.js";

export function createStore({ onUser, onItems }) {
  let next = 0;
  let about = "";
  let items = [...SAMPLES];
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
    async recognize({ files }) {
      const common = { type: "top", color: "azul", season: "", tags: "prueba", emailImage: 0 };
      return {
        items: [
          { ...common, name: "Prenda de prueba 1", photo: files.length ? 1 : 0, box: [0, 0, 1000, 500] },
          { ...common, name: "Prenda de prueba 2", photo: 0, box: null },
        ],
      };
    },
    fetchImage: async () => { throw new Error("En modo de prueba no se descargan fotos."); },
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
