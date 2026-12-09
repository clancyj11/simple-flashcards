import { DEFAULT_SETTINGS, Settings } from "../src/types";

export function settings(patch: Partial<Settings> = {}): Settings {
  return { ...DEFAULT_SETTINGS, ...patch };
}

/** Join lines into a note, so tests can write indentation explicitly. */
export function note(...lines: string[]): string {
  return lines.join("\n");
}
