/** Identify a notepad by its stored filename, including signed preview URLs. */
export function isJournalSketchAsset(pathOrName: string): boolean {
  let path = pathOrName.split(/[?#]/, 1)[0];
  try { path = decodeURIComponent(path); } catch { /* Keep a malformed URL harmless. */ }
  return /(?:^|\/)sketch-[^/]+\.png$/i.test(path);
}

/** Keep updates on the selected notepad without allowing another entry's file. */
export function journalSketchStoragePath(userId: string, entryId: string, existingPath?: string) {
  if (!existingPath) return `${userId}/${entryId}/sketch-${entryId}.png`;
  const prefix = `${userId}/${entryId}/`;
  const filename = existingPath.slice(prefix.length);
  if (!existingPath.startsWith(prefix) || !/^sketch-[^/?#]+\.png$/i.test(filename)) {
    throw new Error("The notepad does not belong to this journal entry.");
  }
  return existingPath;
}

/** A replaced notebook must not reopen an older cached PNG. */
export function refreshedSketchPreviewUrl(url: string | undefined) {
  return url ? `${url}${url.includes("?") ? "&" : "?"}notepad_updated=${Date.now()}` : undefined;
}
