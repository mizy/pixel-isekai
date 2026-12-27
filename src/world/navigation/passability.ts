import { TILE } from '../../data';

export function solidQuery(solid: Readonly<Uint8Array>, width: number, height: number) {
  const columns = width / TILE;
  return (px: number, py: number): boolean => {
    if (!(px >= 0 && py >= 0 && px < width && py < height)) return true;
    const tx = (px / TILE) | 0;
    const tz = (py / TILE) | 0;
    return solid[tz * columns + tx] === 1;
  };
}
