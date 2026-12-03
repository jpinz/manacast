import { parseOverlayState } from "../overlayState";
import { formatPrice, preferredPriceCurrency, type CardInfo } from "../scryfall";
import { PREVIOUS_CARD_COUNT_RANGE, type Currency } from "../settings";

export interface HistoryEntry {
  id: string;
  card: CardInfo;
  addedAt: string;
}

export interface ScannedHistoryEntry {
  id: string;
  cardId: string;
}

export const HISTORY_STORAGE_KEY = "mtg-scanner:history";

export function parseHistory(raw: string | null): HistoryEntry[] {
  if (raw === null) return [];
  const entries: unknown = JSON.parse(raw);
  if (!Array.isArray(entries)) throw new Error("Invalid saved history");
  return entries.map((entry: unknown) => {
    if (typeof entry !== "object" || entry === null) throw new Error("Invalid saved history entry");
    const value = entry as Record<string, unknown>;
    const state = parseOverlayState({ card: value.card, confidence: null });
    if (typeof value.id !== "string" || !value.id || typeof value.addedAt !== "string"
      || !Number.isFinite(Date.parse(value.addedAt)) || !state?.card) throw new Error("Invalid saved history entry");
    return { id: value.id, card: state.card, addedAt: value.addedAt };
  });
}

export function replaceHistoryCard(entry: HistoryEntry, card: CardInfo): HistoryEntry {
  return {
    ...entry,
    card: entry.card.assumedFoil && card.foilAvailable ? { ...card, assumedFoil: true } : card,
  };
}

export function removeHistoryEntries(entries: readonly HistoryEntry[], ids: readonly string[]): HistoryEntry[] {
  const removed = new Set(ids);
  return entries.filter((entry) => !removed.has(entry.id));
}

/**
 * Puts removed entries back where they were in `before`, keeping entries added
 * since then on top and any edits made since then to the surviving entries.
 */
export function restoreHistoryEntries(
  current: readonly HistoryEntry[],
  before: readonly HistoryEntry[],
  ids: readonly string[],
): HistoryEntry[] {
  const restored = new Set(ids);
  const currentById = new Map(current.map((entry) => [entry.id, entry]));
  const beforeIds = new Set(before.map((entry) => entry.id));
  const added = current.filter((entry) => !beforeIds.has(entry.id));
  const kept = before.flatMap((entry) => {
    const now = currentById.get(entry.id);
    if (now) return [now];
    return restored.has(entry.id) ? [entry] : [];
  });
  return [...added, ...kept];
}

export function previousCards(
  entries: readonly HistoryEntry[],
  displayedCard: CardInfo | null,
  scanned: ScannedHistoryEntry | null,
): CardInfo[] {
  const currentEntryId = displayedCard && scanned && displayedCard.id === scanned.cardId ? scanned.id : null;
  const cards: CardInfo[] = [];
  for (const entry of entries) {
    if (entry.id === currentEntryId) continue;
    cards.push(entry.card);
    if (cards.length === PREVIOUS_CARD_COUNT_RANGE.max) break;
  }
  return cards;
}

export function highestValueCard(entries: readonly HistoryEntry[], currency: Currency): CardInfo | null {
  let highest: CardInfo | null = null;
  let highestAmount = -Infinity;
  for (const { card } of entries) {
    const price = formatPrice(card, currency);
    if (!price) continue;
    const amount = Number(card.prices[price.currency]);
    if (amount >= 0 && amount > highestAmount) {
      highest = card;
      highestAmount = amount;
    }
  }
  return highest;
}

export function summarizeHistory(entries: readonly HistoryEntry[], currency: Currency) {
  let cents = 0;
  let missing = 0;
  let fallback = 0;
  for (const { card } of entries) {
    const price = formatPrice(card, currency);
    if (!price) {
      missing += 1;
    } else {
      cents += Math.round(Number(card.prices[price.currency]) * 100);
      if (price.currency !== preferredPriceCurrency(card, currency)) fallback += 1;
    }
  }
  const amount = (cents / 100).toFixed(2);
  const text = currency.startsWith("usd") ? `$${amount}` : currency.startsWith("eur") ? `€${amount}` : `${amount} TIX`;
  return { text, missing, fallback, count: entries.length };
}
