/** Prendas de ejemplo: se ven mientras el armario está vacío y en el modo de prueba (?demo). Nunca se guardan. */
export const SAMPLES = [
  ["Falda de cuero negra", "bottom", "negro", "rockero, noche", "", "Armario dormitorio, barra izquierda", true],
  ["Jersey de lana celeste", "top", "celeste", "suave, oficina", "invierno", "Cómoda, cajón 2"],
  ["Abrigo largo gris", "coat", "gris", "elegante", "invierno", "Armario pasillo"],
  ["Vestido midi violeta", "dress", "violeta", "boda, fiesta", "entretiempo", "Armario pasillo", true],
  ["Camisa blanca de lino", "top", "blanco", "básico", "verano", "Armario dormitorio, barra derecha"],
  ["Vaqueros rectos", "bottom", "azul", "casual, diario", "", "Cómoda, cajón 3"],
  ["Botines negros", "shoes", "negro", "tacón bajo", "invierno", "Zapatero, balda 1"],
  ["Bolso de piel marrón", "accessory", "marron", "diario", "", "Estante de la entrada"],
  ["Gabardina beige", "coat", "beige", "clásico, lluvia", "entretiempo", "Armario pasillo"],
  ["Falda midi verde", "bottom", "verde", "oficina", "entretiempo", "Armario dormitorio, barra izquierda"],
  ["Zapatillas blancas", "shoes", "blanco", "diario", "", "Zapatero, balda 2"],
  ["Vestido rojo", "dress", "rojo", "cena, fiesta", "verano", "Armario pasillo"],
].map(([name, type, color, tags, season, place, favorite], i) => ({
  id: `ejemplo-${i}`, name, type, color, tags, season, place, favorite: !!favorite,
  imageUrl: null, addedAt: `2026-01-${28 - i}`,
}));
