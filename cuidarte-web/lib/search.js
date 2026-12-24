export function normalizeSearch(value) {
  return String(value ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLocaleLowerCase("es-AR");
}
