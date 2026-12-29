'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import {
  BookOpen,
  Search,
  ThumbsUp,
  Bookmark,
  ExternalLink,
  Plus,
  X,
  GraduationCap,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useServerDirectory } from '@/hooks/useServerDirectory';
import PaginationBar from '@/components/ui/PaginationBar';

const RESOURCE_TYPES = [
  'PDF Notes',
  'Video Lecture',
  'Previous Papers',
  'Syllabus',
  'Question Bank',
  'Study Guide',
  'Other',
];

const DEFAULT_FILTERS = {
  search: '',
  subject: '',
  exam: '',
  classLevel: '',
  resourceType: '',
};

const ITEMS_PER_PAGE = 12;

export default function LibraryClient({
  initialResources = [],
  initialPagination = null,
  initialFilters = null,
}) {
  const { data: session } = useSession();
  const [savedResourceIds, setSavedResourceIds] = useState(() => new Set());
  const [localUpvotes, setLocalUpvotes] = useState({});
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    title: '',
    url: '',
    resourceType: 'PDF Notes',
    subject: '',
    exam: '',
    classLevel: '',
    description: '',
  });

  const {
    items: resources,
    total: totalResults,
    totalPages,
    currentPage,
    pageInput,
    setPageInput,
    pageError,
    setPageError,
    filters,
    isLoading,
    applyFilters,
    clearFilters,
    navigateToPage,
    handleGoToPageSubmit,
    refresh,
  } = useServerDirectory({
    endpoint: '/api/library',
    responseKey: 'resources',
    itemsPerPage: ITEMS_PER_PAGE,
    initialItems: initialResources,
    initialPagination,
    initialFilters: initialFilters || DEFAULT_FILTERS,
    defaultFilters: DEFAULT_FILTERS,
  });

  useEffect(() => {
    if (!session?.user) return;
    let cancelled = false;
    fetch('/api/saved?itemType=resource&idsOnly=1')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.ids)) {
          setSavedResourceIds(new Set(data.ids));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [session?.user]);

  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    const isText = name === 'search' || name === 'subject' || name === 'exam' || name === 'classLevel';
    applyFilters((prev) => ({ ...prev, [name]: value }), { debounce: isText });
  };

  const handleToggleUpvote = async (resource) => {
    if (!session?.user) {
      toast.error('Please sign in to upvote study resources');
      return;
    }
    try {
      const res = await fetch(`/api/library/${resource._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'upvote' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update upvote');
      if (data?.resource) {
        setLocalUpvotes((prev) => ({
          ...prev,
          [resource._id]: {
            upvoteCount: data.resource.upvoteCount,
            hasUpvoted: data.resource.hasUpvoted,
          },
        }));
      }
    } catch (err) {
      toast.error(err.message || 'Could not update upvote');
    }
  };

  const handleToggleBookmark = async (resourceId) => {
    if (!session?.user) {
      toast.error('Please sign in to bookmark library resources');
      return;
    }
    const alreadySaved = savedResourceIds.has(resourceId);
    try {
      if (alreadySaved) {
        const res = await fetch(
          `/api/saved?itemType=resource&itemId=${encodeURIComponent(resourceId)}`,
          { method: 'DELETE' }
        );
        if (!res.ok) throw new Error('Failed to remove bookmark');
        setSavedResourceIds((prev) => {
          const next = new Set(prev);
          next.delete(resourceId);
          return next;
        });
        toast.success('Removed from Saved Resources');
      } else {
        const res = await fetch('/api/saved', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ itemType: 'resource', itemId: resourceId }),
        });
        if (!res.ok) throw new Error('Failed to save resource');
        setSavedResourceIds((prev) => new Set([...prev, resourceId]));
        toast.success('Resource bookmarked to your dashboard');
      }
    } catch (err) {
      toast.error(err.message || 'Bookmark action failed');
    }
  };

  const handleSubmitResource = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Submission failed');
      }
      toast.success('Study resource added to the Digital Library!');
      setShowSubmitModal(false);
      setForm({
        title: '',
        url: '',
        resourceType: 'PDF Notes',
        subject: '',
        exam: '',
        classLevel: '',
        description: '',
      });
      refresh();
    } catch (err) {
      toast.error(err.message || 'Failed to add resource');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50/70 py-10 px-4 sm:px-6">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-700 to-indigo-800 rounded-3xl p-8 text-white shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 bg-white/15 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider mb-3">
              <BookOpen className="w-3.5 h-3.5" /> Digital Library Hub
            </div>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">
              Academic Study Materials &amp; Resources
            </h1>
            <p className="text-blue-100 mt-2 max-w-2xl text-sm md:text-base">
              Discover educator-curated notes, previous year papers, syllabi, and video lectures across JEE, NEET, and Board curricula.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            {session?.user ? (
              <button
                type="button"
                onClick={() => setShowSubmitModal(true)}
                className="inline-flex items-center gap-2 bg-white text-blue-700 font-bold px-5 py-3 rounded-xl shadow hover:bg-blue-50 transition text-sm"
              >
                <Plus className="w-4 h-4" /> Contribute Resource
              </button>
            ) : (
              <Link
                href="/login?callbackUrl=/library"
                className="inline-flex items-center gap-2 bg-white text-blue-700 font-bold px-5 py-3 rounded-xl shadow hover:bg-blue-50 transition text-sm"
              >
                Sign in to Contribute
              </Link>
            )}
          </div>
        </div>

        {/* Curated Featured Links */}
        <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-wrap items-center justify-between gap-4 shadow-sm">
          <span className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
            <GraduationCap className="w-4 h-4 text-blue-600" /> Featured Exam Guides:
          </span>
          <div className="flex flex-wrap gap-2">
            {[
              { label: 'NEET Chemistry', href: 'https://cvksir.in/neetchemistry' },
              { label: 'JEE Mains Chemistry', href: 'https://cvksir.in/jeemainschemistry' },
              { label: 'JEE Advanced Chemistry', href: 'https://cvksir.in/jeeadvancechemistry' },
            ].map((item) => (
              <a
                key={item.label}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition"
              >
                {item.label} <ExternalLink className="w-3 h-3" />
              </a>
            ))}
          </div>
        </div>

        {/* Search & Filters */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="relative lg:col-span-2">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                name="search"
                value={filters.search}
                onChange={handleFilterChange}
                placeholder="Search title, topic, or exam..."
                className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>

            <select
              name="resourceType"
              aria-label="Filter by resource type"
              value={filters.resourceType}
              onChange={handleFilterChange}
              className="px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-700 outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="">All Resource Types</option>
              {RESOURCE_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>

            <input
              name="subject"
              value={filters.subject}
              onChange={handleFilterChange}
              placeholder="Subject (e.g. Physics)"
              className="px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500/20"
            />

            <input
              name="classLevel"
              value={filters.classLevel}
              onChange={handleFilterChange}
              placeholder="Class / Level (e.g. 12th)"
              className="px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          {(filters.search || filters.subject || filters.exam || filters.classLevel || filters.resourceType) && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => clearFilters()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline"
              >
                <X className="w-3.5 h-3.5" /> Clear Filters
              </button>
            </div>
          )}
        </div>

        {/* Resource Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-52 bg-white rounded-2xl border border-gray-100 animate-pulse" />
            ))}
          </div>
        ) : resources.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-gray-200 py-16 px-6 text-center">
            <BookOpen className="w-12 h-12 text-blue-300 mx-auto mb-3" />
            <h2 className="text-lg font-bold text-gray-900">No resources match your filters</h2>
            <p className="text-sm text-gray-500 mt-1">
              Try clearing your filters or contribute a verified HTTPS study link for the community.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {resources.map((res) => {
                const voteState = localUpvotes[res._id] || {
                  upvoteCount: res.upvoteCount || 0,
                  hasUpvoted: Boolean(res.hasUpvoted),
                };
                const isSaved = savedResourceIds.has(res._id);

                return (
                  <article
                    key={res._id}
                    className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 flex flex-col justify-between gap-4 hover:shadow-md transition"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-100">
                          {res.resourceType || 'PDF Notes'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleBookmark(res._id)}
                          aria-label={isSaved ? 'Remove bookmarked resource' : 'Bookmark resource'}
                          className={`p-1.5 rounded-lg border transition ${
                            isSaved
                              ? 'bg-amber-50 border-amber-200 text-amber-600'
                              : 'bg-white border-gray-200 text-gray-400 hover:text-amber-600'
                          }`}
                        >
                          <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-amber-500 text-amber-500' : ''}`} />
                        </button>
                      </div>

                      <h2 className="text-lg font-bold text-gray-900 line-clamp-2">{res.title}</h2>

                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {res.subject && (
                          <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 text-xs font-medium">
                            {res.subject}
                          </span>
                        )}
                        {res.exam && (
                          <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-700 text-xs font-medium">
                            {res.exam}
                          </span>
                        )}
                        {res.classLevel && (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-xs font-medium">
                            {res.classLevel}
                          </span>
                        )}
                      </div>

                      {res.description && (
                        <p className="text-sm text-gray-600 mt-3 line-clamp-3">{res.description}</p>
                      )}
                    </div>

                    <div className="pt-4 border-t border-gray-100 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => handleToggleUpvote(res)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                          voteState.hasUpvoted
                            ? 'bg-blue-50 border-blue-200 text-blue-700'
                            : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        <span>{voteState.upvoteCount}</span>
                      </button>

                      <a
                        href={res.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gray-900 text-white text-xs font-semibold hover:bg-gray-800 transition"
                      >
                        Open Resource <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>

            <PaginationBar
              currentPage={currentPage}
              totalPages={totalPages}
              totalResults={totalResults}
              itemsPerPage={ITEMS_PER_PAGE}
              onNavigate={navigateToPage}
              pageInput={pageInput}
              onPageInputChange={(val) => {
                setPageInput(val);
                if (pageError) setPageError('');
              }}
              onGoToPageSubmit={handleGoToPageSubmit}
              pageError={pageError}
              inputId="library-directory-page-input"
              ariaLabel="Digital Library Pagination"
            />
          </div>
        )}
      </div>

      {/* Contribute Modal */}
      {showSubmitModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-library-resource-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="submit-library-resource-title" className="text-lg font-bold text-gray-900">
                Contribute Study Material
              </h2>
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                aria-label="Close modal"
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitResource} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Title *</label>
                <input
                  required
                  minLength={3}
                  maxLength={180}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Organic Chemistry Reaction Mechanisms PDF"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">HTTPS Resource URL *</label>
                <input
                  required
                  type="url"
                  value={form.url}
                  onChange={(e) => setForm({ ...form, url: e.target.value })}
                  placeholder="https://..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Type</label>
                  <select
                    value={form.resourceType}
                    onChange={(e) => setForm({ ...form, resourceType: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                  >
                    {RESOURCE_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Subject</label>
                  <input
                    value={form.subject}
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                    placeholder="e.g. Chemistry"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Exam</label>
                  <input
                    value={form.exam}
                    onChange={(e) => setForm({ ...form, exam: e.target.value })}
                    placeholder="e.g. JEE Mains / NEET"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Class / Level</label>
                  <input
                    value={form.classLevel}
                    onChange={(e) => setForm({ ...form, classLevel: e.target.value })}
                    placeholder="e.g. Class 12"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  maxLength={1500}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Brief overview of topics covered..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm resize-none"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  className="px-4 py-2 rounded-xl border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-60"
                >
                  {submitting ? 'Submitting...' : 'Publish Resource'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
