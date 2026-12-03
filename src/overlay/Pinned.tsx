import type { JSX } from "@solidjs/web";
import { For, Show } from "solid-js";
import type { LayoutBox, LayoutItem } from "../settings";
import { RESIZE_HANDLES, type ResizeHandle } from "./dragPosition";
import type { Size } from "./followPlacement";
import { SURFACE } from "./Panel";

const LABELS: Record<LayoutItem, string> = {
  image: "Picture",
  name: "Name",
  details: "Details",
  total: "Total value",
  highest: "Highest value card",
  previous: "Previous cards",
};

export const HANDLE_CURSORS: Record<ResizeHandle, string> = {
  n: "ns-resize",
  s: "ns-resize",
  e: "ew-resize",
  w: "ew-resize",
  ne: "nesw-resize",
  sw: "nesw-resize",
  nw: "nwse-resize",
  se: "nwse-resize",
};

/**
 * Handles are large because the editing preview is shown scaled down to about a third.
 * The hit area is `--handle` square; the visible grip is its ::after.
 */
const HANDLE_CLASSES: Record<ResizeHandle, string> = {
  n: "inset-x-(--handle) top-[calc(var(--handle)/-2)] h-(--handle) after:h-3.5 after:w-[min(64px,100%)]",
  s: "inset-x-(--handle) bottom-[calc(var(--handle)/-2)] h-(--handle) after:h-3.5 after:w-[min(64px,100%)]",
  e: "inset-y-(--handle) right-[calc(var(--handle)/-2)] w-(--handle) after:h-[min(64px,100%)] after:w-3.5",
  w: "inset-y-(--handle) left-[calc(var(--handle)/-2)] w-(--handle) after:h-[min(64px,100%)] after:w-3.5",
  ne: "top-[calc(var(--handle)/-2)] right-[calc(var(--handle)/-2)] size-(--handle) after:size-full",
  nw: "top-[calc(var(--handle)/-2)] left-[calc(var(--handle)/-2)] size-(--handle) after:size-full",
  se: "bottom-[calc(var(--handle)/-2)] right-[calc(var(--handle)/-2)] size-(--handle) after:size-full",
  sw: "bottom-[calc(var(--handle)/-2)] left-[calc(var(--handle)/-2)] size-(--handle) after:size-full",
};

/** What the pointer is doing to a component: moving it, or resizing it from a handle. */
export type DragMode = "move" | ResizeHandle;

/**
 * A component pinned to a canvas box; movable and resizable while the layout is being edited in the preview.
 * With `aspect` (width / height) the content is fitted inside the box keeping that ratio.
 */
export function Pinned(props: {
  item: LayoutItem;
  box: LayoutBox;
  canvas: Size;
  aspect?: number;
  fontSize: number;
  backgroundOpacity?: number;
  visible: boolean;
  editing: boolean;
  dragging: DragMode | null;
  onDragStart: (item: LayoutItem, mode: DragMode, element: HTMLElement, event: PointerEvent) => void;
  onDragMove: (event: PointerEvent) => void;
  onDragEnd: (event: PointerEvent, cancelled: boolean) => void;
  children: JSX.Element;
}) {
  const fitted = () => {
    const aspect = props.aspect;
    if (!aspect) return undefined;
    const width = Math.min(props.box.width * props.canvas.width, props.box.height * props.canvas.height * aspect);
    return { width: `${width}px`, height: `${width / aspect}px` };
  };

  const startDrag = (event: PointerEvent & { currentTarget: HTMLElement }) => {
    const handle = (event.target as HTMLElement).closest<HTMLElement>("[data-handle]")?.dataset.handle as ResizeHandle | undefined;
    props.onDragStart(props.item, handle ?? "move", event.currentTarget, event);
  };

  return (
    <section
      class={[
        "absolute transition-[opacity,translate] duration-250 ease-out motion-reduce:transition-none",
        props.visible ? "opacity-100" : "translate-y-[0.75em] opacity-0",
        props.editing
          ? "pointer-events-auto touch-none outline-4 outline-(--accent) outline-dashed select-none"
          : "pointer-events-none",
        props.editing && (props.dragging !== null ? "cursor-grabbing" : "cursor-grab"),
        { "flex items-center justify-center": props.item === "image" },
      ]}
      style={{
        left: `${props.box.x * 100}%`,
        top: `${props.box.y * 100}%`,
        width: `${props.box.width * 100}%`,
        height: `${props.box.height * 100}%`,
        "font-size": `${props.fontSize}px`,
        cursor: props.dragging && props.dragging !== "move" ? HANDLE_CURSORS[props.dragging] : undefined,
      }}
      aria-live={props.item === "image" ? undefined : "polite"}
      onPointerDown={startDrag}
      onPointerMove={(event) => props.onDragMove(event)}
      onPointerUp={(event) => props.onDragEnd(event, false)}
      onPointerCancel={(event) => props.onDragEnd(event, true)}
    >
      <div
        class={[
          "size-full wrap-anywhere",
          props.item === "image"
            ? "flex-none overflow-visible *:shadow-[0_0.75em_2.5em_rgb(0_0_0/0.45)]"
            : `${SURFACE} flex-col overflow-hidden`,
        ]}
        style={{ ...fitted(), "--panel-opacity": props.backgroundOpacity }}
      >
        {props.children}
      </div>
      <Show when={props.editing}>
        <span
          class="pointer-events-none absolute top-[18px] left-[18px] z-1 rounded-control bg-(--accent) px-3 py-1 text-[22px] leading-tight font-semibold text-on-accent"
          aria-hidden="true"
        >
          {LABELS[props.item]}
        </span>
        <For each={RESIZE_HANDLES}>
          {(handle) => (
            <span
              class={[
                "absolute z-2 grid place-items-center [--handle:28px]",
                "after:rounded-[6px] after:border-3 after:border-inset after:bg-(--accent) after:content-['']",
                HANDLE_CLASSES[handle],
              ]}
              data-handle={handle}
              style={{ cursor: HANDLE_CURSORS[handle] }}
              aria-hidden="true"
            />
          )}
        </For>
      </Show>
    </section>
  );
}
