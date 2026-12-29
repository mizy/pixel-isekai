// Local coordinates in world pixels. Each tile is an isolated HD cutout.
// No body frames or animation data in this sheet.
const shadow = '<ellipse rx="8" ry="2.3" fill="#0c1425" opacity=".43"/>';
const eye =
  '<path fill="#371933" d="M.6 0l4-1-.9 3-2 .2z"/><path fill="#ff713e" d="M1.3.5l2.6-.8-.6 1.7-1.6.1z"/><path fill="#fff7ab" d="M2 0h1v1.2H2z"/>';
const mirror = (s) => s + '<g transform="scale(-1 1)">' + s + '</g>';
const bat = {
  shadow,
  wing: '<path fill="#241d42" d="M-1 1L0-2 6-7 11-7 10-4 9 4 5 2 2 5Z"/><path fill="#993f79" d="M1 1L6-5 9-5 8 2 5 1 2 3Z"/><path fill="#df6387" d="M2 1L7-5 5 0Z"/><path fill="#564588" d="M0-1L6-6 10-6 9-4 6-4 1 1Z"/><path fill="#aba0df" d="M2-3L6-6 9-6 6-5Z"/>',
  sail: '<path fill="#221c40" d="M-2-1L3-2 8 0 12 6 9 5 6 6 4 10 2 8-1 9Z"/><path fill="#ad477c" d="M0 0L6 1 10 4 6 4 4 8 2 6 0 7Z"/><path fill="#f58191" d="M1 0L6 2 8 4 5 3 4 6Z"/><path fill="#4e407c" d="M-1-1L4-1 8 1 10 4 6 2 2 1 4 8 1 2-1 4Z"/><path fill="#bbb0e9" d="M0-1L4-1 7 1 4 0H0Z"/><path fill="#ffe1a0" d="M-2 0L-1-3 1-4 0-1Z"/>',
  fur: '<path fill="#211c3c" d="M-5-1L-3-5 3-5 5-1 4 4 2 7 1 5-1 5-2 7-4 4Z"/><path fill="#544581" d="M-4-1L-2-4 3-3 4 2 2 5 0 4-2 5Z"/><path fill="#9381bc" d="M-3-1L2-2 1 3-1 4Z"/>',
  ear: '<path fill="#211b3c" d="M-2 1L-3-3 1-8 4-9 4-4 2 1Z"/><path fill="#8274b7" d="M-1 0L-2-3 2-7 3-7 3-4 1 0Z"/><path fill="#ec728a" d="M0 0L-1-3 2-6 1-2Z"/>',
};
const head =
  '<path fill="#1b1836" d="M-6-1L-4-4 0-5 5-3 6 0 5 4 2 6-3 5-6 3Z"/><path fill="#594c8f" d="M-5 0L-3-3 0-4 4-2 5 1 3 4 0 5-4 3Z"/><path fill="#9585c5" d="M-4-1L-1-4 2-3 0-2 1-1-1 1Z"/>';
bat.face =
  head +
  mirror(eye) +
  '<path fill="#eb998d" d="M-2 2H2L0 4Z"/><path fill="#fff8df" d="M-3 3h1v2zm6 0H2v2z"/>';
bat.profile =
  head +
  '<path fill="#211735" d="M2 1L7 1 6 4 3 5Z"/><path fill="#ffad8f" d="M4 2H7L5 3Z"/><path fill="#fff0c5" d="M4 4h1v2Z"/>' +
  eye;
bat.back = head + '<path fill="#3b335f" d="M-4 0L0 3 4 0 3 4 0 5-4 3Z"/>';
const plate =
  '<path fill="#1e1d37" d="M-6-2L-3-5 2-5 6-2 6 2 3 5-3 5-6 2Z"/><path fill="#444462" d="M-5-1L-3-4 2-4 5-2 5 1 2 4-2 4-5 2Z"/><path fill="#887499" d="M-5-1L-3-4 2-4 4-2 1 0-3 1Z"/><path fill="#ceacc1" d="M-4-1L-3-3 1-3-2-2Z"/>';
const scorpion = {
  shadow,
  shell:
    plate +
    '<path fill="#312b51" d="M-4-2L0 0 4-2 4 0 0 2-4 0Z"/><path fill="#ec9260" d="M-4 0L0 2 4 0 3 2 0 3-3 2Z"/>',
  face: plate + mirror(eye) + '<path fill="#f09c54" d="M-3 3L-2 6 0 5-1 3ZM3 3L2 6 0 5 1 3Z"/>',
  profile: plate + eye + '<path fill="#ffad56" d="M4 2L8 3 5 4 2 3Z"/>',
  leg: '<path fill="#161a32" d="M-1 1V-1L5-2 8 2 8 5 6 3 4 1Z"/><path fill="#946586" d="M0 0L5-1 7 2 5 1 4 0Z"/><path fill="#ffc180" d="M6 2L7 2 8 5Z"/>',
  claw: '<path fill="#231a35" d="M-1-2L3-5 7-4 10 0 6-1 5 1 9 2 6 4 2 4-1 2Z"/><path fill="#a44754" d="M0-2L3-4 6-3 8-1 5-2 4 1 7 3 2 3 0 1Z"/><path fill="#fc9655" d="M0-1L3-4 6-3 7-2 4-2 2 1Z"/><path fill="#ffe297" d="M1-1L3-4 5-3 3-3Z"/>',
  tail: [0, 4, 8, 12]
    .map((x) => '<g transform="translate(' + x + ' 0) scale(.51 .63)">' + plate + '</g>')
    .join(''),
  needle:
    '<path fill="#261c39" d="M-2-3L4-4 9-2 15 0 7 2 3 4-2 2Z"/><path fill="#b84b52" d="M-1-2L4-3 8-1 6 1 3 3-1 1Z"/><path fill="#ffb15d" d="M0-2L5-3 8-1 4-1 2 1Z"/><path fill="#fef5a2" d="M6 0L8-1 14 0 7 1Z"/>',
};
export function cutouts(form) {
  const pieces = form === 'bat' ? bat : scorpion;
  const parts = {},
    size = 160,
    columns = 4;
  const groups = Object.entries(pieces).map(([name, markup], i) => {
    const x = (i % columns) * size,
      y = Math.floor(i / columns) * size;
    parts[name] = { x, y, width: size, height: size, pivotX: 80, pivotY: 80 };
    return '<g transform="translate(' + (x + 80) + ' ' + (y + 80) + ') scale(4)">' + markup + '</g>';
  });
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="' +
    Math.ceil(groups.length / columns) * size +
    '">' +
    groups.join('') +
    '</svg>';
  return { parts, svg };
}
