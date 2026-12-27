"use client";

import { useEffect, useState, useRef, use } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getCategoryDisplayLabel } from "@/lib/discussionCategories";
import { DISCUSSION_LIMITS } from "@/lib/discussionLimits";
import {
    ArrowLeft,
    MessageSquare,
    Send,
    Clock,
    Loader2,
    ThumbsUp,
    ThumbsDown,
    Trash2,
    Ban,
    AlertTriangle,
    X,
    Pencil,
    Flag,
    AlertCircle,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
} from "lucide-react";

const REPORT_REASON_OPTIONS = [
    { value: "spam", label: "Spam or unwanted promotion" },
    { value: "harassment", label: "Harassment or abusive language" },
    { value: "misinformation", label: "Misinformation or misleading claim" },
    { value: "off_topic", label: "Off-topic content" },
    { value: "pii_exposure", label: "Personal phone/email/data exposure" },
    { value: "other", label: "Other concern" },
];

export default function DiscussionThread({ params }) {
    const unwrappedParams = use(params);
    const { id } = unwrappedParams;
    const { data: session } = useSession();
    const router = useRouter();

    const [thread, setThread] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [errorStatus, setErrorStatus] = useState(null);
    const [errorCode, setErrorCode] = useState(null);

    const [replyContent, setReplyContent] = useState("");
    const [replyLoading, setReplyLoading] = useState(false);
    const [replyError, setReplyError] = useState(null);

    // Inline notifications replacing native alerts
    const [moderationNotice, setModerationNotice] = useState(null); // { type: 'success' | 'error', message: string }

    // Vote reliability & rollback state
    const [pendingVotes, setPendingVotes] = useState({});
    const [voteError, setVoteError] = useState(null);

    // Thread edit state
    const [editingThread, setEditingThread] = useState(false);
    const [editThreadForm, setEditThreadForm] = useState({ title: "", content: "" });
    const [editThreadSaving, setEditThreadSaving] = useState(false);
    const [editThreadError, setEditThreadError] = useState(null);

    // Reply edit state (dedicated error state, never stored in voteError)
    const [editingReplyId, setEditingReplyId] = useState(null);
    const [editReplyContent, setEditReplyContent] = useState("");
    const [editReplySaving, setEditReplySaving] = useState(false);
    const [editReplyError, setEditReplyError] = useState(null);

    // Delete confirmation modal state (replaces window.confirm)
    const [deleteTarget, setDeleteTarget] = useState(null); // { type: 'thread' | 'reply', replyId?: string }

    // Reporting modal state
    const [reportTarget, setReportTarget] = useState(null); // { replyId: string | null, label: string }
    const [reportReason, setReportReason] = useState("spam");
    const [reportDetails, setReportDetails] = useState("");
    const [reportSubmitting, setReportSubmitting] = useState(false);
    const [reportFeedback, setReportFeedback] = useState({ type: "", message: "" });

    // Admin Moderation State
    const [showSuspendModal, setShowSuspendModal] = useState(false);
    const [suspendTarget, setSuspendTarget] = useState({ id: null, name: null });
    const [actionLoading, setActionLoading] = useState(false);

    const reportSelectRef = useRef(null);
    const suspendCloseRef = useRef(null);
    const deleteCancelRef = useRef(null);
    const lastTriggerRef = useRef(null);

    const closeAllModals = () => {
        setReportTarget(null);
        setShowSuspendModal(false);
        setDeleteTarget(null);
        const trigger = lastTriggerRef.current;
        setTimeout(() => trigger?.focus?.(), 0);
    };

    useEffect(() => {
        if (!reportTarget && !showSuspendModal && !deleteTarget) return;
        const onKeyDown = (e) => {
            if (e.key === "Escape") {
                closeAllModals();
            }
        };
        document.addEventListener("keydown", onKeyDown);
        if (reportTarget) {
            setTimeout(() => reportSelectRef.current?.focus(), 0);
        } else if (showSuspendModal) {
            setTimeout(() => suspendCloseRef.current?.focus(), 0);
        } else if (deleteTarget) {
            setTimeout(() => deleteCancelRef.current?.focus(), 0);
        }
        return () => document.removeEventListener("keydown", onKeyDown);
    }, [reportTarget, showSuspendModal, deleteTarget]);

    useEffect(() => {
        fetchThread(1);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);

    const fetchThread = async (replyPage = 1) => {
        setLoading(true);
        setError(null);
        setErrorStatus(null);
        setErrorCode(null);
        try {
            const res = await fetch(`/api/discussions/${id}?replyPage=${replyPage}`);
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                setErrorStatus(res.status);
                setErrorCode(data?.code || null);
                throw new Error(data?.error || (res.status === 404 ? "Discussion not found." : "Unable to load discussion."));
            }
            setThread(data);
        } catch (err) {
            setErrorStatus((prev) => prev ?? 0);
            setError(err.message || "Network error while loading discussion.");
        } finally {
            setLoading(false);
        }
    };

    const handleReplySubmit = async (e) => {
        e.preventDefault();
        const trimmed = replyContent.trim();
        if (trimmed.length < DISCUSSION_LIMITS.MIN_REPLY_LENGTH || trimmed.length > DISCUSSION_LIMITS.MAX_REPLY_LENGTH) {
            setReplyError(`Reply must be between ${DISCUSSION_LIMITS.MIN_REPLY_LENGTH} and ${DISCUSSION_LIMITS.MAX_REPLY_LENGTH} characters.`);
            return;
        }

        setReplyLoading(true);
        setReplyError(null);

        try {
            const res = await fetch(`/api/discussions/${id}/reply`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ content: trimmed }),
            });

            const data = await res.json().catch(() => null);
            if (!res.ok) {
                throw new Error(data?.error || "Failed to post reply");
            }

            setReplyContent("");
            const currentPag = thread?.repliesPagination;
            const pageLimit = currentPag?.limit || DISCUSSION_LIMITS.DEFAULT_REPLIES_PAGE_SIZE;
            const newTotal = (thread?.replyCount ?? thread?.replies?.length ?? 0) + 1;
            const latestPage = Math.max(1, Math.ceil(newTotal / pageLimit));

            // Keep reply ordering consistent: if viewing an earlier page or page overflowed, load the latest page
            if (currentPag && (currentPag.page < latestPage || (thread?.replies?.length || 0) >= pageLimit)) {
                await fetchThread(latestPage);
            } else {
                setThread((prev) => ({
                    ...prev,
                    replyCount: newTotal,
                    replies: [...(prev?.replies || []), data],
                    ...(prev?.repliesPagination
                        ? {
                              repliesPagination: {
                                  ...prev.repliesPagination,
                                  total: newTotal,
                                  totalPages: latestPage,
                                  hasNextPage: prev.repliesPagination.page < latestPage,
                              },
                          }
                        : {}),
                }));
            }
            setModerationNotice({ type: "success", message: "Reply posted." });
        } catch (err) {
            setReplyError(err.message);
        } finally {
            setReplyLoading(false);
        }
    };

    const computeOptimisticVote = (currentUpvoteCount, currentDownvoteCount, currentUserVote, action) => {
        let upvoteCount = currentUpvoteCount ?? 0;
        let downvoteCount = currentDownvoteCount ?? 0;
        let userVote = currentUserVote || null;

        if (action === "upvote") {
            if (userVote === "upvote") {
                upvoteCount = Math.max(0, upvoteCount - 1);
                userVote = null;
            } else {
                upvoteCount += 1;
                if (userVote === "downvote") downvoteCount = Math.max(0, downvoteCount - 1);
                userVote = "upvote";
            }
        } else if (action === "downvote") {
            if (userVote === "downvote") {
                downvoteCount = Math.max(0, downvoteCount - 1);
                userVote = null;
            } else {
                downvoteCount += 1;
                if (userVote === "upvote") upvoteCount = Math.max(0, upvoteCount - 1);
                userVote = "downvote";
            }
        }
        return { upvoteCount, downvoteCount, userVote };
    };

    const handleVote = async (replyId, action) => {
        if (!session?.user) {
            router.push("/login");
            return;
        }
        if (pendingVotes[replyId]) return;

        const targetReply = thread?.replies?.find((r) => r._id === replyId);
        if (!targetReply) return;

        const snapshot = {
            upvoteCount: targetReply.upvoteCount ?? 0,
            downvoteCount: targetReply.downvoteCount ?? 0,
            userVote: targetReply.userVote || null,
        };

        setVoteError(null);
        setPendingVotes((prev) => ({ ...prev, [replyId]: true }));

        const optimistic = computeOptimisticVote(snapshot.upvoteCount, snapshot.downvoteCount, snapshot.userVote, action);
        setThread((prev) => ({
            ...prev,
            replies: prev.replies.map((r) => (r._id === replyId ? { ...r, ...optimistic } : r)),
        }));

        try {
            const res = await fetch(`/api/discussions/${id}/reply/${replyId}/vote`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action }),
            });
            const voteData = await res.json().catch(() => null);
            if (!res.ok || typeof voteData?.upvoteCount !== "number" || typeof voteData?.downvoteCount !== "number") {
                throw new Error(voteData?.error || "Unable to record your vote. Changes were reverted.");
            }
            setThread((prev) => ({
                ...prev,
                replies: prev.replies.map((r) =>
                    r._id === replyId
                        ? {
                              ...r,
                              upvoteCount: voteData.upvoteCount,
                              downvoteCount: voteData.downvoteCount,
                              userVote: voteData.userVote ?? null,
                          }
                        : r
                ),
            }));
        } catch (err) {
            setThread((prev) => ({
                ...prev,
                replies: prev.replies.map((r) => (r._id === replyId ? { ...r, ...snapshot } : r)),
            }));
            setVoteError(err?.message || "Failed to record vote. Reverted.");
        } finally {
            setPendingVotes((prev) => {
                const next = { ...prev };
                delete next[replyId];
                return next;
            });
        }
    };

    const handleMainVote = async (action) => {
        if (!session?.user) {
            router.push("/login");
            return;
        }
        if (pendingVotes.main || !thread) return;

        const snapshot = {
            upvoteCount: thread.upvoteCount ?? 0,
            downvoteCount: thread.downvoteCount ?? 0,
            userVote: thread.userVote || null,
        };

        setVoteError(null);
        setPendingVotes((prev) => ({ ...prev, main: true }));

        const optimistic = computeOptimisticVote(snapshot.upvoteCount, snapshot.downvoteCount, snapshot.userVote, action);
        setThread((prev) => ({ ...prev, ...optimistic }));

        try {
            const res = await fetch(`/api/discussions/${id}/vote`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action }),
            });
            const voteData = await res.json().catch(() => null);
            if (!res.ok || typeof voteData?.upvoteCount !== "number" || typeof voteData?.downvoteCount !== "number") {
                throw new Error(voteData?.error || "Unable to record your vote. Changes were reverted.");
            }
            setThread((prev) => ({
                ...prev,
                upvoteCount: voteData.upvoteCount,
                downvoteCount: voteData.downvoteCount,
                userVote: voteData.userVote ?? null,
            }));
        } catch (err) {
            setThread((prev) => ({ ...prev, ...snapshot }));
            setVoteError(err?.message || "Failed to record vote. Reverted.");
        } finally {
            setPendingVotes((prev) => {
                const next = { ...prev };
                delete next.main;
                return next;
            });
        }
    };

    // --- AUTHOR EDIT & DELETE ACTIONS ---
    const startEditThread = () => {
        setEditThreadError(null);
        setEditThreadForm({ title: thread.title || "", content: thread.content || "" });
        setEditingThread(true);
    };

    const handleSaveThreadEdit = async (e) => {
        e.preventDefault();
        const trimmedTitle = editThreadForm.title.trim();
        const trimmedContent = editThreadForm.content.trim();
        if (
            trimmedTitle.length < DISCUSSION_LIMITS.MIN_TITLE_LENGTH ||
            trimmedTitle.length > DISCUSSION_LIMITS.MAX_TITLE_LENGTH ||
            trimmedContent.length < DISCUSSION_LIMITS.MIN_CONTENT_LENGTH ||
            trimmedContent.length > DISCUSSION_LIMITS.MAX_CONTENT_LENGTH
        ) {
            setEditThreadError(
                `Title must be ${DISCUSSION_LIMITS.MIN_TITLE_LENGTH}-${DISCUSSION_LIMITS.MAX_TITLE_LENGTH} chars and content must be ${DISCUSSION_LIMITS.MIN_CONTENT_LENGTH}-${DISCUSSION_LIMITS.MAX_CONTENT_LENGTH} chars.`
            );
            return;
        }

        setEditThreadSaving(true);
        setEditThreadError(null);
        try {
            const currentPage = thread?.repliesPagination?.page || 1;
            const currentLimit = thread?.repliesPagination?.limit || DISCUSSION_LIMITS.DEFAULT_REPLIES_PAGE_SIZE;
            const res = await fetch(
                `/api/discussions/${id}?replyPage=${currentPage}&replyLimit=${currentLimit}`,
                {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ title: trimmedTitle, content: trimmedContent }),
                }
            );
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                throw new Error(data?.error || "Failed to update discussion");
            }
            setThread(data);
            setEditingThread(false);
            setModerationNotice({ type: "success", message: "Discussion updated." });
        } catch (err) {
            setEditThreadError(err.message);
        } finally {
            setEditThreadSaving(false);
        }
    };

    const startEditReply = (reply) => {
        setEditReplyError(null);
        setEditingReplyId(reply._id);
        setEditReplyContent(reply.content || "");
    };

    const handleSaveReplyEdit = async (replyId) => {
        const trimmed = editReplyContent.trim();
        if (trimmed.length < DISCUSSION_LIMITS.MIN_REPLY_LENGTH || trimmed.length > DISCUSSION_LIMITS.MAX_REPLY_LENGTH) {
            setEditReplyError(`Reply must be between ${DISCUSSION_LIMITS.MIN_REPLY_LENGTH} and ${DISCUSSION_LIMITS.MAX_REPLY_LENGTH} characters.`);
            return;
        }
        setEditReplySaving(true);
        setEditReplyError(null);
        try {
            const res = await fetch(`/api/discussions/${id}/reply/${replyId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ content: trimmed }),
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                throw new Error(data?.error || "Failed to update reply");
            }
            setThread((prev) => ({
                ...prev,
                replies: prev.replies.map((r) => (r._id === replyId ? data : r)),
            }));
            setEditingReplyId(null);
            setEditReplyContent("");
            setModerationNotice({ type: "success", message: "Reply updated." });
        } catch (err) {
            setEditReplyError(err.message);
        } finally {
            setEditReplySaving(false);
        }
    };

    const openDeleteConfirm = (target, triggerEl) => {
        lastTriggerRef.current = triggerEl || document.activeElement;
        setDeleteTarget(target);
    };

    const handleConfirmDelete = async () => {
        if (!deleteTarget) return;
        setActionLoading(true);
        setModerationNotice(null);

        try {
            if (deleteTarget.type === "thread") {
                const res = await fetch(`/api/discussions/${id}`, { method: "DELETE" });
                if (!res.ok) {
                    const data = await res.json().catch(() => null);
                    throw new Error(data?.error || "Failed to delete discussion");
                }
                closeAllModals();
                router.push("/discussion");
                return;
            }

            const replyId = deleteTarget.replyId;
            const res = await fetch(`/api/discussions/${id}/reply/${replyId}`, { method: "DELETE" });
            if (!res.ok) {
                const data = await res.json().catch(() => null);
                throw new Error(data?.error || "Failed to delete reply");
            }

            const pag = thread?.repliesPagination;
            const remainingOnPage = (thread?.replies?.length || 1) - 1;
            const nextPage = pag && remainingOnPage === 0 && pag.page > 1 ? pag.page - 1 : pag?.page || 1;
            closeAllModals();

            if (pag && pag.totalPages > 1) {
                await fetchThread(nextPage);
            } else {
                setThread((prev) => ({
                    ...prev,
                    replyCount: Math.max(0, (prev.replyCount ?? prev.replies?.length ?? 1) - 1),
                    replies: prev.replies.filter((r) => r._id !== replyId),
                }));
            }
            setModerationNotice({ type: "success", message: "Reply deleted successfully." });
        } catch (err) {
            setModerationNotice({ type: "error", message: err.message });
            closeAllModals();
        } finally {
            setActionLoading(false);
        }
    };

    // --- REPORTING ---
    const openReportModal = (replyId = null, label = "this discussion", triggerEl = null) => {
        lastTriggerRef.current = triggerEl || document.activeElement;
        setReportTarget({ replyId, label });
        setReportReason("spam");
        setReportDetails("");
        setReportFeedback({ type: "", message: "" });
    };

    const openSuspendModal = (target, triggerEl = null) => {
        lastTriggerRef.current = triggerEl || document.activeElement;
        setSuspendTarget(target);
        setShowSuspendModal(true);
    };

    const handleReportSubmit = async (e) => {
        e.preventDefault();
        if (!reportTarget) return;
        setReportSubmitting(true);
        setReportFeedback({ type: "", message: "" });
        try {
            const res = await fetch(`/api/discussions/${id}/report`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    replyId: reportTarget.replyId,
                    reason: reportReason,
                    details: reportDetails,
                }),
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                throw new Error(data?.error || "Failed to submit report.");
            }
            setReportFeedback({ type: "success", message: data?.message || "Report submitted." });
            setTimeout(() => closeAllModals(), 1100);
        } catch (err) {
            setReportFeedback({ type: "error", message: err.message });
        } finally {
            setReportSubmitting(false);
        }
    };

    // --- ADMIN SUSPEND ---
    const handleSuspendUser = async (duration) => {
        if (!suspendTarget.id) return;
        setActionLoading(true);
        setModerationNotice(null);
        try {
            const res = await fetch(`/api/admin/users/${suspendTarget.id}/suspend`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ duration }),
            });
            if (!res.ok) {
                const data = await res.json().catch(() => null);
                throw new Error(data?.error || "Suspension failed");
            }
            closeAllModals();
            setModerationNotice({
                type: "success",
                message: `User restriction (${duration}) updated successfully.`,
            });
        } catch (err) {
            setModerationNotice({ type: "error", message: err.message });
            closeAllModals();
        } finally {
            setActionLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center pt-20">
                <Loader2 className="w-10 h-10 text-blue-600 animate-spin mb-4" />
                <p className="text-gray-500 font-medium">Loading thread...</p>
            </div>
        );
    }

    if (error || !thread) {
        if (errorStatus === 401) {
            return (
                <div className="min-h-screen bg-slate-50 pt-32 pb-12 flex flex-col items-center px-4">
                    <div className="bg-white p-8 md:p-10 rounded-3xl shadow-sm border border-gray-100 text-center max-w-md w-full">
                        <h1 className="text-2xl font-bold text-gray-900 mb-3">Sign In Required</h1>
                        <p className="text-gray-600 mb-6">{error || "Please log in to view community discussions."}</p>
                        <div className="flex flex-col sm:flex-row gap-3">
                            <Link href="/login" className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-full font-bold text-sm">
                                Log In
                            </Link>
                            <Link href="/register" className="flex-1 px-6 py-3 bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 rounded-full font-bold text-sm">
                                Register
                            </Link>
                        </div>
                    </div>
                </div>
            );
        }

        if (errorStatus === 403) {
            const isSuspended = errorCode === "SUSPENDED" || /suspended/i.test(error || "");
            if (isSuspended) {
                return (
                    <div className="min-h-screen bg-slate-50 pt-32 pb-12 flex flex-col items-center px-4">
                        <div className="bg-white p-8 md:p-10 rounded-3xl shadow-sm border border-red-100 text-center max-w-md w-full">
                            <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-5 border border-red-100">
                                <Ban className="w-8 h-8 text-red-600" />
                            </div>
                            <h1 className="text-2xl font-bold text-gray-900 mb-3">Account Suspended</h1>
                            <p className="text-gray-600 mb-6">{error || "Your account is currently suspended from viewing discussions."}</p>
                            <Link
                                href="/dashboard"
                                className="inline-flex justify-center w-full sm:w-auto px-6 py-3 bg-gray-900 hover:bg-gray-800 text-white rounded-full font-bold text-sm"
                            >
                                Return to Dashboard
                            </Link>
                        </div>
                    </div>
                );
            }

            return (
                <div className="min-h-screen bg-slate-50 pt-32 pb-12 flex flex-col items-center px-4">
                    <div className="bg-white p-8 md:p-10 rounded-3xl shadow-sm border border-amber-100 text-center max-w-md w-full">
                        <h1 className="text-2xl font-bold text-gray-900 mb-3">Access Restricted</h1>
                        <p className="text-gray-600 mb-6">{error || "You do not have permission to view this discussion."}</p>
                        <div className="flex flex-col sm:flex-row gap-3">
                            <Link href="/register" className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-full font-bold text-sm">
                                Complete Profile
                            </Link>
                            <Link href="/discussion" className="flex-1 px-6 py-3 bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 rounded-full font-bold text-sm">
                                Back to Forum
                            </Link>
                        </div>
                    </div>
                </div>
            );
        }

        const isNotFound = errorStatus === 404;
        return (
            <div className="min-h-screen bg-gray-50 flex flex-col items-center pt-32 pb-12 px-4 text-center">
                <h1 className="text-2xl font-bold text-red-600 mb-2">
                    {isNotFound ? "Discussion Not Found" : errorStatus === 429 ? "Too Many Requests" : "Unable to Load Discussion"}
                </h1>
                <p className="text-gray-600 mb-6 max-w-md">{error || "Thread not found."}</p>
                <div className="flex items-center gap-4">
                    {!isNotFound && (
                        <button
                            type="button"
                            onClick={() => fetchThread(1)}
                            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-full font-bold text-sm"
                        >
                            Retry
                        </button>
                    )}
                    <Link href="/discussion" className="text-blue-600 font-medium hover:underline flex items-center gap-2">
                        <ArrowLeft size={16} /> Return to Forum
                    </Link>
                </div>
            </div>
        );
    }

    const editTitleInvalid =
        editThreadForm.title.trim().length < DISCUSSION_LIMITS.MIN_TITLE_LENGTH ||
        editThreadForm.title.trim().length > DISCUSSION_LIMITS.MAX_TITLE_LENGTH;
    const editContentInvalid =
        editThreadForm.content.trim().length < DISCUSSION_LIMITS.MIN_CONTENT_LENGTH ||
        editThreadForm.content.trim().length > DISCUSSION_LIMITS.MAX_CONTENT_LENGTH;
    const replyInputInvalid =
        replyContent.trim().length < DISCUSSION_LIMITS.MIN_REPLY_LENGTH ||
        replyContent.trim().length > DISCUSSION_LIMITS.MAX_REPLY_LENGTH;
    const editReplyInvalid =
        editReplyContent.trim().length < DISCUSSION_LIMITS.MIN_REPLY_LENGTH ||
        editReplyContent.trim().length > DISCUSSION_LIMITS.MAX_REPLY_LENGTH;

    return (
        <div className="min-h-screen bg-slate-50 relative pt-28 pb-12 overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-[500px] bg-gradient-to-b from-blue-100/50 to-transparent pointer-events-none"></div>

            <div className="container mx-auto px-4 max-w-4xl relative z-10">
                <Link
                    href="/discussion"
                    className="inline-flex items-center gap-2 text-gray-500 hover:text-blue-700 font-bold mb-8 transition-colors bg-white px-4 py-2 rounded-full shadow-sm border border-gray-100 hover:shadow-md"
                >
                    <ArrowLeft size={18} /> Back to Forum
                </Link>

                {moderationNotice && (
                    <div
                        role={moderationNotice.type === "error" ? "alert" : "status"}
                        className={`mb-6 px-4 py-3 rounded-2xl border flex items-center justify-between gap-3 ${
                            moderationNotice.type === "error"
                                ? "bg-red-50 border-red-200 text-red-700"
                                : "bg-green-50 border-green-200 text-green-800"
                        }`}
                    >
                        <div className="flex items-center gap-2 text-sm font-semibold">
                            {moderationNotice.type === "error" ? (
                                <AlertCircle className="w-4 h-4 shrink-0" />
                            ) : (
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                            )}
                            <span>{moderationNotice.message}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setModerationNotice(null)}
                            aria-label="Dismiss notification"
                            className="p-1 rounded hover:bg-black/5"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                )}

                {voteError && (
                    <div role="alert" className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-sm font-semibold">
                            <AlertCircle className="w-4 h-4 shrink-0" />
                            <span>{voteError}</span>
                        </div>
                        <button type="button" onClick={() => setVoteError(null)} aria-label="Dismiss vote error" className="text-red-500 hover:text-red-700">
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                )}

                {/* ORIGINAL POST */}
                <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden mb-10 relative">
                    <div className="h-1.5 w-full bg-gradient-to-r from-blue-500 to-indigo-600 absolute top-0 left-0"></div>

                    <div className="p-6 md:p-10">
                        <div className="flex flex-wrap items-center gap-3 mb-6">
                            <span className="inline-flex px-3 py-1 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-100 uppercase tracking-widest">
                                {getCategoryDisplayLabel(thread.category)}
                            </span>
                            <span className="text-xs text-gray-400 flex items-center gap-1.5 font-medium">
                                <Clock size={14} className="text-gray-300" />
                                {new Intl.DateTimeFormat("en-US", {
                                    month: "short",
                                    day: "numeric",
                                    year: "numeric",
                                    hour: "numeric",
                                    minute: "2-digit",
                                }).format(new Date(thread.createdAt))}
                            </span>
                            {thread.isEdited && (
                                <span className="text-xs text-gray-400 font-medium italic">(edited)</span>
                            )}
                        </div>

                        {editingThread ? (
                            <form onSubmit={handleSaveThreadEdit} className="space-y-4 mb-8">
                                {editThreadError && (
                                    <div role="alert" className="bg-red-50 text-red-700 text-sm p-3 rounded-xl border border-red-100">
                                        {editThreadError}
                                    </div>
                                )}
                                <div>
                                    <div className="flex justify-between text-xs text-gray-500 mb-1">
                                        <span>Title</span>
                                        <span>{editThreadForm.title.length} / {DISCUSSION_LIMITS.MAX_TITLE_LENGTH}</span>
                                    </div>
                                    <input
                                        type="text"
                                        required
                                        minLength={DISCUSSION_LIMITS.MIN_TITLE_LENGTH}
                                        maxLength={DISCUSSION_LIMITS.MAX_TITLE_LENGTH}
                                        value={editThreadForm.title}
                                        onChange={(e) => setEditThreadForm((p) => ({ ...p, title: e.target.value }))}
                                        className="w-full px-4 py-3 border border-gray-200 rounded-xl text-xl font-bold"
                                    />
                                </div>
                                <div>
                                    <div className="flex justify-between text-xs text-gray-500 mb-1">
                                        <span>Content</span>
                                        <span>{editThreadForm.content.length} / {DISCUSSION_LIMITS.MAX_CONTENT_LENGTH}</span>
                                    </div>
                                    <textarea
                                        required
                                        rows={6}
                                        minLength={DISCUSSION_LIMITS.MIN_CONTENT_LENGTH}
                                        maxLength={DISCUSSION_LIMITS.MAX_CONTENT_LENGTH}
                                        value={editThreadForm.content}
                                        onChange={(e) => setEditThreadForm((p) => ({ ...p, content: e.target.value }))}
                                        className="w-full px-4 py-3 border border-gray-200 rounded-xl text-base"
                                    />
                                </div>
                                <div className="flex justify-end gap-2">
                                    <button
                                        type="button"
                                        disabled={editThreadSaving}
                                        onClick={() => setEditingThread(false)}
                                        className="px-4 py-2 text-sm font-semibold text-gray-600 rounded-full hover:bg-gray-100"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={editThreadSaving || editTitleInvalid || editContentInvalid}
                                        className="px-6 py-2 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-full disabled:opacity-50"
                                    >
                                        {editThreadSaving ? "Saving..." : "Save Changes"}
                                    </button>
                                </div>
                            </form>
                        ) : (
                            <>
                                <h1 className="text-3xl md:text-4xl font-extrabold text-gray-900 mb-8 leading-tight tracking-tight">
                                    {thread.title}
                                </h1>

                                <div className="flex items-center justify-between gap-4 mb-8 pb-8 border-b border-gray-100 relative">
                                    <div className="flex items-center gap-4">
                                        <div className="w-14 h-14 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-bold text-xl shadow-md border-2 border-white">
                                            {thread.authorName?.charAt(0)?.toUpperCase() || "U"}
                                        </div>
                                        <div>
                                            <div className="font-bold text-gray-900 text-lg flex items-center gap-2">
                                                {thread.authorName || "Anonymous"}
                                                {thread.permissions?.canModerate && thread.moderationTargetId && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) =>
                                                            openSuspendModal(
                                                                { id: thread.moderationTargetId, name: thread.authorName },
                                                                e.currentTarget
                                                            )
                                                        }
                                                        className="text-[10px] bg-red-100 hover:bg-red-200 text-red-700 px-2 py-0.5 rounded-full uppercase tracking-wider font-bold transition-colors flex items-center gap-1"
                                                        title="Restrict User"
                                                    >
                                                        <Ban size={10} /> Restrict
                                                    </button>
                                                )}
                                            </div>
                                            <div className="text-xs text-gray-500 uppercase tracking-widest font-semibold flex items-center gap-2 mt-0.5">
                                                {thread.authorRole || "User"}
                                                {thread.isAuthor && (
                                                    <span className="bg-emerald-100 text-emerald-700 text-[10px] px-2 py-0.5 rounded-full uppercase tracking-wider font-bold">
                                                        Author
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-1">
                                        {thread.permissions?.canEdit && (
                                            <button
                                                type="button"
                                                onClick={startEditThread}
                                                className="p-2 text-gray-400 hover:bg-blue-50 hover:text-blue-600 rounded-full transition-colors"
                                                title="Edit Discussion"
                                                aria-label="Edit Discussion"
                                            >
                                                <Pencil size={18} />
                                            </button>
                                        )}
                                        {thread.permissions?.canDelete && (
                                            <button
                                                type="button"
                                                onClick={(e) => openDeleteConfirm({ type: "thread" }, e.currentTarget)}
                                                disabled={actionLoading}
                                                className="p-2 text-gray-400 hover:bg-red-50 hover:text-red-600 rounded-full transition-colors"
                                                title="Delete Thread"
                                                aria-label="Delete Thread"
                                            >
                                                <Trash2 size={18} />
                                            </button>
                                        )}
                                        {thread.permissions?.canReport && (
                                            <button
                                                type="button"
                                                onClick={(e) => openReportModal(null, "this discussion", e.currentTarget)}
                                                className="p-2 text-gray-400 hover:bg-amber-50 hover:text-amber-600 rounded-full transition-colors"
                                                title="Report Discussion"
                                                aria-label="Report Discussion"
                                            >
                                                <Flag size={18} />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div className="prose max-w-none text-gray-800 whitespace-pre-wrap leading-relaxed mb-8 md:text-lg">
                                    {thread.content}
                                </div>
                            </>
                        )}

                        {/* MAIN POST VOTING ACTIONS */}
                        <div className="flex items-center gap-6 pt-6 border-t border-gray-100">
                            <button
                                type="button"
                                disabled={Boolean(pendingVotes.main)}
                                onClick={() => handleMainVote("upvote")}
                                className={`flex items-center gap-2 font-bold px-4 py-2 rounded-full transition-all disabled:opacity-60 ${
                                    thread.userVote === "upvote"
                                        ? "bg-green-50 text-green-700 border border-green-200"
                                        : "bg-gray-50 text-gray-500 hover:bg-gray-100 hover:text-gray-700 border border-gray-200"
                                }`}
                                title="Agree / Thumbs Up"
                            >
                                <ThumbsUp size={18} className={thread.userVote === "upvote" ? "fill-green-600" : ""} />
                                {thread.upvoteCount ?? 0}
                            </button>
                            <button
                                type="button"
                                disabled={Boolean(pendingVotes.main)}
                                onClick={() => handleMainVote("downvote")}
                                className={`flex items-center gap-2 font-bold px-4 py-2 rounded-full transition-all disabled:opacity-60 ${
                                    thread.userVote === "downvote"
                                        ? "bg-red-50 text-red-700 border border-red-200"
                                        : "bg-gray-50 text-gray-500 hover:bg-gray-100 hover:text-gray-700 border border-gray-200"
                                }`}
                                title="Disagree / Thumbs Down"
                            >
                                <ThumbsDown size={18} className={thread.userVote === "downvote" ? "fill-red-600" : ""} />
                                {thread.downvoteCount ?? 0}
                            </button>
                        </div>
                    </div>
                </div>

                {/* REPLIES SECTION */}
                <div className="mb-12">
                    <h2 className="text-xl font-extrabold text-gray-800 mb-6 flex items-center gap-3 px-2">
                        <div className="p-2 bg-white rounded-lg shadow-sm border border-gray-100">
                            <MessageSquare size={20} className="text-blue-600" />
                        </div>
                        {thread.replyCount ?? thread.replies?.length ?? 0}{" "}
                        {(thread.replyCount ?? thread.replies?.length) === 1 ? "Reply" : "Replies"}
                    </h2>

                    <div className="space-y-5">
                        {thread.replies?.map((reply, idx) => (
                            <div
                                key={reply._id || idx}
                                className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 md:p-8 ml-0 md:ml-12 relative hover:border-gray-200 transition-colors"
                            >
                                <div className="hidden md:block absolute -left-12 top-10 w-10 h-px bg-gray-200"></div>
                                <div className="hidden md:block absolute -left-12 -top-6 bottom-auto h-16 w-px bg-gray-200"></div>

                                <div className="flex items-center justify-between mb-4">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-gray-100 to-gray-200 flex items-center justify-center text-gray-600 font-bold text-sm shadow-sm border border-white">
                                            {reply.authorName?.charAt(0)?.toUpperCase() || "U"}
                                        </div>
                                        <div className="flex flex-col">
                                            <div className="flex items-center gap-2">
                                                <span className="font-bold text-gray-900 flex items-center gap-2">
                                                    {reply.authorName || "Anonymous"}
                                                    {reply.permissions?.canModerate && reply.moderationTargetId && (
                                                        <button
                                                            type="button"
                                                            onClick={(e) =>
                                                                openSuspendModal(
                                                                    { id: reply.moderationTargetId, name: reply.authorName },
                                                                    e.currentTarget
                                                                )
                                                            }
                                                            className="text-[9px] bg-red-100 hover:bg-red-200 text-red-700 px-1.5 py-0.5 rounded-sm uppercase tracking-wider font-bold transition-colors flex items-center gap-1"
                                                            title="Restrict User"
                                                        >
                                                            <Ban size={9} /> Restrict
                                                        </button>
                                                    )}
                                                </span>
                                                {reply.isOp && (
                                                    <span className="text-[9px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded-sm font-bold uppercase tracking-widest">
                                                        OP
                                                    </span>
                                                )}
                                            </div>
                                            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-0.5">
                                                {reply.authorRole || "User"}
                                                {reply.isEdited && <span className="ml-2 lowercase font-normal italic">(edited)</span>}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs text-gray-400 font-medium bg-gray-50 px-3 py-1 rounded-full border border-gray-100">
                                            {new Intl.DateTimeFormat("en-US", {
                                                month: "short",
                                                day: "numeric",
                                                hour: "numeric",
                                                minute: "2-digit",
                                            }).format(new Date(reply.createdAt))}
                                        </span>
                                        {reply.permissions?.canEdit && (
                                            <button
                                                type="button"
                                                onClick={() => startEditReply(reply)}
                                                className="p-1.5 text-gray-400 hover:bg-blue-50 hover:text-blue-600 rounded-md transition-colors"
                                                title="Edit Reply"
                                                aria-label="Edit Reply"
                                            >
                                                <Pencil size={15} />
                                            </button>
                                        )}
                                        {reply.permissions?.canDelete && (
                                            <button
                                                type="button"
                                                onClick={(e) =>
                                                    openDeleteConfirm({ type: "reply", replyId: reply._id }, e.currentTarget)
                                                }
                                                className="p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600 rounded-md transition-colors"
                                                title="Delete Reply"
                                                aria-label="Delete Reply"
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        )}
                                        {reply.permissions?.canReport && (
                                            <button
                                                type="button"
                                                onClick={(e) => openReportModal(reply._id, "this reply", e.currentTarget)}
                                                className="p-1.5 text-gray-400 hover:bg-amber-50 hover:text-amber-600 rounded-md transition-colors"
                                                title="Report Reply"
                                                aria-label="Report Reply"
                                            >
                                                <Flag size={15} />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {editingReplyId === reply._id ? (
                                    <div className="pl-0 md:pl-12 mb-5 space-y-3">
                                        {editReplyError && (
                                            <div role="alert" className="bg-red-50 text-red-700 text-xs p-2.5 rounded-lg border border-red-200 font-medium">
                                                {editReplyError}
                                            </div>
                                        )}
                                        <div className="flex justify-between text-xs text-gray-400">
                                            <span>Edit Reply</span>
                                            <span>{editReplyContent.length} / {DISCUSSION_LIMITS.MAX_REPLY_LENGTH}</span>
                                        </div>
                                        <textarea
                                            rows={3}
                                            minLength={DISCUSSION_LIMITS.MIN_REPLY_LENGTH}
                                            maxLength={DISCUSSION_LIMITS.MAX_REPLY_LENGTH}
                                            value={editReplyContent}
                                            onChange={(e) => setEditReplyContent(e.target.value)}
                                            className="w-full p-3 border border-gray-200 rounded-xl text-sm"
                                        />
                                        <div className="flex justify-end gap-2">
                                            <button
                                                type="button"
                                                disabled={editReplySaving}
                                                onClick={() => {
                                                    setEditingReplyId(null);
                                                    setEditReplyError(null);
                                                }}
                                                className="px-3 py-1.5 text-xs font-semibold text-gray-600 rounded-full hover:bg-gray-100"
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                type="button"
                                                disabled={editReplySaving || editReplyInvalid}
                                                onClick={() => handleSaveReplyEdit(reply._id)}
                                                className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-full disabled:opacity-50"
                                            >
                                                {editReplySaving ? "Saving..." : "Save Reply"}
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="text-gray-700 whitespace-pre-wrap text-sm leading-relaxed md:text-base pl-0 md:pl-12 mb-5">
                                        {reply.content}
                                    </div>
                                )}

                                {/* VOTING ACTIONS */}
                                <div className="pl-0 md:pl-12 flex items-center gap-4">
                                    <button
                                        type="button"
                                        disabled={Boolean(pendingVotes[reply._id])}
                                        onClick={() => handleVote(reply._id, "upvote")}
                                        className={`flex items-center gap-1.5 text-xs font-bold transition-colors px-3 py-1.5 rounded-full disabled:opacity-60 ${
                                            reply.userVote === "upvote"
                                                ? "bg-green-50 text-green-700 border border-green-100"
                                                : "bg-gray-50 text-gray-500 hover:bg-gray-100 hover:text-gray-700 border border-transparent"
                                        }`}
                                        title="Agree / Thumbs Up"
                                    >
                                        <ThumbsUp size={14} className={reply.userVote === "upvote" ? "fill-green-600" : ""} />
                                        {reply.upvoteCount ?? 0}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={Boolean(pendingVotes[reply._id])}
                                        onClick={() => handleVote(reply._id, "downvote")}
                                        className={`flex items-center gap-1.5 text-xs font-bold transition-colors px-3 py-1.5 rounded-full disabled:opacity-60 ${
                                            reply.userVote === "downvote"
                                                ? "bg-red-50 text-red-700 border border-red-100"
                                                : "bg-gray-50 text-gray-500 hover:bg-gray-100 hover:text-gray-700 border border-transparent"
                                        }`}
                                        title="Disagree / Thumbs Down"
                                    >
                                        <ThumbsDown size={14} className={reply.userVote === "downvote" ? "fill-red-600" : ""} />
                                        {reply.downvoteCount ?? 0}
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>

                    {thread.repliesPagination?.totalPages > 1 && (
                        <div className="mt-6 ml-0 md:ml-12 flex items-center justify-between bg-white rounded-2xl border border-gray-100 px-4 py-3 shadow-sm">
                            <button
                                type="button"
                                disabled={!thread.repliesPagination.hasPreviousPage}
                                onClick={() => fetchThread((thread.repliesPagination.page || 1) - 1)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold text-gray-700 bg-gray-50 hover:bg-gray-100 disabled:opacity-40"
                            >
                                <ChevronLeft className="w-3.5 h-3.5" /> Older Replies
                            </button>
                            <span className="text-xs font-semibold text-gray-500">
                                Page {thread.repliesPagination.page} of {thread.repliesPagination.totalPages}
                            </span>
                            <button
                                type="button"
                                disabled={!thread.repliesPagination.hasNextPage}
                                onClick={() => fetchThread((thread.repliesPagination.page || 1) + 1)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold text-gray-700 bg-gray-50 hover:bg-gray-100 disabled:opacity-40"
                            >
                                Newer Replies <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    )}
                </div>

                {/* POST REPLY FORM */}
                <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 md:p-10 ml-0 md:ml-12 relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-gray-200 to-gray-300"></div>

                    {session ? (
                        <form onSubmit={handleReplySubmit}>
                            <div className="flex items-center justify-between mb-6">
                                <h3 className="text-xl font-extrabold text-gray-900">Leave a Reply</h3>
                                <span className="text-xs font-semibold text-gray-400">
                                    {replyContent.length} / {DISCUSSION_LIMITS.MAX_REPLY_LENGTH}
                                </span>
                            </div>

                            {replyError && (
                                <div role="alert" className="bg-red-50 text-red-600 text-sm p-4 rounded-xl mb-6 border border-red-100 font-medium">
                                    {replyError}
                                </div>
                            )}

                            <div className="mb-6 relative group">
                                <textarea
                                    required
                                    rows={4}
                                    minLength={DISCUSSION_LIMITS.MIN_REPLY_LENGTH}
                                    maxLength={DISCUSSION_LIMITS.MAX_REPLY_LENGTH}
                                    value={replyContent}
                                    onChange={(e) => setReplyContent(e.target.value)}
                                    placeholder="What are your thoughts on this?"
                                    className="relative w-full px-5 py-4 bg-gray-50 hover:bg-white border text-lg border-gray-200 rounded-xl focus:ring-0 focus:border-blue-500 focus:bg-white transition-colors duration-300 resize-y text-gray-800 shadow-inner"
                                />
                            </div>

                            <div className="flex justify-end">
                                <button
                                    type="submit"
                                    disabled={replyLoading || replyInputInvalid}
                                    className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:from-blue-300 disabled:to-indigo-300 text-white px-8 py-3.5 rounded-full font-bold transition-all shadow-md hover:shadow-lg disabled:shadow-none"
                                >
                                    {replyLoading ? <Loader2 className="animate-spin w-5 h-5" /> : <Send className="w-5 h-5" />}
                                    Post Reply
                                </button>
                            </div>
                        </form>
                    ) : (
                        <div className="text-center py-10">
                            <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4 border border-gray-100">
                                <MessageSquare className="h-8 w-8 text-gray-300" />
                            </div>
                            <h3 className="text-2xl font-bold text-gray-900 mb-3">Join the Conversation</h3>
                            <p className="text-gray-500 font-medium mb-8">You must be logged in to post a reply.</p>
                            <Link
                                href="/login"
                                className="inline-flex py-3 px-8 bg-gray-900 text-white font-bold rounded-full hover:bg-gray-800 transition-colors shadow-md hover:shadow-lg"
                            >
                                Log In to Reply
                            </Link>
                        </div>
                    )}
                </div>
            </div>

            {/* Delete Confirmation Modal (replaces window.confirm) */}
            {deleteTarget && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="delete-confirm-title"
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm"
                >
                    <div className="bg-white rounded-3xl shadow-xl w-full max-w-md p-6 space-y-4">
                        <h3 id="delete-confirm-title" className="text-lg font-bold text-gray-900">
                            {deleteTarget.type === "thread" ? "Delete Discussion Thread?" : "Delete Reply?"}
                        </h3>
                        <p className="text-sm text-gray-600">
                            {deleteTarget.type === "thread"
                                ? "Are you sure you want to delete this discussion thread and all its replies?"
                                : "Are you sure you want to permanently delete this reply?"}
                        </p>
                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                ref={deleteCancelRef}
                                disabled={actionLoading}
                                onClick={closeAllModals}
                                className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-full"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={actionLoading}
                                onClick={handleConfirmDelete}
                                className="px-5 py-2 text-sm font-bold text-white bg-red-600 hover:bg-red-700 rounded-full disabled:opacity-50"
                            >
                                {actionLoading ? "Deleting..." : "Confirm Delete"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Report Content Modal */}
            {reportTarget && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="report-dialog-title"
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm"
                >
                    <div className="bg-white rounded-3xl shadow-xl w-full max-w-md overflow-hidden">
                        <div className="p-5 border-b border-gray-100 flex items-center justify-between bg-amber-50/50">
                            <h3 id="report-dialog-title" className="text-lg font-bold flex items-center gap-2 text-amber-800">
                                <Flag className="w-5 h-5" aria-hidden="true" /> Report Content
                            </h3>
                            <button
                                type="button"
                                onClick={closeAllModals}
                                aria-label="Close report dialog"
                                className="text-gray-500 hover:text-gray-700 p-1 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                            >
                                <X className="w-5 h-5" aria-hidden="true" />
                            </button>
                        </div>
                        <form onSubmit={handleReportSubmit} className="p-6 space-y-4">
                            <p className="text-sm text-gray-600">
                                Help keep TeachingCommunity safe by flagging {reportTarget.label}. Your identity is kept confidential from other members.
                            </p>
                            {reportFeedback.message && (
                                <div
                                    role={reportFeedback.type === "error" ? "alert" : "status"}
                                    className={`text-sm p-3 rounded-xl font-medium ${
                                        reportFeedback.type === "success"
                                            ? "bg-green-50 text-green-700 border border-green-200"
                                            : "bg-red-50 text-red-700 border border-red-200"
                                    }`}
                                >
                                    {reportFeedback.message}
                                </div>
                            )}
                            <div>
                                <label htmlFor="report-reason-select" className="block text-xs font-bold uppercase text-gray-600 mb-1.5">Reason</label>
                                <select
                                    id="report-reason-select"
                                    ref={reportSelectRef}
                                    value={reportReason}
                                    onChange={(e) => setReportReason(e.target.value)}
                                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm"
                                >
                                    {REPORT_REASON_OPTIONS.map((opt) => (
                                        <option key={opt.value} value={opt.value}>
                                            {opt.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label htmlFor="report-details-textarea" className="block text-xs font-bold uppercase text-gray-600 mb-1.5">Additional Details (optional)</label>
                                <textarea
                                    id="report-details-textarea"
                                    rows={3}
                                    maxLength={DISCUSSION_LIMITS.MAX_REPORT_DETAILS_LENGTH}
                                    value={reportDetails}
                                    onChange={(e) => setReportDetails(e.target.value)}
                                    placeholder="Provide brief context for moderators..."
                                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                                />
                            </div>
                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={closeAllModals}
                                    className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-full"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={reportSubmitting}
                                    className="px-5 py-2 text-sm font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-full disabled:opacity-50"
                                >
                                    {reportSubmitting ? "Submitting..." : "Submit Report"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Admin Suspend Modal */}
            {showSuspendModal && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="suspend-dialog-title"
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm"
                >
                    <div className="bg-white rounded-3xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-red-50/50">
                            <h3 id="suspend-dialog-title" className="text-xl font-bold flex items-center gap-2 text-red-700">
                                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                                Restrict User
                            </h3>
                            <button
                                type="button"
                                ref={suspendCloseRef}
                                aria-label="Close restrict user dialog"
                                onClick={closeAllModals}
                                className="text-gray-500 hover:text-gray-700 bg-white hover:bg-gray-100 p-1 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                            >
                                <X className="w-5 h-5" aria-hidden="true" />
                            </button>
                        </div>
                        <div className="p-6">
                            <p className="text-gray-600 mb-6 font-medium">
                                You are about to restrict <span className="font-bold text-gray-900">{suspendTarget.name}</span>. This will prevent them from posting threads, replying, or voting on the platform.
                            </p>

                            <div className="space-y-3">
                                <button
                                    type="button"
                                    onClick={() => handleSuspendUser("1week")}
                                    disabled={actionLoading}
                                    className="w-full text-left p-4 rounded-xl border border-orange-200 bg-orange-50 hover:bg-orange-100 transition-colors flex items-center gap-3 disabled:opacity-50"
                                >
                                    <div className="w-10 h-10 rounded-full bg-orange-200 flex items-center justify-center text-orange-700">
                                        <Clock size={20} />
                                    </div>
                                    <div>
                                        <div className="font-bold text-orange-900">Suspend for 1 Week</div>
                                        <div className="text-xs text-orange-700 mb-0">Temporary cooling off period.</div>
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => handleSuspendUser("permanent")}
                                    disabled={actionLoading}
                                    className="w-full text-left p-4 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 transition-colors flex items-center gap-3 disabled:opacity-50"
                                >
                                    <div className="w-10 h-10 rounded-full bg-red-200 flex items-center justify-center text-red-700">
                                        <Ban size={20} />
                                    </div>
                                    <div>
                                        <div className="font-bold text-red-900">Suspend Permanently</div>
                                        <div className="text-xs text-red-700 mb-0">Indefinite ban from platform features.</div>
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => handleSuspendUser("lift")}
                                    disabled={actionLoading}
                                    className="w-full text-center py-3 mt-4 text-sm font-bold text-gray-500 hover:text-gray-900 border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors disabled:opacity-50"
                                >
                                    Lift Existing Ban
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
