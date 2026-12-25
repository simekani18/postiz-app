import { describe, expect, it } from 'vitest';
import { previewAction } from './preview.keys';
import { parseSetName, sectionAlbums } from './set.naming';
import { songsForPlan, SuggestedSongs, toPlanSong } from './suggested.songs';

const album = (name: string) => ({
  id: name,
  name,
  assetCount: 1,
  thumbnailAssetId: null,
  isSuperset: false,
});

describe('previewAction', () => {
  it('opens with space, and only space, when closed', () => {
    expect(previewAction('Space', false, false)).toBe('open');
    expect(previewAction('ArrowRight', false, false)).toBeNull();
    expect(previewAction('Escape', false, false)).toBeNull();
  });
  it('closes a photo with space but starts and stops a video', () => {
    expect(previewAction('Space', true, false)).toBe('close');
    expect(previewAction('Space', true, true)).toBe('togglePlay');
    expect(previewAction('Escape', true, true)).toBe('close');
  });
});

describe('set names', () => {
  it.each([
    ['Story: Zanzibar - Salaam Cave', 'story', 'Zanzibar - Salaam Cave'],
    ['Reel: Lesotho', 'reel', 'Lesotho'],
    ['reel : Salam cave ', 'reel', 'Salam cave'],
    ['Stories: Paje', 'story', 'Paje'],
    ['Carousel: Beach', 'post', 'Beach'],
  ])('%s', (name, kind, title) => {
    expect(parseSetName(name)).toEqual({ kind, title });
  });
  it.each(['Salaam Cave Set', 'Reel Clips', 'Story:', 'Zanzibar Reel: x'])(
    '%s is an ordinary album',
    (name) => expect(parseSetName(name)).toBeNull()
  );
  it('puts sets first, by kind and then name, and keeps the rest in order', () => {
    const got = sectionAlbums(
      ['Zed', 'Reel: Zanzibar', 'Alpha', 'Story: B', 'Reel: Lesotho'].map(album)
    );
    expect(got.map((s) => [s.label, s.albums.map((a) => a.name)])).toEqual([
      ['Stories', ['Story: B']],
      ['Reels', ['Reel: Lesotho', 'Reel: Zanzibar']],
      ['All albums', ['Zed', 'Alpha']],
    ]);
  });
});

describe('suggested songs', () => {
  const song = (id: string) => ({ id, title: id, artist: 'x', goodFor: 'y' });
  const data: SuggestedSongs = {
    songs: [song('a'), song('b'), song('c')],
    sets: [{ match: 'Salaam Cave', picks: ['c', 'gone', 'a'] }],
  };
  it('lists the picks for this plan first, in their own order', () => {
    const { picks, others } = songsForPlan(data, 'salaam cave (story)');
    expect(picks.map((s) => s.id)).toEqual(['c', 'a']);
    expect(others.map((s) => s.id)).toEqual(['b']);
  });
  it('shows everything as other suggestions for an unknown plan', () => {
    expect(songsForPlan(data, 'Lesotho').others).toHaveLength(3);
  });
  it('stores a pick as a bank song', () => {
    expect(toPlanSong(song('a'))).toMatchObject({
      audioId: 'bank:a',
      source: 'bank',
    });
  });
});
