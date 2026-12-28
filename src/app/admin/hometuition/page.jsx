'use client';

import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Trash2, Edit, Search, BookOpen } from 'lucide-react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import ConfirmDialog from '@/components/ui/ConfirmDialog';

export default function AdminHomeTuition() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login');
    } else if (status === 'authenticated') {
      if (session.user.role !== 'admin') {
        router.push('/dashboard');
      } else {
        fetchPosts();
      }
    }
  }, [status, session]);

  const fetchPosts = async () => {
    try {
      // Fetch ALL posts (assuming API returns all if no specific query or if we handle it)
      const res = await fetch('/api/hometuition');
      const data = await res.json();
      if (Array.isArray(data)) {
        setPosts(data);
      }
    } catch (error) {
      console.error('Failed to fetch home tuitions:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleModeration = async (id, currentApproved) => {
    const nextApproved = currentApproved === false;
    try {
      const res = await fetch(`/api/hometuition/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isApproved: nextApproved }),
      });
      if (res.ok) {
        setPosts((prev) =>
          prev.map((p) => (p._id === id ? { ...p, isApproved: nextApproved } : p))
        );
        toast.success(nextApproved ? 'Post published' : 'Post unpublished');
      } else {
        toast.error('Failed to update moderation status');
      }
    } catch (error) {
      console.error('Error updating moderation status:', error);
      toast.error('Failed to update moderation status');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTargetId) return;
    setIsDeleting(true);

    try {
      const res = await fetch(`/api/hometuition/${deleteTargetId}`, { method: 'DELETE' });
      if (res.ok) {
        setPosts(prev => prev.filter(p => p._id !== deleteTargetId));
        toast.success('Post deleted');
        setDeleteTargetId(null);
      } else {
        toast.error('Failed to delete post');
      }
    } catch (error) {
      console.error('Error deleting post:', error);
      toast.error('Failed to delete post');
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredPosts = posts.filter(post =>
    (post.subject && post.subject.toLowerCase().includes(search.toLowerCase())) ||
    (post.classGrade && post.classGrade.toLowerCase().includes(search.toLowerCase())) ||
    (post.location && post.location.toLowerCase().includes(search.toLowerCase())) ||
    (post.role && post.role.toLowerCase().includes(search.toLowerCase()))
  );

  if (loading) return <div className="p-10 text-center">Loading Home Tuitions...</div>;

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center">
              <BookOpen className="w-8 h-8 mr-3 text-indigo-600" />
              Manage Home Tuitions
            </h1>
            <p className="text-sm text-gray-500 mt-1">New tuition listings publish automatically. Admins can unpublish or delete posts anytime.</p>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input
              type="text"
              placeholder="Search subject, class, location..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10 pr-4 py-2 border rounded-full shadow-sm focus:ring-2 focus:ring-indigo-500 w-80"
            />
          </div>
        </div>

        <div className="bg-white rounded-xl shadow border overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Posted Date</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Role</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Subject & Class</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Location</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Posted By</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredPosts.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-6 py-10 text-center text-gray-500">
                    No home tuition posts found.
                  </td>
                </tr>
              ) : (
                filteredPosts.map((post) => (
                  <tr key={post._id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {new Date(post.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      <span className={`px-2 py-1 text-xs font-semibold rounded-full ${post.role === 'Parent' ? 'bg-orange-100 text-orange-800' : 'bg-teal-100 text-teal-800'}`}>
                        {post.role}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">{post.subject}</div>
                      <div className="text-xs text-gray-500">{post.classGrade}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {post.location}, {post.city}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      <div className="font-medium text-gray-900">{post.name}</div>
                      <div className="text-xs text-gray-400">{post.userEmail}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <button
                        type="button"
                        onClick={() => handleToggleModeration(post._id, post.isApproved)}
                        className={`px-3 py-1 rounded-full text-xs font-bold border ${
                          post.isApproved !== false
                            ? 'bg-green-100 text-green-700 border-green-200'
                            : 'bg-yellow-100 text-yellow-700 border-yellow-200'
                        }`}
                      >
                        {post.isApproved !== false ? 'Published' : 'Unpublished'}
                      </button>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <div className="flex items-center justify-end gap-3">
                        <Link href={`/hometuition/${post._id}/edit`}>
                          <button className="text-blue-600 hover:text-blue-900" title="Edit">
                            <Edit className="w-5 h-5" />
                          </button>
                        </Link>
                        <button
                          type="button"
                          onClick={() => setDeleteTargetId(post._id)}
                          className="text-red-600 hover:text-red-900"
                          title="Delete"
                          aria-label="Delete post"
                        >
                          <Trash2 className="w-5 h-5" />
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
        title="Delete Home Tuition Post"
        description="Are you sure you want to delete this home tuition listing? This action cannot be undone."
        confirmLabel="Delete Post"
        busy={isDeleting}
        onCancel={() => setDeleteTargetId(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
