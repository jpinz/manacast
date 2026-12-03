import { Button } from "@kobalte/core/button";
import { Checkbox } from "@kobalte/core/checkbox";
import { createEffect, createMemo, createSignal, createStore, For, onSettled, snapshot } from "solid-js";
import { PREVIEW_PARAM, SESSION_PARAM } from "../overlayState";
import {
  DEFAULT_CELEBRATION_SOUND,
  MAX_SOUND_BYTES,
  SOUND_CHOICE_STORAGE_KEY,
  SOUND_STORAGE_KEY,
  loadCustomSound,
  loadSoundChoice,
  shouldCelebrate,
  soundForEvent,
  soundSource,
  type CelebrationSoundChoice,
  type CustomSound,
} from "../celebration";
import {
  DEFAULT_OBS_PORT,
  ObsWebSocketClient,
  parseObsOverlayEvent,
  serializeObsConnectionSettings,
  toOverlayEventData,
  type ObsConnectionSettings,
  type ObsConnectionStatus,
  type ObsOverlayEvent,
  type CardTracking,
} from "../obsWebSocket";
import { parsePreviewMessage, toPreviewMessageData } from "../previewMessages";
import { MtgJsonClient } from "../mtgjson";
import { ScryfallClient, type CardInfo } from "../scryfall";
import {
  CURRENCIES,
  CURRENCY_LABELS,
  DEFAULT_SETTINGS,
  DETAIL_FIELDS,
  DETAIL_FIELD_LABELS,
  FOLLOW_SIDES,
  PREVIOUS_CARD_COUNT_RANGE,
  PREVIOUS_CARD_FIELDS,
  parseSettings,
  serializeOverlaySettings,
  serializeSettings,
  setLayoutBox,
  TEXT_SIZE_RANGE,
  type BackgroundComponent,
  type DetailField,
  type FollowSide,
  type LayoutBox,
  type LayoutItem,
  type OverlaySettings,
  type PreviousCardField,
} from "../settings";
import { CardFeed, isIgnoredCard } from "./cardFeed";
import { resolveCatalogCardIds } from "./cardCatalog";
import { HistoryPanel } from "./HistoryPanel";
import { HISTORY_STORAGE_KEY, highestValueCard, parseHistory, previousCards, removeHistoryEntries, replaceHistoryCard, restoreHistoryEntries, summarizeHistory, type HistoryEntry, type ScannedHistoryEntry } from "./history";
import { IgnoreZoneEditor } from "./IgnoreZoneEditor";
import type { OverlaySession } from "./overlaySession";
import { cameraConstraints, createScanner } from "./scanner";
import { ScannerController, type CameraState, type CatalogSpec, type ModelStatus } from "./scannerController";

const STORAGE_KEY = "mtg-scanner:settings";
const OBS_STORAGE_KEY = "mtg-scanner:obs-websocket";
/** The overlay preview is laid out at this size and scaled down, so it matches a 1080p OBS canvas. */
const CANVAS = { width: 1920, height: 1080 };
const RESOLUTIONS = ["640x480", "1280x720", "1920x1080", "3840x2160"];
const DEFAULT_OBS_SETTINGS: ObsConnectionSettings = { port: DEFAULT_OBS_PORT, password: "" };
/** Minimum time between live layout updates sent to OBS while dragging. */
const LIVE_MOVE_INTERVAL_MS = 100;
const FOLLOW_SIDE_LABELS: Record<FollowSide, string> = {
  top: "Top",
  bottom: "Bottom",
  left: "Left",
  right: "Right",
};
const PREVIOUS_CARD_FIELD_LABELS: Record<PreviousCardField, string> = {
  image: "Picture",
  name: "Name",
  price: "Price",
};

type Option = { value: string; label: string };

const LABEL = "grid gap-1.5 field-label has-disabled:text-subtle";
const HELP = "text-[0.8125rem] leading-relaxed text-subtle";
const ERROR = "text-[0.8125rem] leading-relaxed text-danger";
const RANGE = "h-6 w-full cursor-pointer accent-accent disabled:cursor-not-allowed disabled:opacity-50";
const FIELDSET = "grid min-w-0 gap-4";
const SUBGROUP = "grid min-w-0 gap-4 border-t border-line pt-5";
const SUBGROUP_LEGEND = "float-left w-full text-sm font-medium text-fg";
const CHECK_LIST = "grid min-w-0 gap-2.5";
const CHECK_LIST_LEGEND = "float-left w-full field-label";
const DETAIL_SETTING = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2";
const RANGE_HEADING = "flex justify-between gap-4 field-label group-has-[:disabled]:text-subtle";
const OUTPUT = "text-accent tabular-nums group-has-[:disabled]:text-subtle";
const WORKSPACE_TABS = [
  { id: "camera", label: "Camera", title: "Camera setup", hint: "Choose your camera before starting the preview." },
  { id: "recognition", label: "Recognition", title: "Recognition", hint: "Fine-tune which cards appear on your stream." },
  { id: "overlay", label: "Overlay", title: "Overlay appearance", hint: "Choose what viewers see. Changes apply automatically." },
  { id: "effects", label: "Effects", title: "Card celebrations", hint: "Make valuable finds a moment on your stream." },
  { id: "obs", label: "OBS setup", title: "OBS setup", hint: "Connect your scanner to a local OBS Browser Source." },
] as const;
type WorkspaceTab = (typeof WORKSPACE_TABS)[number]["id"];

function loadSettings(): OverlaySettings {
  if (window.location.search) return parseSettings(window.location.search);
  try {
    return parseSettings(localStorage.getItem(STORAGE_KEY) ?? "");
  } catch {
    return parseSettings("");
  }
}

function loadObsSettings(): ObsConnectionSettings {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(OBS_STORAGE_KEY) ?? "null");
    if (typeof value !== "object" || value === null) return DEFAULT_OBS_SETTINGS;
    const settings = value as Partial<ObsConnectionSettings>;
    return {
      port: Number.isInteger(settings.port) && Number(settings.port) > 0 && Number(settings.port) <= 65535
        ? Number(settings.port)
        : DEFAULT_OBS_SETTINGS.port,
      password: typeof settings.password === "string" ? settings.password : "",
    };
  } catch {
    return DEFAULT_OBS_SETTINGS;
  }
}

function expandHex(color: string): string {
  return color.length === 4 ? `#${[...color.slice(1)].map((c) => c + c).join("")}` : color;
}

const asOptions = (values: readonly string[], label: (value: string) => string = (v) => v): Option[] =>
  values.map((value) => ({ value, label: label(value) }));

/** Serializes a list setting with `item` toggled, keeping `allowed` order; `none` means empty. */
function toggleListParam<T extends string>(allowed: readonly T[], current: readonly T[], item: T, on: boolean): string {
  const next = allowed.filter((value) => (value === item ? on : current.includes(value)));
  return next.length === 0 ? "none" : next.join(",");
}

function SelectField(props: { label: string; value: string; options: Option[]; disabled?: boolean; onChange(value: string): void }) {
  return (
    <label class={LABEL}>
      {props.label}
      <select class="field cursor-pointer disabled:cursor-not-allowed" disabled={props.disabled} onChange={(event) => props.onChange(event.currentTarget.value)}>
        {/* `selected` per option, since a select's value can't be set before its options exist. */}
        <For each={props.options} keyed={(option) => option.value}>
          {(option) => (
            <option value={option().value} selected={option().value === props.value}>
              {option().label}
            </option>
          )}
        </For>
      </select>
    </label>
  );
}

function BackgroundOpacityField(props: {
  component: BackgroundComponent;
  label: string;
  value: number;
  disabled?: boolean;
  onChange(value: number): void;
}) {
  const id = () => `${props.component}-background-opacity`;
  return (
    <div class="group -mt-1 ml-7 grid gap-1">
      <div class={RANGE_HEADING}>
        <label for={id()}>{props.label} background opacity</label>
        <output class={`min-w-[4ch] text-right ${OUTPUT}`} for={id()}>{Math.round(props.value * 100)}%</output>
      </div>
      <input
        id={id()}
        class={RANGE}
        type="range"
        min="0"
        max="100"
        step="1"
        value={Math.round(props.value * 100)}
        disabled={props.disabled}
        onInput={(event) => props.onChange(event.currentTarget.valueAsNumber / 100)}
      />
    </div>
  );
}

/** Optional px size override: empty means inherit, and the placeholder shows the inherited size. */
function TextSizeOverride(props: {
  id: string;
  label: string;
  value: number | null;
  inherited: number;
  disabled?: boolean;
  inline?: boolean;
  onChange(value: number | null): void;
}) {
  // Browsers step an empty number input from its min (8px); step from the inherited size instead.
  let spinDirection: 1 | -1 | null = null;
  return (
    <div class={props.inline ? "block" : "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2"}>
      <label class={props.inline ? "sr-only" : "field-label"} for={props.id}>{props.label}</label>
      <span class="inline-flex items-center gap-1.5 text-[0.8125rem] text-subtle">
        <input
          id={props.id}
          class="field min-h-8 w-[4.5rem] px-2 tabular-nums"
          type="number"
          inputmode="numeric"
          min={TEXT_SIZE_RANGE.min}
          max={TEXT_SIZE_RANGE.max}
          step="1"
          placeholder={String(props.inherited)}
          value={props.value ?? ""}
          disabled={props.disabled}
          onKeyDown={(event) => {
            if (event.currentTarget.value === "" && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
              event.currentTarget.value = String(props.inherited);
            }
          }}
          onPointerDown={(event) => {
            const input = event.currentTarget;
            spinDirection = input.value === "" ? (event.offsetY < input.clientHeight / 2 ? 1 : -1) : null;
          }}
          onInput={(event) => {
            const direction = spinDirection;
            spinDirection = null;
            const typed = event instanceof InputEvent && !!event.inputType;
            if (direction !== null && !typed) {
              const size = Math.min(TEXT_SIZE_RANGE.max, Math.max(TEXT_SIZE_RANGE.min, props.inherited + direction));
              event.currentTarget.value = String(size);
            }
          }}
          onChange={(event) => {
            const n = event.currentTarget.valueAsNumber;
            if (!Number.isFinite(n)) event.currentTarget.value = "";
            props.onChange(Number.isFinite(n) ? n : null);
          }}
        />
        <span aria-hidden="true">px</span>
      </span>
    </div>
  );
}

function CheckField(props: { label: string; checked: boolean; disabled?: boolean; onChange(checked: boolean): void }) {
  return (
    <Checkbox class="flex min-h-6 items-center gap-2.5" checked={props.checked} disabled={props.disabled} onChange={props.onChange}>
      <Checkbox.Input class="peer" />
      <Checkbox.Control class="check cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus data-disabled:cursor-not-allowed">
        <Checkbox.Indicator>
          <svg class="block size-3.5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="m3.5 8 3 3 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </Checkbox.Indicator>
      </Checkbox.Control>
      <Checkbox.Label class="cursor-pointer text-sm text-fg data-disabled:cursor-not-allowed data-disabled:text-subtle">{props.label}</Checkbox.Label>
    </Checkbox>
  );
}

export function App(props: { session: OverlaySession }) {
  const [settings, setSettings] = createStore<OverlaySettings>(loadSettings());
  const [obsSettings, setObsSettings] = createSignal<ObsConnectionSettings>(loadObsSettings());
  const [obsStatus, setObsStatus] = createSignal<ObsConnectionStatus>({ state: "disconnected" });
  const [cameraState, setCameraState] = createSignal<CameraState>("off");
  const [modelStatus, setModelStatus] = createSignal<ModelStatus>({ kind: "loading", message: "Loading card scanner…" });
  const [scannerError, setScannerError] = createSignal<string | null>(null);
  const [lookupError, setLookupError] = createSignal<string | null>(null);
  const [customSound, setCustomSound] = createSignal<CustomSound | null>(loadCustomSound());
  const [soundChoice, setSoundChoice] = createSignal<CelebrationSoundChoice>(loadSoundChoice(customSound()));
  const [soundError, setSoundError] = createSignal<string | null>(null);
  const [soundLoading, setSoundLoading] = createSignal(false);
  const [devices, setDevices] = createSignal<MediaDeviceInfo[]>([]);
  const [previewScale, setPreviewScale] = createSignal(1);
  const [copied, setCopied] = createSignal(false);
  const [editing, setEditing] = createSignal(false);
  const [editingZones, setEditingZones] = createSignal(false);
  const [activeTab, setActiveTab] = createSignal<WorkspaceTab>("camera");
  const currentPanel = createMemo(() => WORKSPACE_TABS.find((tab) => tab.id === activeTab())!);
  const [historyError, setHistoryError] = createSignal<string | null>(null);
  const [history, setHistory] = createSignal<HistoryEntry[]>(() => {
    try {
      return parseHistory(localStorage.getItem(HISTORY_STORAGE_KEY));
    } catch (error) {
      console.error("Could not load card history", error);
      setHistoryError("Could not load saved history. Changes may replace it.");
      return [];
    }
  });
  const [currentCard, setCurrentCard] = createSignal<CardInfo | null>(null);
  const [scannedHistoryEntry, setScannedHistoryEntry] = createSignal<ScannedHistoryEntry | null>(null);
  const scryfall = new ScryfallClient();
  const mtgjson = new MtgJsonClient();
  // Sliders preview locally while dragging and commit on release.
  const [thresholdDraft, setThresholdDraft] = createSignal(() => settings.threshold);
  const [textSizeDraft, setTextSizeDraft] = createSignal(() => settings.textSize);

  function navigateTabs(event: KeyboardEvent) {
    const index = WORKSPACE_TABS.findIndex((tab) => tab.id === activeTab());
    let next: number;
    if (event.key === "ArrowRight") next = (index + 1) % WORKSPACE_TABS.length;
    else if (event.key === "ArrowLeft") next = (index + WORKSPACE_TABS.length - 1) % WORKSPACE_TABS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = WORKSPACE_TABS.length - 1;
    else return;
    event.preventDefault();
    setActiveTab(WORKSPACE_TABS[next].id);
    document.getElementById(`${WORKSPACE_TABS[next].id}-tab`)?.focus();
  }

  let stage!: HTMLDivElement;
  let frame!: HTMLDivElement;
  let scanner: ScannerController | undefined;
  let feed: CardFeed | undefined;
  let obsConnection: ObsWebSocketClient | undefined;
  let previewFrame: HTMLIFrameElement | undefined;
  let celebrationAudio: HTMLAudioElement | undefined;

  /** The preview iframe gets events directly, so it never needs its own OBS connection. */
  function sendToPreview(event: ObsOverlayEvent) {
    previewFrame?.contentWindow?.postMessage(toOverlayEventData(event), window.location.origin);
  }

  function publish(event: ObsOverlayEvent) {
    obsConnection?.broadcast(event);
    sendToPreview(event);
  }

  function celebrate() {
    const sound = soundForEvent(soundChoice(), customSound());
    publish({ type: "celebration", sessionId: props.session.sessionId, id: crypto.randomUUID(), sound });
    if (!settings.celebrationSound || document.hidden) return;
    celebrationAudio?.pause();
    const audio = new Audio(soundSource(sound));
    celebrationAudio = audio;
    audio.volume = 0.65;
    void audio.play().then(() => {
      if (celebrationAudio === audio) setSoundError(null);
    }).catch(() => {
      if (celebrationAudio === audio) setSoundError("Could not play the sound. Use Test celebration to allow audio, or choose another MP3/WAV.");
    });
  }

  function chooseSound(choice: CelebrationSoundChoice) {
    setSoundChoice(choice);
    try {
      localStorage.setItem(SOUND_CHOICE_STORAGE_KEY, choice);
      setSoundError(null);
    } catch {
      setSoundError("Could not save your sound selection. It will be lost on reload.");
    }
  }

  async function uploadSound(file: File | undefined) {
    if (!file) return;
    if (!/\.(mp3|wav)$/i.test(file.name) || file.size === 0 || file.size > MAX_SOUND_BYTES) {
      setSoundError("Choose an MP3 or WAV up to 256 KB.");
      return;
    }
    setSoundLoading(true);
    setSoundError(null);
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(new Blob([file], { type: /\.mp3$/i.test(file.name) ? "audio/mpeg" : "audio/wav" }));
      });
      const next = { name: file.name, data };
      localStorage.setItem(SOUND_STORAGE_KEY, JSON.stringify(next));
      setCustomSound(next);
      chooseSound("custom");
    } catch {
      setSoundError("Could not save this sound. Try a smaller file or allow browser storage.");
    } finally {
      setSoundLoading(false);
    }
  }

  function resetSound() {
    try {
      localStorage.removeItem(SOUND_STORAGE_KEY);
      setCustomSound(null);
      if (soundChoice() === "custom") chooseSound("tada");
      else setSoundError(null);
    } catch {
      setSoundError("Could not remove the saved sound. Allow browser storage and try again.");
    }
  }

  function updateHistory(next: HistoryEntry[]) {
    setHistory(next);
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
      setHistoryError(null);
    } catch (error) {
      console.error("Could not save card history", error);
      setHistoryError("Could not save history in this browser. Changes will be lost on reload.");
    }
  }

  function addToHistory(card: CardInfo, addedAt = new Date().toISOString(), isCurrent = false) {
    const entry = { id: crypto.randomUUID(), card, addedAt };
    if (isCurrent) setScannedHistoryEntry({ id: entry.id, cardId: card.id });
    updateHistory([entry, ...history()]);
  }

  function totalEvent(): ObsOverlayEvent {
    const { text, missing, count } = summarizeHistory(history(), settings.currency);
    return { type: "total", sessionId: props.session.sessionId, text, missing, count };
  }

  function highestEvent(): ObsOverlayEvent {
    return { type: "highest", sessionId: props.session.sessionId, card: highestValueCard(history(), settings.currency) };
  }

  function previousEvent(): ObsOverlayEvent {
    return {
      type: "previous",
      sessionId: props.session.sessionId,
      cards: previousCards(history(), currentCard(), scannedHistoryEntry()),
    };
  }

  function sendEditState(on: boolean) {
    previewFrame?.contentWindow?.postMessage(toPreviewMessageData({ type: "edit", editing: on }), window.location.origin);
  }

  function applySettings(next: OverlaySettings) {
    setSettings((draft) => {
      for (const key of Object.keys(next) as (keyof OverlaySettings)[]) {
        // Only touch changed keys, so effects on unrelated settings don't re-run.
        if (JSON.stringify(draft[key]) !== JSON.stringify(next[key])) {
          (draft as Record<keyof OverlaySettings, unknown>)[key] = next[key];
        }
      }
    });
    publish({
      type: "settings",
      sessionId: props.session.sessionId,
      settings: serializeOverlaySettings(next).toString(),
    });
  }

  /** Form values go through the URL-param parser, so the UI gets the same validation as URLs. */
  function commit(param: string, value: string) {
    const params = serializeSettings(snapshot(settings));
    params.set(param, value);
    applySettings(parseSettings(params));
  }

  /** Applies a settings change after round-tripping it through the URL params for validation. */
  function commitSettings(update: Partial<OverlaySettings>) {
    applySettings(parseSettings(serializeSettings({ ...snapshot(settings), ...update })));
  }

  function layoutSettings(item: LayoutItem, box: LayoutBox): OverlaySettings {
    const current = snapshot(settings);
    return { ...current, layout: setLayoutBox(current.layout, item, box) };
  }

  function commitLayout(item: LayoutItem, box: LayoutBox) {
    commitSettings({ layout: layoutSettings(item, box).layout });
  }

  function resetLayout() {
    commitSettings({ layout: DEFAULT_SETTINGS.layout });
  }

  function commitDetailTextSize(field: DetailField, size: number | null) {
    const sizes = { ...snapshot(settings).detailTextSizes };
    if (size === null) delete sizes[field];
    else sizes[field] = size;
    commitSettings({ detailTextSizes: sizes });
  }

  function commitBackgroundOpacity(component: BackgroundComponent, value: number) {
    commitSettings({ backgroundOpacity: { ...snapshot(settings).backgroundOpacity, [component]: value } });
  }

  const sizeParam = (size: number | null) => (size === null ? "" : String(size));
  const detailsBaseSize = () => settings.detailsTextSize ?? settings.textSize;

  function updateObsSettings(update: Partial<ObsConnectionSettings>) {
    const current = obsSettings();
    const next = { ...current, ...update };
    setObsSettings(next);
    try {
      localStorage.setItem(OBS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Settings still apply for this session when storage is unavailable.
    }
    obsConnection?.configure(next);
  }

  const overlayUrl = (password: "omit" | "include" | "mask", preview = false) => {
    const query = new URLSearchParams({ [SESSION_PARAM]: props.session.sessionId });
    if (preview) query.set(PREVIEW_PARAM, "1");
    const hash = serializeObsConnectionSettings(obsSettings(), { password });
    return `${new URL(`/overlay?${query}`, window.location.origin).href}${hash ? `#${hash}` : ""}`;
  };
  const previewUrl = createMemo(() => overlayUrl("omit", true));
  const obsUrl = createMemo(() => overlayUrl("include"));
  const obsUrlPreview = createMemo(() => overlayUrl("mask"));

  const cameraOptions = createMemo(() => {
    const options: Option[] = [{ value: "", label: "Default camera" }];
    devices().forEach((device, i) => {
      if (device.deviceId) options.push({ value: device.deviceId, label: device.label || `Camera ${i + 1}` });
    });
    if (settings.camera && !options.some((o) => o.value === settings.camera)) {
      options.push({ value: settings.camera, label: "Saved camera (not connected)" });
    }
    return options;
  });

  const resolution = createMemo(() => `${settings.resolution.width}x${settings.resolution.height}`);
  const resolutionOptions = createMemo(() =>
    asOptions(RESOLUTIONS.includes(resolution()) ? RESOLUTIONS : [...RESOLUTIONS, resolution()]),
  );

  const status = createMemo((): { text: string; error: boolean } => {
    const error = scannerError() ?? lookupError();
    if (error) return { text: error, error: true };
    const model = modelStatus();
    const camera = cameraState();
    if (camera === "starting") return { text: "Starting camera…", error: false };
    if (model.kind === "loading") return { text: model.message, error: false };
    if (camera === "off") return { text: "Camera off. Press “Start camera” to scan.", error: false };
    return {
      text: settings.debug
        ? `Scanning (${model.inferenceMode ?? "WASM"}, ${model.numThreads ?? 1} threads)`
        : "Scanning. Hold a card up to the camera.",
      error: false,
    };
  });

  const obsStatusText = createMemo(() => {
    const connection = obsStatus();
    if (connection.state === "connected") return "Connected";
    if (connection.state === "connecting") return "Connecting…";
    if (connection.state === "error") return connection.message;
    return "Waiting to connect";
  });

  createEffect(
    () => serializeSettings(settings).toString(),
    (query) => {
      try {
        localStorage.setItem(STORAGE_KEY, query);
      } catch {
        // Settings still apply for this session when storage is unavailable.
      }
    },
    { defer: true },
  );
  createEffect(() => settings.threshold, (threshold) => scanner?.setThreshold(threshold), { defer: true });
  createEffect(() => settings.celebrationSound && settings.celebrationEnabled, (enabled) => {
    if (!enabled) celebrationAudio?.pause();
  }, { defer: true });
  createEffect(
    () => [settings.ignoreArtCards, settings.ignoreTokenCards, settings.ignoreNonPlayableCards],
    () => feed?.refreshIgnoreRules(),
    { defer: true },
  );
  createEffect(
    () => JSON.stringify(settings.ignoreZones),
    () => {
      feed?.clear();
      scanner?.setIgnoreZones(snapshot(settings).ignoreZones);
    },
    { defer: true },
  );
  createEffect(cameraState, (state) => {
    if (state !== "on") setEditingZones(false);
  }, { defer: true });
  createEffect(editing, (on) => sendEditState(on), { defer: true });
  createEffect(
    () => ({ entries: history(), currency: settings.currency }),
    () => {
      publish(totalEvent());
      publish(highestEvent());
    },
    { defer: true },
  );
  createEffect(
    () => ({ entries: history(), current: currentCard(), scanned: scannedHistoryEntry() }),
    () => publish(previousEvent()),
    { defer: true },
  );
  createEffect(
    () => settings.duration,
    (seconds) => {
      if (feed) feed.durationMs = seconds * 1000;
    },
    { defer: true },
  );
  createEffect(() => cameraConstraints(settings), (camera) => scanner?.setCamera(camera), { defer: true });
  createEffect(
    () => ({
      setCodes: settings.setCodes,
      booster: settings.booster,
      query: settings.query,
    }),
    (catalog) => {
      feed?.clear();
      scanner?.setCatalog(catalog);
    },
    { defer: true },
  );

  async function refreshCameras() {
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      setDevices(all.filter((device) => device.kind === "videoinput"));
    } catch (error) {
      console.error("Listing cameras failed", error);
    }
  }

  function toggleCamera() {
    if (cameraState() === "off") {
      scanner?.start();
    } else {
      scanner?.stop();
      feed?.clear();
    }
  }

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(obsUrl());
    } catch {
      // The visible field is masked, so fall back to copying the real URL from an offscreen field.
      const field = document.createElement("textarea");
      field.value = obsUrl();
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.append(field);
      field.select();
      const ok = document.execCommand("copy");
      field.remove();
      if (!ok) return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  onSettled(() => {
    let latestConfidence: number | null = null;
    let latestTracking: CardTracking | null = null;
    const publishSnapshot = (send: (event: ObsOverlayEvent) => void) => {
      send({
        type: "settings",
        sessionId: props.session.sessionId,
        settings: serializeOverlaySettings(settings).toString(),
      });
      send({
        type: "card",
        sessionId: props.session.sessionId,
        card: currentCard(),
        confidence: latestConfidence,
      });
      send(totalEvent());
      send(highestEvent());
      send(previousEvent());
      if (latestTracking) send(latestTracking);
    };
    const connection = new ObsWebSocketClient(
      obsSettings(),
      (status) => {
        setObsStatus(status);
        if (status.state === "connected") publishSnapshot((event) => connection.broadcast(event));
      },
      (event) => {
        if (event.sessionId === props.session.sessionId && event.type === "ready") {
          publishSnapshot((event) => connection.broadcast(event));
        }
      },
    );
    obsConnection = connection;
    connection.start();
    let lastLiveMove = 0;
    const onPreviewMessage = (message: MessageEvent) => {
      if (message.origin !== window.location.origin || !previewFrame || message.source !== previewFrame.contentWindow) return;
      const previewMessage = parsePreviewMessage(message.data);
      if (previewMessage?.type === "layout") {
        if (previewMessage.done) {
          lastLiveMove = 0;
          commitLayout(previewMessage.item, previewMessage.box);
          return;
        }
        // Live OBS preview while moving or resizing; the preview updates itself and nothing is persisted until done.
        const now = performance.now();
        if (now - lastLiveMove < LIVE_MOVE_INTERVAL_MS) return;
        lastLiveMove = now;
        obsConnection?.broadcast({
          type: "settings",
          sessionId: props.session.sessionId,
          settings: serializeOverlaySettings(layoutSettings(previewMessage.item, previewMessage.box)).toString(),
        });
        return;
      }
      const event = parseObsOverlayEvent(message.data);
      if (event?.type === "ready" && event.sessionId === props.session.sessionId) {
        publishSnapshot(sendToPreview);
        // The iframe may have reloaded, so restore its edit mode.
        sendEditState(editing());
      }
    };
    window.addEventListener("message", onPreviewMessage);
    const cardFeed = new CardFeed(
      {
        lookup: (cardId, signal) => scryfall.getCard(cardId, signal),
        shouldIgnore: (card) => isIgnoredCard(card, settings),
        assumeFoil: () => settings.assumeFoil,
        publish: (card, confidence) => {
          setCurrentCard(card);
          latestConfidence = card ? confidence : null;
          if (!card) latestTracking = null;
          publish({ type: "card", sessionId: props.session.sessionId, card, confidence: latestConfidence });
        },
        onNewCard: (card, seenAt) => {
          addToHistory(card, seenAt, true);
          if (shouldCelebrate(card, settings)) celebrate();
        },
        onCardUpdated: (card) => {
          const scanned = scannedHistoryEntry();
          if (!scanned) return;
          setScannedHistoryEntry({ ...scanned, cardId: card.id });
          updateHistory(history().map((entry) => entry.id === scanned.id ? replaceHistoryCard(entry, card) : entry));
        },
        onError: setLookupError,
      },
      settings.duration * 1000,
    );
    feed = cardFeed;

    const controller = new ScannerController(
      stage,
      {
        camera: cameraConstraints(settings),
        catalog: { setCodes: settings.setCodes, booster: settings.booster, query: settings.query },
        threshold: settings.threshold,
        ignoreZones: snapshot(settings).ignoreZones,
      },
      {
        onCameraState: (state) => {
          setCameraState(state);
          // Device labels are only exposed after the user grants camera access.
          if (state === "on") void refreshCameras();
        },
        onModelStatus: setModelStatus,
        onError: setScannerError,
        onResult: (result) => {
          const now = performance.now();
          cardFeed.observe(result.cardPresent && result.cornersValid, now);
          if (
            result.cardPresent
            && result.cornersValid
            && result.cardId
            && result.cardId === cardFeed.cardId
            && result.score >= settings.threshold
            && result.corners.length === 4
          ) {
            latestTracking = {
              type: "tracking",
              sessionId: props.session.sessionId,
              cardId: result.cardId,
              corners: result.corners,
            };
            publish(latestTracking);
          }
        },
        onCardDetected: (card) => void cardFeed.detected(card.cardId, performance.now(), card.score),
      },
      createScanner,
      (catalog: CatalogSpec, signal) => resolveCatalogCardIds(catalog, { scryfall, mtgjson }, signal),
    );
    scanner = controller;

    setCurrentCard(null);
    latestConfidence = null;
    latestTracking = null;
    publish({ type: "card", sessionId: props.session.sessionId, card: null, confidence: null });
    void refreshCameras();
    controller.start();

    const tick = setInterval(() => cardFeed.tick(performance.now()), 250);
    const onDeviceChange = () => void refreshCameras();
    navigator.mediaDevices?.addEventListener("devicechange", onDeviceChange);
    const resize = new ResizeObserver(() => setPreviewScale(frame.clientWidth / CANVAS.width));
    resize.observe(frame);

    return () => {
      clearInterval(tick);
      navigator.mediaDevices?.removeEventListener("devicechange", onDeviceChange);
      resize.disconnect();
      window.removeEventListener("message", onPreviewMessage);
      controller.dispose();
      connection.stop();
      obsConnection = undefined;
      celebrationAudio?.pause();
    };
  });

  return (
    <div class={["app min-h-dvh", { mirror: settings.mirror, debug: settings.debug }]}>
      <header class="flex h-14 items-center gap-3 border-b border-line px-4 sm:px-6">
        <a class="flex min-h-6 items-center gap-2.5 rounded-control text-[1.0625rem] font-semibold text-fg no-underline" href="./" aria-label="ManaCast home">
          <img class="size-8 shrink-0" src={`${import.meta.env.BASE_URL}manacast-mark.svg`} alt="" width="40" height="40" />
          <span>ManaCast</span>
        </a>
        <h1 class="chip max-[999.98px]:sr-only">Streaming workspace</h1>
        <a class="ml-auto inline-flex min-h-6 items-center text-sm text-muted no-underline transition-colors hover:text-fg" href="./">About ManaCast</a>
      </header>
      <main class="mx-auto grid max-w-[1600px] items-start gap-10 px-4 pt-6 pb-12 sm:px-6 min-[1000px]:grid-cols-[minmax(0,1fr)_25rem] min-[1000px]:px-8 min-[1000px]:pt-8">
        <section class="min-w-0" aria-labelledby="preview-title">
          <div class="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="preview-title" class="text-[1.75rem] leading-tight font-medium tracking-tight">Stream preview</h2>
              <p class="mt-1.5 text-sm text-muted">Camera preview with your OBS overlay. Video stays in this browser.</p>
            </div>
            <div class="flex flex-wrap gap-2 sm:justify-end">
              {editing() && (
                <Button type="button" class="btn btn-secondary" onClick={resetLayout}>
                  Reset layout
                </Button>
              )}
              <Button
                type="button"
                class="btn btn-secondary aria-pressed:border-accent aria-pressed:text-accent"
                aria-pressed={editing() ? "true" : "false"}
                onClick={() => {
                  setActiveTab("overlay");
                  setEditingZones(false);
                  setEditing((on) => !on);
                }}
              >
                {editing() ? "Done editing" : "Edit layout"}
              </Button>
              <Button
                type="button"
                class="btn btn-secondary aria-pressed:border-accent aria-pressed:text-accent"
                disabled={cameraState() !== "on"}
                aria-pressed={editingZones() ? "true" : "false"}
                onClick={() => {
                  setActiveTab("recognition");
                  setEditing(false);
                  setEditingZones((on) => !on);
                }}
              >
                {editingZones() ? "Done with zones" : "Ignore zones"}
              </Button>
              <Button
                id="camera-toggle"
                type="button"
                class={`btn ${cameraState() === "off" ? "btn-primary" : "btn-secondary"}`}
                onClick={toggleCamera}
              >
                {cameraState() === "off" ? "Start camera" : "Stop camera"}
              </Button>
            </div>
          </div>
          <div
            class={`relative aspect-video overflow-hidden rounded-box border bg-inset ${editing() ? "border-accent outline-2 outline-offset-2 outline-accent" : "border-line"}`}
            ref={frame}
          >
            <div class="stage absolute inset-0" ref={stage} />
            <div
              class={`pointer-events-none absolute inset-0 z-1 flex-col items-center justify-center gap-1 p-6 text-center text-muted ${cameraState() === "on" ? "hidden" : "flex"}`}
              aria-hidden="true"
            >
              <svg class="mb-2 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="6" width="13" height="12" rx="2" />
                <path d="m16 10 5-3v10l-5-3z" />
              </svg>
              <strong class="text-[0.9375rem] font-medium text-fg">{cameraState() === "starting" ? "Starting camera…" : "Camera is off"}</strong>
              <span class="text-sm">
                {cameraState() === "starting" ? "Waiting for camera access." : "Start your camera to see the preview here."}
              </span>
            </div>
            <iframe
              ref={previewFrame}
              class={`absolute top-0 left-0 z-2 h-[1080px] w-[1920px] origin-top-left border-0 bg-transparent ${editing() ? "pointer-events-auto" : "pointer-events-none"}`}
              title="Overlay preview"
              tabindex={editing() ? "0" : "-1"}
              src={previewUrl()}
              style={{ transform: `scale(${previewScale()})` }}
            />
          </div>
          {editingZones() && (
            <IgnoreZoneEditor
              frame={frame}
              mirror={settings.mirror}
              zones={settings.ignoreZones}
              onChange={(ignoreZones) => commitSettings({ ignoreZones })}
              onDone={() => setEditingZones(false)}
            />
          )}
          <p class="mt-2.5 text-[0.8125rem] leading-relaxed text-accent" hidden={!editing()}>
            Drag the enabled components to position them on the OBS canvas.
          </p>
          <p
            class={`mt-3 flex items-start gap-2.5 text-sm leading-normal ${status().error ? "text-danger" : "text-muted"}`}
            role="status"
          >
            <span
              class={`mt-[0.45rem] size-1.5 shrink-0 rounded-full ${
                status().error
                  ? "bg-danger"
                  : cameraState() === "on" && modelStatus().kind === "ready" ? "bg-success" : "bg-subtle"
              }`}
              aria-hidden="true"
            />
            {status().text}
          </p>

          <div class="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-box bg-focus/10 px-5 py-4">
            <p class="max-w-[60ch] flex-[1_1_20rem] text-sm leading-relaxed text-muted">
              <strong class="block font-medium text-focus">Keep this tab open while streaming.</strong> OBS displays card information without accessing your camera.
            </p>
            <button type="button" class="group grid cursor-pointer justify-items-start gap-0.5 rounded-control py-1 text-left" onClick={() => setActiveTab("obs")}>
              <span class="text-[0.8125rem] text-muted">OBS connection</span>
              <strong class="text-base font-semibold text-accent underline decoration-accent/45 underline-offset-[0.2em] group-hover:decoration-accent">
                {obsStatus().state === "connected" ? "Connected" : "Set up OBS"}
              </strong>
            </button>
          </div>
          <div id="history-panel" class="mt-12">
            <p class={`mb-3 ${ERROR}`} role="alert" hidden={!historyError()}>{historyError()}</p>
            <HistoryPanel entries={history()} currency={settings.currency} client={scryfall}
              onAdd={addToHistory}
              onReplace={(id, card) => updateHistory(history().map((entry) => entry.id === id ? replaceHistoryCard(entry, card) : entry))}
              onRemove={(ids) => updateHistory(removeHistoryEntries(history(), ids))}
              onRestore={(before, ids) => updateHistory(restoreHistoryEntries(history(), before, ids))}
            />
          </div>
        </section>

        <aside
          class="min-w-0 min-[1000px]:sticky min-[1000px]:top-6 min-[1000px]:-mx-1 min-[1000px]:max-h-[calc(100dvh-3rem)] min-[1000px]:overflow-y-auto min-[1000px]:px-1"
          aria-label="Stream controls"
        >
          <div class="z-4 flex overflow-x-auto border-b border-line bg-canvas min-[1000px]:sticky min-[1000px]:top-0" role="tablist" aria-label="Scanner panels">
            <For each={WORKSPACE_TABS} keyed={(tab) => tab.id}>
              {(tab) => (
                <button type="button" role="tab" id={`${tab().id}-tab`}
                  class="tab shrink-0 px-2 focus-visible:-outline-offset-2 max-sm:px-1.5 max-sm:text-[0.8125rem]"
                  aria-controls={tab().id === "obs" ? "obs-panel" : "settings-panel"}
                  aria-selected={activeTab() === tab().id ? "true" : "false"}
                  tabindex={activeTab() === tab().id ? 0 : -1}
                  onClick={() => setActiveTab(tab().id)}
                  onKeyDown={navigateTabs}>
                  {tab().label}
                </button>
              )}
            </For>
          </div>
          <section id="obs-panel" class="pt-6 pb-2" role="tabpanel" aria-labelledby="obs-tab" hidden={activeTab() !== "obs"}>
            <div class="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 class="text-lg leading-snug font-medium">OBS Browser Source</h2>
                <p class="mt-1 text-sm text-muted">Copy this URL into an OBS Browser Source.</p>
              </div>
              <span class="chip mt-1 shrink-0 tabular-nums">{CANVAS.width} × {CANVAS.height}</span>
            </div>
            <div class="flex gap-2">
              <input class="field flex-1 text-[0.8125rem]" type="text" readonly aria-label="OBS Browser Source URL" value={obsUrlPreview()} />
              <Button type="button" class="btn btn-secondary shrink-0" onClick={() => void copyUrl()}>
                {copied() ? "Copied" : "Copy URL"}
              </Button>
            </div>
            <p class={`mt-3 ${HELP}`}>
              Card data stays on this computer. The copied URL includes the OBS password so the Browser Source can log in automatically; treat it as a secret.
            </p>
            <fieldset class="mt-6 grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-3 border-t border-line pt-5">
              <legend class="float-left col-span-full mb-1 w-full text-sm font-medium text-fg">Local OBS WebSocket</legend>
              <label class={LABEL}>
                Port
                <input
                  class="field tabular-nums"
                  type="number"
                  min="1"
                  max="65535"
                  value={obsSettings().port}
                  onChange={(event) => {
                    const port = event.currentTarget.valueAsNumber;
                    if (Number.isInteger(port) && port > 0 && port <= 65535) updateObsSettings({ port });
                  }}
                />
              </label>
              <label class={LABEL}>
                Password
                <input
                  class="field"
                  type="password"
                  autocomplete="new-password"
                  value={obsSettings().password}
                  onChange={(event) => updateObsSettings({ password: event.currentTarget.value })}
                />
              </label>
              <p class={`col-span-full ${obsStatus().state === "error" ? ERROR : HELP}`} role="status">
                {obsStatus().state === "error" ? obsStatusText() : `OBS WebSocket: ${obsStatusText()}`}
              </p>
              <p class={`col-span-full ${HELP}`}>In OBS, enable the WebSocket server in Tools → WebSocket Server Settings. Enter its password here, then copy the URL again. Your browser may ask permission to connect to the local network.</p>
            </fieldset>
          </section>
        <form id="settings-panel" role="tabpanel" aria-labelledby={`${activeTab()}-tab`} hidden={activeTab() === "obs"} class="min-w-0 pt-6 pb-2" autocomplete="off" onSubmit={(event) => event.preventDefault()}>
          <div class="mb-5">
            <h2 class="text-lg leading-snug font-medium">{currentPanel().title}</h2>
            <p class="mt-1 text-sm text-muted">{currentPanel().hint}</p>
          </div>
          <div hidden={activeTab() !== "camera"}>
            <fieldset class={FIELDSET}>
              <legend class="sr-only">Camera</legend>
              <SelectField
                label="Device"
                value={settings.camera}
                options={cameraOptions()}
                onChange={(value) => commit("camera", value)}
              />
              <SelectField
                label="Resolution"
                value={resolution()}
                options={resolutionOptions()}
                onChange={(value) => commit("res", value)}
              />
              <CheckField label="Mirror preview" checked={settings.mirror} onChange={(on) => commit("mirror", on ? "1" : "0")} />
            </fieldset>
          </div>

          <div hidden={activeTab() !== "recognition"}>
            <fieldset class={FIELDSET}>
              <legend class="sr-only">Recognition</legend>
              <div class="group grid gap-1">
                <div class={RANGE_HEADING}>
                  <label for="match-threshold">Match threshold</label>
                  <output class={OUTPUT} for="match-threshold">{thresholdDraft().toFixed(2)}</output>
                </div>
                <input
                  id="match-threshold"
                  class={RANGE}
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={thresholdDraft()}
                  onInput={(event) => setThresholdDraft(event.currentTarget.valueAsNumber)}
                  onChange={(event) => commit("threshold", event.currentTarget.value)}
                />
              </div>
              <label class={LABEL}>
                Card details stay for (seconds, 0 = until next card)
                <input
                  class="field tabular-nums"
                  type="number"
                  min="0"
                  max="3600"
                  step="1"
                  value={settings.duration}
                  onChange={(event) => commit("duration", event.currentTarget.value)}
                />
              </label>
              <label class={LABEL}>
                Set codes (comma-separated)
                <input
                  class="field"
                  type="text"
                  placeholder="woe,mom"
                  value={settings.setCodes.join(",")}
                  onChange={(event) => commit("setcode", event.currentTarget.value)}
                />
              </label>
              <SelectField
                label="Booster pack contents"
                value={settings.booster}
                options={[
                  { value: "", label: "No booster filter" },
                  { value: "collector", label: "Collector booster" },
                ]}
                onChange={(value) => commit("booster", value)}
              />
              <p class={`-mt-2 ${HELP}`}>With Collector booster selected, set codes identify the booster products; bonus-sheet cards from other sets are included.</p>
              <label class={LABEL}>
                Scryfall search query
                <input
                  class="field"
                  type="text"
                  placeholder="t:creature"
                  value={settings.query}
                  onChange={(event) => commit("query", event.currentTarget.value)}
                />
              </label>
              <div class="grid gap-1.5">
                <CheckField
                  label="Assume scanned cards are foil when available"
                  checked={settings.assumeFoil}
                  onChange={(on) => commit("assumefoil", on ? "1" : "0")}
                />
                <p class={`pl-7 ${HELP}`}>Only new scans are affected. USD and EUR prices prefer foil when the identified printing has a foil finish.</p>
              </div>
              <fieldset class={`${SUBGROUP} gap-2.5`}>
                <legend class={`${SUBGROUP_LEGEND} mb-0.5`}>Ignore recognized cards</legend>
                <CheckField
                  label="Ignore art cards"
                  checked={settings.ignoreArtCards}
                  onChange={(on) => commit("ignoreart", on ? "1" : "0")}
                />
                <CheckField
                  label="Ignore token cards"
                  checked={settings.ignoreTokenCards}
                  onChange={(on) => commit("ignoretokens", on ? "1" : "0")}
                />
                <CheckField
                  label="Ignore non-playable cards"
                  checked={settings.ignoreNonPlayableCards}
                  onChange={(on) => commit("ignoreunplayable", on ? "1" : "0")}
                />
                <p class={`mt-1 ${HELP}`}>Cards with no legal or restricted Scryfall format include art cards and tokens. Ignored cards are not shown or added to history automatically.</p>
              </fieldset>
            </fieldset>
          </div>

          <div hidden={activeTab() !== "effects"}>
            <fieldset class={FIELDSET}>
              <legend class="sr-only">Valuable card celebration</legend>
              <CheckField
                label="Celebrate valuable cards"
                checked={settings.celebrationEnabled}
                onChange={(on) => commit("celebrate", on ? "1" : "0")}
              />
              <label class={LABEL}>
                Celebrate at or above ({CURRENCY_LABELS[settings.currency]})
                <input
                  class="field tabular-nums"
                  type="number"
                  min="0"
                  step="0.01"
                  value={settings.celebrationThreshold}
                  disabled={!settings.celebrationEnabled}
                  onChange={(event) => commit("celebrateAt", event.currentTarget.value)}
                />
              </label>
              <p class={`-mt-2 ${HELP}`}>Uses the selected overlay price and its finish fallback. Each newly detected card celebrates once in the preview and OBS.</p>
              <CheckField
                label="Play celebration sound"
                checked={settings.celebrationSound}
                disabled={!settings.celebrationEnabled}
                onChange={(on) => commit("celebrateSound", on ? "1" : "0")}
              />
              <SelectField
                label="Celebration sound"
                value={soundChoice()}
                options={[
                  { value: "tada", label: "Tada fanfare" },
                  { value: "party-horn", label: "Party horn" },
                  ...(customSound() ? [{ value: "custom", label: `Custom: ${customSound()!.name}` }] : []),
                ]}
                disabled={!settings.celebrationEnabled || !settings.celebrationSound || soundLoading()}
                onChange={(value) => chooseSound(value as CelebrationSoundChoice)}
              />
              <label class={LABEL}>
                Custom sound (MP3 or WAV, up to 256 KB)
                <input
                  class="max-w-full min-w-0 cursor-pointer text-[0.8125rem] text-muted file:mr-3 file:min-h-9 file:cursor-pointer file:rounded-control file:border file:border-line file:bg-raised file:px-3.5 file:py-1.5 file:text-sm file:font-semibold file:text-fg file:transition-colors enabled:hover:file:border-control enabled:hover:file:bg-hover disabled:cursor-not-allowed disabled:file:cursor-not-allowed disabled:file:text-subtle"
                  type="file"
                  accept=".mp3,.wav,audio/mpeg,audio/wav,audio/x-wav"
                  disabled={!settings.celebrationEnabled || !settings.celebrationSound || soundLoading()}
                  onChange={(event) => {
                    void uploadSound(event.currentTarget.files?.[0]);
                    event.currentTarget.value = "";
                  }}
                />
              </label>
              <p class={`-mt-2 ${HELP}`} role="status">{soundLoading() ? "Saving sound..." : customSound() ? `Saved custom sound: ${customSound()!.name}` : "Choose an included sound or upload your own."}</p>
              <div class="flex flex-wrap items-center gap-2.5">
                <Button type="button" class="btn btn-secondary" disabled={!settings.celebrationEnabled || soundLoading()} onClick={celebrate}>
                  Test celebration
                </Button>
                <Button type="button" class="btn btn-secondary" hidden={!customSound()} disabled={soundLoading()} onClick={resetSound}>
                  Remove custom sound
                </Button>
                <a class="inline-flex min-h-6 items-center text-[0.8125rem] text-focus underline decoration-focus/45 hover:decoration-focus" href={DEFAULT_CELEBRATION_SOUND} download="tada_fanfare.mp3">Download tada_fanfare.mp3</a>
              </div>
              <p class={HELP}>Sound is saved in this browser. In OBS, enable audio monitoring if you want to hear it locally; browser audio permissions may require interaction.</p>
              <p class={ERROR} role="alert" hidden={!soundError()}>{soundError()}</p>
            </fieldset>
          </div>

          <div hidden={activeTab() !== "overlay"}>
            <fieldset class={FIELDSET}>
              <legend class="sr-only">Overlay</legend>
              <SelectField
                label="Price"
                value={settings.currency}
                options={asOptions(CURRENCIES, (c) => CURRENCY_LABELS[c as (typeof CURRENCIES)[number]])}
                onChange={(value) => commit("currency", value)}
              />
              <CheckField
                label="Show all available finishes"
                checked={settings.allFinishes}
                onChange={(on) => commit("finishes", on ? "1" : "0")}
              />
              <div class={DETAIL_SETTING}>
                <CheckField label="Show total value" checked={settings.showTotal} onChange={(on) => commit("total", on ? "1" : "0")} />
                <TextSizeOverride
                  id="total-text-size"
                  label="Total value text size"
                  value={settings.totalTextSize}
                  inherited={settings.textSize}
                  disabled={!settings.showTotal}
                  inline
                  onChange={(size) => commit("tts", sizeParam(size))}
                />
              </div>
              <BackgroundOpacityField component="total" label="Total value" value={settings.backgroundOpacity.total}
                disabled={!settings.showTotal} onChange={(value) => commitBackgroundOpacity("total", value)} />
              <CheckField label="Show highest value card" checked={settings.showHighest} onChange={(on) => commit("highest", on ? "1" : "0")} />
              <BackgroundOpacityField component="highest" label="Highest-value card" value={settings.backgroundOpacity.highest}
                disabled={!settings.showHighest} onChange={(value) => commitBackgroundOpacity("highest", value)} />
              <fieldset class={SUBGROUP}>
                <legend class={SUBGROUP_LEGEND}>Previous cards</legend>
                <CheckField label="Show previous cards" checked={settings.showPrevious}
                  onChange={(on) => commit("previous", on ? "1" : "0")} />
                <SelectField
                  label="Number of previous cards"
                  value={String(settings.previousCardCount)}
                  options={Array.from({ length: PREVIOUS_CARD_COUNT_RANGE.max }, (_, index) => {
                    const value = String(index + PREVIOUS_CARD_COUNT_RANGE.min);
                    return { value, label: value };
                  })}
                  disabled={!settings.showPrevious}
                  onChange={(value) => commit("previousCount", value)}
                />
                <BackgroundOpacityField component="previous" label="Previous cards" value={settings.backgroundOpacity.previous}
                  disabled={!settings.showPrevious} onChange={(value) => commitBackgroundOpacity("previous", value)} />
                <fieldset class={CHECK_LIST}>
                  <legend class={CHECK_LIST_LEGEND}>Show for each card</legend>
                  <For each={[...PREVIOUS_CARD_FIELDS]} keyed={(field) => field}>
                    {(field) => (
                      <CheckField
                        label={PREVIOUS_CARD_FIELD_LABELS[field()]}
                        checked={settings.previousCardFields.includes(field())}
                        disabled={!settings.showPrevious}
                        onChange={(on) => commit("previousFields", toggleListParam(PREVIOUS_CARD_FIELDS, settings.previousCardFields, field(), on))}
                      />
                    )}
                  </For>
                </fieldset>
                <p class={HELP}>Shows recent saved cards, excluding the currently displayed card.</p>
              </fieldset>
              <div class={`${SUBGROUP} gap-4`}>
                <SelectField
                  label="Theme"
                  value={settings.theme}
                  options={[
                    { value: "dark", label: "Dark" },
                    { value: "light", label: "Light" },
                  ]}
                  onChange={(value) => commit("theme", value)}
                />
                <label class={LABEL}>
                  Accent color
                  <input
                    class="h-9 w-13 cursor-pointer rounded-control border border-control bg-inset p-0.5"
                    type="color"
                    value={expandHex(settings.accent)}
                    onChange={(event) => commit("accent", event.currentTarget.value)}
                  />
                </label>
                <div class="group grid gap-1">
                  <div class={RANGE_HEADING}>
                    <label for="text-size">Text size</label>
                    <output class={OUTPUT} for="text-size">{textSizeDraft()} px</output>
                  </div>
                  <input
                    id="text-size"
                    class={RANGE}
                    type="range"
                    min={TEXT_SIZE_RANGE.min}
                    max={TEXT_SIZE_RANGE.max}
                    step="1"
                    value={textSizeDraft()}
                    onInput={(event) => setTextSizeDraft(event.currentTarget.valueAsNumber)}
                    onChange={(event) => commit("ts", event.currentTarget.value)}
                  />
                </div>
                <CheckField label="Debug info" checked={settings.debug} onChange={(on) => commit("debug", on ? "1" : "0")} />
              </div>

              <fieldset class={SUBGROUP}>
                <legend class={SUBGROUP_LEGEND}>Pinned card details</legend>
                <CheckField label="Card picture" checked={settings.showImage} onChange={(on) => commit("image", on ? "1" : "0")} />
                <p class={HELP}>Text sizes are in pixels. Leave empty to use the size shown. Opacity changes backgrounds only, not text or artwork.</p>
                <div class={DETAIL_SETTING}>
                  <CheckField label="Card name" checked={settings.showName} onChange={(on) => commit("name", on ? "1" : "0")} />
                  <TextSizeOverride
                    id="name-text-size"
                    label="Card name text size"
                    value={settings.nameTextSize}
                    inherited={Math.round(settings.textSize * 1.25)}
                    disabled={!settings.showName}
                    inline
                    onChange={(size) => commit("nts", sizeParam(size))}
                  />
                </div>
                <BackgroundOpacityField component="name" label="Card name" value={settings.backgroundOpacity.name}
                  disabled={!settings.showName} onChange={(value) => commitBackgroundOpacity("name", value)} />
                <div class={DETAIL_SETTING}>
                  <CheckField label="Card details" checked={settings.showDetails} onChange={(on) => commit("info", on ? "1" : "0")} />
                  <TextSizeOverride
                    id="details-text-size"
                    label="Card details text size"
                    value={settings.detailsTextSize}
                    inherited={settings.textSize}
                    disabled={!settings.showDetails}
                    inline
                    onChange={(size) => commit("dts", sizeParam(size))}
                  />
                </div>
                <BackgroundOpacityField component="details" label="Card details" value={settings.backgroundOpacity.details}
                  disabled={!settings.showDetails} onChange={(value) => commitBackgroundOpacity("details", value)} />
                <fieldset class={CHECK_LIST}>
                  <legend class={CHECK_LIST_LEGEND}>Details shown</legend>
                  <For each={[...DETAIL_FIELDS]} keyed={(field) => field}>
                    {(field) => (
                      <div class={DETAIL_SETTING}>
                      <CheckField
                        label={DETAIL_FIELD_LABELS[field()]}
                        checked={settings.details.includes(field())}
                        onChange={(on) => commit("details", toggleListParam(DETAIL_FIELDS, settings.details, field(), on))}
                      />
                      <TextSizeOverride
                        id={`detail-text-size-${field()}`}
                        label={`${DETAIL_FIELD_LABELS[field()]} text size`}
                        value={settings.detailTextSizes[field()] ?? null}
                        inherited={field() === "price" ? detailsBaseSize() : Math.round(detailsBaseSize() * 0.8)}
                        disabled={!settings.details.includes(field())}
                        inline
                        onChange={(size) => commitDetailTextSize(field(), size)}
                      />
                      </div>
                    )}
                  </For>
                </fieldset>
              </fieldset>

              <fieldset class={SUBGROUP}>
                <legend class={SUBGROUP_LEGEND}>Follow panel</legend>
                <CheckField label="Follow the card" checked={settings.follow} onChange={(on) => commit("follow", on ? "1" : "0")} />
                <BackgroundOpacityField component="follow" label="Follow panel" value={settings.backgroundOpacity.follow}
                  disabled={!settings.follow} onChange={(value) => commitBackgroundOpacity("follow", value)} />
                <fieldset class={CHECK_LIST}>
                  <legend class={CHECK_LIST_LEGEND}>Sides</legend>
                  <For each={[...FOLLOW_SIDES]} keyed={(side) => side}>
                    {(side) => (
                      <CheckField
                        label={FOLLOW_SIDE_LABELS[side()]}
                        checked={settings.followSides.includes(side())}
                        disabled={!settings.follow}
                        onChange={(on) => commit("sides", toggleListParam(FOLLOW_SIDES, settings.followSides, side(), on))}
                      />
                    )}
                  </For>
                </fieldset>
                <TextSizeOverride
                  id="follow-text-size"
                  label="Text size"
                  value={settings.followTextSize}
                  inherited={settings.textSize}
                  disabled={!settings.follow}
                  onChange={(size) => commit("fts", sizeParam(size))}
                />
                <p class={HELP}>Shows a compact panel beside the tracked card, on the enabled side with the most free space.</p>
              </fieldset>
            </fieldset>
          </div>
        </form>
        </aside>
      </main>
    </div>
  );
}
