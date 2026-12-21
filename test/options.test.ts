import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { buildWidgetMenus } from "../src/menu";
import { parseManifest } from "../src/widgets/manifest";
import { parseOptions, type WidgetOption } from "../src/widgets/options";
import { createOptionStore, noCipher } from "../src/widgets/optionStore";
import { fileStorage, memoryStorage } from "../src/widgets/storage";

const token: WidgetOption = { key: "apiToken", label: "API token", type: "secret" };
const city: WidgetOption = { key: "city", label: "City", type: "text", default: "London" };
const loud: WidgetOption = { key: "loud", label: "Loud", type: "toggle", default: false };
const feeds: WidgetOption = { key: "feeds", label: "Feeds", type: "choices" };

describe("parseOptions", () => {
  it("accepts each type and fills in defaults", () => {
    const r = parseOptions([
      { key: "apiToken", label: "API token", type: "secret", help: "Find it in settings" },
      { key: "city", label: "City", type: "text" },
      { key: "loud", label: "Loud", type: "toggle", default: true },
      feeds,
    ]);
    expect(r).toEqual({ ok: true, options: [
      { key: "apiToken", label: "API token", type: "secret", help: "Find it in settings" },
      { key: "city", label: "City", type: "text", default: "" },
      { key: "loud", label: "Loud", type: "toggle", default: true },
      { key: "feeds", label: "Feeds", type: "choices" },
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
    [[{ key: "a", label: "x", type: "choices", default: ["b"] }], "default"],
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
    expect(await createOptionStore(fileStorage(newFile()), cipher).values("w", [token, city, loud])).toEqual({ city: "London", loud: false });
  });

  it("remembers values per widget and can forget them", async () => {
    const file = newFile();
    const store = createOptionStore(fileStorage(file), cipher);
    await store.set("w", token, "abc123");
    await store.set("w", city, "Leeds");
    await store.set("w", loud, true);
    const reopened = createOptionStore(fileStorage(file), cipher);
    expect(await reopened.values("w", [token, city, loud])).toEqual({ apiToken: "abc123", city: "Leeds", loud: true });
    expect(await reopened.values("other", [token, city])).toEqual({ city: "London" });
    await reopened.set("w", token, undefined);
    await reopened.set("w", city, undefined);
    expect(await reopened.values("w", [token, city, loud])).toEqual({ city: "London", loud: true });
  });

  it("keeps choices as a list, tells none from not chosen, and ignores a damaged list", async () => {
    const file = newFile();
    const store = createOptionStore(fileStorage(file), cipher);
    expect(await store.values("w", [feeds])).toEqual({});
    await store.set("w", feeds, ["a", "b"]);
    expect(await store.values("w", [feeds])).toEqual({ feeds: ["a", "b"] });
    await store.set("w", feeds, []);
    expect(store.summary("w", [feeds])).toEqual({ feeds: [] });
    writeFileSync(file, JSON.stringify({ w: { feeds: ["a", 5] } }));
    expect(await store.values("w", [feeds])).toEqual({});
  });

  it("tells the menu that a secret is set, without revealing it", async () => {
    const store = createOptionStore(fileStorage(newFile()), cipher);
    expect(store.summary("w", [token, city])).toEqual({ city: "London" });
    await store.set("w", token, "abc123");
    expect(store.summary("w", [token, city])).toEqual({ apiToken: true, city: "London" });
  });

  it("never writes a secret as plain text, and keeps the file private", async () => {
    const file = newFile();
    await createOptionStore(fileStorage(file), cipher).set("w", token, "abc123");
    expect(readFileSync(file, "utf8")).not.toContain("abc123");
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });

  it("refuses to save a secret it cannot encrypt", async () => {
    const file = newFile();
    const store = createOptionStore(fileStorage(file), { ...cipher, isAsyncEncryptionAvailable: async () => false });
    await expect(store.set("w", token, "abc123")).rejects.toThrow("not saved");
    expect(await store.values("w", [token])).toEqual({});
  });

  it("can be kept in memory, apart from the saved options and off the disk", async () => {
    const file = newFile();
    await createOptionStore(fileStorage(file), cipher).set("w", city, "Leeds");
    const memory = createOptionStore(memoryStorage(), noCipher);
    expect(await memory.values("w", [token, city])).toEqual({ city: "London" });
    await memory.set("w", token, "abc123");
    await memory.set("w", city, "York");
    expect(await memory.values("w", [token, city])).toEqual({ apiToken: "abc123", city: "York" });
    expect(memory.summary("w", [token])).toEqual({ apiToken: true });
    expect(await createOptionStore(fileStorage(file), cipher).values("w", [token, city])).toEqual({ city: "Leeds" });
    expect(await createOptionStore(memoryStorage(), noCipher).values("w", [city])).toEqual({ city: "London" });
  });

  it("treats a corrupt file, an undecryptable secret or a wrong type as not set", async () => {
    const file = newFile();
    const store = createOptionStore(fileStorage(file), { ...cipher, decryptStringAsync: async () => { throw new Error("no key"); } });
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

  describe("choices", () => {
    const entries = [
      { value: "a", label: "Work", group: "Exchange" },
      { value: "b", label: "Home", group: "iCloud" },
      { value: "c", label: "Team", group: "Exchange" },
    ];
    const submenu = (h: ReturnType<typeof handlers>, values = {}, choices: Record<string, typeof entries> | undefined = { feeds: entries }) =>
      buildWidgetMenus([{ id: "w", name: "W", options: [feeds], values, choices }], h)[1].submenu![0].submenu!;
    const ticked = (items: ReturnType<typeof submenu>) => items.filter((i) => i.checked).map((i) => i.label);
    const click = (items: ReturnType<typeof submenu>, label: string) => items.find((i) => i.label === label)!.click!();

    it("lists entries by group, all ticked until the user chooses", () => {
      const items = submenu(handlers());
      expect(items.map((i) => i.label ?? "-")).toEqual(["All", "-", "Exchange", "Work", "Team", "-", "iCloud", "Home"]);
      expect(ticked(items)).toEqual(["All", "Work", "Team", "Home"]);
      expect(ticked(submenu(handlers(), { feeds: ["b"] }))).toEqual(["Home"]);
    });
    it("ticks and unticks, keeping choices that are not listed at the moment", () => {
      const h = handlers();
      click(submenu(h), "Home");
      click(submenu(h, { feeds: ["offline", "a"] }), "Home");
      click(submenu(h, { feeds: ["a"] }), "Work");
      click(submenu(h, { feeds: ["a"] }), "All");
      expect(h.onSet.mock.calls.map((c) => c[2])).toEqual([["a", "c"], ["offline", "a", "b"], [], undefined]);
    });
    it("says so when the widget has not supplied any", () => {
      expect(submenu(handlers(), {}, {})).toEqual([{ label: "Nothing to choose from yet", enabled: false }]);
    });
  });

  it("edits, removes and toggles", () => {
    const h = handlers();
    const items = buildWidgetMenus([widget({ apiToken: true, city: "London", loud: true })], h)[1].submenu!;
    for (const i of items) i.click?.();
    expect(h.onEdit.mock.calls).toEqual([["w", token], ["w", city]]);
    expect(h.onSet.mock.calls).toEqual([["w", token, undefined], ["w", loud, false]]);
  });
});
