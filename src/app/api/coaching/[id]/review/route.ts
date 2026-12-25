import Coaching from '@/model/Coaching';
import {
  handleCreateReview,
  handleDeleteReview,
  handlePatchReview,
  type ReviewEntityConfig,
} from '@/lib/reviewService';

// Updates canonical platform_rating and platform_reviews_count on Coaching documents.
const COACHING_REVIEW_CONFIG: ReviewEntityConfig = {
  model: Coaching,
  entityType: 'coaching',
  entityLabel: 'institute',
  notFoundLabel: 'Coaching not found',
};

// POST: Add a new review
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handleCreateReview(req, id, COACHING_REVIEW_CONFIG);
}

// PATCH: Reply to a review (Owner/Admin) OR Edit a review (Author)
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handlePatchReview(req, id, COACHING_REVIEW_CONFIG);
}

// DELETE: Remove a review (Author, Owner, or Admin)
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handleDeleteReview(req, id, COACHING_REVIEW_CONFIG);
}
