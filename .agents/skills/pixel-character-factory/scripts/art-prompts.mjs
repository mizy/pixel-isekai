// All humanoid image requests use the same identity and lighting, at two detail levels.
import {targetHeads} from './proportions.mjs';
import assert from 'node:assert/strict';

const ink='Original 2D Japanese fantasy animation design. Fine tapered coloured ink, a clear outer contour, economical interior lines, expressive eyes with one coherent catchlight. Group hair into designed locks. Use clean, decisive cel-shadow shapes.';
const finish='Add restrained painterly depth inside those shapes: soft reflected colour, selective hair sheen, matte fabric, narrow metal highlights. Keep crisp edges. No photorealism, glossy 3D rendering, heavy black cartoon outlines, watercolour wash or pixelation.';
const pixel='Hand-authored HD pixel art for a Japanese fantasy RPG. Use intentional stepped silhouettes, connected pixel clusters, selective dark outlines, compact shadow ramps and sparse highlights. Preserve the anime face and hair masses. No soft gradients, blur, dithering noise, smooth vector edges or 3D render.';
const lighting='Warm light from upper left, cool violet shadow, readable local colours. Transparent PNG with clear margins. No ground shadow, scenery, text, labels, guides or watermark.';
const match='Match the supplied character, including age, skin tone, hair shape, garment layers, fastenings, colour placement and materials. Keep asymmetrical details on the same anatomical side, even when hidden.';
const pose='Relaxed upright standing, arms slightly clear of the waist, hands open, feet apart. Entire figures, crown through soles, same scale and baseline, empty gaps. Orthographic, no perspective tilt or foreshortening. No detached parts or floating accessories.';
const physique={
  male:'Preserve the individual shoulder span, posture and build stated in the brief.',
  female:'Keep a coherent clothed silhouette from shoulders through ribcage, waist and pelvis. Respect the stated age and build. For adults, let garment cut, support and material determine the natural bust contour and folds. Keep the neckline stable, with no exaggerated anatomy.',
  sturdy:'Keep the broad ribcage, substantial upper arms, natural neck clearance and grounded stance. Preserve joint landmarks beneath thick layers.',
  child:'Age-appropriate child anatomy and fully clothed design, softer jaw, short limbs, simple rounded forms. Retain a child silhouette at every scale.'
};

export function artPrompts(p){
  assert(Object.hasOwn(physique,p.body),'需要已登记的人形体型');
  assert(p.name?.trim()&&p.identity?.trim(),'需要姓名和身份描述');
  const identity='Original resident of 像素尽头. '+p.name+'. '+p.identity;
  const design=[identity,physique[p.body],'Show the occupation through the existing costume and materials. Do not invent props, insignia, clothing, magic effects or modern accessories.',lighting].join(' ');
  const illustration=[design,ink,finish].join(' ');
  const sprite=[design,match,pixel].join(' ');
  const ratio=targetHeads(p.body)+' heads tall from crown including headwear to soles';
  const standing=[sprite,'Game proportions: '+ratio+'.',pose].join(' ');
  return {
    concept:[illustration,'One complete full-body front view, natural age-appropriate anime proportions, normal-length limbs, relaxed neutral stance. Show the entire hairstyle, collar, waist, hands and both feet, with space around the silhouette. Single character, no super-deformed proportions or model sheet.'].join(' '),
    front:[standing,'Adapt the full-body illustration into exactly three views in one horizontal row, left to right: straight front, front-right three-quarter facing screen right, true right profile facing screen right. Preserve shoulder, belt, knee and sole levels.'].join(' '),
    back:[standing,'Continue the pixel sprite sheet at exactly the same head size and pixel density. Exactly two views in one horizontal row: rear-right three-quarter facing screen right, then straight back. Show back construction and back hair. No frontal facial features on the back.'].join(' '),
    under:[identity,lighting,pixel,'Complete only hidden areas of the supplied five pixel views at matching pixel density. Top row: five separated headless armless clothed torsos from neck through hem in order front, front-right, right, rear-right, back. Continue seams and cloth behind limbs. Second row: separate left and right sleeved arms with hands and one upper-leg clothing patch. Additional aligned rows in the same five view order: uncovered scalp and ears without hair, complete hairstyle crown without headwear, and paired stocking-covered feet under the shoes. Keep all patches separate with transparent gutters. No whole figures, repeated trim or extra collars.'].join(' '),
    portrait:[illustration,match,'One square high definition dialogue portrait, straight front view, upright head, natural facial proportions. Entire head visible, shoulders reach bottom edge. Eyes open centred at 48 percent image height, relaxed closed lips at 61 percent. Keep lids and lip contour distinct from hair, facial hair and highlights. Preserve collar and shoulder details.'].join(' ')
  };
}
