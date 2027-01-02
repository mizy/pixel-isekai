import {
  assemblyBase,
  bodyProfile,
  type AnatomyGroup,
  type ActorRecipe,
  type AssemblyLibrary,
  type BodyType,
  type Piece,
} from '../../assets';

// The motion packs have one forearm/hand tile and may split each shin at the knee.
export function anatomyGroup(id: string): AnatomyGroup {
  if (id === 'head') return 'head';
  if (/Arm$|Hand$/.test(id)) return 'arms';
  return /^(near|far)(Boot)?$/.test(id) ? 'legs' : 'torso';
}

type View = AssemblyLibrary['bases']['male']['views'][string];
function separation(view: View, key: string) {
  return view.bones['near' + key][1] - view.bones['far' + key][1];
}

export function anatomyPiece(
  lib: AssemblyLibrary,
  recipe: ActorRecipe,
  dir: string,
  layer: View['layers'][number],
): Piece {
  const { id, uv, pivot } = layer;
  const group = anatomyGroup(id);
  const ref = recipe.anatomy?.[group];
  const page = ref ? lib.variantPage(ref) : undefined;
  if (ref && !page && ref !== recipe.body) {
    const donor = ref as BodyType;
    const pack = lib.bases[assemblyBase(donor)];
    const from = pack.views[dir],
      to = lib.bases[assemblyBase(recipe.body)].views[dir];
    const joint = group === 'arms' ? 'Arm' : '';
    const reverse = (group === 'arms' || group === 'legs') && separation(from, joint) * separation(to, joint) < 0;
    const key = reverse ? id.replace(/^(far|near)/, (s) => (s === 'near' ? 'far' : 'near')) : id;
    const part = from.layers.find((l) => l.id === key)!;
    const [w, h] = part.uv.slice(2);
    // Pelvis overlays have a top-left origin, unlike the other joint-local tiles.
    // Register the hip, not the corners of two differently padded rectangles.
    if (id === 'skirt') {
      const offset = (axis: 1 | 2) =>
        to.bones.hip[axis] - to.bones.skirt[axis] - (from.bones.hip[axis] - from.bones.skirt[axis]);
      return { source: pack.source, uv: part.uv, box: [offset(1), offset(2), w, h] };
    }
    // Align the donor origin to the target joint. Preserve the target chain length.
    const a = bodyProfile(donor),
      b = bodyProfile(recipe.body);
    const aspect = (p: typeof a) => (group === 'head' ? 1 : p.width / (group === 'legs' ? p.legs : p.height));
    const trunk = (v: View) => v.bones.hip[2] - v.bones.body[2];
    const sy =
      id === 'body'
        ? trunk(to) / trunk(from)
        : group === 'head'
          ? ((uv[3] / h) * a.head) / b.head
          : (uv[3] - pivot[1]) / Math.max(1, h - part.pivot[1]);
    const sx = (sy * aspect(a)) / aspect(b);
    return { source: pack.source, uv: part.uv, box: [-part.pivot[0] * sx, -part.pivot[1] * sy, w * sx, h * sy] };
  }
  const overlap =
    page && recipe.body === 'tall' && id === 'body'
      ? 24
      : page && recipe.body === 'sturdy' && (id === 'near' || id === 'far')
        ? 44
        : 0;
  const width = page && recipe.body === 'female' && id === 'head' ? 1.23 : 1;
  return {
    source: group === 'head' && assemblyBase(recipe.body) === 'male' ? undefined : page,
    uv,
    box: [-pivot[0] * width, -pivot[1] - overlap, uv[2] * width, uv[3] + overlap],
  };
}
