'use client';

import React, { useState, useRef, useEffect, useId } from 'react';
import { CheckCircle, ChevronDown, Search, X } from 'lucide-react';

export default function SearchableMultiSelect({
  label,
  options = [],
  selected = [],
  onChange,
  placeholder = 'Select options...',
  searchPlaceholder = 'Search...',
  required = false,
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

  const toggleOption = (optionValue) => {
    const newSelected = selected.includes(optionValue)
      ? selected.filter((item) => item !== optionValue)
      : [...selected, optionValue];
    onChange(newSelected);
  };

  const getLabel = (val) => {
    if (options.length > 0 && typeof options[0] === 'object') {
      const found = options.find((o) => o.value === val);
      return found ? found.label : val;
    }
    return val;
  };

  const normalizedSearch = searchTerm.trim().toLowerCase();
  const filteredOptions = options.filter((option) => {
    const optLabel = typeof option === 'object' ? option.label : String(option);
    return optLabel.toLowerCase().includes(normalizedSearch);
  });

  return (
    <div className={`relative group ${className}`} ref={wrapperRef}>
      <label htmlFor={controlId} className="block text-sm font-medium text-gray-700 mb-1.5 ml-1">
        {label} {required && <span className="text-red-400">*</span>}
      </label>

      <div className="relative">
        {Icon && (
          <div className="absolute left-3 top-3 text-gray-400 pointer-events-none">
            <Icon className="w-4 h-4" />
          </div>
        )}

        <div
          id={controlId}
          role="button"
          tabIndex={0}
          aria-expanded={isOpen}
          aria-label={label}
          onClick={() => setIsOpen((prev) => !prev)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setIsOpen((prev) => !prev);
            }
          }}
          className={`w-full ${Icon ? 'pl-10' : 'pl-3'} pr-8 py-2.5 bg-white border border-gray-200 rounded-lg cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 min-h-[44px] flex flex-wrap gap-2 items-center`}
        >
          {selected.length === 0 ? (
            <span className="text-gray-400">{placeholder}</span>
          ) : (
            selected.map((item) => {
              const display = getLabel(item);
              return (
                <span
                  key={item}
                  className="bg-blue-50 text-blue-700 px-2 py-0.5 rounded text-xs font-medium border border-blue-100 flex items-center gap-1"
                >
                  {display}
                  <button
                    type="button"
                    aria-label={`Remove ${display}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleOption(item);
                    }}
                    className="hover:text-red-500 rounded-full p-0.5"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              );
            })
          )}
          <ChevronDown
            className={`w-4 h-4 text-gray-400 absolute right-3 top-3 transition-transform pointer-events-none ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </div>

        {isOpen && (
          <div
            role="listbox"
            aria-multiselectable="true"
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
                  onClick={(e) => e.stopPropagation()}
                  placeholder={searchPlaceholder}
                  className="w-full pl-8 pr-3 py-1.5 text-sm bg-white border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 text-gray-700"
                />
              </div>
            </div>

            <div className="max-h-56 overflow-y-auto">
              {filteredOptions.length > 0 ? (
                filteredOptions.map((option) => {
                  const val = typeof option === 'object' ? option.value : option;
                  const optLabel = typeof option === 'object' ? option.label : option;
                  const isSelected = selected.includes(val);
                  return (
                    <button
                      key={val}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleOption(val);
                      }}
                      className={`w-full text-left px-4 py-2 text-sm cursor-pointer hover:bg-gray-50 flex items-center justify-between ${
                        isSelected ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-700'
                      }`}
                    >
                      <span>{optLabel}</span>
                      {isSelected && <CheckCircle className="w-4 h-4 text-blue-600" />}
                    </button>
                  );
                })
              ) : (
                <div className="px-4 py-3 text-sm text-gray-500 text-center">No matching options</div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
