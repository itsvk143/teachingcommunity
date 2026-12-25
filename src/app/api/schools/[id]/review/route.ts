import School from '@/model/School';
import {
  handleCreateReview,
  handleDeleteReview,
  handlePatchReview,
  type ReviewEntityConfig,
} from '@/lib/reviewService';

// Updates canonical platform_rating and platform_reviews_count on School documents.
const SCHOOL_REVIEW_CONFIG: ReviewEntityConfig = {
  model: School,
  entityType: 'school',
  entityLabel: 'school',
  notFoundLabel: 'School not found',
};

// POST: Add a new review
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handleCreateReview(req, id, SCHOOL_REVIEW_CONFIG);
}

// PATCH: Reply to a review (Owner/Admin) OR Edit a review (Author)
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handlePatchReview(req, id, SCHOOL_REVIEW_CONFIG);
}

// DELETE: Remove a review (Author, Owner, or Admin)
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handleDeleteReview(req, id, SCHOOL_REVIEW_CONFIG);
}
