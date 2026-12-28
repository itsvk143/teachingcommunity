'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, BookOpen, ExternalLink, Search, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import ConfirmDialog from '@/components/ui/ConfirmDialog';

export default function AdminLibraryModerationPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/admin/login');
    } else if (status === 'authenticated' && session?.user?.role !== 'admin') {
      router.push('/dashboard');
    }
  }, [status, session, router]);

  useEffect(() => {
    if (status !== 'authenticated' || session?.user?.role !== 'admin') return;
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const res = await fetch('/api/library?includeUnapproved=1&limit=50');
        const data = await res.json();
        if (!cancelled && res.ok) {
          setResources(Array.isArray(data?.resources) ? data.resources : []);
        }
      } catch {
        if (!cancelled) toast.error('Failed to load library resources');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [status, session?.user?.role]);

  const filtered = useMemo(() => {
    if (!search.trim()) return resources;
    const q = search.toLowerCase();
    return resources.filter(
      (r) =>
        (r.title || '').toLowerCase().includes(q) ||
        (r.subject || '').toLowerCase().includes(q) ||
        (r.exam || '').toLowerCase().includes(q) ||
        (r.submittedByName || '').toLowerCase().includes(q)
    );
  }, [resources, search]);

  const handleToggleApproval = async (id, currentApproved) => {
    const nextApproved = currentApproved === false;
    try {
      const res = await fetch(`/api/library/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isApproved: nextApproved }),
      });
      if (!res.ok) throw new Error('Failed to update status');
      setResources((prev) =>
        prev.map((item) => (item._id === id ? { ...item, isApproved: nextApproved } : item))
      );
      toast.success(nextApproved ? 'Resource published' : 'Resource unpublished');
    } catch {
      toast.error('Failed to update moderation status');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTargetId) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/library/${deleteTargetId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      setResources((prev) => prev.filter((r) => r._id !== deleteTargetId));
      toast.success('Resource deleted');
      setDeleteTargetId(null);
    } catch {
      toast.error('Failed to delete resource');
    } finally {
      setIsDeleting(false);
    }
  };

  if (status === 'loading' || loading) {
    return <div className="min-h-screen flex items-center justify-center">Loading library resources...</div>;
  }

  if (session?.user?.role !== 'admin') {
    return <div className="p-8 text-red-600">Unauthorized</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Link
              href="/admin"
              className="inline-flex items-center text-sm text-gray-600 hover:text-gray-900 mb-2"
            >
              <ArrowLeft className="w-4 h-4 mr-1" /> Back to Admin
            </Link>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
              <BookOpen className="w-8 h-8 text-blue-600" />
              Manage Digital Library
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Review, publish/unpublish, or remove community-submitted study resources.
            </p>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, subject, contributor..."
              className="pl-9 pr-4 py-2 bg-white border border-gray-200 rounded-xl text-sm w-72 outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500 font-semibold">
              <tr>
                <th className="px-6 py-3 text-left">Title &amp; Type</th>
                <th className="px-6 py-3 text-left">Subject / Exam</th>
                <th className="px-6 py-3 text-left">Submitted By</th>
                <th className="px-6 py-3 text-left">Status</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-gray-500">
                    No library resources found.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item._id} className="hover:bg-gray-50">
                    <td className="px-6 py-4">
                      <p className="font-bold text-gray-900">{item.title}</p>
                      <span className="inline-block mt-1 px-2 py-0.5 text-xs rounded bg-blue-50 text-blue-700 font-medium">
                        {item.resourceType}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-gray-600">
                      <p>{item.subject || 'General'}</p>
                      {item.exam && <p className="text-xs text-gray-400">{item.exam}</p>}
                    </td>
                    <td className="px-6 py-4 text-gray-600">{item.submittedByName || 'Educator'}</td>
                    <td className="px-6 py-4">
                      <button
                        type="button"
                        onClick={() => handleToggleApproval(item._id, item.isApproved)}
                        className={`px-3 py-1 rounded-full text-xs font-bold border ${
                          item.isApproved !== false
                            ? 'bg-green-100 text-green-700 border-green-200'
                            : 'bg-yellow-100 text-yellow-700 border-yellow-200'
                        }`}
                      >
                        {item.isApproved !== false ? 'Published' : 'Unpublished'}
                      </button>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="inline-flex items-center gap-3">
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 hover:text-blue-800 inline-flex items-center gap-1 font-medium"
                        >
                          <ExternalLink className="w-4 h-4" /> Open
                        </a>
                        <button
                          type="button"
                          onClick={() => setDeleteTargetId(item._id)}
                          aria-label={`Delete ${item.title}`}
                          className="text-red-600 hover:text-red-800"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        title="Delete Library Resource"
        description="Are you sure you want to permanently remove this resource from the Digital Library?"
        confirmLabel="Delete Resource"
        busy={isDeleting}
        onCancel={() => setDeleteTargetId(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
