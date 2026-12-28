export interface CalendarRow {
  id: string;
  integrationId: string;
  state: string;
  publishDate: Date;
  content: string;
  image: string | null;
  settings: string | null;
}

export interface CalendarPost {
  id: string;
  state: 'DRAFT' | 'QUEUE';
  kind: 'reel' | 'post';
  count: number;
  cover: string | null;
  coverIsVideo: boolean;
  publishDate: string;
  caption: string;
}

function parse<T>(json: string | null, fallback: T): T {
  try {
    return JSON.parse(json || '') ?? fallback;
  } catch {
    return fallback;
  }
}

const isVideo = (path: string) => /\.(mp4|mov|webm)$/i.test(path);

export function isStory(row: Pick<CalendarRow, 'settings'>): boolean {
  return parse<{ post_type?: string }>(row.settings, {}).post_type === 'story';
}

export function toCalendarPost(row: CalendarRow): CalendarPost {
  const media = parse<{ path: string; thumbnail?: string }[]>(row.image, []);
  const first = media[0];
  const cover = first?.thumbnail || first?.path || null;
  return {
    id: row.id,
    state: row.state === 'QUEUE' ? 'QUEUE' : 'DRAFT',
    // Instagram publishes a single video as a reel.
    kind: media.length === 1 && isVideo(first.path) ? 'reel' : 'post',
    count: media.length,
    cover,
    coverIsVideo: !!cover && isVideo(cover),
    publishDate: row.publishDate.toISOString(),
    caption: row.content.replace(/<[^>]*>/g, ' ').trim(),
  };
}
