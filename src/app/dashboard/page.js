"use client"; // Mark this as a Client Component

import { signOut, useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useState, useEffect, useCallback, useRef } from "react";
import dynamic from "next/dynamic";
import { Briefcase, Bookmark, ChevronDown, GraduationCap, Building2, School, Users, LogOut, Plus, Pencil, Trash2, Home, BookOpen, Clock, MapPin, Mail, AlertCircle, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import ConfirmDialog from "@/components/ui/ConfirmDialog";

const ProfileViewSkeleton = () => (
  <div className="bg-white rounded-2xl border border-gray-100 p-6 animate-pulse space-y-4">
    <div className="h-24 bg-gray-100 rounded-xl" />
    <div className="h-32 bg-gray-100 rounded-xl" />
  </div>
);

const TeacherProfileView = dynamic(() => import("@/components/TeacherProfileView"), { loading: ProfileViewSkeleton });
const NonTeacherProfileView = dynamic(() => import("@/components/NonTeacherProfileView"), { loading: ProfileViewSkeleton });
const CoachingProfileView = dynamic(() => import("@/components/CoachingProfileView"), { loading: ProfileViewSkeleton });
const SchoolProfileView = dynamic(() => import("@/components/SchoolProfileView"), { loading: ProfileViewSkeleton });
const ParentProfileView = dynamic(() => import("@/components/ParentProfileView"), { loading: ProfileViewSkeleton });
const StudentProfileView = dynamic(() => import("@/components/StudentProfileView"), { loading: ProfileViewSkeleton });
const ConsultantProfileView = dynamic(() => import("@/components/ConsultantProfileView"), { loading: ProfileViewSkeleton });

// Helper to calculate completion percentage dynamically
const calculateCompletion = (profile) => {
  if (!profile) return 0;

  const excludeKeys = ['_id', '__v', 'createdAt', 'updatedAt', 'slug', 'unique_id', 'isVerified', 'sequence', 'user'];
  let total = 0;
  let filled = 0;

  Object.keys(profile).forEach(key => {
    if (!excludeKeys.includes(key)) {
      total++;
      const val = profile[key];
      if (val !== null && val !== undefined && val !== '') {
        if (Array.isArray(val)) {
          if (val.length > 0) filled++;
        } else if (typeof val === 'object') {
          // For objects like socialLinks, check if at least one property is filled
          const hasValue = Object.values(val).some(v => v !== null && v !== undefined && v !== '');
          if (hasValue) filled++;
        } else {
          filled++;
        }
      }
    }
  });

  return total > 0 ? Math.round((filled / total) * 100) : 0;
};

export default function Dashboard() {
  const { data: session, status, update } = useSession(); // Get the user session status
  const router = useRouter();
  const [teacherProfile, setTeacherProfile] = useState(null);
  const [nonTeacherProfile, setNonTeacherProfile] = useState(null);
  const [coachingProfile, setCoachingProfile] = useState(null);
  const [schoolProfile, setSchoolProfile] = useState(null);
  const [parentProfile, setParentProfile] = useState(null);
  const [studentProfile, setStudentProfile] = useState(null);
  const [consultantProfile, setConsultantProfile] = useState(null);
  const [homeTuitions, setHomeTuitions] = useState([]);
  const [userVacancies, setUserVacancies] = useState([]);
  const [userApplications, setUserApplications] = useState([]);
  const [savedItems, setSavedItems] = useState([]);
  const [withdrawAppTarget, setWithdrawAppTarget] = useState(null);
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const [emailAlertsEnabled, setEmailAlertsEnabled] = useState(true);
  const [emailAlertsBusy, setEmailAlertsBusy] = useState(false);
  const [profilesLoading, setProfilesLoading] = useState(true);
  const [activityLoading, setActivityLoading] = useState(true);
  const [sessionSlow, setSessionSlow] = useState(false);
  const [profilesError, setProfilesError] = useState("");
  const [activityError, setActivityError] = useState("");
  const [sessionError, setSessionError] = useState("");
  const [roleSyncNotice, setRoleSyncNotice] = useState("");
  const [retryProfilesTick, setRetryProfilesTick] = useState(0);
  const [retryActivityTick, setRetryActivityTick] = useState(0);
  const [applicationsExpanded, setApplicationsExpanded] = useState(false);
  const [resendVerifyBusy, setResendVerifyBusy] = useState(false);
  const [resendVerifyMsg, setResendVerifyMsg] = useState("");
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);

  const userEmail = session?.user?.email || "";
  const userId = session?.user?.id || "";
  const prefetchRef = useRef({ profiles: null, activity: null });
  const updateSessionRef = useRef(update);
  updateSessionRef.current = update;

  const fetchWithTimeout = useCallback(async (url, parentSignal, timeoutMs = 8000, fetchOptions = {}) => {
    const timeoutController = new AbortController();
    const timer = setTimeout(() => timeoutController.abort(new Error("Request timed out")), timeoutMs);
    const onParentAbort = () => timeoutController.abort(parentSignal?.reason);
    if (parentSignal) {
      if (parentSignal.aborted) {
        clearTimeout(timer);
        throw new DOMException("Aborted", "AbortError");
      }
      parentSignal.addEventListener("abort", onParentAbort, { once: true });
    }

    try {
      const res = await fetch(url, {
        ...fetchOptions,
        signal: timeoutController.signal,
        credentials: "same-origin",
      });
      const text = await res.text();
      let data = null;
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          throw new Error(`Invalid JSON response (${res.status})`);
        }
      }
      if (!res.ok) {
        const err = new Error(data?.error || data?.message || `HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }
      return data;
    } finally {
      clearTimeout(timer);
      if (parentSignal) {
        parentSignal.removeEventListener("abort", onParentAbort);
      }
    }
  }, []);

  // Start dashboard API fetches immediately in parallel with session check to avoid a 2-RTT waterfall
  useEffect(() => {
    if (!prefetchRef.current.profiles) {
      prefetchRef.current.profiles = fetchWithTimeout("/api/dashboard?section=profiles", undefined, 8000)
        .then((data) => ({ ok: true, data }))
        .catch((error) => ({ ok: false, error }));
    }
    if (!prefetchRef.current.activity) {
      prefetchRef.current.activity = fetchWithTimeout("/api/dashboard?section=activity", undefined, 8000)
        .then((data) => ({ ok: true, data }))
        .catch((error) => ({ ok: false, error }));
    }
  }, [fetchWithTimeout]);

  // Guard against stuck NextAuth session loading on degraded connections
  useEffect(() => {
    if (status !== "loading") {
      setSessionSlow(false);
      return;
    }
    const timer = setTimeout(() => setSessionSlow(true), 6000);
    return () => clearTimeout(timer);
  }, [status]);

  // Redirect unauthenticated visitors safely inside useEffect
  useEffect(() => {
    if (status === "unauthenticated") {
      setProfilesLoading(false);
      setActivityLoading(false);
      router.replace("/login");
    }
  }, [status, router]);

  // Critical Path 1: Consolidated Profile fetch (1 auth check, 1 DB connection, non-blocking)
  useEffect(() => {
    if (status !== "authenticated") {
      if (status !== "loading") setProfilesLoading(false);
      return;
    }

    if (!userEmail) {
      setSessionError("Your session is missing an email address. Please sign in again.");
      setProfilesLoading(false);
      return;
    }

    const controller = new AbortController();
    let active = true;

    const loadProfiles = async () => {
      setProfilesLoading(true);
      setProfilesError("");
      setSessionError("");

      try {
        let data = null;
        if (retryProfilesTick === 0 && prefetchRef.current.profiles) {
          const prefetched = await prefetchRef.current.profiles;
          prefetchRef.current.profiles = null;
          if (prefetched?.ok) {
            data = prefetched.data;
          }
        }
        if (!data) {
          data = await fetchWithTimeout("/api/dashboard?section=profiles", controller.signal, 8000);
        }
        if (!active || controller.signal.aborted) return;

        setTeacherProfile(data?.teacherProfile || null);
        setNonTeacherProfile(data?.nonTeacherProfile || null);
        setCoachingProfile(data?.coachingProfile || null);
        setSchoolProfile(data?.schoolProfile || null);
        setParentProfile(data?.parentProfile || null);
        setStudentProfile(data?.studentProfile || null);
        setConsultantProfile(data?.consultantProfile || null);

        if (data?.roleSync?.needsSync && data?.roleSync?.role) {
          fetchWithTimeout('/api/user/sync-role', controller.signal, 8000, { method: 'POST' })
            .then(async (syncData) => {
              if (!active || controller.signal.aborted) return;
              if (syncData?.synced && syncData?.role) {
                try {
                  await updateSessionRef.current();
                  if (!active || controller.signal.aborted) return;
                  setRoleSyncNotice(
                    `Your account role has been updated to ${syncData.role} and your active session has been refreshed.`
                  );
                } catch {
                  setRoleSyncNotice(
                    `Your account has been upgraded to ${syncData.role}. Please refresh or sign out and back in if restricted features do not unlock.`
                  );
                }
              }
            })
            .catch(() => {});
        }
      } catch (err) {
        if (!active || err?.name === "AbortError") return;
        console.error("Dashboard profiles fetch failed:", err);
        if (err?.status === 401 || err?.status === 403) {
          setSessionError(err?.message || "Your session has expired or is restricted. Please sign in again.");
        } else {
          setProfilesError(err?.message || "Failed to load your profile summary.");
        }
      } finally {
        if (active) {
          setProfilesLoading(false);
        }
      }
    };

    loadProfiles();

    return () => {
      active = false;
      controller.abort();
    };
  }, [status, userEmail, userId, retryProfilesTick, fetchWithTimeout]);

  // Parallel Non-Blocking Path 2: Tuitions, Posted Vacancies, Applications
  useEffect(() => {
    if (status !== "authenticated") {
      if (status !== "loading") setActivityLoading(false);
      return;
    }

    if (!userEmail) {
      setActivityLoading(false);
      return;
    }

    const controller = new AbortController();
    let active = true;

    const loadActivity = async () => {
      setActivityLoading(true);
      setActivityError("");

      try {
        let data = null;
        if (retryActivityTick === 0 && prefetchRef.current.activity) {
          const prefetched = await prefetchRef.current.activity;
          prefetchRef.current.activity = null;
          if (prefetched?.ok) {
            data = prefetched.data;
          }
        }
        if (!data) {
          data = await fetchWithTimeout("/api/dashboard?section=activity", controller.signal, 8000);
        }
        if (!active || controller.signal.aborted) return;

        setHomeTuitions(Array.isArray(data?.homeTuitions) ? data.homeTuitions : []);
        setUserVacancies(Array.isArray(data?.userVacancies) ? data.userVacancies : []);
        setUserApplications(Array.isArray(data?.userApplications) ? data.userApplications : []);
        setSavedItems(Array.isArray(data?.savedItems) ? data.savedItems : []);

        fetchWithTimeout('/api/user/account', controller.signal, 6000)
          .then((prefs) => {
            if (active && typeof prefs?.emailAlertsEnabled === 'boolean') {
              setEmailAlertsEnabled(prefs.emailAlertsEnabled);
            }
          })
          .catch(() => {});
      } catch (err) {
        if (!active || err?.name === "AbortError") return;
        console.error("Dashboard activity fetch failed:", err);
        setActivityError(err?.message || "Failed to load tuitions, vacancies, or applications.");
      } finally {
        if (active) {
          setActivityLoading(false);
        }
      }
    };

    loadActivity();

    return () => {
      active = false;
      controller.abort();
    };
  }, [status, userEmail, userId, retryActivityTick, fetchWithTimeout]);

  const handleLogout = async () => {
    await signOut({ callbackUrl: "/login" }); // Redirect user to login after logout
  };

  const handleDeleteHomeTuition = async (id) => {
    if (!window.confirm("Are you sure you want to delete this post?")) return;
    try {
      const res = await fetch(`/api/hometuition/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setHomeTuitions(prev => prev.filter(item => item._id !== id));
      } else {
        alert("Failed to delete");
      }
    } catch (error) {
      console.error("Error deleting:", error);
    }
  };

  if (status === "loading") {
    return (
      <div className="min-h-screen bg-gray-50/50 py-8 px-4 sm:px-6 lg:px-8 font-sans">
        <div className="max-w-7xl mx-auto space-y-8">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center justify-between animate-pulse">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-gray-200" />
              <div className="space-y-2">
                <div className="h-5 w-48 bg-gray-200 rounded" />
                <div className="h-3.5 w-36 bg-gray-100 rounded" />
              </div>
            </div>
            <div className="h-9 w-24 bg-gray-100 rounded-xl" />
          </div>

          {sessionSlow && (
            <div role="alert" className="bg-amber-50 border border-amber-200 text-amber-900 px-5 py-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-sm font-medium">Session verification is taking longer than expected.</span>
              <div className="flex gap-2">
                <button type="button" onClick={() => window.location.reload()} className="px-3.5 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-semibold hover:bg-amber-100">
                  Reload
                </button>
                <button type="button" onClick={() => router.replace("/login")} className="px-3.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700">
                  Sign In
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4 animate-pulse">
              <div className="h-6 w-40 bg-gray-200 rounded" />
              <div className="h-28 bg-gray-100 rounded-xl" />
              <div className="h-28 bg-gray-100 rounded-xl" />
            </div>
            <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4 animate-pulse">
              <div className="h-6 w-32 bg-gray-200 rounded" />
              <div className="h-20 bg-gray-100 rounded-xl" />
              <div className="h-20 bg-gray-100 rounded-xl" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (status === "unauthenticated" || !session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-gray-500 font-medium">Redirecting to login...</p>
      </div>
    );
  }

  const hasAnyProfile = Boolean(
    teacherProfile || nonTeacherProfile || coachingProfile || schoolProfile || parentProfile || studentProfile || consultantProfile
  );

  const isParentOrStudent = !!parentProfile || !!studentProfile;
  const showHomeTuitions = isParentOrStudent || homeTuitions.length > 0;
  const showVacanciesCard =
    userVacancies.length > 0 ||
    session.user.role === 'coaching' ||
    session.user.role === 'school' ||
    session.user.role === 'hr' ||
    session.user.role === 'consultant' ||
    coachingProfile ||
    schoolProfile ||
    consultantProfile;
  const showApplicationsCard = Boolean(userApplications.length > 0 || teacherProfile || nonTeacherProfile);
  const hasSecondaryCards = Boolean(showHomeTuitions || showVacanciesCard || (activityLoading && !teacherProfile && !nonTeacherProfile));

  return (
    <div className="min-h-screen bg-gray-50/50 py-8 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-7xl mx-auto space-y-8">

        {/* TOP BAR: Immediate Interactive Header with Collapsible My Applications */}
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 lg:gap-6 bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-gray-100">
          {/* 1. LEFT (Desktop) / TOP (Mobile): Welcome Info */}
          <div className="flex items-center gap-3.5 sm:gap-4 min-w-0 lg:max-w-[300px] xl:max-w-[340px] lg:min-h-[48px]">
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-xl font-bold shrink-0">
              {session.user?.name?.charAt(0).toUpperCase() || "U"}
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-gray-800 break-words">Welcome, {session.user?.name}</h1>
              <p className="text-sm text-gray-500 truncate">{session.user?.email}</p>
            </div>
          </div>

          {/* 2. CENTER (Desktop) / MIDDLE (Mobile): Collapsible My Applications */}
          {showApplicationsCard && (
            <section
              aria-labelledby="my-applications-toggle"
              className="w-full lg:flex-1 lg:max-w-md xl:max-w-lg lg:mx-auto rounded-xl border border-gray-200/80 bg-gray-50/60"
            >
              <div className="flex items-center justify-between gap-2 px-3.5 sm:px-4 py-2 min-h-[48px]">
                <h2 className="flex-1 min-w-0 m-0">
                  <button
                    type="button"
                    id="my-applications-toggle"
                    aria-expanded={applicationsExpanded}
                    aria-controls="my-applications-panel"
                    onClick={() => setApplicationsExpanded((prev) => !prev)}
                    className="w-full flex items-center justify-between gap-2 text-left rounded-lg py-1 px-1 -mx-1 hover:bg-white/70 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Briefcase className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-600 shrink-0" aria-hidden="true" />
                      <span className="font-bold text-gray-800 text-sm sm:text-base truncate">My Applications</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-500 shrink-0 transition-transform duration-300 ${applicationsExpanded ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </h2>
                <button
                  type="button"
                  onClick={() => router.push('/vacancies')}
                  aria-label="Add application"
                  title="Find Jobs"
                  className="p-2 rounded-full transition shadow-sm bg-indigo-600 text-white hover:bg-indigo-700 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div
                id="my-applications-panel"
                role="region"
                aria-labelledby="my-applications-toggle"
                aria-hidden={!applicationsExpanded}
                className={`grid transition-all duration-300 ease-in-out ${
                  applicationsExpanded ? 'grid-rows-[1fr] opacity-100 visible' : 'grid-rows-[0fr] opacity-0 invisible'
                }`}
              >
                <div className="overflow-hidden min-h-0">
                  <div className="px-3.5 sm:px-4 pb-3.5 pt-2 border-t border-gray-200/80 max-h-[340px] overflow-y-auto space-y-3">
                    {activityLoading ? (
                      <div data-testid="activity-skeleton" className="space-y-3 animate-pulse">
                        <div className="h-20 bg-white rounded-xl border border-gray-100" />
                        <div className="h-20 bg-white rounded-xl border border-gray-100" />
                      </div>
                    ) : userApplications.length === 0 ? (
                      <div className="text-center py-6 px-4 rounded-xl bg-white border border-dashed border-gray-200">
                        <p className="text-gray-500 text-sm">You haven&apos;t applied to any jobs yet.</p>
                        <button
                          type="button"
                          tabIndex={applicationsExpanded ? undefined : -1}
                          onClick={() => router.push('/vacancies')}
                          className="font-semibold text-sm mt-2 text-indigo-600 hover:text-indigo-800"
                        >
                          Browse Vacancies
                        </button>
                      </div>
                    ) : (
                      userApplications.map((app) => {
                        const appStatus = app.status || 'Applied';
                        const badgeClass =
                          appStatus === 'Hired'
                            ? 'bg-emerald-50 text-emerald-700'
                            : appStatus === 'Interview'
                              ? 'bg-amber-50 text-amber-800'
                              : appStatus === 'Shortlisted'
                                ? 'bg-indigo-50 text-indigo-700'
                                : appStatus === 'Rejected'
                                  ? 'bg-red-50 text-red-700'
                                  : 'bg-blue-50 text-blue-700';

                        return (
                          <div key={app._id} className="group bg-white rounded-xl border border-gray-100 hover:border-indigo-100 hover:shadow-md transition p-3.5 sm:p-4">
                            <div className="flex justify-between items-start mb-1 gap-2">
                              <h3 className="font-bold text-gray-800 text-sm truncate min-w-0 flex-1">
                                {app.vacancyId ? app.vacancyId.jobTitle : 'Deleted Job'}
                              </h3>
                              <span className={`px-2 py-0.5 rounded-[4px] text-[10px] font-bold uppercase tracking-wide shrink-0 ${badgeClass}`}>
                                {appStatus}
                              </span>
                            </div>
                            <p className="text-xs text-gray-500 mb-2 truncate">
                              {app.vacancyId ? app.vacancyId.companyName : 'Unknown Company'}
                            </p>

                            <div className="flex items-center justify-between pt-2.5 border-t border-gray-50 gap-2">
                              <p className="text-xs text-gray-400 flex items-center gap-1">
                                <Clock className="w-3 h-3" aria-hidden="true" />
                                {new Date(app.createdAt).toLocaleDateString()}
                              </p>
                              <div className="flex items-center gap-3">
                                {appStatus !== 'Hired' && appStatus !== 'Rejected' && (
                                  <button
                                    type="button"
                                    tabIndex={applicationsExpanded ? undefined : -1}
                                    onClick={() => setWithdrawAppTarget(app)}
                                    className="text-xs font-medium text-red-600 hover:text-red-800 transition"
                                  >
                                    Withdraw
                                  </button>
                                )}
                                {app.vacancyId && (
                                  <button
                                    type="button"
                                    tabIndex={applicationsExpanded ? undefined : -1}
                                    onClick={() => router.push(`/vacancies/${app.vacancyId._id}`)}
                                    className="text-xs font-medium text-indigo-600 hover:text-indigo-800 transition"
                                  >
                                    View &rarr;
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 3. RIGHT (Desktop) / BOTTOM (Mobile): Sign Out */}
          <div className="w-full lg:w-auto lg:min-h-[48px] flex items-center lg:justify-end shrink-0">
            <button
              type="button"
              onClick={handleLogout}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-red-600 bg-red-50 hover:bg-red-100 transition font-medium"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" /> Sign Out
            </button>
          </div>
        </div>

        {/* Non-blocking email verification prompt for unverified newly created accounts */}
        {session?.user?.emailVerified === false && (
          <div
            role="status"
            className="bg-amber-50 border border-amber-200 text-amber-900 px-5 py-3.5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="text-sm">
              <span className="font-semibold">Verify your email address:</span>{' '}
              <span>{resendVerifyMsg || 'Please verify your email to protect account recovery and notifications.'}</span>
            </div>
            <button
              type="button"
              disabled={resendVerifyBusy}
              onClick={async () => {
                setResendVerifyBusy(true);
                try {
                  const res = await fetch('/api/auth/verify-email', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email: session.user.email }),
                  });
                  const data = await res.json().catch(() => ({}));
                  setResendVerifyMsg(data.message || 'Verification link sent!');
                } catch {
                  setResendVerifyMsg('Unable to send verification link right now.');
                } finally {
                  setResendVerifyBusy(false);
                }
              }}
              className="shrink-0 px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 disabled:opacity-60 transition"
            >
              {resendVerifyBusy ? 'Sending...' : 'Resend Verification Email'}
            </button>
          </div>
        )}

        {/* SESSION / PARTIAL LOAD / ROLE SYNC NOTICES */}
        {sessionError && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-800 px-5 py-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm font-medium">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
              <span>{sessionError}</span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setRetryProfilesTick((t) => t + 1);
                  setRetryActivityTick((t) => t + 1);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-white border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-100 transition inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Retry
              </button>
              <button
                type="button"
                onClick={() => router.push("/login")}
                className="px-3.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition"
              >
                Sign In
              </button>
            </div>
          </div>
        )}

        {!sessionError && profilesError && (
          <div role="alert" className="bg-amber-50 border border-amber-200 text-amber-900 px-5 py-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
              <span className="font-medium">Could not load your profile details: {profilesError}</span>
            </div>
            <button
              type="button"
              onClick={() => setRetryProfilesTick((t) => t + 1)}
              className="px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 transition inline-flex items-center gap-1.5 self-start sm:self-center"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry Profiles
            </button>
          </div>
        )}

        {!sessionError && activityError && (
          <div role="alert" className="bg-amber-50 border border-amber-200 text-amber-900 px-5 py-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
              <span className="font-medium">Could not load tuitions, vacancies, or applications: {activityError}</span>
            </div>
            <button
              type="button"
              onClick={() => setRetryActivityTick((t) => t + 1)}
              className="px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 transition inline-flex items-center gap-1.5 self-start sm:self-center"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry Activity
            </button>
          </div>
        )}

        {roleSyncNotice && (
          <div className="bg-blue-50 border border-blue-200 text-blue-900 px-5 py-3.5 rounded-xl text-sm font-medium flex items-center justify-between gap-3">
            <span>{roleSyncNotice}</span>
            <button
              type="button"
              onClick={() => setRoleSyncNotice("")}
              className="text-xs font-bold text-blue-700 hover:underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* MAIN LAYOUT GRID */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

          {/* LEFT COLUMN: Profiles */}
          <div className={`${hasSecondaryCards ? 'lg:col-span-2' : 'lg:col-span-3'} space-y-8 ${isParentOrStudent ? 'order-2 lg:order-1' : ''}`}>

            {profilesLoading ? (
              <div data-testid="profiles-skeleton" className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 space-y-4 animate-pulse">
                <div className="flex justify-between items-center border-b border-gray-100 pb-4">
                  <div className="h-6 w-44 bg-gray-200 rounded" />
                  <div className="h-8 w-28 bg-gray-100 rounded-lg" />
                </div>
                <div className="h-24 bg-gray-100 rounded-xl" />
                <div className="h-24 bg-gray-100 rounded-xl" />
              </div>
            ) : !hasAnyProfile && !profilesError && !sessionError ? (
              <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100">
                <div className="text-center mb-10">
                  <h2 className="text-2xl font-bold text-gray-900">What describes you best?</h2>
                  <p className="text-gray-500 mt-2">Create a profile to get started with our platform.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  <RoleCard
                    icon={GraduationCap} color="blue" title="Teacher" desc="For educators looking for schools/jobs."
                    onClick={() => router.push('/teachersadmin/new')}
                  />
                  <RoleCard
                    icon={Briefcase} color="green" title="Staff" desc="Administrative & support roles."
                    onClick={() => router.push('/nonteachersadmin/new')}
                  />
                  <RoleCard
                    icon={Building2} color="purple" title="Institute" desc="Coaching centers & institutes."
                    onClick={() => router.push('/coaching/register')}
                  />
                  <RoleCard
                    icon={Briefcase} color="amber" title="Consultant" desc="Job consulting & recruitment."
                    onClick={() => router.push('/consultants/register')}
                  />
                  <RoleCard
                    icon={School} color="red" title="School" desc="Register your school."
                    onClick={() => router.push('/schools/register')}
                  />
                  <RoleCard
                    icon={Users} color="orange" title="Parent" desc="Find tutors for your kids."
                    onClick={() => router.push('/parents/register')}
                  />
                  <RoleCard
                    icon={Users} color="teal" title="Student" desc="Manage your student profile."
                    onClick={() => router.push('/students/register')}
                  />
                </div>
              </div>
            ) : null}

            {/* ACTIVE PROFILES VIEW */}

            {/* Teacher Profile View */}
            {teacherProfile && (
              <ProfileContextWrapper
                title="Teaching Profile"
                color="blue"
                icon={GraduationCap}
                completionPercentage={calculateCompletion(teacherProfile)}
                onEdit={() => router.push(`/teachersadmin/${teacherProfile._id}/edit`)}
                onViewPublic={() => router.push(`/teacherspublic/${teacherProfile._id}`)}
                onViewInbox={() => router.push('/inbox')}
              >
                <TeacherProfileView teacher={teacherProfile} canViewSalary={true} allowOwnerSummaryEdit={true} />
              </ProfileContextWrapper>
            )}

            {/* Non-Teacher Profile View */}
            {nonTeacherProfile && (
              <ProfileContextWrapper
                title="Staff Profile"
                color="green"
                icon={Briefcase}
                completionPercentage={calculateCompletion(nonTeacherProfile)}
                onEdit={() => router.push(`/nonteachersadmin/${nonTeacherProfile._id}/edit`)}
                onViewPublic={() => router.push(`/nonteacherspublic`)}
                onViewInbox={() => router.push('/inbox')}
              >
                <NonTeacherProfileView profile={nonTeacherProfile} />
              </ProfileContextWrapper>
            )}

            {/* Coaching Profile View */}
            {coachingProfile && (
              <ProfileContextWrapper
                title="Institute Profile"
                color="purple"
                icon={Building2}
                completionPercentage={calculateCompletion(coachingProfile)}
                onEdit={null} // Coaching view handles edit internal link if needed, or pass explicit
                onViewPublic={() => router.push(`/coaching/${coachingProfile._id}`)}
              >
                <div className="bg-gray-50 rounded-xl border border-gray-200 overflow-hidden">
                  <CoachingProfileView coaching={coachingProfile} canEdit={true} />
                </div>
              </ProfileContextWrapper>
            )}

            {/* School Profile View */}
            {schoolProfile && (
              <ProfileContextWrapper
                title="School Profile"
                color="red"
                icon={School}
                completionPercentage={calculateCompletion(schoolProfile)}
                onEdit={() => router.push(`/schools/${schoolProfile._id}/edit`)}
                onViewPublic={() => router.push(`/schools/${schoolProfile._id}`)}
              >
                <div className="bg-gray-50 rounded-xl border border-gray-200 overflow-hidden">
                  <SchoolProfileView school={schoolProfile} canEdit={true} />
                </div>
              </ProfileContextWrapper>
            )}

            {/* Parent Profile View */}
            {parentProfile && (
              <ProfileContextWrapper
                title="Parent Profile"
                color="orange"
                icon={Users}
                completionPercentage={calculateCompletion(parentProfile)}
                onEdit={() => router.push(`/parents/${parentProfile._id}/edit`)}
              >
                <div className="bg-gray-50 rounded-xl border border-gray-200 overflow-hidden">
                  <ParentProfileView parent={parentProfile} />
                </div>
              </ProfileContextWrapper>
            )}

            {/* Student Profile View */}
            {studentProfile && (
              <ProfileContextWrapper
                title="Student Profile"
                color="teal"
                icon={Users}
                completionPercentage={calculateCompletion(studentProfile)}
                onEdit={() => router.push(`/students/${studentProfile._id}/edit`)}
              >
                <StudentProfileView student={studentProfile} />
              </ProfileContextWrapper>
            )}

            {/* Consultant Profile View */}
            {consultantProfile && (
              <ProfileContextWrapper
                title="Consultant Profile"
                color="amber"
                icon={Briefcase}
                completionPercentage={calculateCompletion(consultantProfile)}
                onEdit={null} // Consultant view internal link handles this
                onViewPublic={() => router.push(`/consultants/${consultantProfile._id}`)}
              >
                <div className="bg-gray-50 rounded-xl border border-gray-200 overflow-hidden">
                  <ConsultantProfileView consultant={consultantProfile} canEdit={true} />
                </div>
              </ProfileContextWrapper>
            )}

          </div>

          {/* RIGHT COLUMN: Activity Skeleton while secondary requests load for non-teacher/non-staff accounts */}
          {activityLoading && !showHomeTuitions && !showVacanciesCard && !teacherProfile && !nonTeacherProfile && (
            <div data-testid="activity-skeleton" className="lg:col-span-1 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4 animate-pulse">
              <div className="h-6 w-36 bg-gray-200 rounded" />
              <div className="h-24 bg-gray-100 rounded-xl" />
              <div className="h-24 bg-gray-100 rounded-xl" />
            </div>
          )}

          {/* RIGHT COLUMN: Home Tuitions (1 Col wide on LG) */}
          {showHomeTuitions && (
            <div className={`lg:col-span-1 ${isParentOrStudent ? 'order-1 lg:order-2' : ''}`}>
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 flex flex-col h-full">
                <div className="p-6 border-b flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <Home className="w-5 h-5 text-indigo-600" />
                    <h3 className="font-bold text-gray-800">My Tuitions</h3>
                  </div>
                  <button
                    onClick={() => {
                      if (hasAnyProfile) {
                        router.push('/hometuition/new');
                      } else {
                        alert("Please create a profile (Student, Parent, Teacher, or Staff) to post a tuition requirement.");
                      }
                    }}
                    className={`p-2 rounded-full transition shadow-sm ${hasAnyProfile ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'bg-gray-300 text-gray-500 cursor-not-allowed'}`}
                    title={hasAnyProfile ? "Post Requirement" : "Create a profile first"}
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-6 flex-1 overflow-y-auto max-h-[800px] space-y-4">
                  {activityLoading ? (
                    <div data-testid="activity-skeleton" className="space-y-3 animate-pulse">
                      <div className="h-24 bg-gray-100 rounded-xl" />
                      <div className="h-24 bg-gray-100 rounded-xl" />
                    </div>
                  ) : homeTuitions.length === 0 ? (
                    <div className="text-center py-12 px-4 rounded-xl bg-gray-50 border border-dashed border-gray-200">
                      <p className="text-gray-500 text-sm">You haven&apos;t posted any requirements yet.</p>
                      <button
                        onClick={() => {
                          if (hasAnyProfile) {
                            router.push('/hometuition/new');
                          } else {
                            alert("Please create a profile (Student, Parent, Teacher, or Staff) to post a tuition requirement.");
                          }
                        }}
                        className={`font-semibold text-sm mt-2 ${hasAnyProfile ? 'text-indigo-600 hover:text-indigo-800' : 'text-gray-400 cursor-not-allowed'}`}
                      >
                        Post now
                      </button>
                    </div>
                  ) : (
                    homeTuitions.map((ht) => (
                      <div key={ht._id} className="group bg-white rounded-xl border border-gray-100 hover:border-indigo-100 hover:shadow-md transition p-4">
                        <div className="flex justify-between items-start mb-2">
                          <h4 className="font-bold text-gray-800 text-base">{ht.subject}</h4>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${ht.mode === 'Online' ? 'bg-blue-50 text-blue-700' : 'bg-green-50 text-green-700'}`}>
                            {ht.mode}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 mb-3 flex items-center gap-1">
                          <BookOpen className="w-3 h-3" /> {ht.classGrade}
                        </p>
                        <p className="text-xs text-gray-400 mb-4 truncate">{ht.location}, {ht.city}</p>

                        <div className="flex items-center gap-2 mt-auto pt-3 border-t border-gray-50">
                          <button
                            onClick={() => router.push(`/hometuition/${ht._id}/edit`)}
                            className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-medium bg-gray-50 text-gray-600 hover:bg-gray-100 transition"
                          >
                            <Pencil className="w-3 h-3" /> Edit
                          </button>
                          <button
                            onClick={() => handleDeleteHomeTuition(ht._id)}
                            className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-medium bg-red-50 text-red-600 hover:bg-red-100 transition"
                          >
                            <Trash2 className="w-3 h-3" /> Delete
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* RIGHT COLUMN 2: My Vacancies (Show if has vacancies or is coaching/school/admin/consultant) */}
          {(userVacancies.length > 0 || session.user.role === 'coaching' || session.user.role === 'school' || session.user.role === 'hr' || session.user.role === 'consultant' || coachingProfile || schoolProfile || consultantProfile) && (
            <div className={`lg:col-span-1 ${isParentOrStudent ? 'order-3' : ''} mt-8 lg:mt-0`}>
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 flex flex-col h-full">
                <div className="p-6 border-b flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <Briefcase className="w-5 h-5 text-indigo-600" />
                    <h3 className="font-bold text-gray-800">My Job Posts</h3>
                  </div>
                  <button
                    onClick={() => router.push('/vacancies')}
                    className="p-2 rounded-full transition shadow-sm bg-indigo-600 text-white hover:bg-indigo-700"
                    title="Post New Job"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-6 flex-1 overflow-y-auto max-h-[800px] space-y-4">
                  {activityLoading ? (
                    <div data-testid="activity-skeleton" className="space-y-3 animate-pulse">
                      <div className="h-24 bg-gray-100 rounded-xl" />
                      <div className="h-24 bg-gray-100 rounded-xl" />
                    </div>
                  ) : userVacancies.length === 0 ? (
                    <div className="text-center py-8 px-4 rounded-xl bg-gray-50 border border-dashed border-gray-200">
                      <p className="text-gray-500 text-sm">No active job posts.</p>
                      <button
                        onClick={() => router.push('/vacancies')}
                        className="font-semibold text-sm mt-2 text-indigo-600 hover:text-indigo-800"
                      >
                        Post a Vacancy
                      </button>
                    </div>
                  ) : (
                    userVacancies.map((job) => (
                      <div key={job._id} className="group flex flex-col bg-white rounded-xl border border-gray-200 hover:border-indigo-300 hover:shadow-lg transition-all p-5 relative overflow-hidden">
                        <div className={`absolute top-0 left-0 w-full h-1 ${job.isApproved !== false ? 'bg-green-500' : 'bg-yellow-400'}`}></div>

                        <div className="flex justify-between items-start mb-3">
                          <h4 className="font-bold text-gray-900 text-base leading-tight pr-4 line-clamp-2">{job.jobTitle}</h4>
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 shadow-sm ${job.isApproved !== false ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-yellow-50 text-yellow-700 border border-yellow-200'}`}>
                            {job.isApproved !== false ? 'Live' : 'Unpublished'}
                          </span>
                        </div>

                        <div className="space-y-2 mb-5 flex-1">
                          <p className="text-sm text-gray-600 flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-gray-400 shrink-0" />
                            <span className="truncate font-medium">{job.companyName}</span>
                          </p>
                          {job.location && (
                            <p className="text-sm text-gray-500 flex items-center gap-2">
                              <MapPin className="w-4 h-4 text-gray-400 shrink-0" />
                              <span className="truncate">{job.location}</span>
                            </p>
                          )}
                          <div className="flex flex-wrap gap-2 mt-2">
                            {job.subject && (
                              <span className="px-2 py-1 bg-blue-50 text-blue-700 text-[10px] font-semibold rounded flex items-center gap-1">
                                <BookOpen className="w-3 h-3" /> {job.subject}
                              </span>
                            )}
                            {job.jobType && (
                              <span className="px-2 py-1 bg-purple-50 text-purple-700 text-[10px] font-semibold rounded flex items-center gap-1">
                                <Briefcase className="w-3 h-3" /> {job.jobType}
                              </span>
                            )}
                            {job.experience && (
                              <span className="px-2 py-1 bg-orange-50 text-orange-700 text-[10px] font-semibold rounded flex items-center gap-1">
                                <Clock className="w-3 h-3" /> {job.experience} Exp
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="pt-4 border-t border-gray-100 mt-auto">
                          <div className="flex gap-2">
                            <button
                              onClick={() => router.push(`/vacancies/${job._id}/applicants`)}
                              className="flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 hover:text-indigo-800 transition-colors border border-indigo-100 shadow-sm"
                            >
                              <Users className="w-4 h-4" /> Applicants
                            </button>
                            <div className="flex gap-2">
                              <button
                                onClick={() => router.push(`/vacancies/${job._id}/edit`)}
                                className="p-2 rounded-lg text-gray-600 bg-white border border-gray-200 hover:bg-gray-50 hover:text-gray-900 transition-colors shadow-sm"
                                title="Edit Job"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                onClick={async () => {
                                  if (!confirm("Are you sure you want to delete this job posting?")) return;
                                  try {
                                    const res = await fetch(`/api/vacancies/${job._id}`, {
                                      method: 'DELETE',
                                    });
                                    if (!res.ok) throw new Error('Failed');
                                    setUserVacancies(prev => prev.filter(v => v._id !== job._id));
                                  } catch { alert("Failed to delete"); }
                                }}
                                className="p-2 rounded-lg text-red-600 bg-white border border-gray-200 hover:bg-red-50 hover:border-red-200 transition-colors shadow-sm"
                                title="Delete Job"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SAVED JOBS & SHORTLISTED CANDIDATES */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  <Bookmark className="w-5 h-5 text-amber-500" aria-hidden="true" />
                  Saved Jobs &amp; Shortlisted Profiles
                </h2>
                <p className="text-xs text-gray-500 mt-1">
                  Quickly revisit bookmarked vacancies or shortlisted educators.
                </p>
              </div>
              <button
                type="button"
                onClick={() => router.push('/vacancies')}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 shrink-0 self-start sm:self-auto"
              >
                Browse Vacancies &rarr;
              </button>
            </div>
            <div className="p-5 sm:p-6">
              {activityLoading ? (
                <div className="h-20 bg-gray-100 rounded-xl animate-pulse" />
              ) : savedItems.length === 0 ? (
                <p className="text-sm text-gray-500">
                  No saved jobs or shortlisted profiles yet. Bookmark vacancies on the job board or candidates in the directory.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {savedItems.map((saved) => {
                    const target = saved.item;
                    const isVacancy = saved.itemType === 'vacancy';
                    const isResource = saved.itemType === 'resource';
                    const title = isVacancy
                      ? target?.jobTitle || 'Saved Job'
                      : isResource
                        ? target?.title || 'Saved Resource'
                        : target?.name || 'Shortlisted Candidate';
                    const subtitle = isVacancy
                      ? target?.companyName || 'Opportunity'
                      : isResource
                        ? target?.subject || target?.resourceType || 'Digital Library'
                        : target?.designation || target?.currentInstitute || saved.folderName || 'Educator';
                    const href = target
                      ? isVacancy
                        ? `/vacancies/${saved.itemId}`
                        : isResource
                          ? '/library'
                          : saved.candidateKind === 'non-teacher'
                            ? `/nonteacherspublic/${saved.itemId}`
                            : `/teacherspublic/${saved.itemId}`
                      : null;

                    return (
                      <div
                        key={saved._id}
                        className="rounded-xl border border-gray-200 bg-gray-50/50 p-4 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-amber-50 text-amber-800 border border-amber-200">
                              {isVacancy ? 'Saved Job' : isResource ? 'Library Resource' : saved.folderName || 'Shortlist'}
                            </span>
                            <button
                              type="button"
                              aria-label="Remove saved item"
                              onClick={async () => {
                                try {
                                  const res = await fetch(`/api/saved?id=${encodeURIComponent(saved._id)}`, {
                                    method: 'DELETE',
                                  });
                                  if (!res.ok) throw new Error('Failed to remove');
                                  setSavedItems((prev) => prev.filter((item) => item._id !== saved._id));
                                  toast.success('Removed from saved items');
                                } catch {
                                  toast.error('Failed to remove saved item');
                                }
                              }}
                              className="text-xs text-gray-400 hover:text-red-600 transition"
                            >
                              Remove
                            </button>
                          </div>
                          <h3 className="font-bold text-gray-900 text-sm truncate">{title}</h3>
                          <p className="text-xs text-gray-500 truncate mt-0.5">{subtitle}</p>
                        </div>
                        {href && (
                          <button
                            type="button"
                            onClick={() => router.push(href)}
                            className="text-xs font-semibold text-blue-600 hover:text-blue-800 text-left"
                          >
                            View Details &rarr;
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* ACCOUNT SETTINGS & EMAIL ALERT PREFERENCES */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-gray-900">Email Alert Preferences</h2>
                <p className="text-xs text-gray-500 mt-1">
                  Receive transactional email updates when your application stage changes.
                </p>
              </div>
              <label className="inline-flex items-center gap-2.5 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={emailAlertsEnabled}
                  disabled={emailAlertsBusy}
                  onChange={async (e) => {
                    const nextVal = e.target.checked;
                    setEmailAlertsBusy(true);
                    try {
                      const res = await fetch('/api/user/account', {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ emailAlertsEnabled: nextVal }),
                      });
                      if (!res.ok) throw new Error('Update failed');
                      setEmailAlertsEnabled(nextVal);
                      toast.success(nextVal ? 'Email alerts enabled' : 'Email alerts paused');
                    } catch {
                      toast.error('Failed to update email alert preference');
                    } finally {
                      setEmailAlertsBusy(false);
                    }
                  }}
                  className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-xs font-semibold text-gray-700">
                  {emailAlertsEnabled ? 'Alerts Enabled' : 'Alerts Paused'}
                </span>
              </label>
            </div>

            {session?.user?.role !== 'admin' && (
              <div className="pt-4 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-gray-900">Account Settings</h2>
                  <p className="text-xs text-gray-500 mt-1">
                    Permanently remove your TeachingCommunity login and personal profile records.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteConfirmText('');
                    setDeletePassword('');
                    setDeleteError('');
                    setShowDeleteModal(true);
                  }}
                  className="px-4 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition shrink-0"
                >
                  Delete My Account
                </button>
              </div>
            )}
          </div>

        </div>
      </div>

      <ConfirmDialog
        open={Boolean(withdrawAppTarget)}
        title="Withdraw Application"
        description={`Are you sure you want to withdraw your application${withdrawAppTarget?.vacancyId?.jobTitle ? ` for "${withdrawAppTarget.vacancyId.jobTitle}"` : ''}?`}
        confirmLabel="Withdraw Application"
        busy={withdrawBusy}
        onCancel={() => setWithdrawAppTarget(null)}
        onConfirm={async () => {
          if (!withdrawAppTarget?._id) return;
          setWithdrawBusy(true);
          try {
            const res = await fetch(`/api/applications/${withdrawAppTarget._id}`, {
              method: 'DELETE',
            });
            if (!res.ok) {
              const errData = await res.json().catch(() => ({}));
              throw new Error(errData.message || 'Failed to withdraw application');
            }
            setUserApplications((prev) =>
              prev.filter((item) => String(item._id) !== String(withdrawAppTarget._id))
            );
            toast.success('Application withdrawn');
            setWithdrawAppTarget(null);
          } catch (err) {
            toast.error(err.message || 'Failed to withdraw application');
          } finally {
            setWithdrawBusy(false);
          }
        }}
      />

      {showDeleteModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl border border-gray-100">
            <h3 id="delete-account-title" className="text-lg font-bold text-gray-900">
              Delete Account Permanently
            </h3>
            <p className="text-sm text-gray-600">
              This will permanently remove your login account and personal profile records. Type <strong>DELETE</strong> to confirm.
            </p>
            {deleteError && (
              <div role="alert" className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-xs">
                {deleteError}
              </div>
            )}
            <div className="space-y-3">
              <div>
                <label htmlFor="delete-confirm-input" className="block text-xs font-semibold text-gray-700 mb-1">
                  Confirmation (type DELETE)
                </label>
                <input
                  id="delete-confirm-input"
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder="DELETE"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label htmlFor="delete-password-input" className="block text-xs font-semibold text-gray-700 mb-1">
                  Current Password (leave blank if Google-only sign-in)
                </label>
                <input
                  id="delete-password-input"
                  type="password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={async () => {
                  setDeleteBusy(true);
                  setDeleteError('');
                  try {
                    const res = await fetch('/api/user/account', {
                      method: 'DELETE',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        confirmText: deleteConfirmText,
                        password: deletePassword,
                      }),
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok) {
                      setDeleteError(data.error || 'Failed to delete account');
                      setDeleteBusy(false);
                      return;
                    }
                    await signOut({ callbackUrl: '/' });
                  } catch {
                    setDeleteError('Network error while deleting account.');
                    setDeleteBusy(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-semibold hover:bg-red-700 disabled:opacity-60"
              >
                {deleteBusy ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Helper Components for Cleaner JSX

function RoleCard({ icon: Icon, color, title, desc, onClick }) {
  const colorClasses = {
    blue: "bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white",
    green: "bg-green-50 text-green-600 group-hover:bg-green-600 group-hover:text-white",
    purple: "bg-purple-50 text-purple-600 group-hover:bg-purple-600 group-hover:text-white",
    red: "bg-red-50 text-red-600 group-hover:bg-red-600 group-hover:text-white",
    amber: "bg-amber-50 text-amber-600 group-hover:bg-amber-600 group-hover:text-white",
    orange: "bg-orange-50 text-orange-600 group-hover:bg-orange-600 group-hover:text-white",
    teal: "bg-teal-50 text-teal-600 group-hover:bg-teal-600 group-hover:text-white",
  };

  return (
    <button onClick={onClick} className="group text-left p-6 rounded-2xl border border-gray-100 hover:shadow-lg transition-all duration-300 bg-white">
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-4 transition-colors ${colorClasses[color]}`}>
        <Icon className="w-6 h-6" />
      </div>
      <h3 className="font-bold text-gray-900 mb-1">{title}</h3>
      <p className="text-xs text-gray-500 leading-relaxed">{desc}</p>
    </button>
  );
}

function ProfileContextWrapper({ title, color, icon: Icon, children, onEdit, onViewPublic, onViewInbox, completionPercentage }) {
  const colors = {
    blue: "text-blue-600 border-blue-100 bg-blue-50",
    green: "text-green-600 border-green-100 bg-green-50",
    purple: "text-purple-600 border-purple-100 bg-purple-50",
    red: "text-red-600 border-red-100 bg-red-50",
    amber: "text-amber-600 border-amber-100 bg-amber-50",
    orange: "text-orange-600 border-orange-100 bg-orange-50",
    teal: "text-teal-600 border-teal-100 bg-teal-50",
  };

  const getProgressColor = (percent) => {
    if (percent > 90) return { bg: "bg-green-500", text: "text-green-600" };
    if (percent >= 70) return { bg: "bg-orange-500", text: "text-orange-600" };
    return { bg: "bg-red-500", text: "text-red-600" };
  };

  const progressColor = completionPercentage !== undefined ? getProgressColor(completionPercentage) : null;

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="px-4 sm:px-6 py-4 border-b border-gray-50 flex flex-wrap justify-between items-center gap-3 bg-gray-50/30">
        <div className="flex items-center gap-3">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${colors[color].split(' ')[2]}`}>
            <Icon className={`w-4 h-4 ${colors[color].split(' ')[0]}`} />
          </div>
          <h3 className="font-bold text-gray-800">{title}</h3>
        </div>

        {/* Completion Percentage Middle Section */}
        {completionPercentage !== undefined && (
          <div className="flex flex-col items-center justify-center px-4 hidden sm:flex">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Profile Completion</span>
              <span className={`text-sm font-bold ${progressColor.text}`}>{completionPercentage}%</span>
            </div>
            <div className="w-48 h-2 bg-gray-200 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ease-out ${progressColor.bg}`}
                style={{ width: `${completionPercentage}%` }}
              ></div>
            </div>
          </div>
        )}

        <div className="flex gap-2">
          {onViewInbox && (
            <button onClick={onViewInbox} className="px-3 py-1.5 rounded-lg text-xs font-bold shadow-sm text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 transition flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5" /> Inbox
            </button>
          )}
          {onViewPublic && (
            <button onClick={onViewPublic} className="px-4 py-1.5 rounded-lg text-xs font-semibold text-gray-600 bg-white border border-gray-200 hover:bg-gray-50 transition">
              Public View
            </button>
          )}
          {onEdit && (
            <button onClick={onEdit} className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white bg-gray-900 hover:bg-gray-800 transition shadow-sm">
              Edit
            </button>
          )}
        </div>
      </div>

      {/* Mobile visible completion */}
      {completionPercentage !== undefined && (
        <div className="px-6 py-3 border-b border-gray-50 sm:hidden flex flex-col items-center justify-center bg-gray-50/20">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Profile Completion</span>
            <span className={`text-sm font-bold ${progressColor.text}`}>{completionPercentage}%</span>
          </div>
          <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ease-out ${progressColor.bg}`}
              style={{ width: `${completionPercentage}%` }}
            ></div>
          </div>
        </div>
      )}

      <div className="p-6">
        {children}
      </div>
    </div>
  );
}
