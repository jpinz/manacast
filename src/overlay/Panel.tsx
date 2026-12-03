import { createEffect, createSignal, For, Show, type Accessor } from "solid-js";
import { formatFinishPrices, formatPrice, type CardInfo } from "../scryfall";
import { CURRENCY_LABELS, type Currency, type DetailField } from "../settings";

/** Panel chrome shared by pinned components and the follow panel; the caller sets the flex direction. */
export const SURFACE =
  "flex gap-[0.625em] rounded-box border border-[rgb(var(--panel-border-rgb)/var(--panel-opacity,0.88))] bg-[rgb(var(--panel-rgb)/var(--panel-opacity,0.88))] p-[0.75em] text-(--panel-fg)";

/** Centered status text for the overlay page; also used as a button. */
export const NOTICE =
  "absolute top-4 left-1/2 max-w-[80%] -translate-x-1/2 rounded-box border border-(--panel-border) bg-[rgb(var(--panel-rgb)/0.94)] px-3.5 py-2 text-center text-sm text-(--panel-fg)";

const CARD_IMAGE = "block w-full aspect-[488/680] rounded-[4.75%/3.4%]";

const RARITY_COLORS: Record<string, string> = {
  uncommon: "text-(--rarity-uncommon)",
  rare: "text-(--rarity-rare)",
  mythic: "text-(--rarity-mythic)",
  special: "text-(--rarity-special)",
  bonus: "text-(--rarity-special)",
};

const DETAIL = "text-[0.8em] leading-snug text-(--panel-muted)";

/** Resolves once the image is decoded (or failed, or 3s passed) so components never pop in half-empty. */
function preload(url: string | null): Promise<void> {
  if (!url) return Promise.resolve();
  const image = new Image();
  image.referrerPolicy = "no-referrer";
  image.src = url;
  return Promise.race([
    image.decode().catch(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, 3000)),
  ]).then(() => undefined);
}

/**
 * The card to render and whether it should be visible. A new card is shown once its image is preloaded;
 * when the card goes away the old content is kept so it can fade out.
 */
export function useShownCard(card: Accessor<CardInfo | null>, withImage: Accessor<boolean>) {
  const [shown, setShown] = createSignal<CardInfo | null>(null);
  const [visible, setVisible] = createSignal(false);

  createEffect(
    () => ({ card: card(), url: withImage() ? card()?.imageUrl ?? null : null }),
    ({ card, url }) => {
      if (!card) {
        setVisible(false);
        return;
      }
      let cancelled = false;
      void preload(url).then(() => {
        if (cancelled) return;
        setShown(card);
        setVisible(true);
      });
      return () => {
        cancelled = true;
      };
    },
  );

  return { shown, visible };
}

export function CardImage(props: { card: CardInfo; placeholder?: boolean }) {
  return (
    <Show
      when={props.card.imageUrl}
      fallback={
        <Show when={props.placeholder}>
          <div class={`${CARD_IMAGE} grid place-items-center border-2 border-dashed border-(--panel-control) bg-(--panel-raised) text-center text-[1.125em] leading-tight font-medium text-(--panel-muted)`}>
            Card image
          </div>
        </Show>
      }
    >
      {(url) => (
        <img class={`${CARD_IMAGE} object-cover`} src={url()} alt={props.card.name} referrerpolicy="no-referrer" draggable="false" />
      )}
    </Show>
  );
}

function textSize(size: number | null | undefined) {
  return size === null || size === undefined ? undefined : { "font-size": `${size}px` };
}

/** `size` (px) overrides the name's default size relative to its container. */
export function CardName(props: { card: CardInfo; size?: number | null }) {
  return <h1 class="text-[1.25em] leading-tight font-medium tracking-[-0.015em] text-balance" style={textSize(props.size)}>{props.card.name}</h1>;
}

export function CardDetails(props: {
  card: CardInfo;
  fields: readonly DetailField[];
  currency: Currency;
  allFinishes: boolean;
  confidence: number | null;
  /** Per line sizes in px, overriding the line's default size relative to its container. */
  sizes?: Readonly<Partial<Record<DetailField, number>>>;
}) {
  const style = (field: DetailField) => textSize(props.sizes?.[field]);
  return (
    <div class="grid gap-[0.35em]">
      <For each={props.fields}>
        {(field) => (
          field === "set" ? <p class={DETAIL} style={style(field)}>{props.card.setName}</p>
          : field === "number" ? (
            <p class={DETAIL} style={style(field)}>
              <span class="inline-flex items-center rounded-chip bg-(--panel-raised) px-[0.4em] py-[0.1em] font-medium tabular-nums">
                {props.card.setCode} #{props.card.collectorNumber}
              </span>
            </p>
          )
          : field === "rarity" ? (
            <p class={DETAIL} style={style(field)}>
              <span class={["font-semibold capitalize", RARITY_COLORS[props.card.rarity]]}>{props.card.rarity}</span>
            </p>
          )
          : field === "confidence" ? (
            <p class={`${DETAIL} tabular-nums`} style={style(field)}>
              Confidence: {props.confidence === null ? "Unavailable" : `${(props.confidence * 100).toFixed(1)}%`}
            </p>
          )
          : <CardPrice card={props.card} currency={props.currency} allFinishes={props.allFinishes} size={props.sizes?.price} />
        )}
      </For>
    </div>
  );
}

function CardPrice(props: { card: CardInfo; currency: Currency; allFinishes: boolean; size?: number }) {
  const prices = () => props.allFinishes
    ? formatFinishPrices(props.card, props.currency)
    : [formatPrice(props.card, props.currency)].filter((price) => price !== null);
  const label = (currency: Currency) => {
    const fallback = props.card.assumedFoil && !props.allFinishes;
    if (currency === "usd") return props.allFinishes ? "nonfoil" : fallback ? "nonfoil fallback" : "";
    if (currency === "usd_foil") return "foil";
    if (currency === "usd_etched") return fallback ? "etched fallback" : "etched";
    if (currency === "eur" && fallback) return "EUR nonfoil fallback";
    return `${CURRENCY_LABELS[currency]}${props.allFinishes && currency === "eur" ? " nonfoil" : ""}`;
  };
  return (
    <div class="grid gap-[0.2em]" style={textSize(props.size)}>
      <Show when={prices().length > 0} fallback={<span class={DETAIL}>No price data</span>}>
        <For each={prices()}>
          {(price) => (
            <p class="flex items-baseline gap-[0.5em]">
              <span class="text-[1.6em] leading-tight font-semibold tracking-[-0.01em] text-(--panel-accent) tabular-nums">{price.text}</span>
              <Show when={label(price.currency)}>
                {(text) => <span class={DETAIL}>{text()}</span>}
              </Show>
            </p>
          )}
        </For>
      </Show>
    </div>
  );
}
