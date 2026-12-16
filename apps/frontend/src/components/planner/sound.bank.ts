// Curated quick-pick chips, seeded from the user's Sound Bank memory. Clicking
// a chip runs a live Meta catalogue search for the title so the real audio_id
// and a playable preview are pulled in; the chip itself is only a shortcut.

export interface BankChip {
  title: string;
  hint: string; // what it is good for
  query: string; // what to search in the Meta catalogue
}

export const SOUND_BANK: BankChip[] = [
  {
    title: 'Papaoutai (Afro Soul)',
    hint: 'warm Afro-soul, reflective montage',
    query: 'Papaoutai Afro Soul',
  },
  {
    title: "Hawaiian Roller Coaster Ride",
    hint: 'playful tropical, fun reel',
    query: 'Hawaiian Roller Coaster Ride',
  },
  {
    title: "She Doesn't Mind x Danza Kuduro",
    hint: 'beach/party, high energy',
    query: 'Danza Kuduro',
  },
  {
    title: 'Eja Meja - BNXN',
    hint: 'Afrobeats, drone-wide establishing',
    query: 'Eja Meja BNXN',
  },
  {
    title: 'Lovers - Sickluv, Naarly',
    hint: 'amapiano/afro, aerial',
    query: 'Sickluv Naarly Lovers',
  },
  { title: 'Amapiano (travel)', hint: 'sunset / drone wides', query: 'amapiano' },
  { title: 'Afro house (chill)', hint: 'sunset / drone wides', query: 'afro house' },
  {
    title: 'Lo-fi acoustic',
    hint: 'reflective postcard reels',
    query: 'lofi acoustic',
  },
  { title: 'Afrobeats (mid-tempo)', hint: 'candid / BTS energy', query: 'afrobeats' },
];
