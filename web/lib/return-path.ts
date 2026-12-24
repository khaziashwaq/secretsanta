/**
 * Where someone was heading when we asked them to sign up. Kept in the browser because confirming
 * an email opens a new tab, which would otherwise lose it.
 */
const KEY = "return-path";
const DAY = 86_400_000;

export function rememberReturnPath(path: string): void {
  localStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() }));
}

export function returnPath(): string | null {
  try {
    const { path, at } = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return typeof path === "string" && Date.now() - at < DAY ? path : null;
  } catch {
    return null;
  }
}

/** Call on arrival. */
export function forgetReturnPath(path: string): void {
  if (returnPath() === path) localStorage.removeItem(KEY);
}
