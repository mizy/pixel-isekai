// 首站使用 NPC 出生点，返回时沿路标逆序行走。
type Route = Readonly<{ stops: readonly (readonly [number, number])[]; leave: number; returnAt: number }>;
const routes = {
  balo: {
    stops: [
      [159, 160],
      [159, 168],
      [152, 168],
    ],
    leave: 21,
    returnAt: 7,
  },
  tom: {
    stops: [
      [167, 162],
      [167, 168],
      [166, 171],
      [166, 180],
      [169, 181],
    ],
    leave: 18,
    returnAt: 8,
  },
  pip: {
    stops: [
      [166, 181],
      [166, 167],
      [166, 162],
    ],
    leave: 9,
    returnAt: 17,
  },
  bain: {
    stops: [
      [159, 139],
      [159, 145],
      [159, 152],
    ],
    leave: 0,
    returnAt: 0,
  },
} as const;
for (const route of Object.values(routes)) {
  for (const point of route.stops) Object.freeze(point);
  Object.freeze(route.stops);
  Object.freeze(route);
}
export const townRoutes: Readonly<Partial<Record<string, Route>>> = Object.freeze(routes);

export function townWeather(hours: number) {
  return { rain: hours >= 14 && hours < 16, open: hours >= 7 && hours < 21 };
}
