import type { WaistItem } from '../../../game-server/src/waist';

// Enamel outline and inset pattern in the same 100-unit square, front and back.
type Design = readonly [outline:string, inlay:string];
export const DESIGNS:Record<WaistItem['motif'],Design> = {
  小水滴: ['M50 6 C43 22 16 46 17 62 C19 105 82 105 83 62 C84 46 57 22 50 6 Z','M31 57 Q27 74 44 79 M54 41 L61 48'],
  爱心: ['M50 25 C21 -7 -10 30 16 58 L50 91 L84 58 C110 30 79 -7 50 25 Z','M22 38 Q25 25 36 30 M50 48 L50 65 M42 56 L58 56'],
  星芒: ['M50 6 L62 35 L94 40 L70 61 L76 92 L50 76 L24 92 L30 61 L6 40 L38 35 Z','M34 48 L44 46 L50 30 M45 60 Q50 65 55 60'],
  银杏叶: ['M46 63 Q12 73 6 38 Q16 13 42 10 L50 36 L57 10 Q86 11 94 38 Q92 67 56 63 L61 90 L49 92 Z','M49 58 L26 30 M51 57 L73 30 M48 59 L22 48 M53 59 L78 48'],
  小铃铛: ['M50 9 C16 9 31 49 11 64 Q5 76 37 77 Q49 105 63 77 Q95 76 89 64 C69 49 84 9 50 9 Z','M26 61 Q50 67 74 61 M37 36 Q37 25 47 24 M50 75 L50 82'],
  鱼尾: ['M50 40 C35 9 18 21 7 10 Q6 52 37 57 Q50 75 29 85 Q54 100 61 59 Q96 50 93 10 C82 21 65 9 50 40 Z','M24 31 L42 49 M76 31 L58 49 M50 60 L51 72'],
  软云: ['M23 78 C0 75 0 43 22 40 C22 9 65 2 73 34 C101 35 104 78 77 78 Z','M31 37 Q36 23 47 24 M36 52 L36 55 M64 52 L64 55 M46 60 Q50 65 54 60'],
  山茶花: ['M50 14 C68 -3 83 16 78 33 C105 34 97 65 79 67 C85 89 62 100 50 81 C38 100 15 89 21 67 C3 65 -5 34 22 33 C17 16 32 -3 50 14 Z','M50 34 C70 34 70 64 50 64 C30 64 30 34 50 34 Z M48 48 L52 48'],
  甜橙: ['M51 20 Q61 4 82 9 Q76 24 65 25 C107 37 95 94 50 94 C-2 94 -3 22 43 21 L40 9 L48 7 Z','M50 35 L50 79 M27 57 L73 57 M34 41 L66 73 M34 73 L66 41'],
  蝴蝶结: ['M39 35 Q-3 2 10 58 Q14 71 32 60 L21 86 L43 80 L50 60 L57 80 L79 86 L68 60 Q86 71 90 58 Q103 2 61 35 Q50 26 39 35 Z','M20 39 L34 47 M80 39 L66 47 M48 41 L52 50'],
  月牙: ['M63 7 C-7 3 -5 99 58 92 Q82 89 92 67 C52 79 26 33 63 7 Z','M29 33 Q17 57 39 72 M52 79 L57 79'],
  雪团兔: ['M26 43 C-3 -8 43 -6 46 37 L54 37 C57 -6 103 -8 74 43 C107 105 -7 105 26 43 Z','M28 16 L35 33 M72 16 L65 33 M35 60 L35 63 M65 60 L65 63 M46 70 L50 73 L54 70'],
  锦鲤: ['M70 42 Q87 25 94 25 L87 50 L94 75 Q87 75 70 58 Q64 74 48 74 L36 89 L30 74 Q10 68 6 50 Q10 32 30 26 L39 11 L54 27 Q64 26 70 42 Z','M26 45 L26 47 M40 34 Q56 50 40 66 M56 40 L64 50 L56 60'],
  小猫: ['M13 39 L14 8 L38 23 Q50 19 62 23 L86 8 L87 39 C118 108 -18 108 13 39 Z','M30 49 L30 52 M70 49 L70 52 M43 59 L50 64 L57 59 M20 62 L30 61 M80 62 L70 61'],
  海螺贝: ['M28 81 Q-7 53 10 37 Q8 21 26 24 Q31 7 42 15 Q50 4 58 15 Q69 7 74 24 Q92 21 90 37 Q107 53 72 81 L78 89 L22 89 Z','M26 39 L40 70 M50 25 L50 70 M74 39 L60 70'],
  野蘑菇: ['M30 60 Q-5 65 10 38 C29 -3 71 -3 90 38 Q105 65 70 60 Q88 96 50 91 Q12 96 30 60 Z','M25 45 L29 40 M48 29 L52 29 M69 40 L74 45 M33 59 L67 59 M45 73 L55 73'],
  纸飞机: ['M6 41 L94 7 L74 89 L52 67 L33 85 L33 55 Z','M36 52 L76 24 L48 61 L38 72'],
  幸运草: ['M50 16 C33 -8 6 14 22 34 C-7 35 3 78 33 63 C30 91 62 95 61 66 L81 92 L90 83 L68 58 C105 69 102 23 77 31 C88 10 60 -3 50 16 Z','M30 25 L67 58 M68 25 L33 56 M49 47 L48 65'],
  小风车: ['M50 7 L80 7 L62 37 L94 49 L94 80 L62 62 L51 94 L20 94 L37 62 L6 51 L6 20 L38 37 Z','M50 21 L50 78 M22 50 L78 50 M45 44 L55 56'],
  南瓜灯: ['M41 24 L37 9 L56 6 L57 24 C99 12 108 86 68 87 Q50 96 32 87 C-8 86 1 12 41 24 Z','M24 48 L32 39 L38 48 Z M62 48 L68 39 L76 48 Z M31 65 L43 71 L50 65 L57 71 L69 65'],
  小鲸鱼: ['M69 56 Q70 29 94 30 L87 50 L95 57 Q82 78 68 71 C30 107 -8 68 12 38 Q28 14 51 29 L47 11 L61 15 L57 31 Q70 41 69 56 Z','M24 50 L24 52 M34 66 Q50 77 60 62 M38 43 L46 39'],
  香囊: ['M31 9 L50 16 L69 9 L64 31 Q109 84 51 93 Q-9 84 36 31 Z','M34 31 L66 31 M50 44 L64 59 L50 75 L36 59 Z M50 57 L50 62'],
  水晶: ['M50 5 L83 28 L76 71 L50 95 L24 71 L17 28 Z','M22 31 L78 31 M37 32 L50 83 L63 32 M37 28 L50 11 L63 28'],
  小熊: ['M15 39 C-4 12 22 0 34 19 Q50 13 66 19 C78 0 104 12 85 39 C111 109 -11 109 15 39 Z','M30 45 L30 48 M70 45 L70 48 M50 54 C70 54 70 77 50 77 C30 77 30 54 50 54 Z M47 63 L53 63'],
  羽翼: ['M18 46 Q50 31 89 6 Q99 32 77 44 Q103 45 73 61 Q87 71 55 74 L27 94 L23 80 L8 76 Z','M20 73 Q46 60 76 26 M39 62 L61 60 M48 53 L50 40'],
  宝冠: ['M20 80 L6 23 L32 43 L50 7 L68 43 L94 23 L80 80 Q50 91 20 80 Z','M28 70 L72 70 M50 37 L59 48 L50 59 L41 48 Z M22 46 L25 55 M78 46 L75 55'],
  花间蝶: ['M50 41 C16 -10 -9 17 18 51 C-1 89 32 104 50 63 C68 104 101 89 82 51 C109 17 84 -10 50 41 Z','M25 32 L37 46 L25 44 Z M75 32 L63 46 L75 44 Z M50 38 L50 64 M27 66 L33 61 M73 66 L67 61'],
  小灯笼: ['M30 8 L70 8 L70 17 C100 25 100 63 67 71 L67 78 L57 78 L60 94 L40 94 L43 78 L33 78 L33 71 C0 63 0 25 30 17 Z','M31 19 L69 19 M31 69 L69 69 M42 29 Q26 43 42 59 M58 29 Q74 43 58 59 M50 83 L50 90'],
  柯尔鸭: ['M29 41 C14 2 74 -4 71 35 L92 41 L68 53 Q88 71 67 85 C44 103 0 81 7 45 L25 52 Z','M56 26 L56 29 M68 41 L80 41 M26 65 Q42 80 55 60 Q40 54 32 61'],
  流星: ['M32 49 L42 19 L52 32 L93 6 L73 39 L94 35 L68 57 L90 57 L57 74 L55 94 L34 81 L10 88 L19 67 L5 50 Z','M24 58 L37 56 L41 43 M57 47 L73 28 M35 70 L44 75'],
};

export function enamel(ctx:CanvasRenderingContext2D, item:WaistItem) {
  const [outline, detail] = DESIGNS[item.motif];
  const face = new Path2D(outline);
  const gradient = ctx.createLinearGradient(22, 14, 68, 89);
  gradient.addColorStop(0, item.light);
  gradient.addColorStop(1, item.dark);
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.fillStyle = gradient;
  ctx.fill(face);
  ctx.strokeStyle = item.edge;
  ctx.lineWidth = 7;
  ctx.stroke(face);
  ctx.strokeStyle = '#ffdc82';
  ctx.lineWidth = 3.5;
  ctx.stroke(face);
  ctx.clip(face);
  const detailPath = new Path2D(detail);
  ctx.lineWidth = 7;
  ctx.strokeStyle = item.edge;
  ctx.stroke(detailPath);
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = item.accent;
  ctx.stroke(detailPath);
  ctx.fillStyle = '#ffffff33';
  ctx.beginPath();
  ctx.ellipse(21, 10, 64, 24, -0.45, 0, 2*Math.PI);
  ctx.fill();
  ctx.restore();
}

// The same attachment point is used by the fitting preview and the home avatar.
export function drawWaist(ctx:CanvasRenderingContext2D, item:WaistItem, x:number, y:number, width:number, angle=0){
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(angle);
  ctx.scale(width/100,width/100);
  ctx.translate(-50,0);
  ctx.lineCap='round';
  ctx.strokeStyle=item.edge;
  ctx.lineWidth=8;
  const clasp=new Path2D('M50 17 L50 51 M50 2 C33 2 33 21 50 21 C67 21 67 2 50 2');
  ctx.stroke(clasp);
  ctx.strokeStyle='#ffd779';
  ctx.lineWidth=4;
  ctx.stroke(clasp);
  ctx.fillStyle=item.accent;
  ctx.beginPath();
  ctx.arc(50,25,5,0,Math.PI*2);
  ctx.fill();
  ctx.translate(0,30);
  enamel(ctx,item);
  ctx.restore();
}
