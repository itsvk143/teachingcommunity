'use client';

import React, { useState, useRef, useEffect, useId } from 'react';
import { ChevronDown, Search, CheckCircle, X } from 'lucide-react';

export default function SearchableComboSelect({
  label,
  name,
  value = '',
  onChange,
  options = [],
  required = false,
  placeholder = 'Select...',
  searchPlaceholder = '',
  allowCustom = false,
  disabled = false,
  icon: Icon,
  className = '',
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const wrapperRef = useRef(null);
  const searchInputRef = useRef(null);
  const controlId = useId();

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 0);
    } else {
      setSearchTerm('');
    }
  }, [isOpen]);

  const normalizedSearch = searchTerm.trim().toLowerCase();
  const filteredOptions = options.filter((option) => {
    const optLabel = typeof option === 'object' ? option.label : String(option);
    return optLabel.toLowerCase().includes(normalizedSearch);
  });

  const hasExactMatch = options.some((option) => {
    const optLabel = typeof option === 'object' ? option.label : String(option);
    return optLabel.toLowerCase() === normalizedSearch;
  });

  const selectedObj = options.find((option) => {
    const optVal = typeof option === 'object' ? option.value : option;
    return optVal === value;
  });
  const displayValue = selectedObj
    ? (typeof selectedObj === 'object' ? selectedObj.label : selectedObj)
    : value;

  const handleSelect = (optionVal) => {
    onChange(optionVal);
    setIsOpen(false);
    setSearchTerm('');
  };

  return (
    <div className={`relative group ${className}`} ref={wrapperRef} data-field-name={name}>
      <label htmlFor={controlId} className="block text-sm font-medium text-gray-700 mb-1.5 ml-1">
        {label} {required && <span className="text-red-400">*</span>}
      </label>

      <div className="relative">
        {Icon && (
          <div className="absolute left-3 top-3 text-gray-400 group-focus-within:text-blue-500 transition-colors pointer-events-none z-10">
            <Icon className="w-4 h-4" />
          </div>
        )}

        <button
          id={controlId}
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-label={label}
          onClick={() => !disabled && setIsOpen((prev) => !prev)}
          className={`w-full ${Icon ? 'pl-10' : 'pl-3'} pr-9 py-2.5 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-left flex items-center justify-between min-h-[44px] ${
            disabled ? 'bg-gray-50 text-gray-400 cursor-not-allowed' : 'cursor-pointer text-gray-700'
          }`}
        >
          <span className={`truncate ${displayValue ? 'text-gray-700' : 'text-gray-400'}`}>
            {displayValue || placeholder}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-gray-400 absolute right-3 top-3 transition-transform ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {displayValue && !disabled && (
          <button
            type="button"
            aria-label={`Clear ${label}`}
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
            }}
            className="absolute right-8 top-2.5 p-0.5 text-gray-400 hover:text-red-500 rounded-full"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        {isOpen && (
          <div
            role="listbox"
            aria-label={`${label} options`}
            className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg overflow-hidden"
          >
            <div className="p-2 border-b border-gray-100 bg-gray-50/70">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (filteredOptions.length > 0 && hasExactMatch) {
                        const exact = filteredOptions.find(
                          (o) =>
                            (typeof o === 'object' ? o.label : String(o)).toLowerCase() ===
                            normalizedSearch
                        );
                        handleSelect(typeof exact === 'object' ? exact.value : exact);
                      } else if (allowCustom && searchTerm.trim()) {
                        handleSelect(searchTerm.trim());
                      } else if (filteredOptions.length > 0) {
                        const first = filteredOptions[0];
                        handleSelect(typeof first === 'object' ? first.value : first);
                      }
                    }
                  }}
                  placeholder={searchPlaceholder || (allowCustom ? 'Search or type custom...' : 'Search...')}
                  className="w-full pl-8 pr-3 py-1.5 text-sm bg-white border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-gray-700"
                />
              </div>
            </div>

            <div className="max-h-56 overflow-y-auto">
              {allowCustom && searchTerm.trim() && !hasExactMatch && (
                <button
                  type="button"
                  role="option"
                  aria-selected={false}
                  onClick={() => handleSelect(searchTerm.trim())}
                  className="w-full text-left px-4 py-2 text-sm text-blue-700 bg-blue-50/70 hover:bg-blue-100/70 font-medium border-b border-blue-100"
                >
                  Use &ldquo;{searchTerm.trim()}&rdquo;
                </button>
              )}

              {filteredOptions.length > 0 ? (
                filteredOptions.map((option) => {
                  const optVal = typeof option === 'object' ? option.value : option;
                  const optLabel = typeof option === 'object' ? option.label : option;
                  const isSelected = value === optVal;
                  return (
                    <button
                      key={optVal}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => handleSelect(optVal)}
                      className={`w-full text-left px-4 py-2 text-sm cursor-pointer hover:bg-gray-50 flex items-center justify-between ${
                        isSelected ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-700'
                      }`}
                    >
                      <span className="truncate">{optLabel}</span>
                      {isSelected && <CheckCircle className="w-4 h-4 shrink-0 text-blue-600" />}
                    </button>
                  );
                })
              ) : !allowCustom || !searchTerm.trim() ? (
                <div className="px-4 py-3 text-sm text-gray-500 text-center">
                  {allowCustom ? 'Type a name and press Enter' : 'No matching options'}
                </div>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
