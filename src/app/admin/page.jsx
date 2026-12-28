'use client';

import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  Briefcase,
  GraduationCap,
  LayoutDashboard,
  Crown,
  BookOpen,
  Mail,
  Menu,
  X,
  ShieldAlert,
} from 'lucide-react';

export default function AdminDashboard() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState('');
  const [stats, setStats] = useState({
    teachers: 0,
    nonTeachers: 0,
    vacancies: 0,
    coachings: 0,
    hometuition: 0,
    consultants: 0,
  });

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/admin/login');
    }
  }, [status, router]);

  useEffect(() => {
    if (status !== 'authenticated' || session?.user?.role !== 'admin') {
      return;
    }

    let cancelled = false;
    async function fetchStats() {
      try {
        setStatsLoading(true);
        setStatsError('');
        const res = await fetch('/api/admin/stats');
        const data = await res.json();

        if (!cancelled && res.ok) {
          setStats({
            teachers: data.teachers || 0,
            nonTeachers: data.nonTeachers || 0,
            vacancies: data.vacancies || 0,
            coachings: data.coachings || 0,
            hometuition: data.hometuition || 0,
            consultants: data.consultants || 0,
          });
        } else if (!cancelled && !res.ok) {
          setStatsError(data.error || 'Failed to load admin statistics');
        }
      } catch (e) {
        console.error('Failed to fetch stats', e);
        if (!cancelled) setStatsError('Failed to load admin statistics');
      } finally {
        if (!cancelled) setStatsLoading(false);
      }
    }
    fetchStats();
    return () => {
      cancelled = true;
    };
  }, [status, session]);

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

  const sidebarLinks = (
    <>
      <NavLink href="/admin" active icon={<LayoutDashboard size={20} />}>Dashboard</NavLink>
      <NavLink href="/admin/users" icon={<Users size={20} />}>Manage Users</NavLink>
      <NavLink href="/admin/messages" icon={<Mail size={20} />}>Global Inbox</NavLink>
      <NavLink href="/admin/discussions" icon={<ShieldAlert size={20} />}>Discussion Moderation</NavLink>
      <NavLink href="/admin/library" icon={<BookOpen size={20} />}>Library Moderation</NavLink>
      <NavLink href="/teachersadmin" icon={<GraduationCap size={20} />}>Manage Teachers</NavLink>
      <NavLink href="/nonteachersadmin" icon={<Users size={20} />}>Manage Non Teachers</NavLink>
      <NavLink href="/admin/vacancies" icon={<Briefcase size={20} />}>Manage Vacancies</NavLink>
      <NavLink href="/admin/coaching" icon={<Crown size={20} />}>Manage Coaching</NavLink>
      <NavLink href="/admin/consultants" icon={<Briefcase size={20} />}>Manage Consultants</NavLink>
      <NavLink href="/admin/parents" icon={<Users size={20} />}>Manage Parents</NavLink>
      <NavLink href="/admin/students" icon={<GraduationCap size={20} />}>Manage Students</NavLink>
      <NavLink href="/admin/hometuition" icon={<BookOpen size={20} />}>Manage Home Tuition</NavLink>
    </>
  );

  return (
    <div className="min-h-screen bg-gray-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-64 flex-col bg-slate-900 text-white min-h-screen fixed left-0 top-0 bottom-0 z-10 pt-20">
        <div className="px-6 pb-6">
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <LayoutDashboard className="text-blue-400" />
            Admin
          </h2>
        </div>
        <nav className="flex-1 px-4 space-y-2 overflow-y-auto">{sidebarLinks}</nav>
        <div className="p-4 border-t border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center text-xs font-bold">
              {session?.user?.name?.[0] || 'A'}
            </div>
            <div>
              <p className="text-sm font-medium">{session?.user?.name}</p>
              <p className="text-xs text-slate-400">Admin</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-64 bg-slate-900 text-white flex flex-col min-h-screen pt-6">
            <div className="px-6 pb-4 flex items-center justify-between">
              <h2 className="text-xl font-bold flex items-center gap-2">
                <LayoutDashboard className="text-blue-400" />
                Admin
              </h2>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close admin menu"
                className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800"
              >
                <X size={20} />
              </button>
            </div>
            <nav className="flex-1 px-4 space-y-2 overflow-y-auto">{sidebarLinks}</nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 md:ml-64 p-8 pt-24">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-between mb-8">
            <h1 className="text-3xl font-bold text-gray-800">Dashboard Overview</h1>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open admin navigation"
              className="md:hidden inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium"
            >
              <Menu size={18} /> Menu
            </button>
          </div>

          {statsError && (
            <div className="mb-6 p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {statsError}
            </div>
          )}

          {/* Stats Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
            <StatCard title="Total Teachers" value={statsLoading ? '...' : stats.teachers} icon={<GraduationCap className="text-blue-600" />} color="bg-blue-50 border-blue-200" />
            <StatCard title="Non-Teaching Staff" value={statsLoading ? '...' : stats.nonTeachers} icon={<Users className="text-teal-600" />} color="bg-teal-50 border-teal-200" />
            <StatCard title="Active Vacancies" value={statsLoading ? '...' : stats.vacancies} icon={<Briefcase className="text-green-600" />} color="bg-green-50 border-green-200" />
            <StatCard title="Coaching Institutes" value={statsLoading ? '...' : stats.coachings} icon={<Crown className="text-purple-600" />} color="bg-purple-50 border-purple-200" />
            <StatCard title="Job Consultants" value={statsLoading ? '...' : stats.consultants} icon={<Briefcase className="text-indigo-600" />} color="bg-indigo-50 border-indigo-200" />
            <StatCard title="Home Tuitions" value={statsLoading ? '...' : stats.hometuition} icon={<BookOpen className="text-orange-600" />} color="bg-orange-50 border-orange-200" />
          </div>

          {/* Quick Actions */}
          <h2 className="text-xl font-bold text-gray-800 mb-6">Quick Actions</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <ActionCard
              title="Add New Teacher"
              description="Register a new teacher manually."
              href="/teachersadmin"
              buttonText="Go to Teachers"
            />
            <ActionCard
              title="Review Vacancies"
              description="Check and sort job listings."
              href="/admin/vacancies"
              buttonText="Manage Jobs"
            />
            <ActionCard
              title="Manage Users"
              description="Search accounts and manage suspensions."
              href="/admin/users"
              buttonText="Manage Users"
            />
            <ActionCard
              title="Global Inbox & Inquiries"
              description="Read direct messages and /contact submissions."
              href="/admin/messages"
              buttonText="View Inbox & Inquiries"
            />
            <ActionCard
              title="Discussion Moderation"
              description="Review and dismiss reported forum posts."
              href="/admin/discussions"
              buttonText="Moderate Reports"
            />
            <ActionCard
              title="View Home Tuition"
              description="See latest student requirements."
              href="/hometuition"
              buttonText="View List"
            />
            <ActionCard
              title="Manage Coaching"
              description="Approve or edit coaching institutes."
              href="/admin/coaching"
              buttonText="Go to Coaching"
            />
            <ActionCard
              title="Manage Consultants"
              description="Approve or edit job consultants."
              href="/admin/consultants"
              buttonText="Go to Consultants"
            />
            <ActionCard
              title="Manage Non Teachers"
              description="Profiles of non-teaching staff."
              href="/nonteachersadmin"
              buttonText="Go to Non-Teachers"
            />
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

function StatCard({ title, value, icon, color }) {
  return (
    <div className={`p-6 rounded-xl border ${color} shadow-sm flex items-center gap-4`}>
      <div className="p-3 bg-white rounded-lg shadow-sm">{icon}</div>
      <div>
        <p className="text-sm text-gray-600 font-medium">{title}</p>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
      </div>
    </div>
  );
}

function ActionCard({ title, description, href, buttonText }) {
  return (
    <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition">
      <h3 className="text-lg font-bold text-gray-900 mb-2">{title}</h3>
      <p className="text-gray-600 mb-4 text-sm">{description}</p>
      <Link
        href={href}
        className="text-blue-600 font-medium hover:underline text-sm flex items-center gap-1"
      >
        {buttonText} &rarr;
      </Link>
    </div>
  );
}
