import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { shareId } from '#lib/share.ts';

/** Guests can't manage shares. */
export function load() {
  if (shareId) redirect(307, resolve('/'));
}
