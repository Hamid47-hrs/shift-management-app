export function personnelTitle(jobTitle: string | null, fallback: string) {
  return jobTitle?.trim() || fallback;
}
