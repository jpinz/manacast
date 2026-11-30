import { describe, expect, it, vi } from "vitest";
import { resolveCatalogCardIds } from "./cardCatalog";

describe("resolveCatalogCardIds", () => {
  it("intersects collector booster IDs with an optional Scryfall query", async () => {
    const sources = {
      mtgjson: { collectorBoosterCardIds: vi.fn(async () => ["print-1", "print-2"]) },
      scryfall: { searchCardIds: vi.fn(async () => ["print-2", "print-3"]) },
    };
    const signal = new AbortController().signal;

    await expect(resolveCatalogCardIds(
      { setCodes: ["woe"], booster: "collector", query: "t:creature" },
      sources,
      signal,
    )).resolves.toEqual(["print-2"]);
    expect(sources.mtgjson.collectorBoosterCardIds).toHaveBeenCalledWith(["woe"], signal);
    expect(sources.scryfall.searchCardIds).toHaveBeenCalledWith("t:creature", [], signal);
  });

  it("preserves the existing set and query search when collector filtering is off", async () => {
    const sources = {
      mtgjson: { collectorBoosterCardIds: vi.fn() },
      scryfall: { searchCardIds: vi.fn(async () => ["print-1"]) },
    };
    const signal = new AbortController().signal;

    await resolveCatalogCardIds({ setCodes: ["woe"], booster: "", query: "t:creature" }, sources, signal);
    expect(sources.scryfall.searchCardIds).toHaveBeenCalledWith("t:creature", ["woe"], signal);
    expect(sources.mtgjson.collectorBoosterCardIds).not.toHaveBeenCalled();
  });

  it("reports when a Scryfall query removes all collector booster cards", async () => {
    const sources = {
      mtgjson: { collectorBoosterCardIds: vi.fn(async () => ["print-1"]) },
      scryfall: { searchCardIds: vi.fn(async () => ["print-2"]) },
    };

    await expect(resolveCatalogCardIds(
      { setCodes: ["woe"], booster: "collector", query: "t:creature" },
      sources,
      new AbortController().signal,
    )).rejects.toThrow("No cards match the collector booster");
  });
});
