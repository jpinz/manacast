import { For, createSignal, onSettled } from "solid-js";
import { version } from "../../package.json";
import { parseObsOverlayEvent, toOverlayEventData } from "../obsWebSocket";
import type { CardInfo } from "../scryfall";

const SAMPLE_SESSION = "00000000000000000000000000000000";
const SAMPLE_IMAGE = "https://cards.scryfall.io/normal/front/b/0/b0faa7f2-b547-42c4-a810-839da50dadfe.jpg?1783948669";
const SAMPLE_CARD: CardInfo = {
  id: "landing-example",
  name: "Black Lotus",
  setName: "Limited Edition Alpha",
  setCode: "",
  collectorNumber: "",
  rarity: "rare",
  imageUrl: SAMPLE_IMAGE,
  prices: {},
  scryfallUri: "",
};
const SAMPLE_SETTINGS = new URLSearchParams({
  total: "0",
  details: "set,rarity",
  ipos: "0.73,0.06,0.18,0.446",
  npos: "0.72,0.54,0.26,0.12",
  dpos: "0.72,0.68,0.26,0.18",
  ts: "36",
  nts: "44",
  dts: "32",
}).toString();

const SOURCE_URL = "https://github.com/jpinz/obs-mtg-scanner";
const COLLECTORVISION_URL = "https://github.com/HanClinto/CollectorVision";
const SCRYFALL_URL = "https://scryfall.com/";
const WIZARDS_URL = "https://company.wizards.com/";

const STEPS = [
  {
    id: "step-camera",
    title: "Bring your camera",
    body: "Launch the app in a desktop browser, choose a webcam, and start the preview. The first scan loads the recognition models and catalog.",
    where: "In your browser",
  },
  {
    id: "step-stream",
    title: "Connect your stream",
    body: "Enable OBS WebSocket, enter its port and password in OBS setup, then copy your overlay URL into an OBS Browser Source.",
    where: "In OBS",
  },
  {
    id: "step-cards",
    title: "Let the cards do the talking",
    body: "Hold a card up to the camera. Recognized card details appear in your preview and on your stream. Keep the scanner tab open while streaming.",
  },
];

const FEATURES = [
  ["Make the overlay yours", "Position card details, choose what to show, and adjust colors and text sizes."],
  ["Focus the scanner", "Filter by set or Scryfall query, tune matching, and mask areas you want ignored."],
  ["Keep track of your finds", "Review saved cards and their prices in History. Celebrate valuable finds with optional effects and sound."],
];
const PRIVACY_NOTE = ["Keep your video local", "Recognition runs in your browser. Card details and tracking go to local OBS; webcam video stays on your device."];

const FAQ = [
  ["Does OBS need access to my webcam?", "No. This browser tab owns the camera. The OBS overlay is a display-only Browser Source that receives card information over the local OBS WebSocket."],
  ["What if OBS is already using my camera?", "Select OBS Virtual Camera in the scanner, or release the webcam in the other application. A camera already in use may not be available to the browser."],
  ["Do I need an internet connection?", "Yes. The scanner loads recognition models and checks the live card catalog. Card details and prices are retrieved from Scryfall. Recognition itself runs on your device."],
  ["Can I use the scanner without OBS?", "Yes. Scan cards, see the preview, and review History in the browser. Connect OBS when you want the overlay on your stream."],
];

const proseLink = "text-fg underline decoration-control decoration-1 underline-offset-[0.2em] transition-colors hover:decoration-fg";
const accentLink = "inline-flex min-h-8 items-center gap-1.5 rounded-chip font-medium text-accent transition-colors hover:text-accent-hover";
const container = "mx-auto w-full max-w-[72rem] px-5 sm:px-8";
const section = "scroll-mt-14 border-t border-line py-16 sm:py-24";
const h2Class = "text-[2rem] leading-[1.1] font-medium tracking-[-0.02em] text-balance text-fg sm:text-[2.5rem]";
const bodyText = "text-base/[1.65] text-muted sm:text-[1.0625rem]/[1.65]";

function Arrow(props: { class?: string }) {
  return (
    <svg class={props.class ?? "size-4 shrink-0"} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 12h15m-6-6 6 6-6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}

function Logo(props: { size: number }) {
  return (
    <img src={`${import.meta.env.BASE_URL}manacast-mark.svg`} alt="" width={props.size} height={props.size}
      class="shrink-0" style={{ width: `${props.size}px`, height: `${props.size}px` }} />
  );
}

export function Landing() {
  const [overlayVisible, setOverlayVisible] = createSignal(true);
  const [previewScale, setPreviewScale] = createSignal(1);
  let previewFrame: HTMLIFrameElement | undefined;
  let previewStage: HTMLDivElement | undefined;

  onSettled(() => {
    const onMessage = (message: MessageEvent) => {
      if (message.origin !== window.location.origin || message.source !== previewFrame?.contentWindow) return;
      const event = parseObsOverlayEvent(message.data);
      if (event?.type !== "ready" || event.sessionId !== SAMPLE_SESSION) return;
      previewFrame.contentWindow?.postMessage(toOverlayEventData({
        type: "settings", sessionId: SAMPLE_SESSION, settings: SAMPLE_SETTINGS,
      }), window.location.origin);
      previewFrame.contentWindow?.postMessage(toOverlayEventData({
        type: "card", sessionId: SAMPLE_SESSION, card: SAMPLE_CARD, confidence: null,
      }), window.location.origin);
    };
    window.addEventListener("message", onMessage);
    const resize = new ResizeObserver(() => setPreviewScale((previewStage?.clientWidth ?? 0) / 1920));
    if (previewStage) resize.observe(previewStage);

    return () => {
      window.removeEventListener("message", onMessage);
      resize.disconnect();
    };
  });

  return (
    <div class="min-h-dvh">
      <a href="#landing-main"
        class="btn btn-primary fixed top-3 left-3 z-50 -translate-y-[200%] focus-visible:translate-y-0">
        Skip to content
      </a>

      <header class="sticky top-0 z-40 border-b border-line bg-canvas/90 backdrop-blur-sm">
        <div class={`${container} flex h-14 items-center justify-between gap-4`}>
          <div class="flex min-w-0 items-center gap-3">
            <a href="./" aria-label="ManaCast home"
              class="flex items-center gap-2.5 rounded-control text-lg font-semibold tracking-[-0.01em] text-fg">
              <Logo size={28} />
              <span>ManaCast</span>
            </a>
            <span class="chip hidden tabular-nums sm:inline-flex">v{version}</span>
          </div>
          <nav aria-label="Main navigation" class="flex items-center gap-1 sm:gap-2">
            <a href="#how-it-works" class="btn btn-ghost hidden font-medium md:inline-flex">How it works</a>
            <a href="#questions" class="btn btn-ghost hidden font-medium md:inline-flex">Questions</a>
            <a href={SOURCE_URL} class="btn btn-ghost hidden font-medium md:inline-flex">Source</a>
            <a href="./app" class="btn btn-primary ml-1">Launch app <Arrow /></a>
          </nav>
        </div>
      </header>

      <main id="landing-main" class="scroll-mt-14">
        <section aria-labelledby="landing-title" class={`${container} pt-14 pb-16 sm:pt-24 sm:pb-24`}>
          <div class="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-end lg:gap-16">
            <h1 id="landing-title"
              class="text-[2.75rem] leading-[1.02] font-medium tracking-[-0.035em] text-balance text-fg sm:text-[4rem] lg:text-[4.75rem]">
              Your cards.<br />On camera. <span class="whitespace-nowrap text-accent">On stream.</span>
            </h1>
            <div class="lg:pb-2">
              <p class={`${bodyText} sm:text-lg/[1.6]`}>
                Show the card. Share the details. Turn your webcam into an MTG card scanner, with an overlay made for OBS.
              </p>
              <div class="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
                <a href="./app" class="btn btn-primary min-h-11 px-5 text-[0.9375rem]">Launch app <Arrow /></a>
                <a href="#how-it-works" class="inline-flex min-h-8 items-center rounded-chip text-[0.9375rem] font-medium text-fg underline decoration-control underline-offset-[0.2em] transition-colors hover:decoration-fg">How it works</a>
              </div>
              <p class="mt-4 text-sm text-subtle">Runs in your browser. Video stays on your device.</p>
            </div>
          </div>

          <figure aria-label="Example stream preview"
            class="mt-12 overflow-hidden rounded-box border border-line bg-inset sm:mt-16">
            <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line py-1.5 pr-2 pl-4">
              <span class="text-sm text-muted">From your tabletop to their screen</span>
              <button type="button" aria-pressed={overlayVisible() ? "true" : "false"} aria-controls="demo-overlay"
                onClick={() => setOverlayVisible((visible) => !visible)}
                class="group btn btn-ghost min-h-10 gap-3 px-2.5 font-medium max-sm:-ml-2.5">
                {overlayVisible() ? "Hide example overlay" : "Show example overlay"}
                <span aria-hidden="true"
                  class="flex h-5 w-9 items-center rounded-full border border-control bg-raised p-0.5 transition-colors group-aria-pressed:border-accent group-aria-pressed:bg-accent">
                  <span class="size-3.5 rounded-full bg-muted transition-transform duration-200 ease-out group-aria-pressed:translate-x-4 group-aria-pressed:bg-on-accent" />
                </span>
              </button>
            </div>
            <div ref={previewStage} role="img"
              aria-label={overlayVisible()
                ? "Example tabletop stream showing Black Lotus with its card image, name, set and rarity in the OBS overlay"
                : "Example tabletop stream showing Black Lotus without the OBS overlay"}
              class="landing-table relative aspect-video overflow-hidden">
              <div class="landing-mat absolute inset-x-[4%] inset-y-[5%] overflow-hidden rounded-[0.6rem]">
                <div class="absolute top-[18%] left-[35%] w-1/5 -rotate-7">
                  <img src={SAMPLE_IMAGE} alt="" width="488" height="680"
                    class="block h-auto w-full rounded-[4%] shadow-[0_12px_22px_rgb(0_0_0/0.55)]" />
                </div>
              </div>
              <div id="demo-overlay" aria-hidden="true"
                class={[
                  "pointer-events-none absolute inset-0 scheme-dark transition-[opacity,transform,visibility] duration-[220ms] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
                  { "invisible translate-y-2 opacity-0 motion-reduce:translate-y-0": !overlayVisible() },
                ]}>
                <iframe ref={previewFrame} title="Example OBS overlay" tabindex="-1"
                  src={`./overlay?session=${SAMPLE_SESSION}&preview=1`}
                  class="absolute top-0 left-0 h-[1080px] w-[1920px] origin-top-left border-0"
                  style={{ transform: `scale(${previewScale()})` }} />
              </div>
              <span aria-hidden="true"
                class="absolute top-2.5 left-2.5 rounded-chip bg-inset/85 px-2 py-0.5 text-xs text-muted sm:top-4 sm:left-4">
                Sample stream
              </span>
            </div>
            <figcaption class="border-t border-line px-4 py-2.5 text-[0.8125rem]/normal text-subtle">
              Illustrative tabletop with the actual OBS overlay. No camera is active. Card image via Scryfall.
            </figcaption>
          </figure>
        </section>

        <section id="how-it-works" aria-labelledby="how-title" class={section}>
          <div class={container}>
            <div class="grid gap-5 lg:grid-cols-2 lg:items-end lg:gap-16">
              <h2 id="how-title" class={h2Class}>One camera. A better view for everyone.</h2>
              <p class={`max-w-[34rem] ${bodyText}`}>
                The scanner handles the cards. OBS handles the stream. Connect them once, then keep your attention on the tabletop.
              </p>
            </div>
            <ol class="mt-12 grid gap-10 sm:mt-16 md:grid-cols-3 md:gap-8">
              <For each={STEPS}>
                {(step, index) => (
                  <li id={step.id} class="flex flex-col border-t border-line pt-6">
                    <span aria-hidden="true" class="text-sm font-medium text-accent tabular-nums">0{index() + 1}</span>
                    <h3 class="mt-3 text-xl leading-snug font-medium text-fg">{step.title}</h3>
                    <p class={`mt-2 ${bodyText}`}>{step.body}</p>
                    <div class="mt-auto pt-4">
                      {step.where
                        ? <span class="chip">{step.where}</span>
                        : <a href="./app" class={`text-[0.9375rem] ${accentLink}`}>Start scanning <Arrow /></a>}
                    </div>
                  </li>
                )}
              </For>
            </ol>
          </div>
        </section>

        <section id="workspace" aria-labelledby="control-title" class={section}>
          <div class={container}>
            <div class="grid gap-5 lg:grid-cols-2 lg:items-end lg:gap-16">
              <h2 id="control-title" class={h2Class}>Your tabletop. Your way.</h2>
              <p class={`max-w-[34rem] ${bodyText}`}>
                Keep the stream in view without keeping every setting on screen.
              </p>
            </div>
            <dl class="mt-12 grid gap-10 sm:mt-16 md:grid-cols-3 md:gap-8">
              <For each={FEATURES}>
                {([title, body]) => (
                  <div class="border-t border-line pt-6">
                    <dt class="text-xl leading-snug font-medium text-fg">{title}</dt>
                    <dd class={`mt-2 ${bodyText}`}>{body}</dd>
                  </div>
                )}
              </For>
            </dl>
            <div role="note" aria-labelledby="privacy-title"
              class="mt-12 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 rounded-box bg-accent/10 px-5 py-4 sm:px-6">
              <div class="max-w-[44rem]">
                <p id="privacy-title" class="font-medium text-accent">{PRIVACY_NOTE[0]}</p>
                <p class="mt-1.5 text-base/[1.6] text-fg/85">{PRIVACY_NOTE[1]}</p>
              </div>
              <a href="./app" class={`text-[0.9375rem] ${accentLink}`}>Explore the workspace <Arrow /></a>
            </div>
          </div>
        </section>

        <section id="questions" aria-labelledby="questions-title" class={section}>
          <div class={`${container} grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:gap-16`}>
            <div>
              <h2 id="questions-title" class={h2Class}>Before you go live.</h2>
              <p class={`mt-4 max-w-[26rem] ${bodyText}`}>
                Cameras, OBS and connectivity. More in the <a href={SOURCE_URL} class={proseLink}>source repository</a>.
              </p>
            </div>
            <div class="border-b border-line">
              <For each={FAQ}>
                {([question, answer]) => (
                  <details class="group border-t border-line">
                    <summary
                      class="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-control py-3 text-base font-medium text-fg transition-colors hover:text-accent sm:text-[1.0625rem] [&::-webkit-details-marker]:hidden">
                      {question}
                      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"
                        class="size-4 shrink-0 text-subtle transition-transform duration-200 group-open:rotate-180">
                        <path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
                      </svg>
                    </summary>
                    <p class={`max-w-[42rem] pb-5 ${bodyText}`}>{answer}</p>
                  </details>
                )}
              </For>
            </div>
          </div>
        </section>

        <section aria-labelledby="close-title" class="border-t border-line bg-inset">
          <div class={`${container} flex flex-col items-start gap-6 py-16 sm:flex-row sm:items-center sm:justify-between sm:py-20`}>
            <h2 id="close-title" class={h2Class}>Next card. <span class="text-accent">Better context.</span></h2>
            <a href="./app" class="btn btn-primary min-h-11 px-5 text-[0.9375rem]">Launch app <Arrow /></a>
          </div>
        </section>
      </main>

      <footer class="border-t border-line">
        <div class={`${container} grid gap-5 py-10 text-sm text-subtle`}>
          <div class="flex flex-wrap items-center justify-between gap-4">
            <a href="./" class="flex items-center gap-2.5 rounded-control font-semibold text-fg">
              <Logo size={24} />ManaCast
            </a>
            <a href={SOURCE_URL} class={`text-sm ${accentLink}`}>View source <Arrow /></a>
          </div>
          <p class="max-w-[42rem] leading-relaxed">
            Open source under AGPL-3.0. Recognition powered by <a href={COLLECTORVISION_URL} class={proseLink}>CollectorVision</a>.{" "}
            Card data and images via <a href={SCRYFALL_URL} class={proseLink}>Scryfall</a>. Card content belongs to <a href={WIZARDS_URL} class={proseLink}>Wizards of the Coast</a>.
          </p>
        </div>
      </footer>
    </div>
  );
}
