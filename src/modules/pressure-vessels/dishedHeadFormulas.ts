import type { FormulaGroup } from '../../components/FormulaPanel';
import { depthDiameterFactor, depthThicknessFactor, flangeFactor, knuckleRatio } from './dishedHead';

const diameter = '<msub><mi>D</mi><mi>a</mi></msub>';
const thickness = '<mi>s</mi>';
const subscript = (symbol: string, index: number) => '<msub><mi>' + symbol + '</mi><mn>' + index + '</mn></msub>';
const number = (value: number) => '<mn>' + String(value).replace('.', ',') + '</mn>';
const op = (symbol: string) => '<mo>' + symbol + '</mo>';

export const dishedHeadFormulas: readonly FormulaGroup[] = [
  {
    id: 'crown',
    title: 'Wölbungsradius',
    expressions: [subscript('r', 1) + op('=') + diameter],
    explanation: 'Der grosse innere Radius der Hauptwölbung entspricht dem Aussendurchmesser.',
    variables: [['Dₐ', 'Aussendurchmesser', 'mm'], ['r₁', 'Innerer Wölbungsradius', 'mm']],
  },
  {
    id: 'knuckle',
    title: 'Krempenradius',
    expressions: [subscript('r', 2) + op('=') + number(knuckleRatio) + op('×') + diameter],
    explanation: 'Innerer Übergangsradius zwischen Hauptwölbung und zylindrischem Bord.',
    variables: [['r₂', 'Innerer Krempenradius', 'mm']],
  },
  {
    id: 'flange',
    title: 'Minimale Bordhöhe',
    expressions: [subscript('h', 1) + op('≥') + number(flangeFactor) + op('×') + thickness],
    explanation: 'Höhe des geraden zylindrischen Anschlussbereichs. Für die Berechnung gilt h₁ = 3,5 × s.',
    variables: [['s', 'Wandstärke', 'mm'], ['h₁', 'Zylindrische Bordhöhe', 'mm']],
  },
  {
    id: 'depth',
    title: 'Wölbungshöhe',
    expressions: [subscript('h', 2) + op('=') + number(depthDiameterFactor) + op('×') + diameter
      + op('−') + number(depthThicknessFactor) + op('×') + thickness],
    explanation: 'Innere Höhe des gewölbten Bereichs bis zum Beginn des zylindrischen Bords.',
    variables: [['h₂', 'Innere Wölbungshöhe', 'mm']],
  },
  {
    id: 'total',
    title: 'Gesamthöhe',
    expressions: [subscript('h', 3) + op('=') + subscript('h', 1) + op('+') + subscript('h', 2)],
    explanation: 'Gesamte innere Höhe des Klöpperbodens inklusive Bordhöhe.',
    variables: [['h₃', 'Innere Gesamthöhe', 'mm']],
  },
];
