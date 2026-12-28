import { drawIcon, type Assets } from '../../assets';
import { drawText, wrapText } from '../components/paint';
import type { Rect } from './view';

export const gold = '#ffdb84',
  cyan = '#83ebef',
  white = '#f2f6ff',
  dim = '#b1c4da',
  navy = '#0c1526';
export function painter(c: CanvasRenderingContext2D, a: Assets) {
  function fill(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function label(
    s: string,
    x: number,
    y: number,
    size = 11,
    color = white,
    align: 'left' | 'center' | 'right' = 'left',
  ) {
    drawText(c, s, x, y, size, color, align, 650, false);
  }
  function box([x, y, w, h]: Rect, on = false, bg = '#182b45') {
    fill(x, y, w, h, on ? gold : '#364e6c');
    const n = on ? 2 : 1;
    fill(x + n, y + n, w - 2 * n, h - 2 * n, on ? '#403543' : bg);
    fill(x + n, y + n, w - 2 * n, 1, on ? '#af8355' : '#263e59');
    if (on) for (const dx of [0, w - 5]) for (const dy of [0, h - 3]) fill(x + dx, y + dy, 5, 3, '#fff1bf');
  }
  function button(r: Rect, s: string, active = true) {
    const [x, y, w, h] = r;
    if (active) {
      fill(x, y, w, h, '#a76b35');
      fill(x, y, w, h - 3, '#f5c96f');
      fill(x, y, w, 2, '#ffeab0');
    } else box(r, false, '#22334c');
    label(s, x + w / 2, y + h / 2 - 7, 12, active ? '#392713' : dim, 'center');
  }
  function icon(i: number, x: number, y: number, scale = 2, name = '') {
    const dot = (u: number, v: number, t: string) => fill(x + u * scale, y + v * scale, scale, scale, t);
    if (/^(银鬃|星火)[衣裤]$|^(衣服|裤子)$/.test(name)) {
      const empty=name==='衣服'||name==='裤子', silver=name.startsWith('银鬃');
      const metal=empty?'#435b77':silver?'#91bcdf':'#ffab59';
      const gem=empty?'#66809c':silver?cyan:'#ff6651';
      const rows=name.endsWith('衣')||name==='衣服'?[
        '..mm......mm..','.mwwm....mwwm.','mwwwwmmmmwwwwm','wmmwmwwwwmwmmw',
        'mm.mmmwwmmm.mm','...wmggggmw...','...mwmggmwm...','...mmwggwmm...',
        '...wmmmmmmw...','...mwwmmwwm...','...mmmmmmmm...','..mwwmmmmwwm..',
        '..mmwmwwmwmm..','.....mmmm.....',
      ]:[
        '..mmmmmmmmmm..','..wwmmggmmww..','..mmmmggmmmm..','..mgmmmmmmgm..',
        '..mwmm..mmwm..','..mmm....mmm..','.mwmm....mmwm.','.mwmm....mmwm.',
        '.mmmm....mmmm.','.mggm....mggm.','.mmmm....mmmm.','.mwmm....mmwm.',
        '.mmmm....mmmm.','.wwww....wwww.',
      ];
      rows.forEach((row,v)=>[...row].forEach((pixel,u)=>{
        if(pixel!=='.')dot(u+1,v+1,pixel==='w'?(empty?'#8098b3':white):pixel==='g'?gem:metal);
      }));
      return;
    }
    if (name==='破空拳套'||name==='挑空连拳') {
      const rows=['..rrrrrrr...','.roooorrro..','rowwworrroo.','roooorrrooo.',
        'rrrrrrrrroo.','rrrddrrrroor','rrrdddddrrro','.rrrddddrrro','..rrrrrrrrr.',
        '..gggggggg..','..gwwgggog..','..dddddddd..'];
      const colors:Record<string,string>={r:'#d3463a',d:'#67273b',g:'#efaa47',o:'#ff7951',w:white};
      rows.forEach((row,v)=>[...row].forEach((k,u)=>{if(k!=='.')dot(u+2,v+2,colors[k]!);}));
      return;
    }
    if (name==='青橡长棍'||name==='横扫'||name==='林猎弓'||name==='连射') {
      const bow = name==='林猎弓'||name==='连射';
      for(let j=1;j<=14;j++){
        if(bow){
          const x=3+Math.round(8*Math.sin((j-1)/13*Math.PI));
          dot(3,j,white); dot(x,j,'#a05034'); dot(x+1,j,gold);
          dot(j,7,cyan);
        } else {
          dot(j,16-j,'#643939'); dot(j,15-j,j<4||j>11?gold:'#60b796'); dot(j,14-j,white);
        }
      }
      if(bow){dot(13,6,white);dot(13,8,white);}
      return;
    }
    if (name.startsWith('铁剑') || name.startsWith('疾风双刃')) {
      const dual = name.startsWith('疾风');
      for (const dir of dual ? [1, -1] : [1]) {
        const pixel = (u: number, v: number, t: string) => dot(dir === 1 ? u : 15 - u, v, t);
        for (let j = 1; j <= 14; j++) {
          pixel(j, 15 - j, j < 5 ? '#bf6842' : white);
          if (j > 4) {
            pixel(j, 16 - j, dual ? cyan : '#96abcb');
            pixel(j - 1, 15 - j, dual ? '#5194ad' : '#607394');
          }
          if (!dual && j > 5 && j < 14) pixel(j, 17 - j, '#637da4');
        }
        for (let k = 1; k < 8; k++) pixel(k, k + 7, gold);
      }
      return;
    }
    if (!name.includes('枪')) {
      drawIcon(c, a.icons, i, x, y, scale);
      if (name.startsWith('现代'))
        for (let j = 4; j < 14; j++) {
          dot(7, j, cyan);
          dot(8, j, navy);
        }
      return;
    }
    for (let j = 1; j < 14; j++) {
      dot(j, 16 - j, '#66384b');
      dot(j, 15 - j, '#ffcd80');
    }
    for (let j = 0; j < 4; j++) {
      dot(11 + j, 1, '#fff4db');
      dot(14, 1 + j, cyan);
      dot(11 + j, 4 - j, '#d9faff');
      dot(8 + j, 6 + j, name.startsWith('疾风') ? cyan : '#ff7461');
    }
  }
  function lines(s: string, y: number, n = 2, size = 11, color = dim) {
    const rows = wrapText(c, s, 192, size, 650);
    rows
      .slice(0, n)
      .forEach((t, i) =>
        label(
          i === n - 1 && rows.length > n ? t.slice(0, -1) + '…' : t,
          263,
          y + i * (size + 4),
          size,
          color,
        ),
      );
  }
  function heading(i: number, s: string, t: string) {
    box([258, 56, 40, 40]);
    icon(i, 262, 60, 2, s.replace(/ #\d+$/, ''));
    label(s, 306, 59, s.length > 10 ? 11 : 13, gold);
    label(t, 306, 78, 10, cyan);
    fill(259, 101, 198, 1, '#354b65');
  }
  return { fill, label, box, button, icon, lines, heading };
}
export type Paint = ReturnType<typeof painter>;
