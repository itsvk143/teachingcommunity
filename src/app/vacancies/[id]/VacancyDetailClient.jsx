'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import {
  ArrowLeft,
  Bookmark,
  Briefcase,
  MapPin,
  Building2,
  Clock,
  IndianRupee,
  Mail,
  Phone,
  CheckCircle,
  ClipboardList,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { isSafeHttpUrl } from '@/lib/imageUtils';

export default function VacancyDetailClient({ vacancy, vacancyId }) {
  const router = useRouter();
  const { data: session } = useSession();
  const [applying, setApplying] = useState(false);
  const [hasApplied, setHasApplied] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);

  useEffect(() => {
    if (!session?.user || !vacancyId) return;
    let cancelled = false;
    fetch('/api/saved?itemType=vacancy&idsOnly=1')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.ids)) {
          setIsSaved(data.ids.includes(String(vacancyId)));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [session?.user, vacancyId]);

  const handleToggleSave = async () => {
    if (!session) {
      toast.error('Please login to save jobs');
      router.push('/login');
      return;
    }
    setSaveBusy(true);
    try {
      if (isSaved) {
        const res = await fetch(
          `/api/saved?itemType=vacancy&itemId=${encodeURIComponent(vacancyId)}`,
          { method: 'DELETE' }
        );
        if (!res.ok) throw new Error('Failed to remove bookmark');
        setIsSaved(false);
        toast.success('Removed from Saved Jobs');
      } else {
        const res = await fetch('/api/saved', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ itemType: 'vacancy', itemId: vacancyId }),
        });
        if (!res.ok) throw new Error('Failed to save job');
        setIsSaved(true);
        toast.success('Job saved to your dashboard');
      }
    } catch (err) {
      toast.error(err.message || 'Bookmark update failed');
    } finally {
      setSaveBusy(false);
    }
  };

  const handleApply = async () => {
    if (!session) {
      toast.error('Please login to apply');
      router.push('/login');
      return;
    }

    setApplying(true);
    try {
      const res = await fetch('/api/applications', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ vacancyId }),
      });

      const data = await res.json();

      if (res.status === 201) {
        setHasApplied(true);
        toast.success('Applied successfully!');
      } else if (res.status === 409) {
        setHasApplied(true);
        toast('You have already applied for this job.', { icon: 'ℹ️' });
      } else {
        toast.error(data.message || data.error || 'Something went wrong');
      }
    } catch {
      toast.error('Failed to apply. Please try again.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        <button
          type="button"
          onClick={() => router.back()}
          className="inline-flex items-center text-gray-600 hover:text-blue-600 mb-6 transition-colors font-medium text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md px-1 py-1"
        >
          <ArrowLeft className="w-5 h-5 mr-2 shrink-0" aria-hidden="true" />
          Back to Jobs
        </button>

        <div className="bg-white rounded-2xl shadow-sm overflow-hidden border border-gray-100">
          {/* Header */}
          <div className="bg-gradient-to-r from-blue-600 to-indigo-700 p-6 sm:p-8 text-white">
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-4 break-words">{vacancy.jobTitle}</h1>
            <div className="flex flex-wrap gap-3 sm:gap-4 text-blue-50 text-sm sm:text-base">
              <div className="flex items-center min-w-0">
                <Building2 className="w-5 h-5 mr-2 shrink-0" aria-hidden="true" />
                <span className="font-medium break-words">{vacancy.companyName}</span>
              </div>
              <div className="flex items-center min-w-0">
                <MapPin className="w-5 h-5 mr-2 shrink-0" aria-hidden="true" />
                <span className="break-words">{vacancy.location}</span>
              </div>
              <div className="flex items-center">
                <Clock className="w-5 h-5 mr-2 shrink-0" aria-hidden="true" />
                <span>{vacancy.jobType}</span>
              </div>

              {vacancy.postedBy?.name && (
                <div className="flex items-center text-blue-100">
                  <svg className="w-5 h-5 mr-2 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                  <span>Posted by: {vacancy.postedBy.name}</span>
                </div>
              )}
            </div>
          </div>

          <div className="p-6 sm:p-8">
            {/* Key Details Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 mb-10">
              <div className="bg-blue-50 p-4 rounded-xl border border-blue-100">
                <div className="flex items-center text-blue-800 mb-2 font-semibold">
                  <Briefcase className="w-5 h-5 mr-2 shrink-0" aria-hidden="true" />
                  Experience
                </div>
                <p className="text-gray-700">{vacancy.experience || 'Not specified'}</p>
              </div>

              <div className="bg-green-50 p-4 rounded-xl border border-green-100">
                <div className="flex items-center text-green-800 mb-2 font-semibold">
                  <IndianRupee className="w-5 h-5 mr-2 shrink-0" aria-hidden="true" />
                  Salary
                </div>
                {vacancy.salaryMin && vacancy.salaryMax ? (
                  <p className="text-gray-700">₹ {vacancy.salaryMin} - {vacancy.salaryMax}</p>
                ) : (
                  <p className="text-gray-700">{vacancy.salary ? `₹ ${vacancy.salary}` : 'Competitive / Negotiable'}</p>
                )}
              </div>

              {vacancy.stream && vacancy.stream.length > 0 && (
                <div className="bg-purple-50 p-4 rounded-xl border border-purple-100">
                  <div className="flex items-center text-purple-800 mb-2 font-semibold">
                    <Briefcase className="w-5 h-5 mr-2 shrink-0" aria-hidden="true" />
                    Stream
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {Array.isArray(vacancy.stream) ? vacancy.stream.map((s) => (
                      <span key={s} className="px-2 py-1 bg-purple-100 text-purple-800 text-sm rounded-md">{s}</span>
                    )) : <p className="text-gray-700">{vacancy.stream}</p>}
                  </div>
                </div>
              )}

              {vacancy.exam && vacancy.exam.length > 0 && (
                <div className="bg-orange-50 p-4 rounded-xl border border-orange-100">
                  <div className="flex items-center text-orange-800 mb-2 font-semibold">
                    <Briefcase className="w-5 h-5 mr-2 shrink-0" aria-hidden="true" />
                    Exam
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {Array.isArray(vacancy.exam) ? vacancy.exam.map((e) => (
                      <span key={e} className="px-2 py-1 bg-orange-100 text-orange-800 text-sm rounded-md">{e}</span>
                    )) : <p className="text-gray-700">{vacancy.exam}</p>}
                  </div>
                </div>
              )}
            </div>

            {/* Description */}
            <div className="mb-10">
              <h2 className="text-xl font-bold text-gray-900 mb-4 border-b pb-2">Job Description</h2>
              <div className="prose max-w-none text-gray-700 whitespace-pre-line break-words">
                {vacancy.description}
              </div>
            </div>

            {/* Selection Process Overview */}
            {vacancy.selectionProcess && Object.values(vacancy.selectionProcess).some((val) => val) && (
              <div className="mb-10">
                <h2 className="text-xl font-bold text-gray-900 mb-4 border-b pb-2 flex items-center gap-2">
                  <ClipboardList className="w-5 h-5 text-blue-600 shrink-0" aria-hidden="true" />
                  Selection Process
                </h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {vacancy.selectionProcess.writtenTest && (
                    <div className="bg-gray-50 border border-gray-200 p-4 rounded-xl text-center">
                      <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Written Test</p>
                      <p className="text-sm font-semibold text-blue-700">{vacancy.selectionProcess.writtenTest}</p>
                    </div>
                  )}
                  {vacancy.selectionProcess.teacherDemo && (
                    <div className="bg-gray-50 border border-gray-200 p-4 rounded-xl text-center">
                      <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Teacher Demo</p>
                      <p className="text-sm font-semibold text-blue-700">{vacancy.selectionProcess.teacherDemo}</p>
                    </div>
                  )}
                  {vacancy.selectionProcess.studentDemo && (
                    <div className="bg-gray-50 border border-gray-200 p-4 rounded-xl text-center">
                      <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Student Demo</p>
                      <p className="text-sm font-semibold text-blue-700">{vacancy.selectionProcess.studentDemo}</p>
                    </div>
                  )}
                  {vacancy.selectionProcess.interview && (
                    <div className="bg-gray-50 border border-gray-200 p-4 rounded-xl text-center">
                      <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Interview</p>
                      <p className="text-sm font-semibold text-blue-700">{vacancy.selectionProcess.interview}</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Contact / Apply */}
            <div className="bg-gray-50 rounded-xl p-5 sm:p-6 border border-gray-200">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Contact Info & Apply</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {vacancy.contactEmail && (
                  <div className="flex items-center min-w-0">
                    <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 mr-4 shrink-0">
                      <Mail className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm text-gray-500">Email Resume to</p>
                      <a href={`mailto:${vacancy.contactEmail}`} className="text-blue-600 font-medium hover:underline break-all">
                        {vacancy.contactEmail}
                      </a>
                    </div>
                  </div>
                )}

                {vacancy.contactPhone && (
                  <div className="flex items-center min-w-0">
                    <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center text-green-600 mr-4 shrink-0">
                      <Phone className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm text-gray-500">Call / WhatsApp</p>
                      <a href={`tel:${vacancy.contactPhone}`} className="text-gray-800 font-medium hover:text-blue-600 break-all">
                        {vacancy.contactPhone}
                      </a>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-8 space-y-4">
                {hasApplied ? (
                  <button
                    type="button"
                    disabled
                    className="w-full flex items-center justify-center gap-2 bg-green-50 text-green-700 font-bold py-3.5 rounded-lg border border-green-200 cursor-not-allowed"
                  >
                    <CheckCircle className="w-5 h-5" aria-hidden="true" />
                    Application Submitted
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleApply}
                    disabled={applying}
                    className="w-full bg-blue-600 text-white font-bold py-3.5 rounded-lg hover:bg-blue-700 transition active:scale-95 disabled:opacity-70 disabled:cursor-not-allowed shadow-md text-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                  >
                    {applying ? 'Submitting...' : 'Easy Apply Now'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleToggleSave}
                  disabled={saveBusy}
                  className={`w-full flex items-center justify-center gap-2 py-3 rounded-lg font-semibold border transition text-sm ${
                    isSaved
                      ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                      : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-amber-500 text-amber-500' : ''}`} />
                  {isSaved ? 'Saved in Dashboard' : 'Save Job'}
                </button>

                {isSafeHttpUrl(vacancy.googleFormLink) && (
                  <>
                    <div className="relative flex items-center py-2">
                      <div className="flex-grow border-t border-gray-200"></div>
                      <span className="flex-shrink-0 mx-4 text-gray-400 text-sm">OR</span>
                      <div className="flex-grow border-t border-gray-200"></div>
                    </div>

                    <Link
                      href={vacancy.googleFormLink.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full text-center bg-purple-600 text-white font-bold py-3.5 rounded-lg hover:bg-purple-700 transition active:scale-95 shadow-md flex items-center justify-center gap-2"
                    >
                      <Briefcase className="w-5 h-5" aria-hidden="true" />
                      Apply via Google Form
                    </Link>
                  </>
                )}
              </div>
            </div>

            {vacancy.createdAt && (
              <div className="mt-6 text-center text-sm text-gray-400">
                Posted on{' '}
                {new Date(vacancy.createdAt).toLocaleDateString('en-GB', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  timeZone: 'UTC',
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
