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

// Duty belongs to the resident, independent of clothing and sprite replacements.
const watch = Object.freeze({vigilant:true,sight:112,caution:.1,reaction:.15,interest:.75});
const civilian = Object.freeze({vigilant:false,sight:80,caution:.9,reaction:.3,interest:1.5});
const merchant=Object.freeze({...civilian,caution:.7,interest:2.4});
const visitor=Object.freeze({...civilian,caution:.65,reaction:.45,interest:1});
export function townDisposition(id:string) {
  if(id==='balo') return merchant;
  if(id==='pip') return visitor;
  return id==='bain'||id==='ranger'||id==='roland'?watch:civilian;
}
