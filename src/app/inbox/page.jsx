'use client';

import { useState, useEffect, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Mail, MailOpen, Trash2, ArrowLeft, Send, X, Reply } from 'lucide-react';
import Link from 'next/link';

export default function InboxPage() {
    const { data: session, status } = useSession();
    const router = useRouter();
    const [messages, setMessages] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedMessage, setSelectedMessage] = useState(null);

    // Reply states
    const [isReplying, setIsReplying] = useState(false);
    const [replyContent, setReplyContent] = useState('');
    const [sendingReply, setSendingReply] = useState(false);
    const [replyStatus, setReplyStatus] = useState({ type: '', message: '' });
    const [inboxError, setInboxError] = useState('');
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const replyTextareaRef = useRef(null);

    useEffect(() => {
        if (!isReplying) return;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                setIsReplying(false);
            }
        };
        document.addEventListener('keydown', onKeyDown);
        setTimeout(() => replyTextareaRef.current?.focus(), 0);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [isReplying]);

    useEffect(() => {
        if (status === 'unauthenticated') {
            router.push('/login');
        } else if (status === 'authenticated') {
            fetchMessages();
        }
    }, [status, router]);

    const fetchMessages = async () => {
        setInboxError('');
        try {
            const res = await fetch('/api/messages');
            const data = await res.json();
            if (res.ok) {
                setMessages(data);
            } else {
                setInboxError(data?.error || 'Failed to load messages.');
            }
        } catch {
            setInboxError('Failed to load messages. Please refresh.');
        } finally {
            setLoading(false);
        }
    };

    const handleOpenMessage = async (msg) => {
        setSelectedMessage(msg);
        setConfirmDeleteId(null);
        if (!msg.read) {
            try {
                await fetch(`/api/messages/${msg._id}`, { method: 'PATCH' });
                // Update local state to show it's read
                setMessages(messages.map(m => m._id === msg._id ? { ...m, read: true } : m));
            } catch (error) {
                console.error("Failed to mark as read:", error);
            }
        }
    };

    const handleDeleteMessage = async (id, e) => {
        e?.stopPropagation();
        setInboxError('');
        try {
            const res = await fetch(`/api/messages/${id}`, { method: 'DELETE' });
            if (res.ok) {
                setMessages(messages.filter(m => m._id !== id));
                setConfirmDeleteId(null);
                if (selectedMessage?._id === id) {
                    setSelectedMessage(null);
                }
            } else {
                const data = await res.json().catch(() => null);
                setInboxError(data?.error || 'Failed to delete message.');
            }
        } catch {
            setInboxError('Failed to delete message.');
        }
    };

    const handleSendReply = async (e) => {
        e.preventDefault();
        if (!replyContent.trim() || !selectedMessage) return;

        setSendingReply(true);
        setReplyStatus({ type: '', message: '' });

        try {
            const res = await fetch('/api/messages', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    receiverEmail: selectedMessage.senderEmail || 'unknown@example.com', // From the updated populated field
                    subject: selectedMessage.subject.startsWith('Re:') ? selectedMessage.subject : `Re: ${selectedMessage.subject}`,
                    content: replyContent,
                    replyToMessageId: selectedMessage._id
                }),
            });

            if (res.ok) {
                setReplyStatus({ type: 'success', message: 'Reply sent successfully!' });
                setReplyContent('');
                setTimeout(() => {
                    setIsReplying(false);
                    setReplyStatus({ type: '', message: '' });
                }, 2000);
            } else {
                const data = await res.json();
                setReplyStatus({ type: 'error', message: data.error || 'Failed to send reply.' });
            }
        } catch (error) {
            setReplyStatus({ type: 'error', message: 'An unexpected error occurred.' });
        } finally {
            setSendingReply(false);
        }
    };

    if (status === 'loading' || loading) {
        return (
            <div className="min-h-screen bg-gray-50 flex justify-center items-center py-20 px-4">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
            </div>
        );
    }

    if (!session?.user) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center py-12 px-4">
                <div className="bg-white p-8 rounded-xl shadow-sm border border-gray-100 max-w-md w-full text-center">
                    <h2 className="text-2xl font-bold text-gray-900 mb-4">Access Denied</h2>
                    <p className="text-gray-600 mb-6">Please log in to view your Inbox.</p>
                    <button onClick={() => router.push('/dashboard')} className="px-6 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700">Go to Dashboard</button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50 font-sans">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">

                <div className="flex items-center gap-4 mb-6">
                    <Link href="/dashboard" aria-label="Back to dashboard" className="p-2 border border-gray-200 rounded-lg hover:bg-gray-100 transition-colors bg-white">
                        <ArrowLeft className="w-5 h-5 text-gray-600" aria-hidden="true" />
                    </Link>
                    <div>
                        <h1 className="text-3xl font-extrabold text-gray-900">Your Inbox</h1>
                        <p className="text-gray-600 mt-1">Review messages and job offers from institutions.</p>
                    </div>
                </div>

                {inboxError && (
                    <div role="alert" className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm font-medium">
                        {inboxError}
                    </div>
                )}

                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden min-h-[600px] flex flex-col md:flex-row">

                    {/* Left / Top side: Message List */}
                    <div className={`w-full md:w-1/3 border-r border-gray-100 flex flex-col ${selectedMessage ? 'hidden md:flex' : 'flex'}`}>
                        <div className="p-4 bg-gray-50 border-b border-gray-100 flex justify-between items-center shrink-0">
                            <h2 className="font-bold text-gray-700">Messages ({messages.length})</h2>
                        </div>

                        <div className="flex-1 overflow-y-auto">
                            {messages.length === 0 ? (
                                <div className="p-8 text-center text-gray-400 mt-10">
                                    <Mail className="w-12 h-12 mx-auto mb-3 opacity-20" />
                                    <p>Your inbox is empty.</p>
                                </div>
                            ) : (
                                <ul className="divide-y divide-gray-50" aria-label="Inbox messages">
                                    {messages.map((msg) => (
                                        <li key={msg._id}>
                                            <button
                                                type="button"
                                                onClick={() => handleOpenMessage(msg)}
                                                className={`w-full text-left p-4 cursor-pointer hover:bg-blue-50/50 transition-colors flex items-start gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${selectedMessage?._id === msg._id ? 'bg-blue-50 border-l-4 border-blue-600' : 'border-l-4 border-transparent'} ${!msg.read ? 'bg-white' : 'bg-gray-50/30'}`}
                                            >
                                                <div className="mt-1">
                                                    {!msg.read ? (
                                                        <div className="w-2 h-2 rounded-full bg-blue-600 mt-1.5" title="Unread"></div>
                                                    ) : (
                                                        <MailOpen className="w-4 h-4 text-gray-500 mt-0.5" aria-hidden="true" />
                                                    )}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex justify-between items-baseline mb-1">
                                                        <p className={`text-sm truncate pr-2 ${!msg.read ? 'font-bold text-gray-900' : 'font-medium text-gray-700'}`}>
                                                            {msg.senderName}
                                                        </p>
                                                        <span className="text-[11px] text-gray-500 whitespace-nowrap">
                                                            {new Date(msg.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                                        </span>
                                                    </div>
                                                    <p className={`text-sm truncate ${!msg.read ? 'font-semibold text-gray-800' : 'text-gray-600'}`}>
                                                        {msg.subject}
                                                    </p>
                                                </div>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>

                    {/* Right / Bottom side: Message Viewer */}
                    <div className={`w-full md:w-2/3 bg-white flex flex-col ${!selectedMessage ? 'hidden md:flex' : 'flex'}`}>
                        {selectedMessage ? (
                            <div className="flex flex-col h-full animate-in fade-in duration-300">
                                {/* Header for View */}
                                <div className="p-6 border-b border-gray-100 flex flex-wrap justify-between items-start gap-3">
                                    <div className="flex gap-4 min-w-0">
                                        <button type="button" aria-label="Back to messages list" className="md:hidden p-2 -ml-2 hover:bg-gray-100 rounded-lg text-gray-600" onClick={() => setSelectedMessage(null)}>
                                            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
                                        </button>
                                        <div className="min-w-0">
                                            <h2 className="text-2xl font-bold text-gray-900 mb-2 break-words">{selectedMessage.subject}</h2>
                                            <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
                                                <span className="font-semibold px-2 flex items-center gap-1.5 py-1 bg-gray-100 rounded-md">
                                                    <Building2Icon role={selectedMessage.senderRole} />
                                                    {selectedMessage.senderName}
                                                </span>
                                                <span className="text-gray-400">&bull;</span>
                                                <span>{new Date(selectedMessage.createdAt).toLocaleString()}</span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                        {/* Reply Button */}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setIsReplying(true);
                                                setReplyStatus({ type: '', message: '' });
                                                setReplyContent('');
                                            }}
                                            className="p-2 text-blue-700 hover:bg-blue-50 rounded-lg transition-colors flex items-center gap-2 text-sm font-medium"
                                            title="Reply to Message"
                                            aria-label="Reply to Message"
                                        >
                                            <Reply className="w-4 h-4" aria-hidden="true" /> <span className="hidden sm:inline">Reply</span>
                                        </button>
                                        {/* Delete Button */}
                                        {confirmDeleteId === selectedMessage._id ? (
                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={(e) => handleDeleteMessage(selectedMessage._id, e)}
                                                    className="px-3 py-1.5 bg-red-600 text-white hover:bg-red-700 rounded-lg text-xs font-semibold"
                                                >
                                                    Confirm Delete
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setConfirmDeleteId(null)}
                                                    className="px-2 py-1.5 text-gray-600 hover:bg-gray-100 rounded-lg text-xs font-medium"
                                                >
                                                    Cancel
                                                </button>
                                            </div>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => setConfirmDeleteId(selectedMessage._id)}
                                                className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors flex items-center gap-2 text-sm font-medium"
                                                title="Delete Message"
                                                aria-label="Delete Message"
                                            >
                                                <Trash2 className="w-4 h-4" aria-hidden="true" /> <span className="hidden sm:inline">Delete</span>
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* Body for View */}
                                <div className="p-8 flex-1 overflow-y-auto">
                                    <div className="prose prose-blue max-w-none text-gray-700 whitespace-pre-wrap leading-relaxed">
                                        {selectedMessage.content}
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="flex-1 flex flex-col items-center justify-center text-gray-400 p-8">
                                <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mb-4 border border-gray-100">
                                    <Mail className="w-8 h-8 text-gray-300" />
                                </div>
                                <p className="text-lg font-medium">Select a message to read</p>
                                <p className="text-sm mt-1">Offers and messages will appear here.</p>
                            </div>
                        )}
                    </div>

                </div>
            </div>

            {/* Reply Modal */}
            {isReplying && selectedMessage && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="inbox-reply-modal-title"
                    className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50"
                >
                    <div className="bg-white rounded-2xl p-6 md:p-8 max-w-2xl w-full shadow-2xl relative animate-in fade-in zoom-in-95 duration-200">
                        <button
                            type="button"
                            onClick={() => setIsReplying(false)}
                            aria-label="Close reply dialog"
                            className="absolute right-4 top-4 p-2 text-gray-500 hover:bg-gray-100 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                            <X className="w-5 h-5" aria-hidden="true" />
                        </button>

                        <h2 id="inbox-reply-modal-title" className="text-2xl font-bold text-gray-900 mb-6 flex items-center gap-2 pr-8">
                            <Reply className="text-blue-600 w-6 h-6" aria-hidden="true" />
                            Reply to {selectedMessage.senderName}
                        </h2>

                        {replyStatus.message && (
                            <div role={replyStatus.type === 'error' ? 'alert' : 'status'} className={`p-4 rounded-lg mb-6 ${replyStatus.type === 'success' ? 'bg-green-50 text-green-800 border border-green-200' : 'bg-red-50 text-red-800 border border-red-200'}`}>
                                {replyStatus.message}
                            </div>
                        )}

                        <form onSubmit={handleSendReply}>
                            <div className="space-y-4">
                                <div>
                                    <label htmlFor="inbox-reply-to" className="block text-sm font-medium text-gray-700 mb-1">Replying To</label>
                                    <input
                                        id="inbox-reply-to"
                                        type="text"
                                        className="w-full px-4 py-3 rounded-lg border border-gray-200 bg-gray-50 text-gray-600 font-medium"
                                        value={selectedMessage.senderEmail || 'Unknown Email'}
                                        disabled
                                    />
                                </div>
                                <div>
                                    <label htmlFor="inbox-reply-subject" className="block text-sm font-medium text-gray-700 mb-1">Subject</label>
                                    <input
                                        id="inbox-reply-subject"
                                        type="text"
                                        className="w-full px-4 py-3 rounded-lg border border-gray-200 bg-gray-50 text-gray-600 font-medium"
                                        value={selectedMessage.subject.startsWith('Re:') ? selectedMessage.subject : `Re: ${selectedMessage.subject}`}
                                        disabled
                                    />
                                </div>
                                <div>
                                    <label htmlFor="inbox-reply-content" className="block text-sm font-medium text-gray-700 mb-1">Your Message</label>
                                    <textarea
                                        id="inbox-reply-content"
                                        ref={replyTextareaRef}
                                        required
                                        rows={6}
                                        className="w-full px-4 py-3 rounded-lg border border-gray-200 focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all resize-y min-h-[150px]"
                                        placeholder="Type your reply here..."
                                        value={replyContent}
                                        onChange={(e) => setReplyContent(e.target.value)}
                                        disabled={sendingReply || replyStatus.type === 'success'}
                                    />
                                </div>
                            </div>

                            <div className="mt-8 flex justify-end gap-3">
                                <button
                                    type="button"
                                    onClick={() => setIsReplying(false)}
                                    disabled={sendingReply}
                                    className="px-6 py-2.5 rounded-lg border border-gray-200 font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={sendingReply || replyStatus.type === 'success' || !replyContent.trim()}
                                    className="px-6 py-2.5 rounded-lg bg-blue-600 font-medium text-white hover:bg-blue-700 transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                                >
                                    {sendingReply ? (
                                        <>
                                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                            Sending...
                                        </>
                                    ) : (
                                        <>
                                            <Send className="w-4 h-4" /> Send Reply
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

// Simple helper for icon based on sender role
function Building2Icon({ role }) {
    if (role === 'coaching' || role === 'school') {
        return <svg className="w-3.5 h-3.5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 21h18" /><path d="M9 8h1" /><path d="M9 12h1" /><path d="M9 16h1" /><path d="M14 8h1" /><path d="M14 12h1" /><path d="M14 16h1" /><path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16" /></svg>;
    } else if (role === 'consultant') {
        return <svg className="w-3.5 h-3.5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
    }
    return <Send className="w-3.5 h-3.5" />;
}
