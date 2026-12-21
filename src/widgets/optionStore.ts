import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { isStringList, type OptionValue, type OptionValues, type WidgetOption } from "./options";

/** Encrypts secrets; Electron's safeStorage fits. */
export interface Cipher {
  isAsyncEncryptionAvailable(): Promise<boolean>;
  encryptStringAsync(plain: string): Promise<Buffer>;
  decryptStringAsync(encrypted: Buffer): Promise<{ result: string }>;
}

/** Secrets are stored as { encrypted: base64 } so they can't be mistaken for plain text. */
type Stored = OptionValue | { encrypted: string };
type StoredFile = Record<string, Record<string, Stored>>;

export interface OptionStore {
  /** Every value, with secrets decrypted: only for the widget's data provider. */
  values(widgetId: string, options: WidgetOption[]): Promise<OptionValues>;
  /** The same for the menu, where a secret that is set is just `true`. */
  summary(widgetId: string, options: WidgetOption[]): OptionValues;
  /** `undefined` goes back to the default (or, for a secret, removes it). */
  set(widgetId: string, option: WidgetOption, value: OptionValue | undefined): Promise<void>;
}

export function createOptionStore(file: string, cipher: Cipher): OptionStore {
  const read = (): StoredFile => {
    try {
      const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
      return typeof parsed === "object" && parsed !== null ? (parsed as StoredFile) : {};
    } catch {
      return {}; // missing or corrupt: nothing is set
    }
  };

  const write = (all: StoredFile): void => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(`${file}.tmp`, JSON.stringify(all, null, 2), { mode: 0o600 });
    renameSync(`${file}.tmp`, file);
  };

  const encryptedSecrets = (widgetId: string, options: WidgetOption[]): [string, string][] => {
    const saved = new Map(Object.entries(read()[widgetId] ?? {}));
    return options.filter((o) => o.type === "secret").flatMap((o): [string, string][] => {
      const stored = saved.get(o.key);
      return typeof stored === "object" && stored !== null && "encrypted" in stored ? [[o.key, stored.encrypted]] : [];
    });
  };

  const plainValues = (widgetId: string, options: WidgetOption[]): OptionValues => {
    const saved = new Map(Object.entries(read()[widgetId] ?? {}));
    const values: OptionValues = {};
    for (const option of options) {
      if (option.type === "secret") continue;
      const stored = saved.get(option.key);
      if (option.type === "choices") {
        if (isStringList(stored)) values[option.key] = stored;
        continue;
      }
      values[option.key] = typeof stored === typeof option.default ? (stored as OptionValue) : option.default;
    }
    return values;
  };

  return {
    async values(widgetId, options) {
      const values = plainValues(widgetId, options);
      for (const [key, encrypted] of encryptedSecrets(widgetId, options)) {
        try {
          values[key] = (await cipher.decryptStringAsync(Buffer.from(encrypted, "base64"))).result;
        } catch {
          // e.g. the Keychain key has gone: leave it unset, so the user is asked for it again
        }
      }
      return values;
    },
    summary(widgetId, options) {
      const set = encryptedSecrets(widgetId, options).map(([key]) => [key, true]);
      return { ...plainValues(widgetId, options), ...Object.fromEntries(set) };
    },
    async set(widgetId, option, value) {
      let stored: Stored | undefined = value;
      if (value !== undefined && option.type === "secret") {
        if (!(await cipher.isAsyncEncryptionAvailable())) {
          throw new Error("Secure storage is not available, so this was not saved");
        }
        stored = { encrypted: (await cipher.encryptStringAsync(String(value))).toString("base64") };
      }
      const all = read();
      const saved = { ...all[widgetId] };
      if (stored === undefined) delete saved[option.key];
      else saved[option.key] = stored;
      write({ ...all, [widgetId]: saved });
    },
  };
}
