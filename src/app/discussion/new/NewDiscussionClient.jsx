"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2, MessageSquarePlus, Ban } from "lucide-react";
import { getCategoryDisplayLabel } from "@/lib/discussionCategories";
import { DISCUSSION_LIMITS } from "@/lib/discussionLimits";

export default function NewDiscussionClient({ accessState, suspensionMessage, allowedCategories = [] }) {
    const router = useRouter();

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [formData, setFormData] = useState({
        title: "",
        content: "",
        category: allowedCategories[0] || "General",
    });

    if (accessState === "suspended") {
        return (
            <div className="min-h-screen bg-slate-50 pt-32 pb-12 flex flex-col items-center px-4 relative">
                <div className="bg-white p-8 md:p-12 rounded-3xl shadow-sm border border-red-100 text-center max-w-lg w-full relative z-10 overflow-hidden">
                    <div className="absolute top-0 left-0 w-full h-1.5 bg-red-500"></div>
                    <div className="w-20 h-20 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-6 border border-red-100">
                        <Ban className="h-10 w-10 text-red-600" />
                    </div>
                    <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900 mb-4 tracking-tight">Account Suspended</h1>
                    <p className="text-gray-600 text-base mb-8 leading-relaxed">
                        {suspensionMessage || "Your account is suspended from creating discussions."}
                    </p>
                    <Link
                        href="/dashboard"
                        className="inline-flex justify-center w-full sm:w-auto px-8 py-3.5 bg-gray-900 text-white rounded-full font-bold hover:bg-gray-800 transition-all"
                    >
                        Return to Dashboard
                    </Link>
                </div>
            </div>
        );
    }

    if (accessState === "unauthenticated" || accessState === "unregistered") {
        return (
            <div className="min-h-screen bg-slate-50 pt-32 pb-12 flex flex-col items-center px-4 relative">
                <div className="absolute top-0 left-0 w-full h-[500px] bg-gradient-to-b from-blue-100/50 to-transparent pointer-events-none"></div>
                <div className="bg-white p-8 md:p-12 rounded-3xl shadow-sm border border-gray-100 text-center max-w-lg w-full relative z-10 overflow-hidden">
                    <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-blue-500 to-indigo-600"></div>
                    <div className="w-20 h-20 bg-blue-50 rounded-full flex items-center justify-center mx-auto mb-6 border border-blue-100">
                        <MessageSquarePlus className="h-10 w-10 text-blue-600" />
                    </div>
                    <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900 mb-4 tracking-tight">Access Restricted</h1>
                    <p className="text-gray-600 text-lg mb-8 leading-relaxed">
                        Complete your profile registration to start a new discussion.
                    </p>
                    <div className="flex gap-4 w-full">
                        <button
                            type="button"
                            onClick={() => router.back()}
                            className="flex-1 px-4 py-3.5 bg-white border border-gray-200 text-gray-700 rounded-full font-bold hover:bg-gray-50 transition-all shadow-sm"
                        >
                            Go Back
                        </button>
                        {accessState === "unauthenticated" ? (
                            <Link href="/login" className="flex-1 px-4 py-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-full font-bold hover:shadow-lg transition-all text-center">
                                Sign In
                            </Link>
                        ) : (
                            <Link href="/register" className="flex-1 px-4 py-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-full font-bold hover:shadow-lg transition-all text-center">
                                Complete Profile
                            </Link>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    const titleTrimmed = formData.title.trim();
    const contentTrimmed = formData.content.trim();
    const titleInvalid =
        titleTrimmed.length > 0 &&
        (titleTrimmed.length < DISCUSSION_LIMITS.MIN_TITLE_LENGTH || titleTrimmed.length > DISCUSSION_LIMITS.MAX_TITLE_LENGTH);
    const contentInvalid =
        contentTrimmed.length > 0 &&
        (contentTrimmed.length < DISCUSSION_LIMITS.MIN_CONTENT_LENGTH || contentTrimmed.length > DISCUSSION_LIMITS.MAX_CONTENT_LENGTH);
    const isFormValid =
        titleTrimmed.length >= DISCUSSION_LIMITS.MIN_TITLE_LENGTH &&
        titleTrimmed.length <= DISCUSSION_LIMITS.MAX_TITLE_LENGTH &&
        contentTrimmed.length >= DISCUSSION_LIMITS.MIN_CONTENT_LENGTH &&
        contentTrimmed.length <= DISCUSSION_LIMITS.MAX_CONTENT_LENGTH;

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!isFormValid) {
            setError(
                `Title must be ${DISCUSSION_LIMITS.MIN_TITLE_LENGTH}-${DISCUSSION_LIMITS.MAX_TITLE_LENGTH} characters and details must be ${DISCUSSION_LIMITS.MIN_CONTENT_LENGTH}-${DISCUSSION_LIMITS.MAX_CONTENT_LENGTH} characters.`
            );
            return;
        }
        setLoading(true);
        setError(null);

        try {
            const res = await fetch("/api/discussions", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(formData),
            });

            if (!res.ok) {
                const data = await res.json().catch(() => null);
                throw new Error(data?.error || "Failed to post discussion");
            }

            const newPost = await res.json();
            router.push(`/discussion/${newPost._id}`);
        } catch (err) {
            setError(err.message);
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-50 relative pt-28 pb-12 overflow-hidden">
            {/* Ambient Background Gradient */}
            <div className="absolute top-0 left-0 w-full h-[500px] bg-gradient-to-b from-blue-100/50 to-transparent pointer-events-none"></div>

            <div className="container mx-auto px-4 max-w-3xl relative z-10">
                <Link
                    href="/discussion"
                    className="inline-flex items-center gap-2 text-gray-500 hover:text-blue-700 font-bold mb-8 transition-colors bg-white px-4 py-2 rounded-full shadow-sm border border-gray-100 hover:shadow-md"
                >
                    <ArrowLeft size={18} /> Back to Forum
                </Link>

                <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden relative">
                    <div className="h-1.5 w-full bg-gradient-to-r from-blue-500 to-indigo-600 absolute top-0 left-0"></div>

                    <div className="p-6 md:p-10">
                        <h1 className="text-3xl md:text-4xl font-extrabold text-gray-900 mb-3 tracking-tight">Start a New Discussion</h1>
                        <p className="text-gray-500 font-medium mb-10 text-lg">Got a question? Want to share an insight? Publish it to the community.</p>

                        {error && (
                            <div role="alert" className="bg-red-50 text-red-600 p-4 rounded-xl mb-8 border border-red-100 font-bold">
                                {error}
                            </div>
                        )}

                        <form onSubmit={handleSubmit} className="space-y-8">
                            <div className="group">
                                <div className="flex justify-between items-center mb-2">
                                    <label htmlFor="title" className="block text-sm font-bold text-gray-700 uppercase tracking-wide">
                                        Discussion Title <span className="text-red-500">*</span>
                                    </label>
                                    <span className={`text-xs font-semibold ${titleInvalid ? "text-red-600" : "text-gray-400"}`}>
                                        {formData.title.length} / {DISCUSSION_LIMITS.MAX_TITLE_LENGTH}
                                    </span>
                                </div>
                                <input
                                    type="text"
                                    id="title"
                                    name="title"
                                    required
                                    minLength={DISCUSSION_LIMITS.MIN_TITLE_LENGTH}
                                    maxLength={DISCUSSION_LIMITS.MAX_TITLE_LENGTH}
                                    value={formData.title}
                                    onChange={handleChange}
                                    placeholder="e.g., Best practices for teaching mathematics online?"
                                    className="relative w-full px-5 py-4 bg-gray-50 hover:bg-white border text-lg border-gray-200 rounded-xl focus:ring-0 focus:border-blue-500 focus:bg-white transition-colors duration-300 shadow-inner"
                                />
                                {titleInvalid && (
                                    <p className="mt-1.5 text-xs font-medium text-red-600">
                                        Title must be at least {DISCUSSION_LIMITS.MIN_TITLE_LENGTH} characters.
                                    </p>
                                )}
                            </div>

                            <div className="group">
                                <label htmlFor="category" className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wide">
                                    Category <span className="text-red-500">*</span>
                                </label>
                                <div className="relative">
                                    <select
                                        id="category"
                                        name="category"
                                        required
                                        value={formData.category}
                                        onChange={handleChange}
                                        className="relative w-full px-5 py-4 bg-gray-50 hover:bg-white border text-lg border-gray-200 rounded-xl focus:ring-0 focus:border-blue-500 focus:bg-white transition-colors duration-300 shadow-inner appearance-none cursor-pointer"
                                    >
                                        {allowedCategories.map(cat => (
                                            <option key={cat} value={cat} className="text-gray-900">
                                                {getCategoryDisplayLabel(cat)}
                                            </option>
                                        ))}
                                    </select>
                                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-6 text-gray-500">
                                        <svg className="fill-current h-4 w-4" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z" /></svg>
                                    </div>
                                </div>
                            </div>

                            <div className="group">
                                <div className="flex justify-between items-center mb-2">
                                    <label htmlFor="content" className="block text-sm font-bold text-gray-700 uppercase tracking-wide">
                                        Details <span className="text-red-500">*</span>
                                    </label>
                                    <span className={`text-xs font-semibold ${contentInvalid ? "text-red-600" : "text-gray-400"}`}>
                                        {formData.content.length} / {DISCUSSION_LIMITS.MAX_CONTENT_LENGTH}
                                    </span>
                                </div>
                                <textarea
                                    id="content"
                                    name="content"
                                    required
                                    rows={8}
                                    minLength={DISCUSSION_LIMITS.MIN_CONTENT_LENGTH}
                                    maxLength={DISCUSSION_LIMITS.MAX_CONTENT_LENGTH}
                                    value={formData.content}
                                    onChange={handleChange}
                                    placeholder="Explain your topic, question, or thought in detail..."
                                    className="relative w-full px-5 py-4 bg-gray-50 hover:bg-white border text-lg border-gray-200 rounded-xl focus:ring-0 focus:border-blue-500 focus:bg-white transition-colors duration-300 shadow-inner resize-y"
                                />
                                {contentInvalid && (
                                    <p className="mt-1.5 text-xs font-medium text-red-600">
                                        Details must be at least {DISCUSSION_LIMITS.MIN_CONTENT_LENGTH} characters.
                                    </p>
                                )}
                                <p className="text-xs font-semibold text-gray-400 mt-3 text-right uppercase tracking-wider">
                                    Markdown and HTML are not currently supported. Plain text only.
                                </p>
                            </div>

                            <div className="pt-8 border-t border-gray-100 flex justify-end gap-4 mt-10">
                                <button
                                    type="button"
                                    onClick={() => router.back()}
                                    disabled={loading}
                                    className="px-8 py-3.5 text-gray-600 font-bold hover:bg-gray-100 hover:text-gray-900 rounded-full transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={loading || !isFormValid}
                                    className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:from-blue-300 disabled:to-indigo-300 text-white px-10 py-3.5 rounded-full font-bold transition-all shadow-md hover:shadow-lg disabled:shadow-none"
                                >
                                    {loading ? (
                                        <>
                                            <Loader2 className="animate-spin w-5 h-5" />
                                            Publishing...
                                        </>
                                    ) : (
                                        <>
                                            <MessageSquarePlus className="w-5 h-5" />
                                            Publish Topic
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
}
