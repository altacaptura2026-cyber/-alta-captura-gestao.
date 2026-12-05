export function matchesSearch(text: string, query: string): boolean {
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
  const term = normalize(query);
  if (!term) return true;
  if (/^[+\d\s().-]+$/.test(term) && term.replace(/\D/g, "").length >= 4) {
    return text.replace(/\D/g, "").includes(term.replace(/\D/g, ""));
  }
  return normalize(text).includes(term);
}
