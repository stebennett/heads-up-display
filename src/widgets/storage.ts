import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/** Where a store keeps its text: a file for the real app, memory for a development run. */
export interface Storage {
  /** The saved text, or undefined if nothing is saved (or it can't be read). */
  read(): string | undefined;
  /** Save the text; `undefined` removes it. */
  write(text: string | undefined): void;
}

/** A file only the user can read, replaced in one step so a crash can't leave half of it. */
export function fileStorage(file: string): Storage {
  return {
    read() {
      try {
        return readFileSync(file, "utf8");
      } catch {
        return undefined;
      }
    },
    write(text) {
      if (text === undefined) {
        rmSync(file, { force: true });
        return;
      }
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(`${file}.tmp`, text, { mode: 0o600 });
      renameSync(`${file}.tmp`, file);
    },
  };
}

/** Kept only while the app runs: nothing is read from or written to disk. */
export function memoryStorage(): Storage {
  let saved: string | undefined;
  return {
    read: () => saved,
    write(text) {
      saved = text;
    },
  };
}
