export function validLook(look, catalog) {
  return (
    !!look &&
    !(look.head && look.head !== 'none' && [look.face, look.hair, look.hat].some((v) => v && v !== 'none')) &&
    !(look.legs && look.legs !== 'none' && [look.socks, look.shoes].some((v) => v && v !== 'none')) &&
    typeof look === 'object' &&
    !Array.isArray(look) &&
    Object.keys(look).every(
      (slot) =>
        Object.hasOwn(catalog, slot) &&
        typeof look[slot] === 'string' &&
        (look[slot] === 'none' || Object.hasOwn(catalog[slot], look[slot])),
    )
  );
}
