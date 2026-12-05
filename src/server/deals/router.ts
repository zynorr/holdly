import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { AppError } from '../errors';
import { getDealByPublicId } from './dealsService';

const publicDealIdSchema = z.object({
  publicId: z.string().min(1).max(64),
});

export function createDealsRouter() {
  const router = Router();

  router.get('/public/deals/:publicId', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = publicDealIdSchema.safeParse({ publicId: req.params.publicId });
      if (!parsed.success) {
        throw new AppError('VALIDATION_ERROR', 'Invalid public deal id', 400);
      }

      const deal = await getDealByPublicId(parsed.data.publicId);
      if (!deal) {
        throw new AppError('NOT_FOUND', `No deal found for public id ${parsed.data.publicId}`, 404);
      }

      res.json({ deal });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
