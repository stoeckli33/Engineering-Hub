import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { RegistryEntry } from '../app/toolRegistryTypes';
import { Button } from '../components/Button';
import { CategoryCard, ToolCard } from '../components/Cards';
import { PageHeading } from '../components/PageLayout';
import { moveEntry, orderEntries, readOrder, writeOrder } from './overviewOrder';
import { useOverviewDrag } from './useOverviewDrag';

interface OverviewPageProps {
  overviewId: string;
  title: string;
  description?: string;
  entries: readonly RegistryEntry[];
  emptyMessage?: ReactNode;
  children?: ReactNode;
}

function renderCard(entry: RegistryEntry) {
  return entry.kind === 'category' ? <CategoryCard entry={entry} /> : <ToolCard entry={entry} />;
}

export function OverviewPage({
  overviewId,
  title,
  description,
  entries,
  emptyMessage = 'Für diese Übersicht sind noch keine Einträge verfügbar.',
  children,
}: OverviewPageProps) {
  const instructions = useId();
  const grid = useRef<HTMLUListElement>(null);
  const previous = useRef(new Map<HTMLElement, { x: number; y: number }>());
  const focusEntry = useRef<string | undefined>(undefined);
  const [saved, setSaved] = useState(() => readOrder(overviewId));
  const [temporary, setTemporary] = useState<string[]>();
  const [announcement, setAnnouncement] = useState('');
  const arranged = orderEntries(entries, temporary ?? saved);
  const ids = arranged.map(({ id }) => id);
  const sortable = entries.length > 1;
  const customized = orderEntries(entries, saved).some((entry, index) => entry.id !== entries[index].id);

  function capturePositions() {
    if (!grid.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const gridBox = grid.current.getBoundingClientRect();
    previous.current = new Map(Array.from(grid.current.children, (child) => {
      const box = child.getBoundingClientRect();
      return [child as HTMLElement, { x: box.left - gridBox.left, y: box.top - gridBox.top }];
    }));
  }

  function save(order: string[], id?: string) {
    const next = orderEntries(entries, order);
    const atDefault = next.every((entry, index) => entry.id === entries[index].id);
    const position = next.findIndex((entry) => entry.id === id);
    const savedOrder = atDefault ? [] : next.map((entry) => entry.id);
    setSaved(savedOrder);
    writeOrder(overviewId, savedOrder);
    if (position >= 0) setAnnouncement(`${next[position].title}, Position ${position + 1} von ${next.length}.`);
  }

  const { preview, floating } = useOverviewDrag({
    grid, ids,
    onPreview(order) { capturePositions(); setTemporary(order); },
    onDrop(order, id) {
      capturePositions();
      setTemporary(undefined);
      if (order) save(order, id);
      else setAnnouncement('Verschieben abgebrochen.');
    },
  });
  const moving = arranged.find(({ id }) => id === preview?.id);

  useLayoutEffect(() => {
    const list = grid.current;
    if (!list) return;
    if (previous.current.size) {
      const style = getComputedStyle(list);
      const duration = Number.parseFloat(style.getPropertyValue('--motion-hover'));
      const easing = style.getPropertyValue('--motion-ease').trim();
      for (const [item, first] of previous.current) {
        if (item.parentElement !== list) continue;
        for (const animation of item.getAnimations()) animation.cancel();
        const x = first.x - item.offsetLeft;
        const y = first.y - item.offsetTop;
        if ((Math.abs(x) > 1 || Math.abs(y) > 1) && item.dataset.moving !== 'true') {
          item.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration, easing });
        }
      }
      previous.current.clear();
    }
    if (focusEntry.current) {
      Array.from(list.children).find((item) => (item as HTMLElement).dataset.overviewEntry === focusEntry.current)
        ?.querySelector('a')?.focus({ preventScroll: true });
      focusEntry.current = undefined;
    }
  });

  function moveWithKeyboard(event: KeyboardEvent, id: string, index: number) {
    if (!sortable || preview || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const target = index + (event.key === 'ArrowLeft' ? -1 : 1);
    if (target < 0 || target >= ids.length) return;
    capturePositions();
    focusEntry.current = id;
    save(moveEntry(ids, id, target), id);
  }

  return (
    <>
      <PageHeading title={title} description={description} variant="overview" />
      {sortable && <div className="overview-order-controls">
        <p className="field-description" id={instructions}>Karten zum Verschieben gedrückt halten oder Alt + ←/→ verwenden.</p>
        <Button variant="secondary" disabled={!customized || !!preview} onClick={() => {
          capturePositions();
          save([]);
          setAnnouncement('Standardreihenfolge wiederhergestellt.');
        }}>Standardreihenfolge wiederherstellen</Button>
        <p className="visually-hidden" role="status">{announcement}</p>
      </div>}
      {entries.length > 0 ? (
        <ul className="overview-grid" role="list" ref={grid} data-sortable={sortable} data-dragging={!!preview} aria-describedby={sortable ? instructions : undefined}>
          {arranged.map((entry, index) => (
            <li key={entry.id} data-overview-entry={entry.id} data-moving={entry.id === preview?.id}
              onKeyDown={(event) => moveWithKeyboard(event, entry.id, index)}>
              {renderCard(entry)}
            </li>
          ))}
        </ul>
      ) : (
        <div className="overview-empty">{emptyMessage}</div>
      )}
      {preview && moving && createPortal(
        <div ref={floating} className="overview-drag-preview" inert aria-hidden="true"
          style={{ width: preview.width, transform: `translate3d(${preview.x}px, ${preview.y}px, 0)` }}>{renderCard(moving)}</div>,
        document.body,
      )}
      {children}
    </>
  );
}
