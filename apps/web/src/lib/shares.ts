import { MAX_SHARE_DAYS, type CreateShareBody, type Share } from '@grocry/shared';
import { writable } from 'svelte/store';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The shares last heard of, or null if the server hasn't been reached yet. */
export const knownShares = writable<Share[] | null>(null);

/** How many haven't expired since. */
export function countActive(shares: readonly Share[] | null, now = Date.now()): number {
  return shares?.filter((share) => Date.parse(share.expiresAt) > now).length ?? 0;
}

/** How long a share can last, besides until a chosen date. */
export const DURATIONS = [
  { label: '1 day', days: 1 },
  { label: '1 week', days: 7 },
  { label: '30 days', days: 30 },
] as const;

export function expiryAfter(days: number, now = Date.now()): Date {
  return new Date(now + days * DAY_MS);
}

/** The end of a day from a date field (`YYYY-MM-DD`) in local time, or null if it is empty. */
export function endOfDay(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match && new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 23, 59, 59);
}

/** The first and last day to offer, as a date field wants them. */
export function dateRange(now = Date.now()): { min: string; max: string } {
  const format = (date: Date) =>
    [date.getFullYear(), date.getMonth() + 1, date.getDate()]
      .map((part) => String(part).padStart(2, '0'))
      .join('-');
  // A day less than the server allows, as the share lasts until the end of the day.
  return { min: format(new Date(now)), max: format(expiryAfter(MAX_SHARE_DAYS - 1, now)) };
}

/** Manages shares on the server. Unlike the list, this needs a connection. */
export class ShareApi {
  constructor(private readonly origin: string) {}

  /** What to send to guests. */
  url(share: Share): string {
    return `${this.origin}/share/${share.id}`;
  }

  /** Newest first. */
  async list(): Promise<Share[]> {
    return (await (await this.request('')).json()) as Share[];
  }

  async create(expiresAt: Date): Promise<Share> {
    const body: CreateShareBody = { expiresAt: expiresAt.toISOString() };
    const res = await this.request('', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return (await res.json()) as Share;
  }

  async delete(id: string): Promise<void> {
    await this.request(`/${id}`, { method: 'DELETE' });
  }

  private async request(path: string, init?: RequestInit): Promise<Response> {
    let res: Response;
    try {
      res = await fetch(`${this.origin}/api/shares${path}`, init);
    } catch {
      throw new Error("Can't reach the server. Shared lists need a connection.");
    }
    if (res.ok && !isPage(res)) return res;
    // The proxy answers with a page of its own, e.g. to log in again.
    const message = isPage(res)
      ? undefined
      : await res.json().then(
          (body: { error?: string }) => body.error,
          () => undefined,
        );
    throw new Error(message ?? 'The server refused. Reload the app to log in again.');
  }
}

const isPage = (res: Response) => res.headers.get('Content-Type')?.includes('text/html') ?? false;
