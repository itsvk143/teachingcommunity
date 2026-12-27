'use client';

import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  ShieldAlert,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Eye,
  Trash2,
  ExternalLink,
  AlertCircle,
  RefreshCw,
  MessageSquare,
  Flag,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { getCategoryDisplayLabel } from '@/lib/discussionCategories';

const STATUS_TABS = [
  { value: 'all', label: 'All Reports' },
  { value: 'pending', label: 'Pending' },
  { value: 'reviewed', label: 'Reviewed' },
  { value: 'dismissed', label: 'Dismissed' },
];

const TARGET_TABS = [
  { value: 'all', label: 'All Types' },
  { value: 'discussion', label: 'Discussion Reports' },
  { value: 'reply', label: 'Reply Reports' },
];

const STATUS_BADGE = {
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  reviewed: 'bg-blue-50 text-blue-800 border-blue-200',
  dismissed: 'bg-gray-100 text-gray-700 border-gray-200',
};

const REASON_LABELS = {
  spam: 'Spam',
  harassment: 'Harassment',
  misinformation: 'Misinformation',
  off_topic: 'Off Topic',
  pii_exposure: 'PII Exposure',
  other: 'Other',
};

export default function AdminDiscussionModerationPage() {
  const { data: session, status: sessionStatus } = useSession();
  const router = useRouter();

  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({
    totalPending: 0,
    reportedDiscussions: 0,
    reportedReplies: 0,
    reviewedReports: 0,
    dismissedReports: 0,
    totalReports: 0,
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });

  const [statusFilter, setStatusFilter] = useState('all');
  const [targetTypeFilter, setTargetTypeFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [bannerNotice, setBannerNotice] = useState({ type: '', text: '' });

  // Accessible modals
  const [previewItem, setPreviewItem] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null); // { mode: 'dismiss' | 'delete', item }
  const [actionBusy, setActionBusy] = useState(false);

  const lastTriggerRef = useRef(null);
  const modalPrimaryRef = useRef(null);

  useEffect(() => {
    if (sessionStatus === 'unauthenticated') {
      router.push('/admin/login');
    }
  }, [sessionStatus, router]);

  const fetchReports = useCallback(async () => {
    if (sessionStatus !== 'authenticated' || session?.user?.role !== 'admin') return;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
        status: statusFilter,
        targetType: targetTypeFilter,
      });
      const res = await fetch(`/api/admin/discussions/reports?${params.toString()}`);
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to load moderation queue.');
      }
      setItems(Array.isArray(data?.data) ? data.data : []);
      if (data?.summary) setSummary(data.summary);
      if (data?.pagination) setPagination(data.pagination);
    } catch (err) {
      setError(err?.message || 'Failed to load moderation queue.');
    } finally {
      setLoading(false);
    }
  }, [sessionStatus, session?.user?.role, page, statusFilter, targetTypeFilter]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  useEffect(() => {
    if (!previewItem && !confirmDialog) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setPreviewItem(null);
        setConfirmDialog(null);
        lastTriggerRef.current?.focus?.();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    setTimeout(() => modalPrimaryRef.current?.focus?.(), 0);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [previewItem, confirmDialog]);

  const closeModal = () => {
    setPreviewItem(null);
    setConfirmDialog(null);
    setTimeout(() => lastTriggerRef.current?.focus?.(), 0);
  };

  const handleModerateStatus = async (item, action) => {
    setActionBusy(true);
    setBannerNotice({ type: '', text: '' });
    try {
      const res = await fetch('/api/admin/discussions/reports', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          discussionId: item.discussionId,
          replyId: item.replyId || undefined,
          action,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || 'Moderation update failed.');
      }
      setBannerNotice({ type: 'success', text: data?.message || 'Report updated.' });
      setConfirmDialog(null);
      await fetchReports();
    } catch (err) {
      setBannerNotice({ type: 'error', text: err?.message || 'Moderation update failed.' });
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteTarget = async (item) => {
    setActionBusy(true);
    setBannerNotice({ type: '', text: '' });
    try {
      const url = item.replyId
        ? `/api/discussions/${item.discussionId}/reply/${item.replyId}`
        : `/api/discussions/${item.discussionId}`;
      const res = await fetch(url, { method: 'DELETE' });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to delete reported content.');
      }
      setBannerNotice({
        type: 'success',
        text: item.replyId ? 'Reported reply deleted.' : 'Reported discussion thread deleted.',
      });
      setConfirmDialog(null);
      await fetchReports();
    } catch (err) {
      setBannerNotice({ type: 'error', text: err?.message || 'Delete failed.' });
    } finally {
      setActionBusy(false);
    }
  };

  if (sessionStatus === 'loading') {
    return <div className="min-h-screen flex items-center justify-center bg-gray-50">Loading...</div>;
  }

  if (session?.user?.role !== 'admin') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-gray-50 px-4">
        <h1 className="text-2xl font-bold text-red-600">Access Denied</h1>
        <p className="text-gray-600">Administrator authorization is required to view discussion reports.</p>
        <Link href="/unauthorized" className="text-blue-600 hover:underline font-medium">
          Return
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pt-24 pb-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-800 mb-2"
            >
              <ArrowLeft className="w-4 h-4" /> Back to Admin Dashboard
            </Link>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 flex items-center gap-2.5">
              <ShieldAlert className="w-7 h-7 text-amber-600" />
              Discussion Moderation
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Review, dismiss, or remove reported discussions and replies. Reporter identities are never exposed.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchReports}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 shadow-xs self-start sm:self-center disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          <SummaryCard label="Pending Reports" value={summary.totalPending} tone="amber" />
          <SummaryCard label="Reported Discussions" value={summary.reportedDiscussions} tone="indigo" />
          <SummaryCard label="Reported Replies" value={summary.reportedReplies} tone="purple" />
          <SummaryCard label="Reviewed Reports" value={summary.reviewedReports} tone="blue" />
          <SummaryCard label="Dismissed Reports" value={summary.dismissedReports} tone="gray" />
        </div>

        {bannerNotice.text && (
          <div
            role={bannerNotice.type === 'error' ? 'alert' : 'status'}
            className={`px-4 py-3 rounded-xl border text-sm font-medium flex items-center justify-between gap-3 ${
              bannerNotice.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-green-50 border-green-200 text-green-700'
            }`}
          >
            <span>{bannerNotice.text}</span>
            <button
              type="button"
              onClick={() => setBannerNotice({ type: '', text: '' })}
              aria-label="Dismiss notification"
              className="p-1 rounded hover:bg-black/5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Filters */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by report status">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.value);
                  setPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                  statusFilter === tab.value
                    ? 'bg-slate-900 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by reported content type">
            {TARGET_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => {
                  setTargetTypeFilter(tab.value);
                  setPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                  targetTypeFilter === tab.value
                    ? 'bg-blue-600 text-white'
                    : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Listing */}
        {error ? (
          <div role="alert" className="bg-red-50 border border-red-200 rounded-2xl p-6 flex items-center justify-between gap-4 text-red-800">
            <div className="flex items-center gap-2.5 text-sm font-medium">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={fetchReports}
              className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 shrink-0"
            >
              Retry
            </button>
          </div>
        ) : loading ? (
          <div data-testid="moderation-loading" className="space-y-3 animate-pulse">
            <div className="h-28 bg-white rounded-2xl border border-gray-200" />
            <div className="h-28 bg-white rounded-2xl border border-gray-200" />
          </div>
        ) : items.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
            <MessageSquare className="w-10 h-10 text-gray-300 mx-auto mb-3" />
            <h2 className="text-lg font-bold text-gray-800">No Reported Items Found</h2>
            <p className="text-sm text-gray-500 mt-1">
              There are no discussion or reply reports matching the active filter.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border ${STATUS_BADGE[item.status] || STATUS_BADGE.pending}`}>
                      {item.status}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                      item.targetType === 'reply' ? 'bg-purple-50 text-purple-700' : 'bg-indigo-50 text-indigo-700'
                    }`}>
                      {item.targetType === 'reply' ? 'Reply Report' : 'Discussion Report'}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-700">
                      {getCategoryDisplayLabel(item.category)}
                    </span>
                    <span className="text-xs font-bold text-red-600 inline-flex items-center gap-1">
                      <Flag className="w-3.5 h-3.5" /> {item.reportCount} {item.reportCount === 1 ? 'report' : 'reports'}
                    </span>
                    {item.latestReportAt && (
                      <span className="text-xs text-gray-400">
                        Submitted {new Date(item.latestReportAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>

                  <h3 className="font-bold text-gray-900 text-base">{item.title}</h3>
                  <p className="text-sm text-gray-600 line-clamp-2">{item.contentPreview}</p>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {item.reports.slice(0, 4).map((r, idx) => (
                      <span key={idx} className="text-xs bg-amber-50/80 text-amber-900 border border-amber-200/80 px-2.5 py-1 rounded-lg">
                        <strong>{REASON_LABELS[r.reason] || r.reason}:</strong> {r.details || 'No details'}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap lg:flex-col items-stretch sm:items-center lg:items-end gap-2 shrink-0">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        lastTriggerRef.current = e.currentTarget;
                        setPreviewItem(item);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-semibold"
                    >
                      <Eye className="w-3.5 h-3.5" /> View Context
                    </button>
                    <Link
                      href={`/discussion/${item.discussionId}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-semibold"
                    >
                      Open Thread <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {item.status !== 'reviewed' && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleModerateStatus(item, 'review')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Mark Reviewed
                      </button>
                    )}
                    {item.status !== 'dismissed' && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={(e) => {
                          lastTriggerRef.current = e.currentTarget;
                          setConfirmDialog({ mode: 'dismiss', item });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-semibold disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Dismiss
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={(e) => {
                        lastTriggerRef.current = e.currentTarget;
                        setConfirmDialog({ mode: 'delete', item });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete Content
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between bg-white px-4 py-3 rounded-xl border border-gray-200">
            <button
              type="button"
              disabled={!pagination.hasPreviousPage || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-gray-100 hover:bg-gray-200 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" /> Previous
            </button>
            <span className="text-xs font-semibold text-gray-600">
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} items)
            </span>
            <button
              type="button"
              disabled={!pagination.hasNextPage || loading}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-gray-100 hover:bg-gray-200 disabled:opacity-40"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Preview Context Modal */}
      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mod-preview-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
        >
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 border-b flex items-center justify-between">
              <h2 id="mod-preview-title" className="text-base font-bold text-gray-900">
                Reported {previewItem.targetType === 'reply' ? 'Reply' : 'Discussion'} Context
              </h2>
              <button
                type="button"
                ref={modalPrimaryRef}
                onClick={closeModal}
                aria-label="Close context dialog"
                className="p-1 rounded-full hover:bg-gray-100 text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto text-sm">
              <div>
                <p className="text-xs font-bold uppercase text-gray-400">Discussion Title</p>
                <p className="font-bold text-gray-900 mt-0.5">{previewItem.title}</p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase text-gray-400">Author</p>
                <p className="text-gray-700 mt-0.5">
                  {previewItem.authorName} ({previewItem.authorRole})
                </p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase text-gray-400">Reported Content</p>
                <div className="mt-1 p-3 rounded-xl bg-gray-50 border border-gray-200 whitespace-pre-wrap text-gray-800">
                  {previewItem.fullContent}
                </div>
              </div>
              <div>
                <p className="text-xs font-bold uppercase text-gray-400 mb-1.5">Submitted Reports ({previewItem.reportCount})</p>
                <div className="space-y-2">
                  {previewItem.reports.map((rep, idx) => (
                    <div key={idx} className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs">
                      <span className="font-bold">{REASON_LABELS[rep.reason] || rep.reason}</span>
                      <span className="mx-1.5 text-gray-400">•</span>
                      <span className="uppercase font-semibold">{rep.status}</span>
                      {rep.details && <p className="mt-1 text-gray-700">{rep.details}</p>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="px-5 py-3 bg-gray-50 border-t flex justify-end gap-2">
              <button
                type="button"
                onClick={closeModal}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-gray-700 bg-white border border-gray-300 hover:bg-gray-100"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmDialog && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mod-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
        >
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
            <h2 id="mod-confirm-title" className="text-lg font-bold text-gray-900">
              {confirmDialog.mode === 'delete'
                ? `Delete Reported ${confirmDialog.item.targetType === 'reply' ? 'Reply' : 'Discussion'}?`
                : 'Dismiss Reports?'}
            </h2>
            <p className="text-sm text-gray-600">
              {confirmDialog.mode === 'delete'
                ? 'This will permanently remove the reported content from the forum. Please confirm before proceeding.'
                : 'This will mark all current reports on this item as dismissed.'}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                ref={modalPrimaryRef}
                onClick={closeModal}
                disabled={actionBusy}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() =>
                  confirmDialog.mode === 'delete'
                    ? handleDeleteTarget(confirmDialog.item)
                    : handleModerateStatus(confirmDialog.item, 'dismiss')
                }
                className={`px-4 py-2 rounded-lg text-xs font-bold text-white disabled:opacity-50 ${
                  confirmDialog.mode === 'delete' ? 'bg-red-600 hover:bg-red-700' : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {actionBusy ? 'Processing...' : confirmDialog.mode === 'delete' ? 'Confirm Delete' : 'Confirm Dismiss'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SummaryCard({ label, value, tone }) {
  const tones = {
    amber: 'bg-amber-50 border-amber-200 text-amber-900',
    indigo: 'bg-indigo-50 border-indigo-200 text-indigo-900',
    purple: 'bg-purple-50 border-purple-200 text-purple-900',
    blue: 'bg-blue-50 border-blue-200 text-blue-900',
    gray: 'bg-white border-gray-200 text-gray-900',
  };
  return (
    <div className={`p-4 rounded-xl border ${tones[tone] || tones.gray} shadow-xs`}>
      <p className="text-xs font-semibold opacity-80">{label}</p>
      <p className="text-2xl font-bold mt-1">{value}</p>
    </div>
  );
}
