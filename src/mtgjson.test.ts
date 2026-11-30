import { describe, expect, it, vi } from "vitest";
import { MtgJsonClient } from "./mtgjson";

function response(json: unknown, ok = true, status = 200): Response {
  return { ok, status, json: async () => json } as Response;
}

function setJson(cards: unknown[], booster?: unknown) {
  return { data: { cards, booster } };
}

function card(uuid: string, scryfallId: string) {
  return { uuid, identifiers: { scryfallId } };
}

describe("MtgJsonClient", () => {
  it("resolves every card in collector pack sheets, including cards from source sets", async () => {
    const targetSet = setJson(
      [card("woe-uuid", "woe-print")],
      {
        collector: {
          sourceSetCodes: ["WOE", "MUL"],
          boosters: [{ contents: { rare: 1, bonus: 1 }, weight: 1 }],
          sheets: {
            rare: { cards: { "woe-uuid": 1 }, foil: true, totalWeight: 1 },
            bonus: { cards: { "mul-uuid": 1, "not-in-pack": 0 }, foil: false, totalWeight: 1 },
            unused: { cards: { "not-in-pack": 1 }, foil: false, totalWeight: 1 },
          },
        },
      },
    );
    const sourceSet = setJson([card("mul-uuid", "bonus-print")]);
    const fetcher = vi.fn<typeof fetch>((input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/WOE.json")) return Promise.resolve(response(targetSet));
      if (url.pathname.endsWith("/MUL.json")) return Promise.resolve(response(sourceSet));
      throw new Error(`Unexpected request: ${url}`);
    });
    const client = new MtgJsonClient({ fetch: fetcher });

    await expect(client.collectorBoosterCardIds(["woe"])).resolves.toEqual(["woe-print", "bonus-print"]);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("rejects sets without collector booster data instead of returning an unrestricted list", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response(setJson([])));
    const client = new MtgJsonClient({ fetch: fetcher });

    await expect(client.collectorBoosterCardIds(["woe"])).rejects.toThrow("no collector booster data for set WOE");
  });

  it("rejects an empty or invalid set-code filter before requesting data", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const client = new MtgJsonClient({ fetch: fetcher });

    await expect(client.collectorBoosterCardIds([])).rejects.toThrow("Provide a set code");
    await expect(client.collectorBoosterCardIds(["woe OR set:mom"])).rejects.toThrow("Set codes");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("surfaces fetch failures with the set and HTTP status", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response({}, false, 503));
    const client = new MtgJsonClient({ fetch: fetcher });

    await expect(client.collectorBoosterCardIds(["woe"])).rejects.toThrow("status 503 for set WOE");
  });
});
