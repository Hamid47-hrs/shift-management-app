function normalizeName(value: string) {
  return value.normalize("NFKC").toLowerCase()
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u064b-\u065f]|\u0670/gu, "")
    .replace(/[\s\u0640\u200c\u200d]/gu, "");
}

export function filterNurses<T extends { name: string }>(nurses: T[], query: string) {
  const needle = normalizeName(query);
  return needle ? nurses.filter((nurse) => normalizeName(nurse.name).includes(needle)) : nurses;
}
