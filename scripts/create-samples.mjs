import { writeFile, mkdir } from 'node:fs/promises';
await mkdir('public/samples', { recursive: true });
const svg = (w, h, bg, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${bg}"/>${body}</svg>`;
const text = (x, y, t, size = 24, fill = '#30392e', extra = '') =>
  `<text x="${x}" y="${y}" font-family="Georgia,serif" font-size="${size}" fill="${fill}" ${extra}>${t}</text>`;
const out = {
  'field-notes.svg': svg(
    640,
    790,
    '#edf0e3',
    `<path d="M60 0v790M0 110h640" stroke="#bec8ad"/>${text(96, 75, 'FIELD NOTES', 16)}${text(96, 188, 'Make room', 49)}${text(96, 245, 'for noticing.', 49)}<path d="M96 285h440" stroke="#a4b196"/>${text(96, 345, 'A few things to bring into the next project:', 18)}${text(96, 404, '— Natural materials', 22)}${text(96, 451, '— Quiet, generous spaces', 22)}${text(96, 498, '— A little less, done well', 22)}<ellipse cx="410" cy="650" rx="67" ry="18" fill="#c1cbb2"/><path d="M410 649Q330 558 382 535Q442 556 410 649Q459 554 494 580Q492 635 410 649" fill="#738568"/>${text(96, 728, 'Collected slowly. Kept with care.', 17)}`,
  ),
  'form-study.svg': svg(
    640,
    560,
    '#f6f3ee',
    `<rect x="32" y="30" width="576" height="500" rx="9" fill="white"/><circle cx="56" cy="50" r="4" fill="#c9c8bf"/><circle cx="72" cy="50" r="4" fill="#c9c8bf"/><circle cx="88" cy="50" r="4" fill="#c9c8bf"/>${text(74, 112, 'COMMON GROUND', 15)}${text(74, 181, 'A quieter way', 43)}${text(74, 230, 'to start your day.', 43)}${text(74, 278, 'Notes on spaces, objects, and everyday rituals.', 18)}<rect x="74" y="326" width="490" height="58" rx="4" fill="#f6f5f1"/>${text(94, 362, 'Your email address', 17, '#8a8b83')}<rect x="74" y="401" width="490" height="58" rx="4" fill="#57644b"/>${text(247, 437, 'Join the letter', 20, '#fff')}${text(74, 491, 'One thoughtful email. Every Sunday.', 15, '#737a6b')}`,
  ),
  'reading.svg': svg(
    640,
    700,
    '#e6e2d9',
    `<rect x="48" y="48" width="544" height="604" fill="#fcfbf7"/>${text(88, 110, 'READING ROOM', 14)}<path d="M88 136h460" stroke="#b8b8ab"/>${text(88, 216, 'The art of', 48)}${text(88, 276, 'paying attention.', 48)}${text(88, 330, 'An excerpt from a fictional notebook', 16, '#7a8074')}<rect x="85" y="379" width="457" height="40" fill="#e2e8bf"/>${text(95, 407, '“What we notice becomes what we make.”', 21)}${text(88, 476, 'A collection is not just an archive.', 21)}${text(88, 516, 'It is a record of what held our attention.', 21)}${text(88, 556, 'Return to it. Find the thread.', 21)}${text(88, 612, 'Sample reading reference · Stillroom', 14, '#7a8074')}`,
  ),
  'palette.svg': svg(
    640,
    600,
    '#f8f6f0',
    `${text(44, 74, 'A walk in the woods', 33)}${text(44, 113, 'MATERIAL &amp; COLOR STUDY', 13, '#7c8072')}<rect x="44" y="159" width="184" height="330" rx="92" fill="#40533e"/><rect x="228" y="159" width="184" height="330" rx="92" fill="#a4ad8b"/><rect x="412" y="159" width="184" height="330" rx="92" fill="#c7b697"/>${text(76, 536, 'Pine', 19)}${text(277, 536, 'Sage', 19)}${text(464, 536, 'Sand', 19)}${text(44, 575, 'Natural materials. A familiar palette.', 16, '#777f71')}`,
  ),
  'receipt.svg': svg(
    640,
    720,
    '#d8d3c9',
    `<path d="M120 45h400v630l-15-9-15 9-15-9-15 9-15-9-15 9-15-9-15 9-15-9-15 9-15-9-15 9-15-9-15 9-15-9-15 9-15-9-15 9-15-9-15 9-15-9-15 9-15-9-15 9-15-9-25 9z" fill="#fffdf6"/>${text(320, 121, 'SUNDAY SUPPLY', 24, '#30392e', 'text-anchor="middle"')}${text(320, 160, 'A fictional sample receipt', 15, '#777', 'text-anchor="middle"')}<path d="M155 193h330" stroke="#aaa" stroke-dasharray="4 4"/>${text(158, 247, 'Stoneware cup', 19)}${text(436, 247, '24.00', 19)}${text(158, 295, 'Linen notebook', 19)}${text(436, 295, '18.00', 19)}${text(158, 343, 'Natural soap', 19)}${text(436, 343, '8.00', 19)}<path d="M155 385h330" stroke="#aaa" stroke-dasharray="4 4"/>${text(158, 438, 'TOTAL', 22)}${text(430, 438, '50.00', 22)}${text(320, 529, 'Objects for everyday living.', 17, '#777', 'text-anchor="middle"')}${text(320, 575, 'Keep what matters.', 17, '#777', 'text-anchor="middle"')}`,
  ),
  'layout.svg': svg(
    640,
    520,
    '#eeeae4',
    `<rect x="25" y="25" width="590" height="470" fill="#fcfcf9"/>${text(55, 70, 'STUDIO / 04', 15)}${text(55, 131, 'Spaces to slow down.', 33)}<rect x="55" y="163" width="320" height="236" fill="#a9b39a"/><path d="M55 399V285L150 207l80 70 145-114v236" fill="#6a7f65"/><circle cx="305" cy="219" r="30" fill="#e5dfb9"/>${text(403, 191, 'Less, but', 22)}${text(403, 222, 'better.', 22)}<path d="M403 257h161m-161 19h148m-148 19h159m-159 19h126" stroke="#b5b9ad" stroke-width="3"/>${text(55, 452, 'A study in natural light and generous margins.', 18)}`,
  ),
};
for (const [name, content] of Object.entries(out))
  await writeFile('public/samples/' + name, content);
