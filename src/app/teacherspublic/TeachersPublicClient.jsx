'use client';

import { useEffect, useState, useDeferredValue, useCallback } from 'react';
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
  BookOpen
} from 'lucide-react';
import { TEACHING_CATEGORIES } from '@/utils/teachingCategories';
import { STATE_OPTIONS, CITIES_BY_STATE } from '@/utils/indianCities';
import { normalizeImageUrl } from '@/lib/imageUtils';
import { parsePageInput, resolveInitialPage } from '@/lib/teacherPagination';

const ALL_EXAMS = Array.from(new Set(Object.values(TEACHING_CATEGORIES).flatMap(c => c.exams))).sort();
const ALL_SUBJECTS = Array.from(new Set(Object.values(TEACHING_CATEGORIES).flatMap(c => c.subjects))).sort();

const getDirectImageUrl = normalizeImageUrl;

export default function TeachersPublicClient({ initialTeachers, initialPageParam = '' }) {
  const { data: session } = useSession();
  const [teachers, setTeachers] = useState(initialTeachers || []);
  const [filteredTeachers, setFilteredTeachers] = useState(initialTeachers || []);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const ITEMS_PER_PAGE = 20;
  const initialPage = resolveInitialPage(initialPageParam, initialTeachers?.length || 0, ITEMS_PER_PAGE);
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [pageInput, setPageInput] = useState(String(initialPage));
  const [pageError, setPageError] = useState('');

  const syncUrlPage = useCallback((nextPage, replace = false) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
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

  const navigateToPage = useCallback((targetPage, totalPagesCount, { replace = false } = {}) => {
    const safeTotal = Math.max(1, totalPagesCount);
    const clampedPage = Math.min(Math.max(1, targetPage), safeTotal);
    setCurrentPage(clampedPage);
    setPageInput(String(clampedPage));
    setPageError('');
    syncUrlPage(clampedPage, replace);
  }, [syncUrlPage]);

  const resetToFirstPage = useCallback(() => {
    setCurrentPage(1);
    setPageInput('1');
    setPageError('');
    syncUrlPage(1, true);
  }, [syncUrlPage]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      const param = new URLSearchParams(window.location.search).get('page') || '';
      const resolved = resolveInitialPage(param, filteredTeachers.length, ITEMS_PER_PAGE);
      setCurrentPage(resolved);
      setPageInput(String(resolved));
      setPageError('');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [filteredTeachers.length]);

  useEffect(() => {
    const safeTotal = Math.max(1, Math.ceil(filteredTeachers.length / ITEMS_PER_PAGE));
    if (currentPage > safeTotal) {
      navigateToPage(safeTotal, safeTotal, { replace: true });
    }
  }, [filteredTeachers.length, currentPage, navigateToPage]);

  /* ================= FILTER STATES ================= */
  const [filters, setFilters] = useState({
    search: '', // Combined Name/Email search for cleaner UI
    category: '',
    subject: '',
    experience: '',
    state: '',
    city: '',
    exam: '',
  });
  const deferredFilters = useDeferredValue(filters);

  /* ================= MULTI-PARAMETER FILTER ================= */
  useEffect(() => {
    const filtered = teachers.filter((teacher) => {
      // Combined search logic (Name, Subject, or City)
      const searchLower = deferredFilters.search.toLowerCase();
      const nameMatch = teacher.name?.toLowerCase().includes(searchLower);
      const cityMatchSearch = teacher.city?.toLowerCase().includes(searchLower);
      const subjectSearch = Array.isArray(teacher.subject)
        ? teacher.subject.join(', ').toLowerCase().includes(searchLower)
        : teacher.subject?.toLowerCase().includes(searchLower);
      const isSearchMatch = !deferredFilters.search || nameMatch || cityMatchSearch || subjectSearch;

      const subjectMatch = Array.isArray(teacher.subject)
        ? teacher.subject.join(', ').toLowerCase().includes(deferredFilters.subject.toLowerCase())
        : teacher.subject?.toLowerCase().includes(deferredFilters.subject.toLowerCase());

      const experienceMatch = deferredFilters.experience
        ? String(teacher.experience || '').includes(deferredFilters.experience)
        : true;

      const stateMatch = teacher.state?.toLowerCase().includes(deferredFilters.state.toLowerCase());
      const cityMatch = teacher.city?.toLowerCase().includes(deferredFilters.city.toLowerCase());

      const examMatch = deferredFilters.exam
        ? (teacher.exams && Array.isArray(teacher.exams)
          ? teacher.exams.some(e => typeof e === 'string' && e.toLowerCase().includes(deferredFilters.exam.toLowerCase()))
          : (typeof teacher.exams === 'string' && teacher.exams.toLowerCase().includes(deferredFilters.exam.toLowerCase()))
        )
        : true;

      const categoryMatch = deferredFilters.category
        ? (teacher.categories?.includes(deferredFilters.category) || teacher.category === deferredFilters.category) // Support both new array and old string
        : true;


      return isSearchMatch && categoryMatch && subjectMatch && experienceMatch && stateMatch && (cityMatch || !deferredFilters.city) && (examMatch || !deferredFilters.exam);
    });

    setFilteredTeachers(filtered);
  }, [deferredFilters, teachers]);

  /* ================= HANDLE FILTER INPUT ================= */
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFilters((prev) => ({ ...prev, [name]: value }));
    resetToFirstPage();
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
                    setFilters(prev => ({ ...prev, state: e.target.value, city: '' }));
                    resetToFirstPage();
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
          const totalPages = Math.ceil(filteredTeachers.length / ITEMS_PER_PAGE);
          const paginatedTeachers = filteredTeachers.slice(
            (currentPage - 1) * ITEMS_PER_PAGE,
            currentPage * ITEMS_PER_PAGE
          );

          return (
            <div className="space-y-6">
              {filteredTeachers.length > 0 ? (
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
                          </div>

                          {/* Action Button */}
                          <div className="pt-4 border-t border-gray-100 mt-auto">
                            <Link
                              href={`/teacherspublic/${teacher._id}`}
                              className="block w-full text-center bg-blue-50 border border-blue-100 text-blue-700 py-2.5 rounded-xl font-bold hover:bg-blue-600 hover:text-white transition-colors duration-300"
                            >
                              View Profile
                            </Link>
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
                            <span className="font-medium text-gray-900">{Math.min(currentPage * ITEMS_PER_PAGE, filteredTeachers.length)}</span> of{' '}
                            <span className="font-medium text-gray-900">{filteredTeachers.length}</span> results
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
                      setFilters({ search: '', category: '', subject: '', experience: '', state: '', city: '', exam: '' });
                      resetToFirstPage();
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