import { publicRead } from './publicRead';
import { publicReviewSchema, type PublicReview } from '@anm/types';
import { z } from 'zod';

export async function loadReviews(): Promise<PublicReview[] | null> {
  try {
    const response = await publicRead('/api/public/reviews');
    if (!response.ok) return null;
    return z.object({ items: z.array(publicReviewSchema) }).parse(await response.json()).items;
  } catch {
    return null;
  }
}
