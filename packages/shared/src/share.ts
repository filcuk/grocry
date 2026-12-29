import { z } from 'zod';

/** The longest a temporary share can last. */
export const MAX_SHARE_DAYS = 366;

/** WebSocket close code when a share has expired or was deleted. */
export const SHARE_GONE_CODE = 4404;

/** Body of `POST /api/shares`. */
export const createShareBody = z.object({ expiresAt: z.iso.datetime() }).strict();
export type CreateShareBody = z.infer<typeof createShareBody>;

/** A temporary list that anyone with its link (`/share/<id>`) can use. Dates are ISO strings. */
export interface Share {
  id: string;
  createdAt: string;
  expiresAt: string;
}

/** Response of `GET /share/<id>/api/info`. */
export type ShareInfo = Pick<Share, 'expiresAt'>;
