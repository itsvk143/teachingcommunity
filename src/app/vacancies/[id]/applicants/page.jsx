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
  Bookmark,
  Check,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { isSafeHttpUrl } from '@/lib/imageUtils';

const APPLICATION_STAGES = ['Applied', 'Shortlisted', 'Interview', 'Rejected', 'Hired'];

const STAGE_BADGE_CLASSES = {
  Applied: 'bg-blue-50 text-blue-700 border-blue-200',
  Shortlisted: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Interview: 'bg-amber-50 text-amber-800 border-amber-200',
  Hired: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Rejected: 'bg-red-50 text-red-700 border-red-200',
};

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
  const [stageFilter, setStageFilter] = useState('All');
  const [notesDrafts, setNotesDrafts] = useState({});
  const [savingId, setSavingId] = useState('');
  const [savedCandidateIds, setSavedCandidateIds] = useState(new Set());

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
        const [appRes, vacRes, savedRes] = await Promise.all([
          fetch(`/api/vacancies/${id}/applicants`),
          fetch(`/api/vacancies/${id}`),
          fetch('/api/saved?itemType=candidate&idsOnly=1'),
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
          const list = Array.isArray(appData) ? appData : [];
          setApplicants(list);
          const initialNotes = {};
          for (const a of list) {
            initialNotes[String(a._id)] = a.employerNotes || '';
          }
          setNotesDrafts(initialNotes);
        }

        if (vacRes.ok) {
          const vacData = await vacRes.json();
          if (!cancelled && vacData?.jobTitle) {
            setVacancyTitle(vacData.jobTitle);
          }
        }

        if (savedRes.ok) {
          const savedData = await savedRes.json();
          if (!cancelled && Array.isArray(savedData?.ids)) {
            setSavedCandidateIds(new Set(savedData.ids));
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

  const handleStageChange = async (applicationId, nextStatus) => {
    setSavingId(applicationId);
    try {
      const res = await fetch(`/api/applications/${applicationId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || 'Failed to update stage');
      }
      setApplicants((prev) =>
        prev.map((app) =>
          String(app._id) === String(applicationId)
            ? { ...app, status: data.status || nextStatus, statusHistory: data.statusHistory }
            : app
        )
      );
      toast.success(`Stage updated to ${nextStatus}`);
    } catch (err) {
      toast.error(err.message || 'Failed to update stage');
    } finally {
      setSavingId('');
    }
  };

  const handleSaveNotes = async (applicationId) => {
    const employerNotes = notesDrafts[applicationId] || '';
    setSavingId(`notes:${applicationId}`);
    try {
      const res = await fetch(`/api/applications/${applicationId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ employerNotes }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || 'Failed to save notes');
      }
      setApplicants((prev) =>
        prev.map((app) =>
          String(app._id) === String(applicationId)
            ? { ...app, employerNotes: data.employerNotes ?? employerNotes }
            : app
        )
      );
      toast.success('Recruiter notes saved');
    } catch (err) {
      toast.error(err.message || 'Failed to save notes');
    } finally {
      setSavingId('');
    }
  };

  const handleToggleShortlist = async (profileId, applicantType) => {
    if (!profileId) return;
    const isSaved = savedCandidateIds.has(profileId);
    const candidateKind = applicantType === 'Non-Teaching' ? 'non-teacher' : 'teacher';
    try {
      if (isSaved) {
        const res = await fetch(`/api/saved?itemType=candidate&itemId=${encodeURIComponent(profileId)}`, {
          method: 'DELETE',
        });
        if (!res.ok) throw new Error('Failed to remove shortlist');
        setSavedCandidateIds((prev) => {
          const next = new Set(prev);
          next.delete(profileId);
          return next;
        });
        toast.success('Removed from shortlisted candidates');
      } else {
        const res = await fetch('/api/saved', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            itemType: 'candidate',
            itemId: profileId,
            candidateKind,
            folderName: vacancyTitle ? vacancyTitle.slice(0, 80) : 'Applicants',
          }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || 'Failed to shortlist candidate');
        }
        setSavedCandidateIds((prev) => new Set([...prev, profileId]));
        toast.success('Candidate shortlisted to saved folder');
      }
    } catch (err) {
      toast.error(err.message || 'Action failed');
    }
  };

  const filteredApplicants = useMemo(() => {
    return applicants.filter((app) => {
      const currentStatus = app.status || 'Applied';
      const matchesType = typeFilter === 'All' || app.applicantType === typeFilter;
      const matchesStage = stageFilter === 'All' || currentStatus === stageFilter;
      if (!matchesType || !matchesStage) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const name = (app.profile?.name || app.userId?.name || '').toLowerCase();
      const email = (app.userId?.email || '').toLowerCase();
      const city = (app.profile?.city || '').toLowerCase();
      return name.includes(q) || email.includes(q) || city.includes(q);
    });
  }, [applicants, searchQuery, typeFilter, stageFilter]);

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
            aria-label="Filter by applicant type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="All">All Applicant Types</option>
            <option value="Teaching">Teaching Staff</option>
            <option value="Non-Teaching">Non-Teaching Staff</option>
            <option value="Profile Incomplete">Profile Incomplete</option>
          </select>
          <select
            aria-label="Filter by ATS stage"
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="All">All Stages</option>
            {APPLICATION_STAGES.map((stage) => (
              <option key={stage} value={stage}>{stage}</option>
            ))}
          </select>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-xs uppercase text-gray-500 font-semibold">
                  <th className="py-4 px-5">Applicant</th>
                  <th className="py-4 px-5">Contact &amp; Org</th>
                  <th className="py-4 px-5">Qualification &amp; Location</th>
                  <th className="py-4 px-5">ATS Stage</th>
                  <th className="py-4 px-5">Private Notes</th>
                  <th className="py-4 px-5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm">
                {filteredApplicants.length > 0 ? (
                  filteredApplicants.map((app) => {
                    const appId = String(app._id);
                    const user = app.userId || {};
                    const profile = app.profile || {};
                    const displayName = profile.name || user.name || 'Candidate';
                    const email = profile.email || user.email || 'No email';
                    const phone = profile.phone || 'Not provided';
                    const org = profile.currentlyWorkingIn || profile.currentInstitute || 'Not specified';
                    const safeResume = isSafeHttpUrl(profile.resumeLink) ? profile.resumeLink : null;
                    const profileId = profile._id ? String(profile._id) : '';
                    const isShortlisted = Boolean(profileId && savedCandidateIds.has(profileId));
                    const currentStage = app.status || 'Applied';
                    const stageClass = STAGE_BADGE_CLASSES[currentStage] || STAGE_BADGE_CLASSES.Applied;
                    const publicProfileHref =
                      profileId && app.applicantType === 'Non-Teaching'
                        ? `/nonteacherspublic/${profileId}`
                        : profileId && app.applicantType === 'Teaching'
                          ? `/teacherspublic/${profileId}`
                          : null;

                    return (
                      <tr key={appId} className="hover:bg-gray-50/60 transition-colors align-top">
                        <td className="py-4 px-5">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold shrink-0">
                              {displayName !== 'Candidate' ? displayName[0].toUpperCase() : <User className="w-5 h-5" />}
                            </div>
                            <div>
                              <div className="font-bold text-gray-900">{displayName}</div>
                              <div className="text-xs text-gray-500">
                                {Array.isArray(profile.subject) ? profile.subject.join(', ') : Array.isArray(profile.jobRole) ? profile.jobRole.join(', ') : ''}
                              </div>
                              <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                app.applicantType === 'Teaching'
                                  ? 'bg-blue-50 text-blue-700'
                                  : app.applicantType === 'Non-Teaching'
                                    ? 'bg-green-50 text-green-700'
                                    : 'bg-gray-100 text-gray-600'
                              }`}>
                                {app.applicantType || 'Candidate'}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-5">
                          <div className="space-y-1 text-xs">
                            <div className="flex items-center gap-1.5 text-gray-700">
                              <Mail className="w-3.5 h-3.5 text-gray-400" /> {email}
                            </div>
                            <div className="flex items-center gap-1.5 text-gray-700">
                              <Phone className="w-3.5 h-3.5 text-gray-400" /> {phone}
                            </div>
                            <div className="flex items-center gap-1.5 text-gray-600">
                              <Briefcase className="w-3.5 h-3.5 text-gray-400" /> {org}
                            </div>
                            <div className="text-gray-400">
                              Applied {app.appliedAt ? new Date(app.appliedAt).toLocaleDateString() : 'N/A'}
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-5">
                          <div className="space-y-1 text-gray-600 text-xs">
                            <div className="flex items-center gap-1.5">
                              <GraduationCap className="w-4 h-4 text-gray-400 shrink-0" />
                              <span>{profile.maxQualification || 'Not specified'}</span>
                            </div>
                            {(profile.city || profile.state) && (
                              <div className="flex items-center gap-1.5 text-gray-500">
                                <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                <span>{[profile.city, profile.state].filter(Boolean).join(', ')}</span>
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="py-4 px-5">
                          <div className="space-y-2 min-w-[140px]">
                            <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold border ${stageClass}`}>
                              {currentStage}
                            </span>
                            <select
                              aria-label={`Application stage for ${displayName}`}
                              value={currentStage}
                              disabled={savingId === appId}
                              onChange={(e) => handleStageChange(appId, e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs font-medium text-gray-700 outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                            >
                              {APPLICATION_STAGES.map((stage) => (
                                <option key={stage} value={stage}>{stage}</option>
                              ))}
                            </select>
                          </div>
                        </td>
                        <td className="py-4 px-5">
                          <div className="min-w-[210px] space-y-1.5">
                            <textarea
                              aria-label={`Private employer notes for ${displayName}`}
                              rows={2}
                              maxLength={2000}
                              value={notesDrafts[appId] ?? ''}
                              onChange={(e) =>
                                setNotesDrafts((prev) => ({ ...prev, [appId]: e.target.value }))
                              }
                              placeholder="Internal recruiter notes..."
                              className="w-full px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                            />
                            <button
                              type="button"
                              disabled={savingId === `notes:${appId}`}
                              onClick={() => handleSaveNotes(appId)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-gray-900 text-white text-xs font-medium hover:bg-gray-800 disabled:opacity-50"
                            >
                              <Check className="w-3 h-3" />
                              {savingId === `notes:${appId}` ? 'Saving...' : 'Save Notes'}
                            </button>
                          </div>
                        </td>
                        <td className="py-4 px-5">
                          <div className="flex flex-col gap-2 min-w-[120px]">
                            {publicProfileHref && (
                              <Link
                                href={publicProfileHref}
                                className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 font-medium text-xs transition"
                              >
                                View Profile
                              </Link>
                            )}
                            {safeResume ? (
                              <a
                                href={safeResume}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 font-medium text-xs transition"
                              >
                                <Download className="w-3.5 h-3.5 mr-1.5" /> Resume
                              </a>
                            ) : (
                              <span className="text-gray-400 text-xs italic text-center">No Resume</span>
                            )}
                            {profileId && (
                              <button
                                type="button"
                                onClick={() => handleToggleShortlist(profileId, app.applicantType)}
                                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                                  isShortlisted
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                                }`}
                              >
                                <Bookmark className={`w-3.5 h-3.5 ${isShortlisted ? 'fill-amber-500 text-amber-500' : ''}`} />
                                {isShortlisted ? 'Shortlisted' : 'Shortlist'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-gray-500">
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
