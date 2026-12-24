'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import {
  ArrowLeft,
  User,
  Phone,
  Mail,
  MapPin,
  Briefcase,
  GraduationCap,
  Download,
  Search,
  AlertCircle,
} from 'lucide-react';
import { isSafeHttpUrl } from '@/lib/imageUtils';

export default function VacancyApplicantsEmployerPage() {
  const params = useParams();
  const id = params?.id;
  const { data: session, status } = useSession();

  const [applicants, setApplicants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [vacancyTitle, setVacancyTitle] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');

  useEffect(() => {
    if (status === 'loading' || !id) return;
    if (status === 'unauthenticated') {
      setError('Please log in to view applicants.');
      setLoading(false);
      return;
    }

    let cancelled = false;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const [appRes, vacRes] = await Promise.all([
          fetch(`/api/vacancies/${id}/applicants`),
          fetch(`/api/vacancies/${id}`),
        ]);

        if (!appRes.ok) {
          const errData = await appRes.json().catch(() => ({}));
          throw new Error(
            appRes.status === 403
              ? 'You are not authorized to view applicants for this vacancy.'
              : errData.message || 'Failed to load applicants'
          );
        }

        const appData = await appRes.json();
        if (!cancelled) {
          setApplicants(Array.isArray(appData) ? appData : []);
        }

        if (vacRes.ok) {
          const vacData = await vacRes.json();
          if (!cancelled && vacData?.jobTitle) {
            setVacancyTitle(vacData.jobTitle);
          }
        }
      } catch (err) {
        if (!cancelled) setError(err.message || 'Failed to load applicants');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [id, status, session?.user?.id]);

  const filteredApplicants = useMemo(() => {
    return applicants.filter((app) => {
      const matchesType = typeFilter === 'All' || app.applicantType === typeFilter;
      if (!matchesType) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const name = (app.profile?.name || app.userId?.name || '').toLowerCase();
      const email = (app.userId?.email || '').toLowerCase();
      const city = (app.profile?.city || '').toLowerCase();
      return name.includes(q) || email.includes(q) || city.includes(q);
    });
  }, [applicants, searchQuery, typeFilter]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-8">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-blue-600 mb-3" />
        <p className="text-gray-600 font-medium">Loading applicants...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-sm border border-red-100 p-8 text-center">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
          <h1 className="text-xl font-bold text-gray-900 mb-2">Unable to View Applicants</h1>
          <p className="text-gray-600 text-sm mb-6">{error}</p>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 transition"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-7xl mx-auto">
        <div className="mb-6">
          <Link
            href="/dashboard"
            className="inline-flex items-center text-gray-600 hover:text-gray-900 mb-4 font-medium text-sm"
          >
            <ArrowLeft className="w-4 h-4 mr-2" /> Back to Dashboard
          </Link>
          <h1 className="text-3xl font-bold text-gray-900">
            Applicants {vacancyTitle ? `for ${vacancyTitle}` : ''}
          </h1>
          <p className="text-gray-500 mt-1">Total Applications: {applicants.length}</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm mb-6 flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search applicant by name, email, or city..."
              className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="All">All Applicant Types</option>
            <option value="Teaching">Teaching Staff</option>
            <option value="Non-Teaching">Non-Teaching Staff</option>
            <option value="Profile Incomplete">Profile Incomplete</option>
          </select>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-xs uppercase text-gray-500 font-semibold">
                  <th className="py-4 px-6">Applicant</th>
                  <th className="py-4 px-6">Type</th>
                  <th className="py-4 px-6">Contact Details</th>
                  <th className="py-4 px-6">Current Organization</th>
                  <th className="py-4 px-6">Qualification &amp; Location</th>
                  <th className="py-4 px-6">Applied Date</th>
                  <th className="py-4 px-6">Profile / Resume</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm">
                {filteredApplicants.length > 0 ? (
                  filteredApplicants.map((app) => {
                    const user = app.userId || {};
                    const profile = app.profile || {};
                    const displayName = profile.name || user.name || 'Candidate';
                    const email = profile.email || user.email || 'No email';
                    const phone = profile.phone || 'Not provided';
                    const org = profile.currentlyWorkingIn || profile.currentInstitute || 'Not specified';
                    const safeResume = isSafeHttpUrl(profile.resumeLink) ? profile.resumeLink : null;
                    const publicProfileHref =
                      profile._id && app.applicantType === 'Non-Teaching'
                        ? `/nonteacherspublic/${profile._id}`
                        : profile._id && app.applicantType === 'Teaching'
                          ? `/teacherspublic/${profile._id}`
                          : null;

                    return (
                      <tr key={String(app._id)} className="hover:bg-gray-50/60 transition-colors">
                        <td className="py-4 px-6">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold shrink-0">
                              {displayName !== 'Candidate' ? displayName[0].toUpperCase() : <User className="w-5 h-5" />}
                            </div>
                            <div>
                              <div className="font-bold text-gray-900">{displayName}</div>
                              <div className="text-xs text-gray-500">
                                {Array.isArray(profile.subject) ? profile.subject.join(', ') : Array.isArray(profile.jobRole) ? profile.jobRole.join(', ') : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-6">
                          <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-semibold ${
                            app.applicantType === 'Teaching'
                              ? 'bg-blue-50 text-blue-700 border border-blue-100'
                              : app.applicantType === 'Non-Teaching'
                                ? 'bg-green-50 text-green-700 border border-green-100'
                                : 'bg-gray-100 text-gray-600'
                          }`}>
                            {app.applicantType || 'Candidate'}
                          </span>
                        </td>
                        <td className="py-4 px-6">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 text-gray-700">
                              <Mail className="w-3.5 h-3.5 text-gray-400" /> {email}
                            </div>
                            <div className="flex items-center gap-2 text-gray-700">
                              <Phone className="w-3.5 h-3.5 text-gray-400" /> {phone}
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-6 text-gray-700">
                          <div className="flex items-center gap-2">
                            <Briefcase className="w-4 h-4 text-gray-400" />
                            <span>{org}</span>
                          </div>
                        </td>
                        <td className="py-4 px-6">
                          <div className="space-y-1 text-gray-600">
                            <div className="flex items-center gap-1.5">
                              <GraduationCap className="w-4 h-4 text-gray-400" />
                              <span>{profile.maxQualification || 'Not specified'}</span>
                            </div>
                            {(profile.city || profile.state) && (
                              <div className="flex items-center gap-1.5 text-xs text-gray-500">
                                <MapPin className="w-3.5 h-3.5 text-gray-400" />
                                <span>{[profile.city, profile.state].filter(Boolean).join(', ')}</span>
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="py-4 px-6 text-gray-500 text-xs">
                          {app.appliedAt ? new Date(app.appliedAt).toLocaleDateString() : 'N/A'}
                        </td>
                        <td className="py-4 px-6">
                          <div className="flex flex-wrap gap-2">
                            {publicProfileHref && (
                              <Link
                                href={publicProfileHref}
                                className="inline-flex items-center px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 font-medium text-xs transition"
                              >
                                View Profile
                              </Link>
                            )}
                            {safeResume ? (
                              <a
                                href={safeResume}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center px-3 py-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 font-medium text-xs transition"
                              >
                                <Download className="w-3.5 h-3.5 mr-1.5" /> Resume
                              </a>
                            ) : (
                              <span className="text-gray-400 text-xs italic py-1">No Resume</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-gray-500">
                      No matching applicants found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
