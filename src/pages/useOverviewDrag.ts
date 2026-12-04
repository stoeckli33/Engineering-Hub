import { useEffect, useEffectEvent, useRef, useState, type RefObject } from 'react';
import { moveEntry } from './overviewOrder';

interface Point { x: number; y: number }
interface DragPreview extends Point { id: string; width: number }
interface Gesture {
  id: string;
  type: 'pointer' | 'touch';
  contact: number;
  start: Point;
  point: Point;
  card: HTMLElement;
  timer: number;
  drag?: { order: string[]; offset: Point; width: number };
}

const touchHold = 420;
const mouseHold = 170;
const movementThreshold = 8;

function readPoint(event: MouseEvent | Touch): Point {
  return { x: event.clientX, y: event.clientY };
}

function inside(point: Point, box: DOMRect): boolean {
  return point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom;
}

function slotAt(grid: HTMLUListElement, point: Point): number {
  const box = grid.getBoundingClientRect();
  if (!inside(point, box)) return -1;

  let closest = -1;
  let distance = Infinity;
  Array.from(grid.children).forEach((child, index) => {
    const item = child as HTMLElement;
    // Layout offsets stay put while the previous FLIP animation is still playing.
    const left = box.left + item.offsetLeft;
    const top = box.top + item.offsetTop;
    const dx = Math.max(left - point.x, point.x - left - item.offsetWidth, 0);
    const dy = Math.max(top - point.y, point.y - top - item.offsetHeight, 0);
    const next = dx ** 2 + dy ** 2;
    if (next < distance) { distance = next; closest = index; }
  });
  return closest;
}

function previewPosition(drag: NonNullable<Gesture['drag']>, point: Point): Point {
  const edge = 4;
  return {
    x: Math.max(edge, Math.min(point.x - drag.offset.x, document.documentElement.clientWidth - drag.width - edge)),
    y: point.y - drag.offset.y,
  };
}

function targetCard(target: EventTarget | null, grid: HTMLUListElement): HTMLElement | undefined {
  const card = target instanceof Element ? target.closest<HTMLElement>('[data-overview-entry]') : null;
  return card?.parentElement === grid ? card : undefined;
}

export function useOverviewDrag({ grid, ids, onPreview, onDrop }: {
  grid: RefObject<HTMLUListElement | null>;
  ids: readonly string[];
  onPreview: (order: string[]) => void;
  onDrop: (order: string[] | undefined, id: string) => void;
}) {
  const [preview, setPreview] = useState<DragPreview>();
  const floating = useRef<HTMLDivElement>(null);
  const enabled = ids.length > 1;
  const currentIds = useEffectEvent(() => [...ids]);
  const updateOrder = useEffectEvent(onPreview);
  const finishOrder = useEffectEvent(onDrop);

  useEffect(() => {
    const list = grid.current;
    if (!list || !enabled) return;

    let gesture: Gesture | undefined;
    let frame = 0;
    let blockClick = 0;

    function end(commit: boolean) {
      const current = gesture;
      if (!current) return;
      gesture = undefined;
      window.clearTimeout(current.timer);
      window.cancelAnimationFrame(frame);
      if (!current.drag) return;
      blockClick = Date.now() + 600;
      setPreview(undefined);
      finishOrder(commit ? current.drag.order : undefined, current.id);
    }

    function reorder(current: Gesture) {
      const drag = current.drag!;
      const slot = slotAt(list!, current.point);
      if (slot >= 0 && drag.order[slot] !== current.id) {
        drag.order = moveEntry(drag.order, current.id, slot);
        updateOrder(drag.order);
      }
      return slot >= 0;
    }

    function draw() {
      const current = gesture;
      if (!current?.drag) return;
      const { x, y } = previewPosition(current.drag, current.point);
      if (floating.current) floating.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      const bounds = list!.getBoundingClientRect();
      const edge = 56;
      const remaining = window.innerHeight - current.point.y;
      if (current.point.y > 0 && current.point.y < edge && bounds.top < edge) window.scrollBy(0, -Math.ceil((edge - current.point.y) / 5));
      if (remaining > 0 && remaining < edge && bounds.bottom > window.innerHeight - edge) window.scrollBy(0, Math.ceil((edge - remaining) / 5));
      reorder(current);
      frame = window.requestAnimationFrame(draw);
    }

    function activate(current: Gesture) {
      if (gesture !== current || current.drag) return;
      const box = current.card.getBoundingClientRect();
      current.drag = { order: currentIds(), offset: { x: current.start.x - box.left, y: current.start.y - box.top }, width: box.width };
      setPreview({ id: current.id, width: box.width, ...previewPosition(current.drag, current.point) });
      frame = window.requestAnimationFrame(draw);
    }

    function begin(card: HTMLElement, type: Gesture['type'], contact: number, point: Point) {
      const current: Gesture = { id: card.dataset.overviewEntry!, card, type, contact, start: point, point, timer: 0 };
      current.timer = window.setTimeout(() => activate(current), type === 'touch' ? touchHold : mouseHold);
      gesture = current;
    }

    function move(current: Gesture, point: Point) {
      current.point = point;
      if (current.drag || Math.hypot(point.x - current.start.x, point.y - current.start.y) < movementThreshold) return;
      if (current.type === 'touch') end(false);
      else activate(current);
    }

    function pointerDown(event: PointerEvent) {
      if (event.pointerType === 'touch') return;
      if (!gesture) blockClick = 0;
      const card = targetCard(event.target, list!);
      if (card && !gesture && event.button === 0 && event.isPrimary && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
        begin(card, 'pointer', event.pointerId, readPoint(event));
      }
    }

    function pointerMove(event: PointerEvent) {
      if (gesture?.type === 'pointer' && gesture.contact === event.pointerId) {
        if (event.buttons & 1) move(gesture, readPoint(event));
        else end(false);
      }
    }

    function pointerEnd(event: PointerEvent) {
      if (gesture?.type !== 'pointer' || gesture.contact !== event.pointerId) return;
      gesture.point = readPoint(event);
      end(event.type === 'pointerup' && !!gesture.drag && reorder(gesture));
    }

    function touchStart(event: TouchEvent) {
      if (event.touches.length > 1) { end(false); return; }
      if (!gesture) blockClick = 0;
      const card = targetCard(event.target, list!);
      const touch = event.changedTouches[0];
      if (card && touch && !gesture) begin(card, 'touch', touch.identifier, readPoint(touch));
    }

    function touchMove(event: TouchEvent) {
      if (gesture?.type !== 'touch') return;
      const contact = gesture.contact;
      const touch = Array.from(event.changedTouches).find(({ identifier }) => identifier === contact);
      if (!touch) return;
      if (gesture.drag && event.cancelable) event.preventDefault();
      move(gesture, readPoint(touch));
    }

    function touchEnd(event: TouchEvent) {
      if (gesture?.type !== 'touch') return;
      const contact = gesture.contact;
      const touch = Array.from(event.changedTouches).find(({ identifier }) => identifier === contact);
      if (!touch) return;
      if (gesture.drag && event.cancelable) event.preventDefault();
      gesture.point = readPoint(touch);
      end(event.type === 'touchend' && !!gesture.drag && reorder(gesture));
    }

    function cancel() { end(false); }
    function escape(event: KeyboardEvent) { if (event.key === 'Escape') cancel(); }
    function click(event: MouseEvent) {
      if (event.detail > 0 && Date.now() < blockClick) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    function contextMenu(event: MouseEvent) {
      if (gesture?.type === 'touch' || gesture?.drag) event.preventDefault();
    }
    function preventLinkDrag(event: DragEvent) { event.preventDefault(); }

    const controller = new AbortController();
    const { signal } = controller;
    list.addEventListener('pointerdown', pointerDown, { signal });
    list.addEventListener('touchstart', touchStart, { signal, passive: true });
    window.addEventListener('touchstart', (event) => { if (event.touches.length > 1) cancel(); }, { signal, passive: true });
    list.addEventListener('touchmove', touchMove, { signal, passive: false });
    list.addEventListener('touchend', touchEnd, { signal, passive: false });
    list.addEventListener('touchcancel', touchEnd, { signal });
    list.addEventListener('click', click, { signal, capture: true });
    list.addEventListener('contextmenu', contextMenu, { signal });
    list.addEventListener('dragstart', preventLinkDrag, { signal });
    window.addEventListener('pointermove', pointerMove, { signal });
    window.addEventListener('pointerup', pointerEnd, { signal });
    window.addEventListener('pointercancel', pointerEnd, { signal });
    window.addEventListener('keydown', escape, { signal });
    window.addEventListener('blur', cancel, { signal });
    window.addEventListener('resize', cancel, { signal });

    return () => {
      controller.abort();
      window.clearTimeout(gesture?.timer);
      window.cancelAnimationFrame(frame);
    };
  }, [enabled, grid]);

  return { preview, floating };
}
