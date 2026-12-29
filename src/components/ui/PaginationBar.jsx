'use client';

import React from 'react';

export default function PaginationBar({
  currentPage,
  totalPages,
  totalResults,
  itemsPerPage,
  onNavigate,
  pageInput,
  onPageInputChange,
  onGoToPageSubmit,
  pageError = '',
  inputId = 'directory-page-input',
  ariaLabel = 'Directory Pagination',
}) {
  if (!totalPages || totalPages <= 1) return null;

  const startResult = (currentPage - 1) * itemsPerPage + 1;
  const endResult = Math.min(currentPage * itemsPerPage, totalResults);
  const errorId = `${inputId}-error`;

  return (
    <nav
      aria-label={ariaLabel}
      className="px-4 sm:px-6 py-4 flex flex-col gap-3 border border-gray-200 bg-white rounded-xl shadow-sm"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2 text-sm text-gray-500">
          <span data-testid="results-counter">
            Showing <span className="font-medium text-gray-900">{startResult}</span> to{' '}
            <span className="font-medium text-gray-900">{endResult}</span> of{' '}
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
              onClick={() => onNavigate(currentPage - 1)}
              disabled={currentPage <= 1}
              className="flex-1 sm:flex-none px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => onNavigate(currentPage + 1)}
              disabled={currentPage >= totalPages}
              className="flex-1 sm:flex-none px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Next
            </button>
          </div>

          <form
            onSubmit={onGoToPageSubmit}
            className="flex items-center gap-2"
            noValidate
          >
            <label
              htmlFor={inputId}
              className="text-sm text-gray-600 whitespace-nowrap"
            >
              Go to page
            </label>
            <input
              id={inputId}
              name="pageNumber"
              type="text"
              inputMode="numeric"
              value={pageInput}
              onChange={(e) => onPageInputChange(e.target.value)}
              aria-label={`Enter page number between 1 and ${totalPages}`}
              aria-invalid={Boolean(pageError)}
              aria-describedby={pageError ? errorId : undefined}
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
          id={errorId}
          role="alert"
          className="text-xs text-red-600 font-medium lg:text-right"
        >
          {pageError}
        </p>
      )}
    </nav>
  );
}
