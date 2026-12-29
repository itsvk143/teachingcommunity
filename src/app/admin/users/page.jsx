'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  LayoutDashboard,
  Users,
  Search,
  ShieldBan,
  ShieldCheck,
  Mail,
  ShieldAlert,
  GraduationCap,
  Briefcase,
  Crown,
  BookOpen,
} from 'lucide-react';

export default function AdminUsersPage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [suspendedFilter, setSuspendedFilter] = useState('all');
  const [actionUserId, setActionUserId] = useState('');

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/admin/login');
    }
  }, [status, router]);

  const fetchUsers = useCallback(async () => {
    if (session?.user?.role !== 'admin') return;
    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams();
      if (searchTerm.trim()) params.set('q', searchTerm.trim());
      if (roleFilter !== 'all') params.set('role', roleFilter);
      if (suspendedFilter !== 'all') params.set('suspended', suspendedFilter);

      const res = await fetch(`/api/admin/users?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load users');
      }
      setUsers(Array.isArray(data.users) ? data.users : []);
    } catch (err) {
      setError(err.message || 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, [session?.user?.role, searchTerm, roleFilter, suspendedFilter]);

  useEffect(() => {
    if (status === 'authenticated' && session?.user?.role === 'admin') {
      fetchUsers();
    }
  }, [status, session?.user?.role, fetchUsers]);

  const handleSuspendAction = async (userId, duration) => {
    setActionUserId(userId);
    setFeedback('');
    setError('');
    try {
      const res = await fetch(`/api/admin/users/${userId}/suspend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ duration }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update suspension status');
      }
      setFeedback(data.message || 'User status updated');
      await fetchUsers();
    } catch (err) {
      setError(err.message || 'Action failed');
    } finally {
      setActionUserId('');
    }
  };

  if (status === 'loading') {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  if (session?.user?.role !== 'admin') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <h1 className="text-2xl font-bold text-red-600">Access Denied</h1>
        <p>You must be an admin to view this page.</p>
        <Link href="/" className="text-blue-600 hover:underline">
          Return Home
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 flex">
      <aside className="hidden md:flex w-64 flex-col bg-slate-900 text-white min-h-screen fixed left-0 top-0 bottom-0 z-10 pt-20">
        <div className="px-6 pb-6">
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <LayoutDashboard className="text-blue-400" />
            Admin
          </h2>
        </div>
        <nav className="flex-1 px-4 space-y-2 overflow-y-auto">
          <NavLink href="/admin" icon={<LayoutDashboard size={20} />}>Dashboard</NavLink>
          <NavLink href="/admin/users" active icon={<Users size={20} />}>Manage Users</NavLink>
          <NavLink href="/admin/messages" icon={<Mail size={20} />}>Global Inbox</NavLink>
          <NavLink href="/admin/discussions" icon={<ShieldAlert size={20} />}>Discussion Moderation</NavLink>
          <NavLink href="/teachersadmin" icon={<GraduationCap size={20} />}>Manage Teachers</NavLink>
          <NavLink href="/nonteachersadmin" icon={<Users size={20} />}>Manage Non Teachers</NavLink>
          <NavLink href="/admin/vacancies" icon={<Briefcase size={20} />}>Manage Vacancies</NavLink>
          <NavLink href="/admin/coaching" icon={<Crown size={20} />}>Manage Coaching</NavLink>
          <NavLink href="/admin/consultants" icon={<Briefcase size={20} />}>Manage Consultants</NavLink>
          <NavLink href="/admin/parents" icon={<Users size={20} />}>Manage Parents</NavLink>
          <NavLink href="/admin/students" icon={<GraduationCap size={20} />}>Manage Students</NavLink>
          <NavLink href="/admin/hometuition" icon={<BookOpen size={20} />}>Manage Home Tuition</NavLink>
        </nav>
      </aside>

      <main className="flex-1 md:ml-64 p-4 md:p-8 pt-24 min-h-screen overflow-x-hidden w-full">
        <div className="max-w-7xl mx-auto space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-800 flex items-center gap-3">
                <Users className="text-blue-600" />
                User Management Console
              </h1>
              <p className="text-gray-500 mt-1">
                Search platform accounts, inspect verification status, and manage account suspensions.
              </p>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by name or email..."
                className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter by role"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
            >
              <option value="all">All Roles</option>
              <option value="teacher">Teacher</option>
              <option value="non-teacher">Non-Teacher</option>
              <option value="coaching">Coaching</option>
              <option value="school">School</option>
              <option value="consultant">Consultant</option>
              <option value="parent">Parent</option>
              <option value="student">Student</option>
              <option value="hr">HR</option>
              <option value="user">Basic User</option>
              <option value="admin">Admin</option>
            </select>

            <select
              value={suspendedFilter}
              onChange={(e) => setSuspendedFilter(e.target.value)}
              aria-label="Filter by suspension status"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="false">Active Only</option>
              <option value="true">Suspended Only</option>
            </select>
          </div>

          {error && (
            <div role="alert" className="bg-red-50 text-red-700 p-4 rounded-lg border border-red-200 text-sm">
              {error}
            </div>
          )}
          {feedback && (
            <div role="status" className="bg-green-50 text-green-800 p-4 rounded-lg border border-green-200 text-sm">
              {feedback}
            </div>
          )}

          <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-gray-50 border-b border-gray-200 text-gray-600">
                  <tr>
                    <th className="px-6 py-4 font-semibold">User</th>
                    <th className="px-6 py-4 font-semibold">Role</th>
                    <th className="px-6 py-4 font-semibold">Email Verified</th>
                    <th className="px-6 py-4 font-semibold">Account Status</th>
                    <th className="px-6 py-4 font-semibold text-right">Moderation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {loading ? (
                    <tr>
                      <td colSpan="5" className="px-6 py-10 text-center text-gray-500">
                        Loading users...
                      </td>
                    </tr>
                  ) : users.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="px-6 py-10 text-center text-gray-500">
                        No matching users found.
                      </td>
                    </tr>
                  ) : (
                    users.map((u) => {
                      const isSelf = String(u._id) === String(session?.user?.id);
                      const isSuspended = Boolean(u.isSuspended);
                      const busy = actionUserId === String(u._id);
                      return (
                        <tr key={u._id} className="hover:bg-gray-50">
                          <td className="px-6 py-4">
                            <div className="font-semibold text-gray-900">{u.name || 'Unnamed User'}</div>
                            <div className="text-xs text-gray-500">{u.email}</div>
                          </td>
                          <td className="px-6 py-4">
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-100 uppercase">
                              {u.role || 'user'}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            {u.emailVerified === false ? (
                              <span className="text-xs font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                                Pending
                              </span>
                            ) : (
                              <span className="text-xs font-medium text-green-700 bg-green-50 px-2 py-0.5 rounded border border-green-200">
                                Verified
                              </span>
                            )}
                          </td>
                          <td className="px-6 py-4">
                            {isSuspended ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 bg-red-50 px-2.5 py-1 rounded-full border border-red-200">
                                <ShieldBan className="w-3.5 h-3.5" />
                                {u.suspensionEndDate
                                  ? `Suspended until ${new Date(u.suspensionEndDate).toLocaleDateString()}`
                                  : 'Permanently Suspended'}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700 bg-green-50 px-2.5 py-1 rounded-full border border-green-200">
                                <ShieldCheck className="w-3.5 h-3.5" /> Active
                              </span>
                            )}
                          </td>
                          <td className="px-6 py-4 text-right space-x-2">
                            {isSelf || u.role === 'admin' ? (
                              <span className="text-xs text-gray-400 italic">Protected</span>
                            ) : isSuspended ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleSuspendAction(u._id, 'lift')}
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-green-600 text-white hover:bg-green-700 disabled:opacity-60"
                              >
                                Lift Suspension
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleSuspendAction(u._id, '1week')}
                                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-100 text-amber-800 hover:bg-amber-200 disabled:opacity-60"
                                >
                                  Suspend 7d
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleSuspendAction(u._id, 'permanent')}
                                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-600 text-white hover:bg-red-700 disabled:opacity-60"
                                >
                                  Ban
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function NavLink({ href, children, icon, active = false }) {
  return (
    <Link
      href={href}
      className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
        active ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
      }`}
    >
      {icon}
      <span className="font-medium">{children}</span>
    </Link>
  );
}
