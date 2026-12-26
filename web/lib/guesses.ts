import type { BoxAnswer, StateCode } from "./catalog";

/** What this browser has guessed, so nobody can guess again once they know. */
export type Guess = { chosen: StateCode; answer: BoxAnswer };
const KEY = "guesses";

function all(): Record<string, Guess> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
}

export const guessOf = (id: string): Guess | null => all()[id] ?? null;

export function rememberGuess(id: string, guess: Guess) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...all(), [id]: guess }));
  } catch {
    // Storage can be full or switched off. The answer still shows until the page is closed.
  }
}

/** "Right!" and how everyone else did. */
export function verdict({ chosen, answer }: Guess, nameOf: (code: StateCode) => string): string {
  const others = answer.guesses - 1;
  const start = answer.correct ? "You got it." : `You said ${nameOf(chosen)}.`;
  if (others < 1) return `${start} You're the first to guess.`;
  return `${start} ${answer.right_guesses} of ${answer.guesses} guesses were right.`;
}
