'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import {
  Search,
  Plus,
  MapPin,
  Briefcase,
  Filter,
  Loader2,
  Layers,
  BookOpen,
  Bookmark,
  CheckCircle2,
  FileText,
  Zap,
  IndianRupee
} from 'lucide-react';
import toast from 'react-hot-toast';
import { TEACHING_CATEGORIES } from '@/utils/teachingCategories';
import { STATE_OPTIONS, CITIES_BY_STATE } from '@/utils/indianCities';
import { normalizeImageUrl } from '@/lib/imageUtils';
import { parsePageInput, resolveInitialPage } from '@/lib/teacherPagination';

const ALL_EXAMS = Array.from(new Set(Object.values(TEACHING_CATEGORIES).flatMap(c => c.exams))).sort();
const ALL_SUBJECTS = Array.from(new Set(Object.values(TEACHING_CATEGORIES).flatMap(c => c.subjects))).sort();

const getDirectImageUrl = normalizeImageUrl;

const BOARD_OPTIONS = ['CBSE', 'ICSE', 'ISC', 'IB', 'IGCSE', 'State Board'];
const CTC_BAND_OPTIONS = [
  { value: '0-5', label: '0 - 5 LPA' },
  { value: '5-10', label: '5 - 10 LPA' },
  { value: '10-20', label: '10 - 20 LPA' },
  { value: '20+', label: '20+ LPA' },
];

const EMPTY_FILTERS = {
  search: '',
  category: '',
  subject: '',
  experience: '',
  state: '',
  city: '',
  exam: '',
  board: '',
  preferedState: '',
  immediateOnly: '',
  verifiedOnly: '',
  hasResumeOnly: '',
  ctcBand: '',
};

export default function TeachersPublicClient({
  initialTeachers = [],
  initialPageParam = '',
  initialPagination = null,
  initialFilters = null,
  canUseSalaryFilter = false,
  canShortlist = false,
}) {
  const { data: session } = useSession();
  const ITEMS_PER_PAGE = 20;
  const roleCanShortlist =
    canShortlist ||
    Boolean(
      session?.user?.role &&
        ['coaching', 'school', 'consultant', 'admin', 'hr'].includes(session.user.role)
    );
  const roleCanFilterSalary = canUseSalaryFilter || roleCanShortlist;
  const [shortlistedIds, setShortlistedIds] = useState(() => new Set());

  const initialTotal = initialPagination?.total ?? (initialTeachers?.length || 0);
  const initialPages = Math.max(
    1,
    initialPagination?.pages ?? Math.ceil(initialTotal / ITEMS_PER_PAGE)
  );
  const initialPage = initialPagination?.page
    ? Math.min(Math.max(1, initialPagination.page), initialPages)
    : resolveInitialPage(initialPageParam, initialTotal, ITEMS_PER_PAGE);

  const mergedInitialFilters = { ...EMPTY_FILTERS, ...(initialFilters || {}) };

  const [teachers, setTeachers] = useState(initialTeachers || []);
  const [totalResults, setTotalResults] = useState(initialTotal);
  const [totalPages, setTotalPages] = useState(initialPages);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(
    Boolean(
      mergedInitialFilters.category ||
        mergedInitialFilters.subject ||
        mergedInitialFilters.experience ||
        mergedInitialFilters.state ||
        mergedInitialFilters.city ||
        mergedInitialFilters.exam ||
        mergedInitialFilters.board ||
        mergedInitialFilters.preferedState ||
        mergedInitialFilters.immediateOnly ||
        mergedInitialFilters.verifiedOnly ||
        mergedInitialFilters.hasResumeOnly ||
        mergedInitialFilters.ctcBand
    )
  );
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [pageInput, setPageInput] = useState(String(initialPage));
  const [pageError, setPageError] = useState('');
  const [filters, setFilters] = useState(mergedInitialFilters);

  const filtersRef = useRef(mergedInitialFilters);
  const abortControllerRef = useRef(null);
  const debounceRef = useRef(null);

  const syncUrlState = useCallback((nextFilters, nextPage, replace = false) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    Object.keys(EMPTY_FILTERS).forEach((key) => url.searchParams.delete(key));
    Object.entries(nextFilters || {}).forEach(([key, value]) => {
      if (typeof value === 'string' && value.trim() !== '') {
        url.searchParams.set(key, value.trim());
      }
    });
    if (nextPage <= 1) {
      url.searchParams.delete('page');
    } else {
      url.searchParams.set('page', String(nextPage));
    }
    const nextHref = `${url.pathname}${url.search}${url.hash}`;
    const currentHref = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextHref === currentHref) return;
    if (replace) {
      window.history.replaceState(null, '', nextHref);
    } else {
      window.history.pushState(null, '', nextHref);
    }
  }, []);

  const fetchServerTeachers = useCallback(async (nextFilters, nextPage) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      params.set('page', String(nextPage));
      params.set('limit', String(ITEMS_PER_PAGE));
      Object.entries(nextFilters || {}).forEach(([key, value]) => {
        if (typeof value === 'string' && value.trim() !== '') {
          params.set(key, value.trim());
        }
      });

      const res = await fetch(`/api/teachers?${params.toString()}`, {
        signal: controller.signal,
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new Error(`Failed to fetch teachers (${res.status})`);
      }
      const data = await res.json();
      const nextTeachers = Array.isArray(data?.teachers) ? data.teachers : [];
      const pag = data?.pagination || {};
      const nextTotal = typeof pag.total === 'number' ? pag.total : nextTeachers.length;
      const nextTotalPages = Math.max(
        1,
        typeof pag.pages === 'number' ? pag.pages : Math.ceil(nextTotal / ITEMS_PER_PAGE)
      );
      const resolvedPage = Math.min(
        Math.max(1, typeof pag.page === 'number' ? pag.page : nextPage),
        nextTotalPages
      );

      setTeachers(nextTeachers);
      setTotalResults(nextTotal);
      setTotalPages(nextTotalPages);
      setCurrentPage(resolvedPage);
      setPageInput(String(resolvedPage));
    } catch (err) {
      if (err?.name === 'AbortError') return;
      console.error('Error fetching paginated teachers:', err);
      setError(err?.message || 'Failed to load teachers');
    } finally {
      if (abortControllerRef.current === controller) {
        setIsLoading(false);
      }
    }
  }, [ITEMS_PER_PAGE]);

  const scheduleServerFetch = useCallback((nextFilters, nextPage, debounce = false) => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (debounce) {
      debounceRef.current = setTimeout(() => {
        fetchServerTeachers(nextFilters, nextPage);
      }, 250);
    } else {
      fetchServerTeachers(nextFilters, nextPage);
    }
  }, [fetchServerTeachers]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, []);

  const navigateToPage = useCallback((targetPage, totalPagesCount, { replace = false } = {}) => {
    const safeTotal = Math.max(1, totalPagesCount || totalPages);
    const clampedPage = Math.min(Math.max(1, targetPage), safeTotal);
    setCurrentPage(clampedPage);
    setPageInput(String(clampedPage));
    setPageError('');
    syncUrlState(filtersRef.current, clampedPage, replace);
    scheduleServerFetch(filtersRef.current, clampedPage, false);
  }, [scheduleServerFetch, syncUrlState, totalPages]);

  const resetToFirstPage = useCallback((nextFilters = filtersRef.current) => {
    setCurrentPage(1);
    setPageInput('1');
    setPageError('');
    syncUrlState(nextFilters, 1, true);
  }, [syncUrlState]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      const sp = new URLSearchParams(window.location.search);
      const restoredFilters = { ...EMPTY_FILTERS };
      Object.keys(EMPTY_FILTERS).forEach((key) => {
        const val = sp.get(key);
        if (val !== null) restoredFilters[key] = val;
      });
      const rawPage = Number(sp.get('page') || '1');
      const resolved = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

      filtersRef.current = restoredFilters;
      setFilters(restoredFilters);
      setCurrentPage(resolved);
      setPageInput(String(resolved));
      setPageError('');
      scheduleServerFetch(restoredFilters, resolved, false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [scheduleServerFetch]);

  useEffect(() => {
    if (!roleCanShortlist) return;
    let cancelled = false;
    fetch('/api/saved?itemType=candidate&idsOnly=1')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.ids)) {
          setShortlistedIds(new Set(data.ids));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [roleCanShortlist]);

  const handleToggleShortlist = async (teacherId) => {
    const idStr = String(teacherId);
    const alreadySaved = shortlistedIds.has(idStr);
    try {
      if (alreadySaved) {
        const res = await fetch(
          `/api/saved?itemType=candidate&itemId=${encodeURIComponent(idStr)}`,
          { method: 'DELETE' }
        );
        if (!res.ok) throw new Error('Failed to remove shortlist');
        setShortlistedIds((prev) => {
          const next = new Set(prev);
          next.delete(idStr);
          return next;
        });
        toast.success('Removed from shortlist');
      } else {
        const res = await fetch('/api/saved', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            itemType: 'candidate',
            itemId: idStr,
            candidateKind: 'teacher',
            folderName: 'Educator Directory',
          }),
        });
        if (!res.ok) throw new Error('Failed to shortlist candidate');
        setShortlistedIds((prev) => new Set([...prev, idStr]));
        toast.success('Candidate shortlisted to dashboard');
      }
    } catch (err) {
      toast.error(err.message || 'Could not update shortlist');
    }
  };

  /* ================= HANDLE FILTER INPUT ================= */
  const handleChange = (e) => {
    const { name, type, value, checked } = e.target;
    const nextVal = type === 'checkbox' ? (checked ? 'true' : '') : value;
    const nextFilters = { ...filtersRef.current, [name]: nextVal };
    filtersRef.current = nextFilters;
    setFilters(nextFilters);
    resetToFirstPage(nextFilters);
    const isTextInput = name === 'search' || name === 'experience';
    scheduleServerFetch(nextFilters, 1, isTextInput);
  };

  /* ================= UI ================= */
  return (
    <div className="min-h-screen bg-gray-50/50 p-4 sm:p-6 md:p-12">
      <div className="max-w-7xl mx-auto space-y-6">

        {/* HEADER SECTION */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Teacher Directory</h1>
            <p className="text-gray-500 mt-1">Manage and view all registered educators.</p>
          </div>

          {session?.user && (
            <Link
              href="/teachersadmin/new"
              className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            >
              <Plus className="w-5 h-5" />
              Add Teacher
            </Link>
          )}
        </div>

        {/* SEARCH & FILTER BAR */}
        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 flex flex-col gap-4">

          {/* Top Row: Search & Toggle */}
          <div className="flex gap-3 items-center w-full">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="h-5 w-5 text-gray-400" />
              </div>
              <input
                name="search"
                placeholder="Search by Name, Subject, or City"
                value={filters.search}
                onChange={handleChange}
                className="pl-10 w-full p-3 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition text-sm"
              />
            </div>
            <button
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              className={`shrink-0 flex items-center gap-2 px-4 py-3 rounded-lg border text-sm font-medium transition-colors ${showAdvancedFilters
                ? 'bg-blue-50 border-blue-200 text-blue-700'
                : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                }`}
            >
              <Filter className="w-4 h-4" />
              <span className="hidden sm:inline">Advanced Filters</span>
            </button>
          </div>

          {/* Advanced Filters Grid (Hidden by default) */}
          {showAdvancedFilters && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 pt-4 border-t border-gray-100 mt-2">

              {/* Category Filter */}
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Layers className="h-4 w-4 text-gray-400" />
                </div>
                <select
                  name="category"
                  value={filters.category}
                  onChange={handleChange}
                  className="pl-9 w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition text-sm text-gray-700"
                >
                  <option value="">All Categories</option>
                  {Object.entries(TEACHING_CATEGORIES).map(([key, val]) => (
                    <option key={key} value={key}>{val.label}</option>
                  ))}
                </select>
              </div>

              {/* Subject Filter */}
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <BookOpen className="h-4 w-4 text-gray-400" />
                </div>
                <select
                  name="subject"
                  value={filters.subject}
                  onChange={handleChange}
                  className="pl-9 w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition text-sm text-gray-700"
                >
                  <option value="">All Subjects</option>
                  {(filters.category ? TEACHING_CATEGORIES[filters.category].subjects : ALL_SUBJECTS).map(sub => (
                    <option key={sub} value={sub}>{sub}</option>
                  ))}
                </select>
              </div>

              {/* Exam Filter */}
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <BookOpen className="h-4 w-4 text-gray-400" />
                </div>
                <select
                  name="exam"
                  value={filters.exam}
                  onChange={handleChange}
                  className="pl-9 w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition text-sm text-gray-700"
                >
                  <option value="">All Exams</option>
                  {(filters.category ? TEACHING_CATEGORIES[filters.category].exams : ALL_EXAMS).map((exam) => (
                    <option key={exam} value={exam}>
                      {exam}
                    </option>
                  ))}
                </select>
              </div>

              {/* Experience Filter */}
              <div className="relative">
                <input
                  name="experience"
                  placeholder="Min Exp (Years)"
                  type="number"
                  value={filters.experience}
                  onChange={handleChange}
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition text-sm"
                />
              </div>


              {/* State Filter */}
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <MapPin className="h-4 w-4 text-gray-400" />
                </div>
                <select
                  name="state"
                  value={filters.state}
                  onChange={(e) => {
                    const nextFilters = { ...filtersRef.current, state: e.target.value, city: '' };
                    filtersRef.current = nextFilters;
                    setFilters(nextFilters);
                    resetToFirstPage(nextFilters);
                    scheduleServerFetch(nextFilters, 1, false);
                  }}
                  className="pl-9 w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition text-sm text-gray-700"
                >
                  <option value="">All States</option>
                  {STATE_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>

              {/* City Filter */}
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <MapPin className="h-4 w-4 text-gray-400" />
                </div>
                <select
                  name="city"
                  value={filters.city}
                  onChange={handleChange}
                  disabled={!filters.state}
                  className={`pl-9 w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition text-sm text-gray-700 ${!filters.state ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <option value="">{filters.state ? 'All Cities' : 'Select State First'}</option>
                  {filters.state && CITIES_BY_STATE[filters.state]?.map(city => (
                    <option key={city} value={city}>{city}</option>
                  ))}
                </select>
              </div>

              {/* Board Filter */}
              <div className="relative">
                <select
                  name="board"
                  aria-label="Filter by School Board"
                  value={filters.board}
                  onChange={handleChange}
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition text-sm text-gray-700"
                >
                  <option value="">All Boards</option>
                  {BOARD_OPTIONS.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </div>

              {/* Preferred Relocation State */}
              <div className="relative">
                <select
                  name="preferedState"
                  aria-label="Filter by Preferred State"
                  value={filters.preferedState}
                  onChange={handleChange}
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition text-sm text-gray-700"
                >
                  <option value="">Any Preferred State</option>
                  {STATE_OPTIONS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              {/* Salary / CTC Band (Recruiters / HR / Admin only) */}
              {roleCanFilterSalary && (
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <IndianRupee className="h-4 w-4 text-gray-400" />
                  </div>
                  <select
                    name="ctcBand"
                    aria-label="Filter by CTC Band"
                    value={filters.ctcBand}
                    onChange={handleChange}
                    className="pl-9 w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition text-sm text-gray-700"
                  >
                    <option value="">Any CTC Band</option>
                    {CTC_BAND_OPTIONS.map((band) => (
                      <option key={band.value} value={band.value}>{band.label}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Recruiter Toggle Chips */}
              <div className="sm:col-span-2 md:col-span-3 lg:col-span-6 flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    name="immediateOnly"
                    checked={filters.immediateOnly === 'true'}
                    onChange={handleChange}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  Immediate Joiners Only
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    name="verifiedOnly"
                    checked={filters.verifiedOnly === 'true'}
                    onChange={handleChange}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  Verified Educators Only
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    name="hasResumeOnly"
                    checked={filters.hasResumeOnly === 'true'}
                    onChange={handleChange}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  Has Resume Only
                </label>
              </div>
            </div>
          )}
        </div>

        {/* LOADING STATE */}
        {isLoading && (
          <div className="flex flex-col items-center justify-center py-20 text-gray-500">
            <Loader2 className="w-8 h-8 animate-spin mb-2 text-blue-600" />
            <p>Loading teacher profiles...</p>
          </div>
        )}

        {/* ERROR STATE */}
        {error && (
          <div className="p-4 bg-red-50 text-red-700 border border-red-200 rounded-lg">
            Error: {error}
          </div>
        )}

        {/* LIST SECTION */}
        {!isLoading && !error && (() => {
          const paginatedTeachers = teachers;

          return (
            <div className="space-y-6">
              {totalResults > 0 && paginatedTeachers.length > 0 ? (
                <div className="flex flex-col h-full gap-6">
                  {/* Grid of Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                    {paginatedTeachers.map((teacher) => {
                      const validPhotoUrl = getDirectImageUrl(teacher.photoUrl);
                      return (
                        <div key={teacher._id} className="bg-white rounded-2xl shadow-sm border border-gray-200 p-5 hover:border-blue-300 hover:shadow-lg transition-all duration-300 flex flex-col h-full group">

                          {/* Name & Avatar */}
                          <div className="flex items-center gap-4 mb-4">
                            <div className="h-14 w-14 rounded-full bg-gray-50 border border-gray-100 flex items-center justify-center overflow-hidden shrink-0">
                              <img
                                src={validPhotoUrl || "/logo.png"}
                                alt={teacher.name || "Teacher Photo"}
                                width={56}
                                height={56}
                                loading="lazy"
                                decoding="async"
                                className={`w-full h-full ${validPhotoUrl ? 'object-cover' : 'object-contain p-1'}`}
                                onError={(e) => { e.target.onerror = null; e.target.src = "/logo.png"; e.target.className = "w-full h-full object-contain p-1"; }}
                              />
                            </div>
                            <div className="overflow-hidden">
                              <h3 className="font-bold text-gray-900 group-hover:text-blue-700 transition-colors truncate">{teacher.name}</h3>
                              <div className="text-xs text-gray-500 flex items-center gap-1 mt-0.5 truncate">
                                <MapPin className="w-3 h-3 shrink-0" /> <span className="truncate">{teacher.city ? `${teacher.city}, ` : ''}{teacher.state || 'Location N/A'}</span>
                              </div>
                            </div>
                          </div>

                          {/* Info Rows */}
                          <div className="space-y-2.5 mb-5 flex-1">
                            <div className="flex items-start gap-2 text-sm text-gray-600">
                              <BookOpen className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                              <span className="line-clamp-2">
                                {Array.isArray(teacher.subject) ? teacher.subject.join(', ') : (teacher.subject || 'Expertise not specified')}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 text-sm text-gray-600">
                              <Briefcase className="w-4 h-4 text-blue-500 shrink-0" />
                              <span className="truncate">{teacher.experience ? `${teacher.experience} Years Experience` : 'Experience N/A'}</span>
                            </div>

                            {teacher.designation && (
                              <div className="flex items-center gap-2 text-xs text-indigo-700 font-semibold">
                                <span>{teacher.designation}</span>
                              </div>
                            )}

                            {teacher.currentInstitute && (
                              <div className="flex items-center gap-2 text-sm text-gray-600 truncate mt-2">
                                <span className="bg-blue-50 text-blue-700 px-2 py-1 rounded-md text-xs font-semibold truncate border border-blue-100">
                                  🏢 {teacher.currentInstitute}
                                </span>
                              </div>
                            )}

                            {(teacher.isVerified || teacher.isImmediateAvailable || teacher.hasResume) && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {teacher.isVerified && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    <CheckCircle2 className="w-3 h-3" /> Verified
                                  </span>
                                )}
                                {teacher.isImmediateAvailable && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                    <Zap className="w-3 h-3" /> Immediate
                                  </span>
                                )}
                                {teacher.hasResume && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                    <FileText className="w-3 h-3" /> Resume
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Action Button */}
                          <div className="pt-4 border-t border-gray-100 mt-auto flex items-center gap-2">
                            <Link
                              href={`/teacherspublic/${teacher._id}`}
                              className="flex-1 text-center bg-blue-50 border border-blue-100 text-blue-700 py-2.5 rounded-xl font-bold hover:bg-blue-600 hover:text-white transition-colors duration-300"
                            >
                              View Profile
                            </Link>
                            {roleCanShortlist && (
                              <button
                                type="button"
                                onClick={() => handleToggleShortlist(teacher._id)}
                                aria-label={shortlistedIds.has(String(teacher._id)) ? 'Remove candidate shortlist' : 'Shortlist candidate'}
                                title={shortlistedIds.has(String(teacher._id)) ? 'Shortlisted' : 'Shortlist Candidate'}
                                className={`p-2.5 rounded-xl border transition shrink-0 ${
                                  shortlistedIds.has(String(teacher._id))
                                    ? 'bg-amber-50 border-amber-200 text-amber-700'
                                    : 'bg-white border-gray-200 text-gray-500 hover:text-amber-700 hover:border-amber-200'
                                }`}
                              >
                                <Bookmark className={`w-4 h-4 ${shortlistedIds.has(String(teacher._id)) ? 'fill-amber-500 text-amber-500' : ''}`} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Pagination Control */}
                  {totalPages > 1 && (
                    <nav
                      aria-label="Teacher Directory Pagination"
                      className="px-4 sm:px-6 py-4 flex flex-col gap-3 border border-gray-200 bg-white rounded-xl shadow-sm"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                        <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2 text-sm text-gray-500">
                          <span data-testid="results-counter">
                            Showing <span className="font-medium text-gray-900">{(currentPage - 1) * ITEMS_PER_PAGE + 1}</span> to{' '}
                            <span className="font-medium text-gray-900">{Math.min(currentPage * ITEMS_PER_PAGE, totalResults)}</span> of{' '}
                            <span className="font-medium text-gray-900">{totalResults}</span> results
                          </span>
                          <span className="text-gray-300 hidden sm:inline" aria-hidden="true">|</span>
                          <span data-testid="page-indicator" className="font-medium text-gray-700">
                            Page <span className="font-semibold text-gray-900">{currentPage}</span> of{' '}
                            <span className="font-semibold text-gray-900">{totalPages}</span>
                          </span>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => navigateToPage(currentPage - 1, totalPages)}
                              disabled={currentPage === 1}
                              className="flex-1 sm:flex-none px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                            >
                              Previous
                            </button>
                            <button
                              type="button"
                              onClick={() => navigateToPage(currentPage + 1, totalPages)}
                              disabled={currentPage === totalPages}
                              className="flex-1 sm:flex-none px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                            >
                              Next
                            </button>
                          </div>

                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const result = parsePageInput(pageInput, totalPages);
                              if (!result.valid) {
                                setPageError(result.error);
                                return;
                              }
                              navigateToPage(result.page, totalPages);
                            }}
                            className="flex items-center gap-2"
                            noValidate
                          >
                            <label
                              htmlFor="teacher-directory-page-input"
                              className="text-sm text-gray-600 whitespace-nowrap"
                            >
                              Go to page
                            </label>
                            <input
                              id="teacher-directory-page-input"
                              name="pageNumber"
                              type="text"
                              inputMode="numeric"
                              value={pageInput}
                              onChange={(e) => {
                                setPageInput(e.target.value);
                                if (pageError) setPageError('');
                              }}
                              aria-label={`Enter page number between 1 and ${totalPages}`}
                              aria-invalid={Boolean(pageError)}
                              aria-describedby={pageError ? 'teacher-directory-page-error' : undefined}
                              placeholder={`1-${totalPages}`}
                              className={`w-20 px-3 py-2 bg-gray-50 border rounded-lg text-sm text-gray-900 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition ${
                                pageError ? 'border-red-400 bg-red-50/40' : 'border-gray-300'
                              }`}
                            />
                            <button
                              type="submit"
                              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 transition-colors"
                            >
                              Go
                            </button>
                          </form>
                        </div>
                      </div>
                      {pageError && (
                        <p
                          id="teacher-directory-page-error"
                          role="alert"
                          className="text-xs text-red-600 font-medium lg:text-right"
                        >
                          {pageError}
                        </p>
                      )}
                    </nav>
                  )}
                </div>
              ) : (
                /* EMPTY STATE */
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <div className="bg-gray-100 p-4 rounded-full mb-3">
                    <Filter className="w-6 h-6 text-gray-400" />
                  </div>
                  <h3 className="text-lg font-medium text-gray-900">No teachers found</h3>
                  <p className="text-gray-500 max-w-sm mt-1">
                    We couldn't find any teachers matching your current filters. Try adjusting your search criteria.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const cleared = {
                        search: '',
                        category: '',
                        subject: '',
                        experience: '',
                        state: '',
                        city: '',
                        exam: '',
                        board: '',
                        preferedState: '',
                        immediateOnly: '',
                        verifiedOnly: '',
                        hasResumeOnly: '',
                        ctcBand: '',
                      };
                      filtersRef.current = cleared;
                      setFilters({ search: '', category: '', subject: '', experience: '', state: '', city: '', exam: '', board: '', preferedState: '', immediateOnly: '', verifiedOnly: '', hasResumeOnly: '', ctcBand: '' });
                      resetToFirstPage(cleared);
                      scheduleServerFetch(cleared, 1, false);
                    }}
                    className="mt-4 text-blue-600 font-medium hover:underline"
                  >
                    Clear all filters
                  </button>
                </div>
              )}
            </div>
          );
        })()}
      </div>
    </div>
  );
}