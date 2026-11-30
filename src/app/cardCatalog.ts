import type { MtgJsonClient } from "../mtgjson";
import type { ScryfallClient } from "../scryfall";
import type { CatalogSpec } from "./scannerController";

export interface CatalogCardIdSources {
  scryfall: Pick<ScryfallClient, "searchCardIds">;
  mtgjson: Pick<MtgJsonClient, "collectorBoosterCardIds">;
}

export async function resolveCatalogCardIds(
  catalog: CatalogSpec,
  sources: CatalogCardIdSources,
  signal: AbortSignal,
): Promise<string[]> {
  if (catalog.booster !== "collector") {
    return sources.scryfall.searchCardIds(catalog.query, catalog.setCodes, signal);
  }

  const boosterIds = await sources.mtgjson.collectorBoosterCardIds(catalog.setCodes, signal);
  if (!catalog.query.trim()) return boosterIds;

  const queryIds = new Set(await sources.scryfall.searchCardIds(catalog.query, [], signal));
  const matchingIds = boosterIds.filter((id) => queryIds.has(id));
  if (matchingIds.length === 0) throw new Error("No cards match the collector booster and Scryfall query");
  return matchingIds;
}
