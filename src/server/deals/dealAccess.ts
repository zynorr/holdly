import type { Request } from 'express';
import { authenticateCreator } from '../auth/creatorAuth';
import { AppError } from '../errors';
import { BUYER_TOKEN_HEADER, buyerTokenIsExpired, buyerTokenMatches } from './buyerToken';

export interface DealAccessRecord {
  creatorId: string;
  buyerTokenHash: string | null;
  buyerTokenExpiresAt: Date | null;
}

export type DealAccessRole = 'creator' | 'buyer';

/**
 * Buyer-only actions (approve, dispute) require the capability from the link.
 * Creator sessions are deliberately not accepted for these mutations.
 */
export function assertBuyerCapability(
  req: Request,
  deal: Pick<DealAccessRecord, 'buyerTokenHash' | 'buyerTokenExpiresAt'>,
  now: Date = new Date(),
): void {
  const presented = req.header(BUYER_TOKEN_HEADER) ?? null;
  if (!buyerTokenMatches(presented, deal.buyerTokenHash)) {
    throw new AppError('UNAUTHORIZED', 'buyer link token is invalid', 401);
  }
  if (buyerTokenIsExpired(deal.buyerTokenExpiresAt, now)) {
    throw new AppError('UNAUTHORIZED', 'buyer link token has expired', 401);
  }
}

export interface DealAccessOptions {
  now?: Date;
  /** Injectable for tests; defaults to the real session/bearer authenticator. */
  authenticate?: (req: Request) => Promise<string>;
}

/**
 * Deal reads accept either the buyer capability from the link fragment or a
 * creator session/bearer that owns the deal. A public ID alone is never enough.
 */
export async function authorizeDealAccess(
  req: Request,
  deal: DealAccessRecord,
  options: DealAccessOptions = {},
): Promise<DealAccessRole> {
  const now = options.now ?? new Date();
  const authenticate = options.authenticate ?? authenticateCreator;
  const presented = req.header(BUYER_TOKEN_HEADER) ?? null;

  if (presented) {
    if (!buyerTokenMatches(presented, deal.buyerTokenHash)) {
      throw new AppError('UNAUTHORIZED', 'buyer link token is invalid', 401);
    }
    if (buyerTokenIsExpired(deal.buyerTokenExpiresAt, now)) {
      throw new AppError('UNAUTHORIZED', 'buyer link token has expired', 401);
    }
    return 'buyer';
  }

  const hasCreatorCredential =
    Boolean(req.header('authorization')) || Boolean(req.header('cookie')?.includes('holdly_session='));

  if (!hasCreatorCredential) {
    throw new AppError('UNAUTHORIZED', 'a buyer link token or creator session is required', 401);
  }

  const creatorId = await authenticate(req);
  if (creatorId !== deal.creatorId) {
    throw new AppError('FORBIDDEN', 'this deal belongs to a different creator', 403);
  }
  return 'creator';
}
