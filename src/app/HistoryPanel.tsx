import { createEffect, createMemo, createSignal, For, onSettled, Show } from "solid-js";
import { formatPrice, ScryfallClient, type CardInfo } from "../scryfall";
import { CURRENCY_LABELS, type Currency } from "../settings";
import { replaceHistoryCard, summarizeHistory, type HistoryEntry } from "./history";

const timestampFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" });
const todayFormat = new Intl.DateTimeFormat(undefined, { timeStyle: "medium" });
const earlierFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function recordedLabel(iso: string) {
  const date = new Date(iso);
  return date.toDateString() === new Date().toDateString() ? todayFormat.format(date) : earlierFormat.format(date);
}

function printingLabel(card: CardInfo) {
  return `${card.setCode} #${card.collectorNumber} · ${card.setName}${card.assumedFoil ? " · Foil" : ""}`;
}

// Scryfall serves a 146px "small" rendition next to "normal"; a list thumbnail never needs more.
function thumbnailUrl(card: CardInfo) {
  return card.imageUrl?.replace("cards.scryfall.io/normal/", "cards.scryfall.io/small/") ?? null;
}

const THUMB = "card-thumb block aspect-[146/204] h-auto w-10 shrink-0 rounded-[0.15rem] bg-inset object-cover";
const HELP = "text-[0.8125rem] leading-relaxed text-subtle";
const ERROR = "text-[0.8125rem] leading-relaxed text-danger";
const CHECKBOX = "history-check size-[1.125rem] shrink-0 cursor-pointer appearance-none rounded-chip border border-control bg-inset bg-center bg-no-repeat checked:border-accent checked:bg-accent indeterminate:border-accent indeterminate:bg-accent";

function CardThumb(props: { card: CardInfo }) {
  return (
    <Show when={thumbnailUrl(props.card)} fallback={<span class={`${THUMB} border border-dashed border-control`} aria-hidden="true" />}>
      {(src) => <img class={THUMB} src={src()} alt="" width="146" height="204" loading="lazy" decoding="async" />}
    </Show>
  );
}

/** Set code and collector number as a chip; the set name truncates, with the full label as a tooltip. */
function PrintingLine(props: { card: CardInfo; class?: string }) {
  return (
    <span class={`history-printing flex min-w-0 items-center gap-2 text-[0.8125rem] text-muted ${props.class ?? ""}`} title={printingLabel(props.card)}>
      <span class="chip shrink-0 tabular-nums">{props.card.setCode} #{props.card.collectorNumber}</span>
      <span class="truncate">{props.card.setName}{props.card.assumedFoil ? " · Foil" : ""}</span>
    </span>
  );
}

export function HistoryPanel(props: {
  entries: readonly HistoryEntry[];
  currency: Currency;
  client: ScryfallClient;
  onAdd(card: CardInfo): void;
  onReplace(id: string, card: CardInfo): void;
  onRemove(ids: readonly string[]): void;
  onRestore(before: readonly HistoryEntry[], ids: readonly string[]): void;
}) {
  const [query, setQuery] = createSignal("");
  const [editingId, setEditingId] = createSignal<string | null>(null);
  const [searchOpen, setSearchOpen] = createSignal(false);
  const [results, setResults] = createSignal<CardInfo[]>([]);
  const [page, setPage] = createSignal(0);
  const [hasMore, setHasMore] = createSignal(false);
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [selectedIds, setSelectedIds] = createSignal<ReadonlySet<string>>(new Set());
  const [removal, setRemoval] = createSignal<{ before: readonly HistoryEntry[]; ids: readonly string[]; text: string } | null>(null);
  const selectedEntries = createMemo(() => {
    const selected = selectedIds();
    return props.entries.filter((entry) => selected.has(entry.id));
  });
  let selectAll: HTMLInputElement | undefined;
  let request: AbortController | undefined;
  let searched = "";
  let undoButton: HTMLButtonElement | undefined;

  createEffect(
    () => ({ selected: selectedEntries().length, total: props.entries.length }),
    ({ selected, total }) => {
      if (selectAll) selectAll.indeterminate = selected > 0 && selected < total;
    },
  );

  function selectEntry(id: string, checked: boolean) {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function removeEntries(ids: readonly string[]) {
    const removed = new Set(ids);
    const edited = editingId();
    if (edited !== null && removed.has(edited)) closeSearch();
    setSelectedIds((previous) => new Set([...previous].filter((id) => !removed.has(id))));
    const only = ids.length === 1 ? props.entries.find((entry) => entry.id === ids[0]) : undefined;
    setRemoval({ before: props.entries, ids, text: only ? `Removed ${only.card.name}.` : `Removed ${ids.length} cards.` });
    props.onRemove(ids);
    // The removed row took focus with it; keep keyboard users next to the way back.
    requestAnimationFrame(() => undoButton?.focus());
  }

  function undoRemoval() {
    const last = removal();
    if (!last) return;
    setRemoval(null);
    props.onRestore(last.before, last.ids);
    requestAnimationFrame(() => {
      const restored = [...document.querySelectorAll<HTMLElement>(".history-list [data-entry-id]")]
        .find((row) => last.ids.includes(row.dataset.entryId ?? ""));
      restored?.querySelector<HTMLInputElement>("input[type=checkbox]")?.focus();
    });
  }

  function deleteSelected() {
    const selected = selectedEntries();
    if (!selected.length || !window.confirm(`Delete ${selected.length} selected ${selected.length === 1 ? "card" : "cards"} from history?`)) return;
    removeEntries(selected.map((entry) => entry.id));
  }

  function clearHistory() {
    const entries = props.entries;
    if (!entries.length || !window.confirm(`Clear all ${entries.length} ${entries.length === 1 ? "card" : "cards"} from history?`)) return;
    removeEntries(entries.map((entry) => entry.id));
  }

  function openSearch(entry?: HistoryEntry) {
    request?.abort();
    setLoading(false);
    setEditingId(entry?.id ?? null);
    setQuery(entry?.card.name ?? "");
    setResults([]);
    setPage(0);
    setHasMore(false);
    setError(null);
    setSearchOpen(true);
  }

  function closeSearch() {
    request?.abort();
    setLoading(false);
    setSearchOpen(false);
  }

  async function search(nextPage = 1) {
    request?.abort();
    const controller = new AbortController();
    request = controller;
    if (nextPage === 1) {
      searched = query().trim();
      setResults([]);
      setPage(0);
      setHasMore(false);
    }
    setLoading(true);
    setError(null);
    try {
      const found = await props.client.searchPrintings(searched, nextPage, controller.signal);
      if (controller.signal.aborted) return;
      setResults((previous) => nextPage === 1 ? found.cards : [...previous, ...found.cards]);
      setPage(nextPage);
      setHasMore(found.hasMore);
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  onSettled(() => () => request?.abort());
  const summary = () => summarizeHistory(props.entries, props.currency);
  const resultCard = (card: CardInfo) => {
    const entry = props.entries.find((candidate) => candidate.id === editingId());
    return entry ? replaceHistoryCard(entry, card).card : card;
  };

  return (
    <section class="@container" aria-labelledby="history-heading">
      <div class="flex items-end justify-between gap-3 border-b border-line pb-4">
        <div>
          <h2 id="history-heading" class="text-xl leading-snug font-medium tracking-tight">Card history</h2>
          <p class="mt-1 text-sm text-muted tabular-nums">{summary().count} {summary().count === 1 ? "card" : "cards"} · <span class="font-medium text-accent">{summary().text}</span></p>
        </div>
        <button type="button" class="btn btn-secondary" onClick={() => openSearch()}>Add card</button>
      </div>
      <p class={`mt-3 ${HELP}`}>Prices use {CURRENCY_LABELS[props.currency]} with finish fallback.
        {props.currency !== "tix" && props.entries.some((entry) => entry.card.assumedFoil)
          && " Assumed-foil scans prefer foil prices."}
        {summary().missing > 0 && ` ${summary().missing} without a price.`}
        {summary().fallback > 0 && ` ${summary().fallback} using another finish.`}
      </p>
      <p class="flex flex-wrap items-center gap-3 text-sm text-fg has-[button]:mt-3" role="status">
        <Show when={removal()}>
          {(last) => (
            <>
              {last().text}
              <button ref={undoButton} type="button" class="btn btn-secondary btn-sm" onClick={undoRemoval}>Undo</button>
            </>
          )}
        </Show>
      </p>
      <Show when={searchOpen()}>
        <div class="mt-5 grid gap-3 rounded-box border border-line p-4">
          <h3 class="text-base font-medium">{editingId() ? "Replace printing" : "Add a printing"}</h3>
          <form class="grid gap-1.5" onSubmit={(event) => { event.preventDefault(); void search(); }}>
            <label class="field-label" for="history-query">Card name</label>
            <div class="flex gap-2">
              <input id="history-query" class="field" type="text" value={query()} onInput={(event) => setQuery(event.currentTarget.value)} placeholder="e.g. Sol Ring" required />
              <button class="btn btn-secondary" type="submit" disabled={loading()}>Search</button>
            </div>
          </form>
          <p class={HELP}>Search Scryfall and select the matching set and collector number.</p>
          <p class={ERROR} role="alert" hidden={!error()}>{error()}</p>
          <p class={HELP} role="status" hidden={!loading()} >Searching printings…</p>
          <ul class="grid max-h-80 overflow-auto empty:hidden [&_.card-thumb]:w-9">
            <For each={results()} keyed={(card) => card.id}>
              {(card) => (
                <li class="min-w-0 border-t border-line py-1 first:border-t-0">
                  <button type="button" class="flex w-full cursor-pointer items-center gap-3 rounded-control p-1.5 text-left transition-colors hover:bg-raised" onClick={() => {
                    const id = editingId();
                    if (id) props.onReplace(id, card());
                    else props.onAdd(card());
                    closeSearch();
                  }}>
                    <CardThumb card={card()} />
                    <span class="grid min-w-0 flex-1 gap-1 text-sm">
                      <strong class="font-medium">{card().name}</strong>
                      <PrintingLine card={resultCard(card())} />
                    </span>
                    <span class="text-sm font-medium whitespace-nowrap text-fg tabular-nums">{formatPrice(resultCard(card()), props.currency)?.text ?? "No price"}</span>
                  </button>
                </li>
              )}
            </For>
          </ul>
          <Show when={hasMore()}>
            <button type="button" class="btn btn-secondary justify-self-start" disabled={loading()} onClick={() => void search(page() + 1)}>More printings</button>
          </Show>
          <button type="button" class="btn btn-ghost justify-self-start" onClick={closeSearch}>Cancel</button>
        </div>
      </Show>
      <Show when={props.entries.length > 0} fallback={<p class="mt-6 text-sm leading-relaxed text-muted">Scanned cards appear here. You can also add a printing manually.</p>}>
        <div class="mt-4 flex flex-wrap items-center justify-between gap-3 pb-3">
          <label class="flex min-h-6 cursor-pointer items-center gap-2.5 text-sm text-fg">
            <input type="checkbox" class={CHECKBOX}
              ref={selectAll}
              checked={selectedEntries().length === props.entries.length}
              onChange={(event) => setSelectedIds(event.currentTarget.checked ? new Set(props.entries.map((entry) => entry.id)) : new Set())} />
            <span>Select all</span>
          </label>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn btn-secondary btn-sm" disabled={selectedEntries().length === 0} onClick={deleteSelected}>
              Delete selected{selectedEntries().length > 0 && ` (${selectedEntries().length})`}
            </button>
            <button type="button" class="btn btn-secondary btn-sm" onClick={clearHistory}>Clear all</button>
          </div>
        </div>
        <ul class="history-list grid">
          <For each={props.entries} keyed={(entry) => entry.id}>
            {(entry) => (
              <li class="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-5 gap-y-2 border-t border-line py-3 @max-[34rem]:grid-cols-[minmax(0,1fr)_auto]" data-entry-id={entry().id}>
                <label class="flex min-w-0 cursor-pointer items-center gap-3 text-fg">
                  <input type="checkbox" class={CHECKBOX}
                    aria-label={`Select ${entry().card.name}, ${entry().card.setName} #${entry().card.collectorNumber}, recorded ${timestampFormat.format(new Date(entry().addedAt))}`}
                    checked={selectedIds().has(entry().id)}
                    onChange={(event) => selectEntry(entry().id, event.currentTarget.checked)} />
                  <CardThumb card={entry().card} />
                  <span class="grid min-w-0 flex-1 gap-1 text-sm">
                    <strong class="font-medium">{entry().card.name}</strong>
                    <PrintingLine card={entry().card} />
                    <time class="text-xs text-subtle tabular-nums" datetime={entry().addedAt} title={`Recorded ${timestampFormat.format(new Date(entry().addedAt))}`}>{recordedLabel(entry().addedAt)}</time>
                  </span>
                </label>
                <span class="text-right text-sm font-medium whitespace-nowrap text-fg tabular-nums">{formatPrice(entry().card, props.currency)?.text ?? "No price"}</span>
                <div class="flex gap-1 @max-[34rem]:col-span-full @max-[34rem]:ml-[4.5rem]">
                  <button type="button" class="btn btn-ghost btn-sm" aria-label={`Edit ${entry().card.name}`} onClick={() => openSearch(entry())}>Edit</button>
                  <button type="button" class="btn btn-ghost btn-sm" aria-label={`Remove ${entry().card.name}`} onClick={() => removeEntries([entry().id])}>Remove</button>
                </div>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </section>
  );
}
