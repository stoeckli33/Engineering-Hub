export const waterSaturationSource = {
  id: 'ksb-2005-table-12',
  title: 'KSB, Auslegung von Kreiselpumpen, 5. Auflage (2005)',
  page: 42,
  table: 12,
  url: 'https://files.vogel.de/vogelonline/vogelonline/companyfiles/11257.pdf#page=42',
  conditions: 'Reines Wasser bei Sättigung',
} as const;

// Table 12, in the original units °C and bar absolute. The temperature is the row key.
const pressures0To100 = [
  0.00611, 0.00656, 0.00705, 0.00757, 0.00812, 0.00872, 0.00935, 0.01001, 0.01072, 0.01146,
  0.01227, 0.01311, 0.01401, 0.01496, 0.01597, 0.01703, 0.01816, 0.01936, 0.02062, 0.02196,
  0.02337, 0.02485, 0.02642, 0.02808, 0.02982, 0.03167, 0.03360, 0.03564, 0.03779, 0.04004,
  0.04241, 0.04491, 0.04753, 0.05029, 0.05318, 0.05622, 0.05940, 0.06274, 0.06624, 0.06991,
  0.07375, 0.07777, 0.08198, 0.08639, 0.09100, 0.09582, 0.10085, 0.10612, 0.11162, 0.11736,
  0.12335, 0.12960, 0.13613, 0.14293, 0.15002, 0.15741, 0.16509, 0.17312, 0.18146, 0.19015,
  0.19920, 0.2086, 0.2184, 0.2285, 0.2391, 0.2501, 0.2614, 0.2733, 0.2856, 0.2983,
  0.3116, 0.3253, 0.3396, 0.3543, 0.3696, 0.3855, 0.4019, 0.4189, 0.4365, 0.4547,
  0.4736, 0.4931, 0.5133, 0.5342, 0.5557, 0.5780, 0.6010, 0.6249, 0.6495, 0.6749,
  0.7011, 0.7281, 0.7561, 0.7849, 0.8146, 0.8452, 0.8769, 0.9095, 0.9430, 0.9776,
  1.0132,
];
const pressures102To140 = [
  1.0878, 1.1668, 1.2504, 1.3390, 1.4327, 1.5316, 1.6361, 1.7465, 1.8628, 1.9854,
  2.1144, 2.2503, 2.3932, 2.5434, 2.7011, 2.8668, 3.0410, 3.2224, 3.4137, 3.614,
];
const pressures145To330 = [
  4.155, 4.760, 5.433, 6.180, 7.008, 7.920, 8.925, 10.027, 11.234, 12.553,
  13.989, 15.550, 17.245, 19.080, 21.062, 23.202, 25.504, 27.979, 30.635, 33.480,
  36.524, 39.776, 43.247, 46.944, 50.877, 55.055, 59.487, 64.194, 69.176, 74.452,
  80.022, 85.916, 92.133, 98.694, 105.61, 112.90, 120.57, 128.64,
];

type TemperatureSeries = readonly (readonly [temperatureCelsius: number, value: number])[];

const pressureByTemperature: TemperatureSeries = [
  ...pressures0To100.map((pressure, index) => [index, pressure] as const),
  ...pressures102To140.map((pressure, index) => [102 + 2 * index, pressure] as const),
  ...pressures145To330.map((pressure, index) => [145 + 5 * index, pressure] as const),
  [340, 146.08], [350, 165.37], [360, 186.74], [370, 210.53], [374.2, 225.60],
];

// Density at each pressure row, in kg/m³. Viscosity is printed only at specific temperatures.
const densities = [
  999.8, 999.9, 999.9, 1000.0, 1000.0, 1000.0, 999.9, 999.9, 999.8, 999.7,
  999.6, 999.5, 999.4, 999.3, 999.2, 999.0, 998.8, 998.7, 998.5, 998.4,
  998.2, 997.9, 997.7, 997.5, 997.2, 997.0, 996.7, 996.4, 996.1, 995.8,
  995.6, 995.2, 994.9, 994.6, 994.2, 993.9, 993.5, 993.2, 992.9, 992.6,
  992.2, 991.8, 991.4, 991.0, 990.6, 990.2, 989.8, 989.3, 988.9, 988.5,
  988.0, 987.7, 987.2, 986.7, 986.2, 985.7, 985.2, 984.7, 984.3, 983.7,
  983.2, 982.6, 982.1, 981.6, 981.1, 980.5, 980.0, 979.4, 978.8, 978.3,
  977.7, 977.1, 976.6, 976.0, 975.4, 974.8, 974.3, 973.7, 973.0, 972.5,
  971.8, 971.3, 970.6, 969.9, 969.4, 968.7, 968.1, 967.4, 966.7, 966.0,
  965.3, 964.7, 964.0, 963.3, 962.6, 961.9, 961.2, 960.4, 959.8, 959.0,
  958.3,
  // 102 to 140 °C.
  956.8, 955.5, 954.0, 952.6, 951.0, 949.6, 948.0, 946.4, 944.8, 943.1,
  941.5, 939.8, 938.2, 936.5, 934.8, 933.2, 931.4, 929.6, 927.9, 926.1,
  // 145 to 330 °C, then the final five rows.
  921.7, 916.9, 912.2, 907.4, 902.4, 897.3, 892.1, 886.9, 881.4, 876.0,
  870.3, 864.7, 858.7, 852.8, 846.6, 840.3, 834.0, 827.3, 820.6, 813.6,
  806.5, 799.2, 791.8, 784.0, 775.9, 767.9, 759.4, 750.7, 741.6, 732.3,
  722.7, 712.5, 701.8, 690.6, 679.3, 667.1, 654.0, 640.2,
  609.4, 572.4, 524.4, 448.4, 326.0,
];

const densityByTemperature: TemperatureSeries = pressureByTemperature.map(([temperature], index) => [temperature, densities[index]]);
const viscosityByTemperature: TemperatureSeries = [
  [0, 1.792], [10, 1.307], [20, 1.004], [30, 0.801], [40, 0.658], [50, 0.553], [60, 0.474],
  [70, 0.413], [80, 0.365], [90, 0.326], [100, 0.295], [120, 0.2460], [140, 0.2160],
  [160, 0.1890], [180, 0.1697], [200, 0.1579], [220, 0.1488], [240, 0.1420], [260, 0.1339],
  [280, 0.1279], [300, 0.1249], [320, 0.1236], [340, 0.1245], [360, 0.1260], [374.2, 0.1490],
];

const viscosityEntries = new Map(viscosityByTemperature);
export const waterSaturationRows = pressureByTemperature.map(([temperatureCelsius, pressureBar], index) => ({
  temperatureCelsius,
  pressureBar,
  density: densities[index],
  kinematicViscosityMm2PerSecond: viscosityEntries.get(temperatureCelsius),
}));

function interpolateTable(temperature: number | undefined, series: TemperatureSeries): number | undefined {
  if (temperature === undefined || !Number.isFinite(temperature)) return undefined;
  const tolerance = Number.EPSILON * Math.abs(temperature);
  const upper = series.findIndex(([celsius]) => celsius + 273.15 >= temperature - tolerance);
  if (upper < 0) return undefined;
  const [upperTemperature, upperValue] = series[upper];
  if (Math.abs(temperature - (upperTemperature + 273.15)) <= tolerance) return upperValue;
  if (upper === 0) return undefined;
  const [lowerTemperature, lowerValue] = series[upper - 1];
  const fraction = (temperature - (lowerTemperature + 273.15)) / (upperTemperature - lowerTemperature);
  return lowerValue + fraction * (upperValue - lowerValue);
}

/** Interpolates linearly between adjacent tabulated absolute pressures. Input K, result Pa. */
export function waterVapourPressure(temperature: number | undefined): number | undefined {
  const pressureBar = interpolateTable(temperature, pressureByTemperature);
  return pressureBar === undefined ? undefined : pressureBar * 100_000;
}

/** Water saturation properties in SI units. Each property uses its own neighbouring printed values. */
export function waterPropertiesAt(temperature: number | undefined) {
  const vapourPressure = waterVapourPressure(temperature);
  const density = interpolateTable(temperature, densityByTemperature);
  const kinematicViscosity = interpolateTable(temperature, viscosityByTemperature);
  if (vapourPressure === undefined || density === undefined || kinematicViscosity === undefined) return undefined;
  return { density, kinematicViscosity: kinematicViscosity * 1e-6, vapourPressure };
}
