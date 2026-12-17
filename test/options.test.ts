import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { buildWidgetMenus } from "../src/menu";
import { parseManifest } from "../src/widgets/manifest";
import { parseOptions, type WidgetOption } from "../src/widgets/options";
import { createOptionStore } from "../src/widgets/optionStore";

const token: WidgetOption = { key: "apiToken", label: "API token", type: "secret" };
const city: WidgetOption = { key: "city", label: "City", type: "text", default: "London" };
const loud: WidgetOption = { key: "loud", label: "Loud", type: "toggle", default: false };

describe("parseOptions", () => {
  it("accepts each type and fills in defaults", () => {
    const r = parseOptions([
      { key: "apiToken", label: "API token", type: "secret", help: "Find it in settings" },
      { key: "city", label: "City", type: "text" },
      { key: "loud", label: "Loud", type: "toggle", default: true },
    ]);
    expect(r).toEqual({ ok: true, options: [
      { key: "apiToken", label: "API token", type: "secret", help: "Find it in settings" },
      { key: "city", label: "City", type: "text", default: "" },
      { key: "loud", label: "Loud", type: "toggle", default: true },
    ] });
    expect(parseOptions(undefined)).toEqual({ ok: true, options: [] });
  });

  it.each([
    [{}, "list"],
    [[null], "object"],
    [[{ key: "__proto__", label: "x", type: "text" }], "key"],
    [[{ key: "a", type: "text" }], "label"],
    [[{ key: "a", label: "x", type: "number" }], "type"],
    [[{ key: "a", label: "x", type: "toggle", default: "yes" }], "default"],
    [[{ key: "a", label: "x", type: "secret", default: "hunter2" }], "default"],
    [[{ key: "a", label: "x", type: "text" }, { key: "a", label: "y", type: "text" }], "twice"],
  ])("rejects %j", (raw, mention) => {
    const r = parseOptions(raw);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(mention);
  });

  it("is part of the manifest, and needs a main.js to receive the values", () => {
    const options = [{ key: "city", label: "City", type: "text" }];
    expect(parseManifest({ id: "a", name: "A", main: "main.js", options }))
      .toMatchObject({ ok: true, manifest: { options: [{ key: "city", default: "" }] } });
    expect(parseManifest({ id: "a", name: "A", options })).toMatchObject({ ok: false, error: expect.stringContaining("main") });
    expect(parseManifest({ id: "a", name: "A", main: "main.js", options: "x" }).ok).toBe(false);
  });
});

describe("option store", () => {
  const cipher = {
    isAsyncEncryptionAvailable: async () => true,
    encryptStringAsync: async (s: string) => Buffer.from([...s].reverse().join("")),
    decryptStringAsync: async (b: Buffer) => ({ result: [...b.toString()].reverse().join("") }),
  };
  const newFile = () => join(mkdtempSync(join(tmpdir(), "hud-options-")), "nested", "options.json");

  it("gives defaults, and no secret, until something is set", async () => {
    expect(await createOptionStore(newFile(), cipher).values("w", [token, city, loud])).toEqual({ city: "London", loud: false });
  });

  it("remembers values per widget and can forget them", async () => {
    const file = newFile();
    const store = createOptionStore(file, cipher);
    await store.set("w", token, "abc123");
    await store.set("w", city, "Leeds");
    await store.set("w", loud, true);
    const reopened = createOptionStore(file, cipher);
    expect(await reopened.values("w", [token, city, loud])).toEqual({ apiToken: "abc123", city: "Leeds", loud: true });
    expect(await reopened.values("other", [token, city])).toEqual({ city: "London" });
    await reopened.set("w", token, undefined);
    await reopened.set("w", city, undefined);
    expect(await reopened.values("w", [token, city, loud])).toEqual({ city: "London", loud: true });
  });

  it("tells the menu that a secret is set, without revealing it", async () => {
    const store = createOptionStore(newFile(), cipher);
    expect(store.summary("w", [token, city])).toEqual({ city: "London" });
    await store.set("w", token, "abc123");
    expect(store.summary("w", [token, city])).toEqual({ apiToken: true, city: "London" });
  });

  it("never writes a secret as plain text, and keeps the file private", async () => {
    const file = newFile();
    await createOptionStore(file, cipher).set("w", token, "abc123");
    expect(readFileSync(file, "utf8")).not.toContain("abc123");
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });

  it("refuses to save a secret it cannot encrypt", async () => {
    const file = newFile();
    const store = createOptionStore(file, { ...cipher, isAsyncEncryptionAvailable: async () => false });
    await expect(store.set("w", token, "abc123")).rejects.toThrow("not saved");
    expect(await store.values("w", [token])).toEqual({});
  });

  it("treats a corrupt file, an undecryptable secret or a wrong type as not set", async () => {
    const file = newFile();
    const store = createOptionStore(file, { ...cipher, decryptStringAsync: async () => { throw new Error("no key"); } });
    await store.set("w", token, "abc123");
    expect(await store.values("w", [token])).toEqual({});
    writeFileSync(file, JSON.stringify({ w: { city: 5, loud: "yes", apiToken: "plain" } }));
    expect(await store.values("w", [token, city, loud])).toEqual({ city: "London", loud: false });
    writeFileSync(file, "{oops");
    expect(await store.values("w", [city])).toEqual({ city: "London" });
  });
});

describe("buildWidgetMenus", () => {
  const handlers = () => ({ onEdit: vi.fn(), onSet: vi.fn() });
  const widget = (values = {}) => ({ id: "w", name: "Weather", options: [token, city, loud], values });

  it("adds nothing when no widget has options", () => {
    expect(buildWidgetMenus([{ id: "w", name: "W", options: [], values: {} }], handlers())).toEqual([]);
  });

  it("gives each widget a submenu showing what is set", () => {
    const unset = buildWidgetMenus([widget({ city: "London", loud: false })], handlers());
    expect(unset.map((i) => i.label)).toEqual([undefined, "Weather"]);
    expect(unset[1].submenu?.map((i) => [i.label, i.type, i.checked])).toEqual([
      ["Set API token…", undefined, undefined],
      ["City: London…", undefined, undefined],
      ["Loud", "checkbox", false],
    ]);
    const set = buildWidgetMenus([widget({ apiToken: true, city: "", loud: true })], handlers());
    expect(set[1].submenu?.map((i) => i.label)).toEqual(["Change API token…", "Remove API token", "City…", "Loud"]);
  });

  it("edits, removes and toggles", () => {
    const h = handlers();
    const items = buildWidgetMenus([widget({ apiToken: true, city: "London", loud: true })], h)[1].submenu!;
    items.forEach((i) => i.click?.());
    expect(h.onEdit.mock.calls).toEqual([["w", token], ["w", city]]);
    expect(h.onSet.mock.calls).toEqual([["w", token, undefined], ["w", loud, false]]);
  });
});
