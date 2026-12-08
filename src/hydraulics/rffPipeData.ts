export const rffReference = {
  title: 'rff Grundlagenkatalog, Normen, Masse und Güten DIN / EN / ASME',
  url: 'https://wlw-1-company-facts-media20191122174836234900000006.s3.eu-central-1.amazonaws.com/af67c948-b732-4113-8fed-f51e41f805ce.pdf',
} as const;

export const pipeDimensionFamilies = ['DIN', 'ISO', 'EN', 'ASME'] as const;
export type PipeDimensionFamily = typeof pipeDimensionFamilies[number];

const dinIsoRows = ['1', '2', '3', '4', '5'];
const enRows = ['1', '2', '3', '4', '5', '6', '7', '8'];
const asmeRows = ['5S', '5', '10S', '10', '20', '30', '40S', 'STD', '40', '60', '80S', 'XS', '80', '100', '120', '140', '160', 'XXS'];
const familyRows = [dinIsoRows, dinIsoRows, enRows, asmeRows];

type MeasuredValues = readonly (number | null)[];
type PrintedRow = readonly [number | null, string | null, MeasuredValues, MeasuredValues, MeasuredValues, MeasuredValues];

// Spalten: DN, NPS, Aussendurchmesser in DIN/ISO/EN/ASME, Wanddicken DIN/ISO, EN, ASME. Alle Masse in mm.
const printedRows: readonly PrintedRow[] = [
  [15, "1/2", [20.0, 21.3, 21.3, 21.3], [1.6, null, 2.0, 3.2, 4.0], [null, 2.0, 2.6, 3.2, 4.0, null, 5.0, 7.1], [1.65, 1.65, 2.11, 2.11, null, 2.41, 2.77, 2.77, 2.77, null, 3.73, 3.73, 3.73, null, null, null, 4.78, 7.47]],
  [20, "3/4", [25.0, 26.9, 26.9, 26.7], [1.6, null, 2.3, 3.2, 4.0], [null, 2.3, 2.6, 3.2, 4.0, 4.5, 5.6, 8.0], [1.65, 1.65, 2.11, 2.11, null, 2.41, 2.87, 2.87, 2.87, null, 3.91, 3.91, 3.91, null, null, null, 5.56, 7.82]],
  [25, "1", [30.0, 33.7, 33.7, 33.4], [2.0, null, 2.6, 3.2, 4.0], [null, 2.6, 3.2, 4.0, 4.5, 5.6, 6.3, 8.8], [1.65, 1.65, 2.77, 2.77, null, 2.9, 3.38, 3.38, 3.38, null, 4.55, 4.55, 4.55, null, null, null, 6.35, 9.09]],
  [32, "1 1/4", [38.0, 42.4, 42.4, 42.2], [2.0, null, 2.6, 3.6, 4.0], [null, 2.6, 3.6, 4.0, 5.0, 6.3, 8.0, 10.0], [1.65, 1.65, 2.77, 2.77, null, 2.97, 3.56, 3.56, 3.56, null, 4.85, 4.85, 4.85, null, null, null, 6.35, 9.7]],
  [40, "1 1/2", [44.5, 48.3, 48.3, 48.3], [2.0, null, 2.6, 4.0, 5.0], [null, 2.6, 3.6, 4.0, 5.0, 6.3, 8.0, 10.0], [1.65, 1.65, 2.77, 2.77, null, 3.18, 3.68, 3.68, 3.68, null, 5.08, 5.08, 5.08, null, null, null, 7.14, 10.15]],
  [50, "2", [57.0, 60.3, 60.3, 60.3], [2.0, null, 2.9, 4.5, 5.6], [null, 2.9, 3.6, 4.0, 5.6, 7.1, 8.8, 11.0], [1.65, 1.65, 2.77, 2.77, null, 3.18, 3.91, 3.91, 3.91, null, 5.54, 5.54, 5.54, null, null, null, 8.74, 11.07]],
  [null, "2 1/2", [null, null, 73.0, 73.0], [null, null, null, null, null], [null, 2.9, 3.6, 4.5, 7.1, null, null, 14.2], [2.11, 2.11, 3.05, 3.05, null, 4.78, 5.16, 5.16, 5.16, null, 7.01, 7.01, 7.01, null, null, null, 9.53, 14.02]],
  [65, null, [76.1, 76.1, 76.1, null], [2.3, null, 2.9, 5.0, 7.1], [null, 2.9, 3.6, 5.6, 7.1, 8.0, 10.0, 14.2], [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null]],
  [80, "3", [88.9, 88.9, 88.9, 88.9], [2.3, null, 3.2, 5.6, 8.0], [null, 3.2, 4.0, 5.6, 8.0, 8.8, 11.0, 16.0], [2.11, 2.11, 3.05, 3.05, null, 4.78, 5.49, 5.49, 5.49, null, 7.62, 7.62, 7.62, null, null, null, 11.13, 15.24]],
  [null, "3 1/2", [null, null, 101.6, 101.6], [null, null, null, null, null], [null, 3.6, 4.0, 5.6, 8.0, null, null, null], [2.11, 2.11, 3.05, 3.05, null, 4.78, 5.74, 5.74, 5.74, null, 8.08, 8.08, 8.08, null, null, null, null, null]],
  [100, "4", [108.0, 114.3, 114.3, 114.3], [2.6, null, 3.6, 6.3, 8.8], [null, 3.6, 4.5, 6.3, 8.8, 11.0, 14.2, 17.5], [2.11, 2.11, 3.05, 3.05, null, 4.78, 6.02, 6.02, 6.02, null, 8.56, 8.56, 8.56, null, 11.13, null, 13.49, 17.12]],
  [125, null, [133.0, 139.7, 139.7, null], [2.6, null, 4.0, 6.3, 10.0], [null, 4.0, 5.0, 6.3, 10.0, 12.5, 16.0, 20.0], [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null]],
  [null, "5", [null, null, 141.3, 141.3], [null, null, null, null, null], [null, 4.0, 5.4, 6.3, 10.0, null, 16.0, 20.0], [2.77, 2.77, 3.4, 3.4, null, null, 6.55, 6.55, 6.55, null, 9.53, 9.53, 9.53, null, 12.7, null, 15.88, 19.05]],
  [150, "6", [159.0, 168.3, 168.3, 168.3], [2.6, 4.0, 4.5, 7.1, 11.0], [4.0, 4.5, 5.6, 7.1, 11.0, 14.2, 17.5, 22.2], [2.77, 2.77, 3.4, 3.4, null, null, 7.11, 7.11, 7.11, null, 10.97, 10.97, 10.97, null, 14.27, null, 18.26, 21.95]],
  [200, "8", [216.0, 219.1, 219.1, 219.1], [2.9, 4.5, 6.3, 8.0, 12.5], [4.5, 6.3, 7.1, 8.0, 12.5, 16.0, 17.5, 22.2], [2.77, 2.77, 3.76, 3.76, 6.35, 7.04, 8.18, 8.18, 8.18, 10.31, 12.7, 12.7, 12.7, 15.09, 18.26, 20.62, 23.01, 22.23]],
  [250, "10", [267.0, 273.0, 273.0, 273.0], [2.9, 5.0, 6.3, 8.8, 14.2], [5.0, 6.3, 8.8, 10.0, 12.5, 16.0, 22.2, 30.0], [3.4, 3.4, 4.19, 4.19, 6.35, 7.8, 9.27, 9.27, 9.27, 12.7, 12.7, 12.7, 15.09, 18.26, 21.44, 25.4, 28.58, 25.4]],
  [300, "12", [318.0, 323.9, 323.9, 323.8], [2.9, 5.6, 7.1, 10.0, 16.0], [5.6, 7.1, 8.8, 10.0, 12.5, 17.5, 25.0, 32.0], [3.96, 3.96, 4.57, 4.57, 6.35, 8.38, 9.53, 9.53, 10.31, 14.27, 12.7, 12.7, 17.48, 21.44, 25.4, 28.58, 33.32, 25.4]],
  [350, "14", [368.0, 355.6, 355.6, 355.6], [3.2, 5.6, 8.0, 11.0, 17.5], [5.6, 8.0, 10.0, 12.5, 16.0, 20.0, 28.0, 36.0], [3.96, 3.96, 4.78, 6.35, 7.92, 9.53, 9.53, 9.53, 11.13, 15.09, 12.7, 12.7, 19.05, 23.83, 27.79, 31.75, 35.71, null]],
  [400, "16", [419.0, 406.4, 406.4, 406.4], [3.2, 6.3, 8.8, 12.5, 20.0], [6.3, 8.8, 10.0, 12.5, 17.5, 22.2, 30.0, 40.0], [4.19, 4.19, 4.78, 6.35, 7.92, 9.53, 9.53, 9.53, 12.7, 16.66, 12.7, 12.7, 21.44, 26.19, 30.96, 36.53, 40.49, null]],
  [450, "18", [470.0, 457.0, 457.0, 457.0], [4.0, 6.3, 10.0, 14.2, 22.2], [6.3, 10.0, 11.0, 12.5, 17.5, 22.2, 32.0, 45.0], [4.19, 4.19, 4.78, 6.35, 7.92, 11.13, 9.53, 9.53, 14.27, 19.05, 12.7, 12.7, 23.83, 29.36, 34.93, 39.67, 45.24, null]],
  [500, "20", [521.0, 508.0, 508.0, 508.0], [4.0, 6.3, 11.0, 16.0, 25.0], [6.3, 10.0, 11.0, 12.5, 17.5, 25.0, 36.0, 50.0], [4.78, 4.78, 5.54, 6.35, 9.53, 12.7, 9.53, 9.53, 15.09, 20.62, 12.7, 12.7, 26.19, 32.54, 38.1, 44.45, 50.01, null]],
  [600, "24", [622.0, 610.0, 610.0, 610.0], [5.0, 6.3, 12.5, 17.5, 30.0], [6.3, 10.0, 12.5, 17.5, 25.0, 30.0, 45.0, 60.0], [5.54, 5.54, 6.35, 6.35, 9.53, 14.27, 9.53, 9.53, 17.48, 24.61, 12.7, 12.7, 30.96, 38.89, 46.02, 52.37, 59.54, null]],
  [700, "28", [720.0, 711.0, 711.0, 711.0], [5.0, 7.1, 12.5, null, null], [7.1, 10.0, 12.5, 25.0, null, null, null, null], [null, null, null, 7.92, 12.7, 15.88, null, 9.53, null, null, null, 12.7, null, null, null, null, null, null]],
  [800, "32", [820.0, 813.0, 813.0, 813.0], [5.6, 8.0, 12.5, null, null], [8.0, 10.0, 12.5, 25.0, null, null, null, null], [null, null, null, 7.92, 12.7, 15.88, null, 9.53, 17.48, null, null, 12.7, null, null, null, null, null, null]],
  [900, "36", [920.0, 914.0, 914.0, 914.0], [6.3, 10.0, 12.5, null, null], [10.0, 12.5, 20.0, 25.0, null, null, null, null], [null, null, null, 7.92, 12.7, 15.88, null, 9.53, 19.05, null, null, 12.7, null, null, null, null, null, null]],
  [1000, "40", [1020.0, 1016.0, 1016.0, 1016.0], [6.3, 10.0, 12.5, null, null], [10.0, 12.5, 20.0, 25.0, null, null, null, null], [null, null, null, null, null, null, null, 9.53, null, null, null, 12.7, null, null, null, null, null, null]],
  [1200, "48", [null, 1220.0, 1219.0, 1219.0], [6.3, 12.5, null, null, null], [10.0, 12.5, 20.0, 25.0, null, null, null, null], [null, null, null, null, null, null, null, 9.53, null, null, null, 12.7, null, null, null, null, null, null]],
];

export interface PipeDimensionRecord {
  id: string;
  nominalId: string;
  dn?: number;
  nps?: string;
  family: PipeDimensionFamily;
  series: string;
  standard: string;
  outerDiameterMm: number;
  wallMm: number;
  page: number;
}

export const pipeDimensionCatalog: readonly PipeDimensionRecord[] = printedRows.flatMap(([dn, nps, diameters, dinIso, en, asme]) =>
  pipeDimensionFamilies.flatMap((family, index) => {
    const outerDiameterMm = diameters[index];
    if (outerDiameterMm == null) return [];
    const walls = [dinIso, dinIso, en, asme][index];
    return familyRows[index].flatMap((series, seriesIndex) => {
      const wallMm = walls[seriesIndex];
      if (wallMm == null) return [];
      const nominalId = dn ? 'dn-' + dn : 'nps-' + nps?.replaceAll(' ', '-').replaceAll('/', '-');
      const standard = family === 'EN' ? 'DIN EN 10253-2' : family === 'ASME'
        ? (series.endsWith('S') && series !== 'XS' && series !== 'XXS' ? 'ASME B36.19' : 'ASME B36.10')
        : 'DIN/ISO';
      return [{ id: [family.toLowerCase(), nominalId, series.toLowerCase()].join('-'), nominalId, dn: dn ?? undefined,
        nps: nps ?? undefined, family, series, standard, outerDiameterMm, wallMm, page: family === 'ASME' ? 83 : 82 }];
    });
  }),
);
