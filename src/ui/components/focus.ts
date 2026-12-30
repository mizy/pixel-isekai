// Each UI instance owns its cursor positions. Gameplay may request a selection,
// never mutate the cursor table or use it to authorize an action.
const menus = ['title', 'slots', 'pause', 'forge', 'skill', 'bag', 'filter', 'ending', 'panel'] as const;
type Menu = (typeof menus)[number];
export function createMenuFocus() {
  const current = { title: 0, slots: 0, pause: 0, forge: 0, skill: 0, bag: 0, filter: 0, ending: 0, panel: 0 };
  function select(menu: Menu, index: number) {
    if (!Object.hasOwn(current, menu) || !Number.isSafeInteger(index) || index < 0) return false;
    if (menu === 'panel' && index > 4) return false;
    if (menu === 'filter' && index > 4) return false;
    if (menu === 'panel' || menu === 'filter') current.bag = 0;
    current[menu] = index;
    return true;
  }
  function reset() {
    for (const menu of menus) current[menu] = 0;
  }
  return Object.freeze({
    select,
    reset,
    read: (menu: Menu) => current[menu],
    tab: () => current.panel as 0 | 1 | 2 | 3 | 4,
  });
}
