interface MtgJsonClientOptions {
  fetch?: typeof fetch;
  baseUrl?: string;
}

interface MtgJsonSet {
  cards: unknown[];
  booster?: unknown;
}

interface CollectorBoosterConfig {
  boosters: unknown[];
  sheets: Record<string, unknown>;
  sourceSetCodes: string[];
}

function asObject(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? value as Record<string, unknown> : null;
}

function parseSet(json: unknown): MtgJsonSet {
  const data = asObject(asObject(json)?.data);
  if (!data || !Array.isArray(data.cards)) {
    throw new Error("Invalid MTGJSON set response");
  }
  return { cards: data.cards, booster: data.booster };
}

function parseCollectorConfig(name: string, value: unknown): CollectorBoosterConfig {
  const config = asObject(value);
  const sheets = asObject(config?.sheets);
  if (!config || !Array.isArray(config.boosters) || !sheets || !Array.isArray(config.sourceSetCodes)
    || !config.sourceSetCodes.every((code) => typeof code === "string")) {
    throw new Error(`Invalid MTGJSON collector booster data for ${name}`);
  }
  return {
    boosters: config.boosters,
    sheets,
    sourceSetCodes: config.sourceSetCodes,
  };
}

function collectorConfigs(set: MtgJsonSet, setCode: string): CollectorBoosterConfig[] {
  const configs = asObject(set.booster);
  if (!configs) return [];
  return Object.entries(configs)
    .filter(([name, value]) => {
      const configName = asObject(value)?.name;
      return name.toLowerCase().includes("collector")
        || (typeof configName === "string" && configName.toLowerCase().includes("collector"));
    })
    .map(([name, value]) => parseCollectorConfig(`${setCode}/${name}`, value));
}

function collectorCardUuids(config: CollectorBoosterConfig, setCode: string): Set<string> {
  const uuids = new Set<string>();
  for (const packValue of config.boosters) {
    const pack = asObject(packValue);
    const contents = asObject(pack?.contents);
    if (!pack || !contents) throw new Error(`Invalid MTGJSON collector booster pack for ${setCode}`);
    for (const [sheetName, sheetWeight] of Object.entries(contents)) {
      if (typeof sheetWeight !== "number") {
        throw new Error(`Invalid MTGJSON collector booster sheet weight for ${setCode}`);
      }
      if (sheetWeight <= 0) continue;

      const sheet = asObject(config.sheets[sheetName]);
      const cards = asObject(sheet?.cards);
      if (!sheet || !cards) throw new Error(`Invalid MTGJSON collector booster sheet "${sheetName}" for ${setCode}`);
      for (const [uuid, weight] of Object.entries(cards)) {
        if (typeof weight !== "number") {
          throw new Error(`Invalid MTGJSON collector booster card weight for ${setCode}`);
        }
        if (weight > 0) uuids.add(uuid);
      }
    }
  }
  return uuids;
}

export class MtgJsonClient {
  private readonly fetcher: typeof fetch;
  private readonly baseUrl: string;
  private readonly cache = new Map<string, MtgJsonSet>();

  constructor(options: MtgJsonClientOptions = {}) {
    this.fetcher = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.baseUrl = (options.baseUrl ?? "https://mtgjson.com/api/v5").replace(/\/+$/, "");
  }

  async collectorBoosterCardIds(setCodes: readonly string[], signal?: AbortSignal): Promise<string[]> {
    if (setCodes.length === 0) throw new Error("Provide a set code for a collector booster filter");
    if (setCodes.some((code) => !/^[a-z0-9]+$/i.test(code))) {
      throw new Error("Set codes must contain only letters and numbers");
    }

    const normalizedCodes = [...new Set(setCodes.map((code) => code.toUpperCase()))];
    const productSets = await Promise.all(normalizedCodes.map(async (code) => [code, await this.fetchSet(code, signal)] as const));
    const configs = productSets.flatMap(([code, set]) => {
      const matching = collectorConfigs(set, code);
      if (matching.length === 0) throw new Error(`MTGJSON has no collector booster data for set ${code}`);
      return matching.map((config) => ({ code, config }));
    });

    const sourceSetCodes = new Set(normalizedCodes);
    const cardUuids = new Set<string>();
    for (const { code, config } of configs) {
      for (const sourceCode of config.sourceSetCodes) {
        if (!/^[a-z0-9]+$/i.test(sourceCode)) {
          throw new Error(`Invalid MTGJSON source set code in collector booster data for ${code}`);
        }
        sourceSetCodes.add(sourceCode.toUpperCase());
      }
      for (const uuid of collectorCardUuids(config, code)) cardUuids.add(uuid);
    }

    const sourceSets = await Promise.all([...sourceSetCodes].map(async (code) => [code, await this.fetchSet(code, signal)] as const));
    const cardIds = new Set<string>();
    for (const [, set] of sourceSets) {
      for (const cardValue of set.cards) {
        const card = asObject(cardValue);
        const identifiers = asObject(card?.identifiers);
        if (typeof card?.uuid === "string" && cardUuids.has(card.uuid)
          && typeof identifiers?.scryfallId === "string" && identifiers.scryfallId.length > 0) {
          cardIds.add(identifiers.scryfallId);
        }
      }
    }

    if (cardIds.size === 0) throw new Error("MTGJSON collector booster data contained no Scryfall card IDs");
    return [...cardIds];
  }

  private async fetchSet(setCode: string, signal?: AbortSignal): Promise<MtgJsonSet> {
    const cached = this.cache.get(setCode);
    if (cached) return cached;

    const response = await this.fetcher(`${this.baseUrl}/${encodeURIComponent(setCode)}.json`, {
      headers: { Accept: "application/json" },
      ...(signal ? { signal } : {}),
    });
    if (!response.ok) throw new Error(`MTGJSON request failed with status ${response.status} for set ${setCode}`);

    const set = parseSet(await response.json());
    this.cache.set(setCode, set);
    return set;
  }
}
