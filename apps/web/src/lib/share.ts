import { resolve } from '$app/paths';

/**
 * Id of the temporary share this page shows, or null in the main app. The server runs the
 * same build below `/share/<id>` for guests, so the base path tells them apart.
 */
export const shareId = /^\/share\/([^/]+)\/$/.exec(resolve('/'))?.[1] ?? null;
