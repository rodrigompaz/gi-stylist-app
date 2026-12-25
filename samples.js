/**
 * Prendas de ejemplo: se ven mientras el armario está vacío y en el modo de prueba (?demo). Nunca se guardan.
 * Fotos gratuitas de Unsplash (https://unsplash.com/license); el último dato es su página: unsplash.com/photos/<id>.
 */
export const SAMPLES = [
  ["Jersey de punto marrón", "top", "marron", "suave, diario", "invierno", "Cómoda, cajón 2", "jersey-marron", "g3AwbdZut70", true],
  ["Abrigo gris de espiga", "coat", "gris", "elegante, oficina", "invierno", "Armario pasillo", "abrigo-gris", "pvCjWi5bATg", true],
  ["Vaqueros negros", "bottom", "negro", "casual, diario", "", "Cómoda, cajón 3", "vaqueros-negros", "h6PKsr0wDH4"],
  ["Bolso de piel marrón", "accessory", "marron", "oficina, diario", "", "Estante de la entrada", "bolso-marron", "IFlg3kFbR0E"],
  ["Top lencero negro", "top", "negro", "encaje, noche, fiesta", "verano", "Cómoda, cajón 1", "top-negro", "2122jrt79G8"],
  ["Sandalias plateadas de tacón", "shoes", "plateado", "fiesta, boda", "verano", "Zapatero, balda 1", "tacones-plateados", "II0C5gsfxlc"],
  ["Gabardina beige", "coat", "beige", "clásico, lluvia", "entretiempo", "Armario pasillo", "gabardina-beige", "_Ssh8Z8ENQM"],
  ["Falda de tul marrón", "bottom", "marron", "romántico, cena", "entretiempo", "Armario dormitorio, barra izquierda", "falda-marron", "1PKjyPsH8sw"],
  ["Poncho crema con flecos", "top", "beige", "ganchillo, playa", "entretiempo", "Armario dormitorio, barra derecha", "poncho-crema", "p8Drpg_duLw"],
  ["Zapatillas blancas", "shoes", "blanco", "cómodo, diario", "", "Zapatero, balda 2", "zapatillas-blancas", "XZ3EmAIWuz0"],
  ["Jersey morado de punto", "top", "violeta", "suave, oficina", "invierno", "Cómoda, cajón 2", "jersey-morado", "HDsXgLf4w5Q"],
  ["Vestido blanco sin tirantes", "dress", "blanco", "fiesta, elegante", "verano", "Armario dormitorio, barra izquierda", "vestido-blanco", "pHA6KL_HpoE"],
].map(([name, type, color, tags, season, place, photo, , favorite], i) => ({
  id: `ejemplo-${i}`, name, type, color, tags, season, place, favorite: !!favorite,
  imageUrl: `ejemplos/${photo}.jpg`, addedAt: `2026-01-${28 - i}`,
}));
