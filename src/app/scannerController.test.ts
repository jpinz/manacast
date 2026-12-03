import { describe, expect, it, vi } from "vitest";
import type { Applet, ScannerCallbacks, ScannerOptions } from "./scanner";
import { ScannerController, type AppletFactory, type ScannerEvents } from "./scannerController";

class FakeApplet extends EventTarget implements Applet {
  config = { camera: {} as MediaTrackConstraints };
  start = vi.fn(async () => {});
  stop = vi.fn();
  updateConfig = vi.fn();
  dispose = vi.fn();
}

const events: ScannerEvents = {
  onCameraState: vi.fn(),
  onModelStatus: vi.fn(),
  onError: vi.fn(),
  onResult: vi.fn(),
  onCardDetected: vi.fn(),
};

describe("ScannerController", () => {
  it("explains load failures instead of showing the raw error", async () => {
    const target = { replaceChildren: vi.fn() } as unknown as HTMLElement;
    const onError = vi.fn();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failingModel = new ScannerController(
      target,
      { camera: {}, catalog: { setCodes: [], booster: "", query: "" }, threshold: 0.5, ignoreZones: [] },
      { ...events, onError },
      vi.fn(async () => { throw new SyntaxError("Unexpected token '<'"); }),
      vi.fn(),
    );
    failingModel.start();
    await failingModel.idle;
    expect(onError).toHaveBeenLastCalledWith("Couldn't load the card scanner. Check your connection, then press “Start camera” to try again.");

    const failingCatalog = new ScannerController(
      target,
      { camera: {}, catalog: { setCodes: ["w-e"], booster: "", query: "" }, threshold: 0.5, ignoreZones: [] },
      { ...events, onError },
      vi.fn(),
      vi.fn(async () => { throw new Error("Set codes must contain only letters and numbers."); }),
    );
    failingCatalog.start();
    await failingCatalog.idle;
    expect(onError).toHaveBeenLastCalledWith(
      "Couldn't load the card list: Set codes must contain only letters and numbers. Check the Recognition filters, then press “Start camera” to try again.",
    );
    vi.restoreAllMocks();
  });

  it("resolves Scryfall filters before loading and starts the scanner", async () => {
    const applet = new FakeApplet();
    const target = { replaceChildren: vi.fn() } as unknown as HTMLElement;
    const factory: AppletFactory = vi.fn(async (_target: HTMLElement, _options: ScannerOptions, _callbacks: ScannerCallbacks) => applet);
    const resolveCardIds = vi.fn(async () => ["print-1", "print-2"]);
    const controller = new ScannerController(
      target,
      {
        camera: {},
        catalog: { setCodes: ["woe"], booster: "", query: "t:creature" },
        threshold: 0.6,
        ignoreZones: [],
      },
      events,
      factory,
      resolveCardIds,
    );

    controller.start();
    await controller.idle;

    expect(resolveCardIds).toHaveBeenCalledWith(
      { setCodes: ["woe"], booster: "", query: "t:creature" },
      expect.any(AbortSignal),
    );
    expect(factory).toHaveBeenCalledWith(
      target,
      expect.objectContaining({ allowedCardIds: ["print-1", "print-2"] }),
      expect.any(Object),
    );
    expect(applet.start).toHaveBeenCalledOnce();
    controller.dispose();
  });

  it("recreates the applet when the filter changes", async () => {
    const applets = [new FakeApplet(), new FakeApplet()];
    const target = { replaceChildren: vi.fn() } as unknown as HTMLElement;
    let appletIndex = 0;
    const factory: AppletFactory = vi.fn(async (_target: HTMLElement, _options: ScannerOptions, _callbacks: ScannerCallbacks) => applets[appletIndex++]);
    const resolveCardIds = vi.fn(async (catalog: { setCodes: readonly string[] }) => [catalog.setCodes[0]]);
    const controller = new ScannerController(
      target,
      {
        camera: {},
        catalog: { setCodes: ["woe"], booster: "", query: "" },
        threshold: 0.5,
        ignoreZones: [],
      },
      events,
      factory,
      resolveCardIds,
    );

    controller.start();
    await controller.idle;
    controller.setCatalog({ setCodes: ["mom"], booster: "", query: "" });
    await controller.idle;

    expect(applets[0].dispose).toHaveBeenCalledOnce();
    expect(applets[1].start).toHaveBeenCalledOnce();
    expect(vi.mocked(factory).mock.calls[1][1].allowedCardIds).toEqual(["mom"]);
    controller.dispose();
  });

  it("applies zone changes made while an applet is loading and after it starts", async () => {
    const applet = new FakeApplet();
    let finish!: (applet: Applet) => void;
    const loading = new Promise<Applet>((resolve) => { finish = resolve; });
    const factory: AppletFactory = vi.fn(() => loading);
    const controller = new ScannerController(
      { replaceChildren: vi.fn() } as unknown as HTMLElement,
      { camera: {}, catalog: { setCodes: [], booster: "", query: "" }, threshold: 0.5, ignoreZones: [] },
      events, factory, vi.fn(),
    );
    controller.start();
    await Promise.resolve();
    const zone = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 } as const;
    controller.setIgnoreZones([zone]);
    finish(applet);
    await controller.idle;
    expect(applet.updateConfig).toHaveBeenCalledWith({ ignoreZones: [zone] });
    controller.setIgnoreZones([]);
    expect(applet.updateConfig).toHaveBeenLastCalledWith({ ignoreZones: [] });
    controller.dispose();
  });
});
