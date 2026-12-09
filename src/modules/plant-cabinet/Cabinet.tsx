import { useId, useRef, useState, type CSSProperties, type DragEvent } from 'react';
import { Button } from '../../components/Button';
import { SHELF_IDS, SHELF_WIDTH_CM, type CabinetData, type ShelfId, type SpeciesId, type Stage } from './model';
import { getPlantProfile, LAMP_NAME, PLANT_SIZES, SHELF_LABELS } from './profiles';
import { plantPosition, totalPlantHeight } from './cabinetLighting';
import { plantColour } from './placement';
import './cabinet-visual.css';

const monsteraHeart = 'M50 98C27 88 8 68 8 45C6 23 21 8 39 7C43 7 47 10 50 14C52 9 60 4 66 4C86 3 96 22 93 43C91 65 74 86 50 98Z';
const monsteraSplit = 'M50 98C42 95 30 88 24 82L41 75Q42 69 38 70L19 76Q13 71 11 65L34 61Q40 56 33 55L8 57Q5 50 6 43L31 45Q37 42 32 39L6 34Q8 24 13 20L34 29Q41 31 38 26L20 14C28 8 40 4 49 13C54 2 65 2 73 6L61 24Q59 30 66 27L80 10Q88 15 91 21L70 36Q66 42 73 39L95 29Q98 36 96 43L73 49Q66 53 72 55L93 52Q90 62 85 67L65 64Q60 65 64 70L79 75Q68 90 50 98ZM43 39Q46 30 48 39Q49 47 46 51Q42 50 43 39ZM55 56Q60 48 63 49Q65 53 59 60Q53 65 55 56Z';
const alocasiaArrow = 'M50 1C46 15 39 36 26 52C18 63 11 75 13 92C18 106 37 100 50 83C59 101 78 108 85 96C91 82 81 65 71 51C61 38 55 17 50 1Z';
const pothosHeart = 'M50 98C40 85 15 72 8 46C1 17 18 4 36 11Q46 14 49 25Q56 10 70 12C94 14 96 39 85 61C75 79 61 88 50 98Z';
const adansoniiLeaf = 'M50 99C20 87 6 63 13 38C17 23 31 12 52 3C76 9 89 27 87 49C84 74 67 89 50 99ZM32 38Q42 23 45 30Q43 43 34 49Q29 50 32 38ZM59 32Q71 22 74 29Q72 41 60 48Q55 49 59 32ZM30 57Q41 49 43 54Q43 65 35 70Q28 72 30 57ZM59 58Q71 49 72 54Q72 62 63 72Q57 76 59 58Z';
const velvetLeaf = 'M50 5C40 15 10 32 10 66C10 88 22 101 36 98Q46 97 50 83Q55 97 65 98C83 99 92 83 90 63C88 31 65 20 50 5Z';
const rosetteLeaf = 'M50 1C41 16 17 38 18 58C20 81 35 96 50 92C72 89 84 73 82 54C79 36 59 15 50 1Z';

type Leaf = readonly [x: number, y: number, size: number, angle: number];

const monsteraLeaves = [
  [[84, 123, .45, -40], [112, 116, .45, 31], [104, 104, .46, -5]],
  [[68, 130, .55, -53], [122, 136, .52, 55], [130, 107, .58, 34], [92, 113, .62, -30], [106, 93, .66, 3]],
  [[62, 133, .49, -52], [136, 140, .48, 59], [123, 120, .53, 40], [70, 116, .62, -43], [131, 111, .67, 38], [88, 96, .68, -24], [107, 97, .84, 6]],
] as const satisfies readonly (readonly Leaf[])[];

const alocasiaLeaves = [
  [[85, 124, .49, -17], [115, 129, .4, 24], [104, 114, .51, 9]],
  [[81, 122, .62, -31], [119, 128, .55, 30], [113, 109, .61, 17], [97, 113, .66, -7]],
  [[72, 135, .62, -43], [131, 134, .61, 42], [80, 117, .65, -30], [120, 111, .7, 22], [95, 100, .82, -8], [106, 125, .58, 8]],
] as const satisfies readonly (readonly Leaf[])[];

const pothosLeaves = [
  [[76, 135, .35, -48], [122, 137, .35, 43], [102, 121, .43, -2], [144, 163, .25, 112]],
  [[80, 127, .4, -41], [119, 123, .4, 33], [102, 115, .49, 4], [129, 149, .31, 99], [144, 177, .29, 123], [69, 160, .3, -104], [169, 191, .23, 150]],
  [[76, 121, .42, -39], [124, 117, .43, 37], [99, 105, .47, -7], [54, 143, .38, -70], [136, 143, .37, 81], [145, 170, .34, 107], [167, 190, .29, 125], [169, 205, .24, 153], [54, 171, .34, -99], [38, 195, .28, -141], [35, 205, .24, -168]],
] as const satisfies readonly (readonly Leaf[])[];

const stageIndex = { young: 0, growing: 1, mature: 2 } as const satisfies Record<Stage, number>;
const dimensions = new Intl.NumberFormat('de-CH', { maximumFractionDigits: 2 });

export function PlantIllustration({ species, stage }: { species: SpeciesId; stage: Stage }) {
  const id = useId();
  const scale = stageIndex[stage];
  const { habit, palette, pattern, vein, stem } = getPlantProfile(species).art;
  const upright = habit === 'arrow' || habit === 'velvet' || habit === 'rosette';
  const trailing = habit === 'vine' || habit === 'adansonii';
  const sourceLeaves = (upright ? alocasiaLeaves : trailing ? pothosLeaves : monsteraLeaves)[scale];
  const leaves = sourceLeaves.map(([x, y, size, angle]) => [x, y, size * (habit === 'adansonii' ? .87 : 1), angle] as const);
  const pot = scale * 4;
  const pigments = { cream: '#efe8cd', lime: '#c4de71', gold: '#d4d286', marble: '#e1e4bc' };

  return <svg className="cabinet-botanical" viewBox="0 0 200 220" preserveAspectRatio="xMidYMax meet" focusable="false" aria-hidden="true">
    <defs>
      <linearGradient id={`${id}-leaf`} x2=".92" y2=".76">
        <stop stopColor={palette[0]} /><stop offset=".42" stopColor={palette[1]} /><stop offset="1" stopColor={palette[2]} />
      </linearGradient>
      <linearGradient id={`${id}-pot`} x2="1" y2=".12">
        <stop stopColor="#a1664f" /><stop offset=".45" stopColor="#c48464" /><stop offset="1" stopColor="#83513c" />
      </linearGradient>
      <radialGradient id={`${id}-gloss`} cx=".28" cy=".28" r=".7">
        <stop stopColor="#ebf4d9" stopOpacity={habit === 'velvet' ? '.13' : '.24'} /><stop offset="1" stopColor="#ebf4d9" stopOpacity="0" />
      </radialGradient>
    </defs>
    <ellipse className="cabinet-pot-shadow" cx="100" cy="204" rx={32 + pot} ry="4" />
    <path d={`M${72 - pot} 166H${128 + pot}L${123 + pot * .6} 195Q${121 + pot * .6} 203 114 203H86Q${79 - pot * .6} 203 ${77 - pot * .6} 195Z`}
      fill={`url(#${id}-pot)`} stroke="#805340" strokeWidth="1.4" />
    <path d={`M${82 - pot * .4} 179L${85 - pot * .4} 193M${88 - pot * .35} 180L${90 - pot * .35} 197`}
      fill="none" stroke="#dea288" strokeWidth="1" opacity=".62" />
    <ellipse cx="100" cy="167" rx={30 + pot} ry="7" fill="#63493a" stroke="#ca8b6b" strokeWidth="3" />
    <ellipse cx="100" cy="168" rx={23 + pot} ry="3.6" fill="#48382b" />
    <g fill="none" stroke={stem ?? (upright ? '#688459' : '#6c8749')} strokeWidth={trailing ? '3' : '4'} strokeLinecap="round">
      {leaves.map(([x, y]) => {
        const path = trailing && y > 146 ? `M101 167C${x < 100 ? 70 : 137} 137 ${x} 150 ${x} ${y}` : `M100 167Q${(x + 100) / 2} ${y + 19} ${x} ${y}`;
        return <g key={`${x}-${y}`}><path d={path} />{species === 'alocasia-zebrina' && <path d={path} stroke="#594934" strokeDasharray="2 4" />}</g>;
      })}
    </g>
    {leaves.map(([x, y, size, angle], index) => {
      const split = scale === 2 || (scale === 1 && index >= 3);
      const shape = { monstera: split ? monsteraSplit : monsteraHeart, adansonii: scale ? adansoniiLeaf : pothosHeart,
        arrow: alocasiaArrow, velvet: velvetLeaf, vine: pothosHeart, rosette: rosetteLeaf }[habit];
      return <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${angle}) scale(${size}) translate(-50 ${upright ? -83 : -100})`}>
        <g transform={upright ? undefined : `translate(0 ${trailing ? 125 : 114}) scale(1 -1)`}>
          <clipPath id={`${id}-edge-${index}`}><path d={shape} clipRule="evenodd" /></clipPath>
          <path d={shape} fill={`url(#${id}-leaf)`} fillRule="evenodd" stroke={palette[2]} strokeWidth="1.6" />
          <path d={shape} fill={`url(#${id}-gloss)`} fillRule="evenodd" />
          {pattern && <g clipPath={`url(#${id}-edge-${index})`} fill={pigments[pattern]} opacity={.83}>
            {pattern === 'cream' || pattern === 'lime'
              ? <path transform={index % 2 ? 'translate(100 0) scale(-1 1)' : undefined}
                  d={pattern === 'cream' ? 'M0 3H52Q71 23 54 39T63 69Q43 76 56 100H0Z' : 'M42 12Q47 25 53 27L66 43 57 50 64 68 51 89 46 64 37 51 43 34Z'} />
              : <path d="M8 20Q26 18 39 23L48 49 37 44 31 55 19 49ZM54 11L67 16 61 26 76 29 66 40 55 33ZM63 47Q83 42 79 58L68 80 55 68ZM17 66L31 61 38 77 29 91 21 87ZM46 69L51 73 48 83 41 80Z"
                  transform={index % 2 ? 'translate(94 2) scale(-1 1)' : undefined} opacity={pattern === 'marble' ? 1 : .68} />}
          </g>}
          <path d={upright ? 'M50 82Q51 56 50 15M50 41Q42 47 33 52M50 56Q36 61 25 74M50 69Q33 72 20 89M50 42Q61 49 68 56M50 55Q65 61 76 73M50 69Q71 74 83 91'
            : 'M50 20Q52 52 50 91M50 30Q38 27 27 22M50 45Q40 42 28 37M51 58Q40 57 29 53M50 72Q43 70 34 66M51 31Q64 30 78 23M51 47Q65 42 79 38M51 60Q66 58 78 53M50 75Q59 72 67 68'}
            clipPath={`url(#${id}-edge-${index})`} fill="none" stroke={vein ?? '#abc88b'} strokeWidth={upright ? '2' : '1.3'} strokeLinecap="round" opacity=".77" />
        </g>
      </g>;
    })}
  </svg>;
}

interface CabinetProps {
  data: CabinetData;
  selectedId?: string;
  onSelect: (id: string) => void;
  onMove: (id: string, shelf: ShelfId, position?: number) => void;
}

export function Cabinet({ data, selectedId, onSelect, onMove }: CabinetProps) {
  const [dragging, setDragging] = useState<string>();
  const [dropShelf, setDropShelf] = useState<ShelfId>();
  const pointer = useRef<{ id: string; x: number; y: number; moved: boolean }>(null);
  const suppressClick = useRef(false);

  function targetShelf(x: number, y: number) {
    return document.elementFromPoint(x, y)?.closest<HTMLElement>('.cabinet-shelf');
  }

  function dropAt(id: string, shelf: HTMLElement | undefined | null, clientX: number) {
    const scene = shelf?.querySelector('.cabinet-shelf-scene')?.getBoundingClientRect();
    const level = SHELF_IDS.find((id) => id === shelf?.dataset.shelf);
    if (scene && scene.width > 0 && level) onMove(id, level, Math.max(0, Math.min(1, (clientX - scene.left) / scene.width)));
    endDrag();
  }

  function endDrag() {
    setDragging(undefined);
    setDropShelf(undefined);
  }

  function startDrag(event: DragEvent<HTMLButtonElement>, id: string) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', id);
    setDragging(id);
  }

  return <div className="cabinet-furniture"><div className="cabinet-frame" role="group" aria-label="Breite Glasvitrine mit drei Etagen im Stil der RUDSTA">
    <div className="cabinet-glass-front" aria-hidden="true"><span /><span /></div>
    {SHELF_IDS.map((shelf) => {
      const settings = data.shelves[shelf];
      const plants = data.plants.filter((plant) => plant.shelf === shelf);
      const canDrop = Boolean(dragging);

      return <section className="cabinet-shelf" key={shelf} data-shelf={shelf} aria-label={`Etage ${SHELF_LABELS[shelf]}`}
        data-drop-active={dropShelf === shelf || undefined}
        onDragOver={(event) => {
          if (!canDrop) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'move';
          setDropShelf(shelf);
        }}
        onDragLeave={(event) => {
          if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
            setDropShelf((current) => current === shelf ? undefined : current);
          }
        }}
        onDrop={(event) => {
          if (!dragging) return;
          event.preventDefault();
          dropAt(dragging, event.currentTarget, event.clientX);
        }}>
        <div className="cabinet-shelf-heading">
          <span className="cabinet-shelf-name">{SHELF_LABELS[shelf]}</span>
          <span className="cabinet-shelf-meta"><span className="visually-hidden">Breite × Höhe </span>{SHELF_WIDTH_CM} × {dimensions.format(settings.heightCm)} cm <span aria-hidden="true">·</span> {plants.length} {plants.length === 1 ? 'Pflanze' : 'Pflanzen'}</span>
        </div>
        <div className="cabinet-shelf-scene">
          {Object.entries(data.lamps).filter(([, lamp]) => lamp.shelf === shelf).map(([id, fixture]) => {
            const height = dimensions.format(fixture.heightCm);
            return <span key={id} role="img" className="cabinet-led" data-lamp={id} aria-label={`${LAMP_NAME}, Unterkante ${height} cm`}
              title={`${LAMP_NAME} · ${height} cm`} style={{ insetBlockEnd: `${fixture.heightCm / settings.heightCm * 100}%`,
                insetInlineStart: `${Math.max(0, (fixture.position ?? 0.5) * 100 - 29)}%`, insetInlineEnd: `${Math.max(0, 71 - (fixture.position ?? 0.5) * 100)}%` }} />;
          })}
          <div className="cabinet-shelf-plants" data-positioned={plants.some(({ position }) => position !== undefined)} style={{ '--plant-count': Math.max(1, plants.length) } as CSSProperties}>
            {plants.map((plant) => {
              const profile = getPlantProfile(plant.species);
              const size = PLANT_SIZES[plant.stage].label;
              const title = plant.name || profile.shortName;
              const number = data.plants.filter(({ species, stage }) => species === plant.species && stage === plant.stage).indexOf(plant) + 1;
              const label = `${plant.name ? `${title}, ${profile.name}` : `${profile.name} ${number}`}, ${size}`;
              return <Button key={plant.id} variant="secondary" className="cabinet-plant" data-plant-id={plant.id}
                aria-label={label} aria-pressed={plant.id === selectedId} title={label} draggable
                style={{ '--plant-colour': plantColour(plant.species), '--plant-position': `${plantPosition(data, plant) * 100}%`,
                  '--plant-scale': Math.min(1, Math.max(0.4, (totalPlantHeight(plant) ?? PLANT_SIZES[plant.stage].heightCm) / settings.heightCm + 0.25)) } as CSSProperties}
                onDragStart={(event) => startDrag(event, plant.id)} onDragEnd={endDrag}
                onPointerDown={(event) => {
                  suppressClick.current = false;
                  if (event.pointerType === 'mouse') return;
                  pointer.current = { id: plant.id, x: event.clientX, y: event.clientY, moved: false };
                }} onPointerMove={(event) => {
                  const active = pointer.current;
                  if (active?.id !== plant.id) return;
                  if (!active.moved && Math.hypot(event.clientX - active.x, event.clientY - active.y) < 10) return;
                  if (!active.moved) event.currentTarget.setPointerCapture(event.pointerId);
                  active.moved = true;
                  setDragging(plant.id);
                  setDropShelf(SHELF_IDS.find((level) => level === targetShelf(event.clientX, event.clientY)?.dataset.shelf));
                }} onPointerUp={(event) => {
                  const active = pointer.current;
                  pointer.current = null;
                  if (active?.moved) { suppressClick.current = true; dropAt(active.id, targetShelf(event.clientX, event.clientY), event.clientX); }
                }} onPointerCancel={() => { pointer.current = null; endDrag(); }}
                onClick={() => { if (!suppressClick.current) onSelect(plant.id); suppressClick.current = false; }}>
                <PlantIllustration species={plant.species} stage={plant.stage} />
                <span>{title}</span>
              </Button>;
            })}
          </div>
        </div>
      </section>;
    })}
  </div><div className="cabinet-legs" aria-hidden="true"><span /><span /></div></div>;
}
