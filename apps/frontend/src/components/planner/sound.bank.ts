// Quick searches for a mood in Instagram's licensed library. Named songs live
// in the suggested songs list instead, because that library rarely has them.

export interface BankChip {
  title: string;
  hint: string; // what it is good for
  query: string; // what to search in the Meta catalogue
}

export const SOUND_BANK: BankChip[] = [
  { title: 'Amapiano', hint: 'sunset / drone wides', query: 'amapiano' },
  { title: 'Afro house', hint: 'sunset / drone wides', query: 'afro house' },
  {
    title: 'Lo-fi acoustic',
    hint: 'reflective postcard reels',
    query: 'lofi acoustic',
  },
  { title: 'Afrobeats', hint: 'candid / BTS energy', query: 'afrobeats' },
];
