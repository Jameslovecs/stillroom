import { db } from './db';
import type { Asset } from './types';
import { createAsset } from './images';
let seeding: Promise<void> | null = null;
export function seedDemo() {
  if (seeding) return seeding;
  seeding = (async () => {
    if (await db.assets.get('demo-forest')) return;
    const demo = [
      {
        id: 'forest',
        file: 'forest.jpg',
        name: 'A slower kind of morning',
        tags: ['nature', 'green', 'natural'],
        col: 'quiet',
        source: 'https://unsplash.com',
        text: '',
        note: 'Light filtering through the trees. A reference for a softer, more natural color palette.',
      },
      {
        id: 'form',
        file: 'form-study.svg',
        name: 'An invitation, not a signup',
        tags: ['interface', 'editorial', 'natural'],
        col: 'design',
        text: 'COMMON GROUND\nA quieter way to start your day.\nNotes on spaces, objects, and everyday rituals.\nYour email address\nJoin the letter\nOne thoughtful email. Every Sunday.',
        note: 'Original fictional interface sample. Notice the single field and generous space around the form.',
      },
      {
        id: 'notes',
        file: 'field-notes.svg',
        name: 'Make room for noticing',
        tags: ['notes', 'natural', 'ideas'],
        col: 'quiet',
        text: 'FIELD NOTES\nMake room for noticing.\nA few things to bring into the next project:\nNatural materials\nQuiet, generous spaces\nA little less, done well\nCollected slowly. Kept with care.',
        note: 'An original example of a scanned field notebook.',
      },
      {
        id: 'interior',
        file: 'interior.jpg',
        name: 'Light, wood, and open space',
        tags: ['interior', 'natural', 'spaces'],
        col: 'quiet',
        text: '',
        source: 'https://unsplash.com',
        note: 'Materials and natural light as a starting point for the next moodboard.',
      },
      {
        id: 'reading',
        file: 'reading.svg',
        name: 'What we notice',
        tags: ['reading', 'ideas', 'editorial'],
        col: 'reading',
        text: 'READING ROOM\nThe art of paying attention.\nAn excerpt from a fictional notebook\nWhat we notice becomes what we make.\nA collection is not just an archive.\nIt is a record of what held our attention.\nReturn to it. Find the thread.',
        note: 'Fictional reading reference, written for the sample library.',
      },
      {
        id: 'palette',
        file: 'palette.svg',
        name: 'Pine, sage, sand',
        tags: ['palette', 'green', 'natural'],
        col: 'design',
        text: 'A walk in the woods\nMATERIAL & COLOR STUDY\nPine Sage Sand\nNatural materials. A familiar palette.',
        note: 'An original palette study.',
      },
      {
        id: 'architecture',
        file: 'architecture.jpg',
        name: 'A study in clean lines',
        tags: ['architecture', 'spaces', 'light'],
        col: 'quiet',
        source: 'https://unsplash.com',
        text: '',
        note: 'Structure, repetition, and a little breathing room.',
      },
      {
        id: 'receipt',
        file: 'receipt.svg',
        name: 'Everyday objects',
        tags: ['objects', 'natural', 'receipt'],
        col: 'reading',
        text: 'SUNDAY SUPPLY\nA fictional sample receipt\nStoneware cup 24.00\nLinen notebook 18.00\nNatural soap 8.00\nTOTAL 50.00\nObjects for everyday living.\nKeep what matters.',
        note: 'Fictional receipt for demonstrating searchable text. No real purchase.',
      },
      {
        id: 'workspace',
        file: 'workspace.jpg',
        name: 'A place to think',
        tags: ['interior', 'objects', 'spaces'],
        col: 'quiet',
        source: 'https://unsplash.com',
        text: '',
        note: 'A quiet corner for research.',
      },
      {
        id: 'layout',
        file: 'layout.svg',
        name: 'Less, but better',
        tags: ['interface', 'editorial', 'spaces'],
        col: 'design',
        text: 'STUDIO / 04\nSpaces to slow down.\nLess, but better.\nA study in natural light and generous margins.',
        note: 'Original fictional editorial layout.',
      },
    ];
    const assets: Asset[] = [];
    for (const [i, d] of demo.entries()) {
      const r = await fetch('/samples/' + d.file);
      if (!r.ok) continue;
      const blob = await r.blob();
      const a = await createAsset(new File([blob], d.file, { type: blob.type }), false);
      Object.assign(a, {
        id: 'demo-' + d.id,
        name: d.name,
        tags: d.tags,
        collectionIds: ['demo-' + d.col],
        text: d.text,
        notes: d.note,
        source: d.source || '',
        demo: true,
        ocrStatus: 'done',
        ocrConfidence: 100,
        createdAt: Date.now() - i * 86400000,
        favorite: [0, 2, 5].includes(i),
      });
      assets.push(a);
    }
    await db.transaction('rw', db.assets, db.collections, async () => {
      await db.assets.bulkPut(assets);
      await db.collections.bulkPut([
        {
          id: 'demo-quiet',
          name: 'Quiet spaces',
          description: 'Natural light, everyday rituals, and a little breathing room.',
          color: '#768369',
          createdAt: Date.now(),
          demo: true,
        },
        {
          id: 'demo-design',
          name: 'Design that feels human',
          description: 'Thoughtful interfaces, generous margins, and familiar colors.',
          color: '#b58c6a',
          createdAt: Date.now(),
          demo: true,
        },
        {
          id: 'demo-reading',
          name: 'Things worth keeping',
          description: 'A few words and objects to return to.',
          color: '#7a90a2',
          createdAt: Date.now(),
          demo: true,
        },
      ]);
    });
  })();
  return seeding;
}
