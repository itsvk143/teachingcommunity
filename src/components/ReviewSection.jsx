'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { Star, Users, Briefcase, Pencil, Trash2 } from 'lucide-react';

const MAX_REVIEW_LENGTH = 2000;
const MAX_REPLY_LENGTH = 2000;

export default function ReviewSection({ entityId, entityType = 'coaching', initialReviews = [], canReply = false }) {
  const { data: session } = useSession();
  const [reviews, setReviews] = useState(initialReviews || []);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [activeCategory, setActiveCategory] = useState('general'); // 'general' | 'staff'

  // Reply State
  const [replyText, setReplyText] = useState('');
  const [replyingTo, setReplyingTo] = useState(null);
  const [editingReplyFor, setEditingReplyFor] = useState(null);
  const [replying, setReplying] = useState(false);
  const [replyError, setReplyError] = useState('');

  // Edit & Delete State
  const [editingReviewId, setEditingReviewId] = useState(null);
  const [confirmDeleteReviewId, setConfirmDeleteReviewId] = useState(null);
  const [deletingReviewId, setDeletingReviewId] = useState(null);
  const [confirmDeleteReplyId, setConfirmDeleteReplyId] = useState(null);
  const [deletingReplyId, setDeletingReplyId] = useState(null);

  // Filter Reviews
  const filteredReviews = useMemo(() => {
    return reviews.filter((r) => (r.review_category || 'general') === activeCategory);
  }, [reviews, activeCategory]);

  const averageRating = filteredReviews.length
    ? (filteredReviews.reduce((acc, r) => acc + (Number(r.rating) || 0), 0) / filteredReviews.length).toFixed(1)
    : '0.0';

  const endpoint = entityType === 'school' ? `/api/schools/${entityId}/review` : `/api/coaching/${entityId}/review`;
  const reviewCommentId = `review-comment-${entityType}-${entityId}`;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!session || submitting) return;

    const trimmedComment = comment.trim();
    if (!trimmedComment) {
      setError('Please enter your review comment before submitting.');
      return;
    }
    if (trimmedComment.length > MAX_REVIEW_LENGTH) {
      setError(`Review comment must be ${MAX_REVIEW_LENGTH} characters or fewer.`);
      return;
    }

    setSubmitting(true);
    setError('');
    setStatusMessage('');
    setActionError('');

    try {
      const isEditing = Boolean(editingReviewId);
      const method = isEditing ? 'PATCH' : 'POST';
      const body = isEditing
        ? { reviewId: editingReviewId, rating, comment: trimmedComment }
        : { rating, comment: trimmedComment };

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to submit review');

      if (isEditing) {
        setReviews((prev) => prev.map((r) => (r._id === editingReviewId ? data.review : r)));
        setEditingReviewId(null);
        setStatusMessage('Review updated successfully.');
      } else {
        setReviews((prev) => [data.review, ...prev]);
        setStatusMessage('Review posted successfully.');
      }

      setComment('');
      setRating(5);
    } catch (err) {
      setError(err.message || 'Failed to submit review');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditClick = (review) => {
    setError('');
    setActionError('');
    setStatusMessage('');
    setEditingReviewId(review._id);
    setRating(review.rating);
    setComment(review.comment);
    document.getElementById('review-form')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleCancelEdit = () => {
    setEditingReviewId(null);
    setError('');
    setRating(5);
    setComment('');
  };

  const handleOpenReplyForm = (review, isEdit = false) => {
    setReplyError('');
    setActionError('');
    setStatusMessage('');
    setConfirmDeleteReplyId(null);
    setReplyingTo(review._id);
    setEditingReplyFor(isEdit ? review._id : null);
    setReplyText(isEdit ? review.reply?.text || '' : '');
  };

  const handleCancelReply = () => {
    setReplyingTo(null);
    setEditingReplyFor(null);
    setReplyText('');
    setReplyError('');
  };

  const handleReplySubmit = async (reviewId) => {
    const trimmedReply = replyText.trim();
    if (!trimmedReply) {
      setReplyError('Please enter a response before sending.');
      return;
    }
    if (trimmedReply.length > MAX_REPLY_LENGTH) {
      setReplyError(`Reply must be ${MAX_REPLY_LENGTH} characters or fewer.`);
      return;
    }

    setReplying(true);
    setReplyError('');
    setActionError('');
    setStatusMessage('');

    try {
      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewId, replyText: trimmedReply }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to submit reply');

      setReviews((prev) =>
        prev.map((r) => (r._id === reviewId ? { ...r, reply: data.review.reply } : r))
      );

      setStatusMessage(editingReplyFor ? 'Response updated successfully.' : 'Response posted successfully.');
      setReplyingTo(null);
      setEditingReplyFor(null);
      setReplyText('');
    } catch (err) {
      setReplyError(err.message || 'Failed to submit reply');
    } finally {
      setReplying(false);
    }
  };

  const handleDeleteReply = async (reviewId) => {
    setDeletingReplyId(reviewId);
    setActionError('');
    setStatusMessage('');

    try {
      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewId, deleteReply: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to delete response');

      setReviews((prev) =>
        prev.map((r) => (r._id === reviewId ? { ...r, reply: undefined } : r))
      );
      setConfirmDeleteReplyId(null);
      setStatusMessage('Response deleted successfully.');
    } catch (err) {
      setActionError(err.message || 'Failed to delete response');
    } finally {
      setDeletingReplyId(null);
    }
  };

  const handleDeleteReview = async (reviewId) => {
    setDeletingReviewId(reviewId);
    setActionError('');
    setStatusMessage('');

    try {
      const res = await fetch(endpoint, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewId }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to delete review');
      }

      setReviews((prev) => prev.filter((r) => r._id !== reviewId));
      setConfirmDeleteReviewId(null);
      if (editingReviewId === reviewId) {
        handleCancelEdit();
      }
      setStatusMessage('Review deleted successfully.');
    } catch (err) {
      setActionError(err.message || 'Failed to delete review');
    } finally {
      setDeletingReviewId(null);
    }
  };

  const hasReviewed = Boolean(session && reviews.some((r) => r.userId && r.userId === session.user?.id));
  const userRole = session?.user?.role || 'student';
  const myTargetCategory = ['teacher', 'non-teacher'].includes(userRole) ? 'staff' : 'general';

  return (
    <section aria-label="Reviews" className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 sm:mb-8">
        <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          Reviews
          <span className="text-sm font-medium text-gray-600 bg-gray-100 px-2.5 py-0.5 rounded-full">
            {reviews.length}
          </span>
        </h2>

        {/* Category Toggle */}
        <div role="tablist" aria-label="Review categories" className="bg-gray-100 p-1 rounded-lg inline-flex items-center self-start md:self-auto">
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === 'general'}
            onClick={() => setActiveCategory('general')}
            className={`flex items-center px-3.5 sm:px-4 py-2 rounded-md text-sm font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              activeCategory === 'general' ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Users className="w-4 h-4 mr-2" aria-hidden="true" /> General
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === 'staff'}
            onClick={() => setActiveCategory('staff')}
            className={`flex items-center px-3.5 sm:px-4 py-2 rounded-md text-sm font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              activeCategory === 'staff' ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Briefcase className="w-4 h-4 mr-2" aria-hidden="true" /> Staff
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
      {statusMessage && (
        <div role="status" className="mb-6 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-800">
          {statusMessage}
        </div>
      )}
      {actionError && (
        <div role="alert" className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {actionError}
        </div>
      )}

      {/* Summary for Active Category */}
      <div className="flex items-center gap-4 mb-8 p-4 rounded-lg bg-gray-50 border border-gray-200">
        <div className="text-3xl sm:text-4xl font-bold text-gray-900">{averageRating}</div>
        <div>
          <div className="flex text-yellow-400" aria-label={`Average rating ${averageRating} out of 5`}>
            {[1, 2, 3, 4, 5].map((s) => (
              <Star
                key={s}
                aria-hidden="true"
                className={`w-5 h-5 ${s <= Math.round(Number(averageRating)) ? 'fill-current text-yellow-400' : 'text-gray-300'}`}
              />
            ))}
          </div>
          <p className="text-xs text-gray-600 mt-1">
            {filteredReviews.length} {activeCategory === 'general' ? 'Student/Parent' : 'Staff'} {filteredReviews.length === 1 ? 'Review' : 'Reviews'}
          </p>
        </div>
      </div>

      {/* Review Form */}
      {session ? (
        hasReviewed && !editingReviewId ? (
          <div className="mb-10 text-center py-6 px-4 bg-blue-50/60 rounded-lg border border-blue-100">
            <p className="text-blue-900 font-medium">You have submitted your review.</p>
            <p className="text-xs text-blue-700 mt-1">
              It appears under the <strong>{myTargetCategory === 'staff' ? 'Staff' : 'General'}</strong> section.
            </p>
            <button
              type="button"
              onClick={() => {
                const myReview = reviews.find((r) => r.userId === session.user.id);
                if (myReview) {
                  setActiveCategory(myReview.review_category || 'general');
                  handleEditClick(myReview);
                }
              }}
              className="mt-2 text-sm text-blue-700 font-semibold underline hover:text-blue-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded px-1"
            >
              Edit your review
            </button>
          </div>
        ) : (
          <form id="review-form" onSubmit={handleSubmit} className="mb-10 bg-gray-50 p-4 sm:p-6 rounded-xl border border-gray-200" noValidate>
            <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
              <div>
                <h3 className="font-bold text-gray-900 text-lg">{editingReviewId ? 'Edit Review' : 'Write a Review'}</h3>
                <p className="text-xs text-gray-600 mt-1">
                  Posting publicly as <span className="font-semibold text-gray-800">{session.user.name}</span> ({userRole})
                </p>
              </div>
              {editingReviewId && (
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="text-sm font-medium text-gray-600 hover:text-gray-900 px-2 py-1 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  Cancel
                </button>
              )}
            </div>

            {error && (
              <p id={`${reviewCommentId}-error`} role="alert" className="text-red-700 text-sm font-medium mb-4 bg-red-50 border border-red-200 p-3 rounded-lg">
                {error}
              </p>
            )}

            <div className="mb-5">
              <span id={`${reviewCommentId}-rating-label`} className="block text-sm font-medium text-gray-700 mb-2">
                Rating
              </span>
              <div role="radiogroup" aria-labelledby={`${reviewCommentId}-rating-label`} className="flex gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    role="radio"
                    aria-checked={star === rating}
                    aria-label={`Rate ${star} out of 5 stars`}
                    onClick={() => setRating(star)}
                    className={`w-10 h-10 p-1 rounded-lg transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      star <= rating ? 'text-yellow-400' : 'text-gray-300 hover:text-yellow-300'
                    }`}
                  >
                    <Star className={`w-full h-full ${star <= rating ? 'fill-current' : ''}`} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-5">
              <div className="flex justify-between items-center mb-2">
                <label htmlFor={reviewCommentId} className="block text-sm font-medium text-gray-700">
                  Your Experience
                </label>
                <span className="text-xs text-gray-500">{comment.length}/{MAX_REVIEW_LENGTH}</span>
              </div>
              <textarea
                id={reviewCommentId}
                required
                rows={4}
                maxLength={MAX_REVIEW_LENGTH}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `${reviewCommentId}-error` : undefined}
                className="w-full p-3 rounded-lg border border-gray-300 bg-white text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-shadow"
                placeholder="Share your honest feedback..."
                value={comment}
                onChange={(e) => {
                  setComment(e.target.value);
                  if (error) setError('');
                }}
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="bg-blue-600 text-white px-6 sm:px-8 py-2.5 rounded-lg font-bold hover:bg-blue-700 transition disabled:opacity-50 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
            >
              {submitting ? (editingReviewId ? 'Updating...' : 'Posting...') : editingReviewId ? 'Update Review' : 'Post Review'}
            </button>
          </form>
        )
      ) : (
        <div className="mb-10 text-center py-8 px-4 bg-gray-50 rounded-xl border border-dashed border-gray-300">
          <p className="text-gray-700">
            Please <Link href="/login" className="text-blue-700 font-bold hover:underline">log in</Link> to write a review.
          </p>
        </div>
      )}

      {/* Reviews List */}
      <div className="space-y-6">
        {filteredReviews.length > 0 ? (
          filteredReviews.map((review, idx) => {
            const isAuthor = Boolean(session?.user?.id && review.userId && session.user.id === review.userId);
            const canDeleteThisReview = canReply || isAuthor;
            const reviewKey = review._id || `${review.userName || 'review'}-${idx}`;
            const formattedDate = review.createdAt
              ? new Date(review.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
              : '';

            return (
              <div key={reviewKey} className="border-b border-gray-100 pb-6 last:border-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      aria-hidden="true"
                      className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center font-bold text-sm ${
                        review.review_category === 'staff' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      {review.userName?.charAt(0)?.toUpperCase() || 'U'}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-gray-900 truncate">{review.userName || 'Community Member'}</p>
                      {formattedDate && <p className="text-xs text-gray-500">{formattedDate}</p>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {activeCategory === 'staff' && (
                      <span className="text-xs font-medium bg-purple-50 text-purple-700 px-2 py-0.5 rounded border border-purple-200">
                        Staff
                      </span>
                    )}

                    {isAuthor && !editingReviewId && (
                      <button
                        type="button"
                        onClick={() => handleEditClick(review)}
                        aria-label={`Edit review by ${review.userName || 'user'}`}
                        className="inline-flex items-center gap-1 text-xs text-blue-700 hover:text-blue-900 font-semibold px-2 py-1 rounded hover:bg-blue-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" /> Edit
                      </button>
                    )}

                    {canDeleteThisReview && (
                      confirmDeleteReviewId === review._id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={deletingReviewId === review._id}
                            onClick={() => handleDeleteReview(review._id)}
                            className="text-xs bg-red-600 text-white hover:bg-red-700 font-semibold px-2.5 py-1 rounded disabled:opacity-50"
                          >
                            {deletingReviewId === review._id ? 'Deleting...' : 'Confirm Delete'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteReviewId(null)}
                            className="text-xs text-gray-600 hover:text-gray-900 px-2 py-1 rounded"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteReviewId(review._id)}
                          aria-label={`Delete review by ${review.userName || 'user'}`}
                          className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-800 font-semibold px-2 py-1 rounded hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Delete
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="flex text-yellow-400 mb-2" aria-label={`Rated ${review.rating} out of 5`}>
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      aria-hidden="true"
                      className={`w-4 h-4 ${s <= review.rating ? 'fill-current text-yellow-400' : 'text-gray-300'}`}
                    />
                  ))}
                </div>

                <p className="text-gray-700 text-sm leading-relaxed break-words">{review.comment}</p>

                {/* Reply Display / Editor Section */}
                {review.reply?.text && replyingTo !== review._id ? (
                  <div className="mt-4 ml-2 sm:ml-4 p-4 bg-gray-50 rounded-lg border-l-4 border-blue-500">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <p className="text-xs font-bold text-gray-900 flex items-center gap-2">
                        <Briefcase className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" /> Institute Response
                      </p>
                      {canReply && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenReplyForm(review, true)}
                            aria-label="Edit institute response"
                            className="text-xs font-medium text-blue-700 hover:text-blue-900 hover:underline"
                          >
                            Edit Reply
                          </button>
                          {confirmDeleteReplyId === review._id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingReplyId === review._id}
                                onClick={() => handleDeleteReply(review._id)}
                                className="text-xs bg-red-600 text-white hover:bg-red-700 font-semibold px-2 py-0.5 rounded disabled:opacity-50"
                              >
                                {deletingReplyId === review._id ? 'Deleting...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteReplyId(null)}
                                className="text-xs text-gray-600 hover:text-gray-900 px-1.5 py-0.5"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteReplyId(review._id)}
                              aria-label="Delete institute response"
                              className="text-xs font-medium text-red-600 hover:text-red-800 hover:underline"
                            >
                              Delete Reply
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    <p className="text-sm text-gray-700 break-words">{review.reply.text}</p>
                  </div>
                ) : (
                  canReply && (
                    <div className="mt-3">
                      {replyingTo === review._id ? (
                        <div className="mt-2 ml-0 sm:ml-4 p-3 bg-gray-50 rounded-lg border border-gray-200">
                          <label htmlFor={`reply-input-${review._id}`} className="block text-xs font-semibold text-gray-700 mb-1.5">
                            {editingReplyFor === review._id ? 'Edit Institute Response' : 'Write an Institute Response'}
                          </label>
                          {replyError && (
                            <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded p-2 mb-2">
                              {replyError}
                            </p>
                          )}
                          <textarea
                            id={`reply-input-${review._id}`}
                            className="w-full text-sm p-3 border border-gray-300 bg-white text-gray-900 rounded-lg mb-2 focus:ring-2 focus:ring-blue-500 outline-none"
                            rows={2}
                            maxLength={MAX_REPLY_LENGTH}
                            placeholder="Write a reply..."
                            value={replyText}
                            onChange={(e) => {
                              setReplyText(e.target.value);
                              if (replyError) setReplyError('');
                            }}
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => handleReplySubmit(review._id)}
                                disabled={replying}
                                className="text-xs bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 rounded-md font-semibold disabled:opacity-50"
                              >
                                {replying ? 'Sending...' : editingReplyFor === review._id ? 'Update Reply' : 'Send Reply'}
                              </button>
                              <button
                                type="button"
                                onClick={handleCancelReply}
                                className="text-xs text-gray-600 hover:text-gray-900 px-2 py-1"
                              >
                                Cancel
                              </button>
                            </div>
                            <span className="text-[11px] text-gray-500">{replyText.length}/{MAX_REPLY_LENGTH}</span>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleOpenReplyForm(review, false)}
                          className="text-xs text-blue-700 font-semibold hover:underline flex items-center mt-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded px-1"
                        >
                          Reply to this review
                        </button>
                      )}
                    </div>
                  )
                )}
              </div>
            );
          })
        ) : (
          <div className="text-center py-12">
            <p className="text-gray-600 font-medium mb-1">No {activeCategory} reviews yet.</p>
            <p className="text-sm text-gray-500">
              Be the first {activeCategory === 'staff' ? 'staff member' : 'student/parent'} to share your experience!
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
