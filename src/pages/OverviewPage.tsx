import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { CategoryEntry, RegistryEntry } from '../app/toolRegistryTypes';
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
  groups?: CategoryEntry['overviewGroups'];
}

function renderCard(entry: RegistryEntry, heading: 'h2' | 'h3') {
  return entry.kind === 'category' ? <CategoryCard entry={entry} heading={heading} /> : <ToolCard entry={entry} heading={heading} />;
}

function OverviewGrid({
  overviewId,
  entries,
  emptyMessage = 'Für diese Übersicht sind noch keine Einträge verfügbar.',
  showReset,
  heading = 'h2',
}: Pick<OverviewPageProps, 'overviewId' | 'entries' | 'emptyMessage'> & { showReset?: boolean; heading?: 'h2' | 'h3' }) {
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
      {sortable && <div className="overview-order-controls">
        {showReset && customized && <Button variant="secondary" disabled={!!preview} onClick={() => {
          capturePositions();
          save([]);
          setAnnouncement('Standardreihenfolge wiederhergestellt.');
        }}>Standardreihenfolge wiederherstellen</Button>}
        <p className="visually-hidden" role="status">{announcement}</p>
      </div>}
      {entries.length > 0 ? (
        <ul className="overview-grid" role="list" ref={grid} data-sortable={sortable} data-dragging={!!preview}>
          {arranged.map((entry, index) => (
            <li key={entry.id} data-overview-entry={entry.id} data-moving={entry.id === preview?.id}
              onKeyDown={(event) => moveWithKeyboard(event, entry.id, index)}>
              {renderCard(entry, heading)}
            </li>
          ))}
        </ul>
      ) : (
        <div className="overview-empty">{emptyMessage}</div>
      )}
      {preview && moving && createPortal(
        <div ref={floating} className="overview-drag-preview" inert aria-hidden="true"
          style={{ width: preview.width, transform: `translate3d(${preview.x}px, ${preview.y}px, 0)` }}>{renderCard(moving, heading)}</div>,
        document.body,
      )}
    </>
  );
}

export function OverviewPage({ overviewId, title, description, entries, emptyMessage, children, groups }: OverviewPageProps) {
  const [resetCount, setResetCount] = useState(0);
  const sections = groups?.map(({ id, title, entryIds }) => ({
    id, title, entries: orderEntries(entries.filter((entry) => entryIds.includes(entry.id)), entryIds),
  }));
  const ungrouped = entries.filter(({ id }) => !groups?.some(({ entryIds }) => entryIds.includes(id)));
  if (sections && ungrouped.length) sections.push({ id: `${overviewId}-other`, title: 'Weitere Bereiche', entries: ungrouped });

  return <>
    <PageHeading title={title} description={description} variant="overview" action={sections &&
      <Button variant="secondary" onClick={() => {
        for (const { id } of sections) writeOrder(id, []);
        setResetCount((current) => current + 1);
      }}>Standardreihenfolge wiederherstellen</Button>} />
    {sections ? <div className="overview-groups">
      {sections.map((section) => <section key={section.id} aria-labelledby={`${section.id}-heading`}>
        <h2 id={`${section.id}-heading`}>{section.title}</h2>
        <OverviewGrid key={resetCount} overviewId={section.id} entries={section.entries} emptyMessage={emptyMessage} heading="h3" />
      </section>)}
      <p className="visually-hidden" role="status">{resetCount > 0 && 'Standardreihenfolge wiederhergestellt.'}</p>
    </div> : <OverviewGrid overviewId={overviewId} entries={entries} emptyMessage={emptyMessage} showReset />}
    {children}
  </>;
}
