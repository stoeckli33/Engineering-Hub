import { useId, useState, type CSSProperties, type DragEvent } from 'react';
import { Button } from '../../components/Button';
import { LAMP_IDS, SHELF_IDS, type CabinetData, type ShelfId, type SpeciesId, type Stage } from './model';
import { LAMP_NAME, PROFILES, SHELF_LABELS, STAGE_LABELS } from './profiles';
import './cabinet-visual.css';

const monsteraHeart = 'M50 98C27 88 8 68 8 45C6 23 21 8 39 7C43 7 47 10 50 14C52 9 60 4 66 4C86 3 96 22 93 43C91 65 74 86 50 98Z';
const monsteraSplit = 'M50 98C42 95 30 88 24 82L41 75Q42 69 38 70L19 76Q13 71 11 65L34 61Q40 56 33 55L8 57Q5 50 6 43L31 45Q37 42 32 39L6 34Q8 24 13 20L34 29Q41 31 38 26L20 14C28 8 40 4 49 13C54 2 65 2 73 6L61 24Q59 30 66 27L80 10Q88 15 91 21L70 36Q66 42 73 39L95 29Q98 36 96 43L73 49Q66 53 72 55L93 52Q90 62 85 67L65 64Q60 65 64 70L79 75Q68 90 50 98ZM43 39Q46 30 48 39Q49 47 46 51Q42 50 43 39ZM55 56Q60 48 63 49Q65 53 59 60Q53 65 55 56Z';
const alocasiaArrow = 'M50 1C46 15 39 36 26 52C18 63 11 75 13 92C18 106 37 100 50 83C59 101 78 108 85 96C91 82 81 65 71 51C61 38 55 17 50 1Z';
const pothosHeart = 'M50 98C40 85 15 72 8 46C1 17 18 4 36 11Q46 14 49 25Q56 10 70 12C94 14 96 39 85 61C75 79 61 88 50 98Z';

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
  const alocasia = species === 'alocasia';
  const pothos = species === 'pothos';
  const leaves = (alocasia ? alocasiaLeaves : pothos ? pothosLeaves : monsteraLeaves)[scale];
  const pot = scale * 4;

  return <svg className="cabinet-botanical" viewBox="0 0 200 220" preserveAspectRatio="xMidYMax meet" focusable="false" aria-hidden="true">
    <defs>
      <linearGradient id={`${id}-leaf`} x2=".92" y2=".76">
        <stop stopColor={alocasia ? '#668e59' : pothos ? '#83a854' : '#82a65a'} />
        <stop offset=".55" stopColor={alocasia ? '#365a42' : pothos ? '#527a3b' : '#557d47'} />
        <stop offset="1" stopColor={alocasia ? '#234134' : pothos ? '#396045' : '#325d42'} />
      </linearGradient>
      <linearGradient id={`${id}-pot`} x2="1" y2=".12">
        <stop stopColor="#a1664f" /><stop offset=".45" stopColor="#c48464" /><stop offset="1" stopColor="#83513c" />
      </linearGradient>
    </defs>
    <ellipse className="cabinet-pot-shadow" cx="100" cy="204" rx={32 + pot} ry="4" />
    <path d={`M${72 - pot} 166H${128 + pot}L${123 + pot * .6} 195Q${121 + pot * .6} 203 114 203H86Q${79 - pot * .6} 203 ${77 - pot * .6} 195Z`}
      fill={`url(#${id}-pot)`} stroke="#805340" strokeWidth="1.4" />
    <path d={`M${82 - pot * .4} 179L${85 - pot * .4} 193M${88 - pot * .35} 180L${90 - pot * .35} 197`}
      fill="none" stroke="#dea288" strokeWidth="1" opacity=".62" />
    <ellipse cx="100" cy="167" rx={30 + pot} ry="7" fill="#63493a" stroke="#ca8b6b" strokeWidth="3" />
    <ellipse cx="100" cy="168" rx={23 + pot} ry="3.6" fill="#48382b" />
    <g fill="none" stroke={alocasia ? '#688459' : '#6c8749'} strokeWidth={pothos ? '3' : '4'} strokeLinecap="round">
      {leaves.map(([x, y]) => <path key={`${x}-${y}`} d={pothos && y > 146
        ? `M101 167C${x < 100 ? 70 : 137} 137 ${x} 150 ${x} ${y}`
        : `M100 167Q${(x + 100) / 2} ${y + 19} ${x} ${y}`} />)}
    </g>
    {leaves.map(([x, y, size, angle], index) => {
      const split = species === 'monstera' && (scale === 2 || (scale === 1 && index >= 3));
      return <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${angle}) scale(${size}) translate(-50 ${alocasia ? -83 : -100})`}>
        <g transform={alocasia ? undefined : `translate(0 ${pothos ? 125 : 114}) scale(1 -1)`}>
          <path d={alocasia ? alocasiaArrow : pothos ? pothosHeart : split ? monsteraSplit : monsteraHeart}
            fill={`url(#${id}-leaf)`} fillRule="evenodd" stroke="#294735" strokeWidth="1.5" />
          {pothos && <path d="M25 20Q32 18 39 23Q45 29 49 50Q42 55 38 46Q35 34 25 34ZM59 32Q73 25 79 35Q66 40 68 51Q65 64 57 62Q61 54 57 46Z"
            fill="#cad686" opacity={index % 3 === 0 ? '.8' : '.52'} />}
          <path d={alocasia ? 'M50 82Q51 56 50 15M50 41Q42 47 33 52M50 56Q36 61 25 74M50 69Q33 72 20 89M50 42Q61 49 68 56M50 55Q65 61 76 73M50 69Q71 74 83 91'
            : 'M50 20Q52 52 50 91M50 30Q38 27 27 22M50 45Q40 42 28 37M51 58Q40 57 29 53M50 72Q43 70 34 66M51 31Q64 30 78 23M51 47Q65 42 79 38M51 60Q66 58 78 53M50 75Q59 72 67 68'}
            fill="none" stroke={alocasia ? '#c3d6aa' : '#abd183'} strokeWidth={alocasia ? '2.2' : '1.45'} strokeLinecap="round" opacity=".77" />
        </g>
      </g>;
    })}
  </svg>;
}

interface CabinetProps {
  data: CabinetData;
  selectedId?: string;
  onSelect: (id: string) => void;
  onMove: (id: string, shelf: ShelfId) => void;
}

export function Cabinet({ data, selectedId, onSelect, onMove }: CabinetProps) {
  const [dragging, setDragging] = useState<string>();
  const [dropShelf, setDropShelf] = useState<ShelfId>();
  const rackHeight = Math.max(...SHELF_IDS.map((id) => data.shelves[id].heightCm));

  function endDrag() {
    setDragging(undefined);
    setDropShelf(undefined);
  }

  function startDrag(event: DragEvent<HTMLButtonElement>, id: string) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', id);
    setDragging(id);
  }

  return <div className="cabinet-frame" role="group" aria-label="Glasvitrine mit drei Etagen">
    {SHELF_IDS.map((shelf) => {
      const settings = data.shelves[shelf];
      const plants = data.plants.filter((plant) => plant.shelf === shelf);
      const fixtureIds = LAMP_IDS.filter((id) => data.lamps[id].shelf === shelf);
      const canDrop = dragging && !plants.some((plant) => plant.id === dragging);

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
          if (!canDrop) return;
          event.preventDefault();
          onMove(dragging, shelf);
          endDrag();
        }}>
        <div className="cabinet-shelf-heading">
          <span className="cabinet-shelf-name">{SHELF_LABELS[shelf]}</span>
          <span className="cabinet-shelf-meta">{dimensions.format(settings.heightCm)} cm <span aria-hidden="true">·</span> {plants.length}/{settings.capacity} Plätze</span>
        </div>
        <div className="cabinet-shelf-scene" style={{ '--cabinet-shelf-ratio': settings.heightCm / rackHeight } as CSSProperties}>
          {fixtureIds.map((id, index) => {
            const fixture = data.lamps[id];
            const lampNumber = LAMP_IDS.indexOf(id) + 1;
            const height = dimensions.format(fixture.heightCm);
            return <span key={id} role="img" className="cabinet-led" data-lamp={id}
              aria-label={`${LAMP_NAME}, Lampe ${lampNumber}, Unterkante ${height} cm`}
              title={`${LAMP_NAME} · Lampe ${lampNumber} · ${height} cm`}
              style={{ insetBlockEnd: `${fixture.heightCm / settings.heightCm * 100}%`, insetInlineStart: `${(index + .19) * 100 / fixtureIds.length}%`,
                inlineSize: `${62 / fixtureIds.length}%` }} />;
          })}
          <div className="cabinet-shelf-plants">
            {plants.map((plant) => {
              const type = PROFILES[plant.species].name;
              const stage = STAGE_LABELS[plant.stage];
              const title = plant.name || (plant.species === 'monstera' ? 'Monstera' : type);
              const number = data.plants.filter(({ species, stage }) => species === plant.species && stage === plant.stage).indexOf(plant) + 1;
              const label = `${plant.name ? `${title}, ${type}` : `${type} ${number}`}, ${stage}`;
              return <Button key={plant.id} variant="secondary" className="cabinet-plant" data-plant-id={plant.id}
                aria-label={label} aria-pressed={plant.id === selectedId} title={label} draggable
                onDragStart={(event) => startDrag(event, plant.id)} onDragEnd={endDrag} onClick={() => onSelect(plant.id)}>
                <PlantIllustration species={plant.species} stage={plant.stage} />
                <span>{title}</span>
              </Button>;
            })}
            {!plants.length && <span className="cabinet-shelf-empty">{settings.capacity > 0 ? 'Freie Stellplätze' : 'Keine Stellplätze'}</span>}
          </div>
        </div>
      </section>;
    })}
  </div>;
}
