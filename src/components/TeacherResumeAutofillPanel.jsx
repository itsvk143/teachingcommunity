'use client';

import { useState, useRef, useEffect } from 'react';
import {
  UploadCloud,
  FileText,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Sparkles,
  Trash2,
  Eye,
  ShieldCheck,
  Loader2,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';

const CONFIDENCE_BADGES = {
  high: {
    label: 'High Confidence',
    classes: 'bg-green-50 text-green-700 border-green-200',
    dot: 'bg-green-500',
  },
  medium: {
    label: 'Medium Confidence',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
  },
  low: {
    label: 'Low Confidence — Verify',
    classes: 'bg-red-50 text-red-700 border-red-200',
    dot: 'bg-red-500',
  },
};

const FIELD_GROUPS = [
  {
    id: 'personal',
    title: '1. Personal Information',
    fields: [
      { key: 'name', label: 'Full Name' },
      { key: 'email', label: 'Email' },
      { key: 'phone', label: 'Mobile Number' },
      { key: 'whatsapp', label: 'WhatsApp Number' },
      { key: 'country', label: 'Country' },
      { key: 'state', label: 'State' },
      { key: 'city', label: 'City' },
    ],
  },
  {
    id: 'education',
    title: '2. Education',
    fields: [
      { key: 'qualifications.ug', label: 'Graduation (UG)' },
      { key: 'qualifications.pg', label: 'Post Graduation (PG)' },
      { key: 'qualifications.doctorate', label: 'Doctorate (Ph.D.)' },
      { key: 'qualifications.professional', label: 'Professional Credentials (B.Ed / CTET / NET)' },
    ],
  },
  {
    id: 'experience',
    title: '3. Teaching Experience',
    fields: [
      { key: 'experience', label: 'Total Teaching Experience (Years)' },
      { key: 'designation', label: 'Designation' },
      { key: 'currentInstitute', label: 'Current Organization' },
      { key: 'previousInstitutes', label: 'Previous Organizations' },
      { key: 'workHistory', label: 'Structured Employment History' },
    ],
  },
  {
    id: 'subjects_classes',
    title: '4. Subjects and Classes',
    fields: [
      { key: 'category', label: 'Teaching Category' },
      { key: 'subject', label: 'Subjects' },
      { key: 'classLevels', label: 'Class Levels Taught' },
    ],
  },
  {
    id: 'boards_exams',
    title: '5. Boards and Competitive Exams',
    fields: [
      { key: 'boards', label: 'Boards' },
      { key: 'exams', label: 'Exams Taught' },
    ],
  },
  {
    id: 'skills',
    title: '6. Skills',
    fields: [{ key: 'skills', label: 'Teaching & Technical Skills' }],
  },
  {
    id: 'certifications',
    title: '7. Certifications',
    fields: [{ key: 'certifications', label: 'Certifications' }],
  },
  {
    id: 'additional',
    title: '8. Additional Information',
    fields: [
      { key: 'languages', label: 'Languages Known' },
      { key: 'achievements', label: 'Achievements & Awards' },
    ],
  },
];

function formatPreviewValue(key, value) {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    if (key === 'workHistory') {
      return value
        .map((w) => `${w.organization}${w.designation ? ` (${w.designation})` : ''}${w.startDate ? ` [${w.startDate}–${w.isCurrent ? 'Present' : w.endDate || ''}]` : ''}`)
        .join('; ');
    }
    if (key === 'certifications') {
      return value.map((c) => `${c.name}${c.issuer ? ` (${c.issuer})` : ''}${c.year ? ` ${c.year}` : ''}`).join('; ');
    }
    if (key === 'qualifications.professional') {
      return value.map((p) => `${p.degree}${p.college ? ` - ${p.college}` : ''}${p.year ? ` (${p.year})` : ''}`).join('; ');
    }
    return value.join(', ');
  }
  if (typeof value === 'object') {
    const parts = [value.degree, value.specialization, value.college, value.year].filter(Boolean);
    return parts.join(' • ');
  }
  return String(value);
}

function getFormValueByKey(formData, key) {
  if (key.startsWith('qualifications.')) {
    const subKey = key.split('.')[1];
    return formData.qualifications?.[subKey];
  }
  return formData[key];
}

function isNonEmptyFieldValue(key, val) {
  if (val === undefined || val === null) return false;
  if (typeof val === 'string') return val.trim().length > 0;
  if (Array.isArray(val)) return val.length > 0;
  if (typeof val === 'object') {
    return Object.values(val).some((v) => typeof v === 'string' && v.trim().length > 0);
  }
  return false;
}

export default function TeacherResumeAutofillPanel({
  formData,
  dirtyFields,
  onApplyField,
  onSwitchToManual,
  onContinueToForm,
}) {
  const fileInputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [progressMessage, setProgressMessage] = useState('');
  const [parseError, setParseError] = useState('');
  const [sessionFileUrl, setSessionFileUrl] = useState('');
  const [sessionFileName, setSessionFileName] = useState('');

  // Temporary review state (kept purely in React memory; never written to browser storage)
  const [editableSuggestions, setEditableSuggestions] = useState(null);
  const [confidenceMap, setConfidenceMap] = useState({});
  const [duplicates, setDuplicates] = useState(null);
  const [metaInfo, setMetaInfo] = useState(null);
  const [fieldDecisions, setFieldDecisions] = useState({}); // key -> 'accepted' | 'rejected' | 'kept_manual'
  const [reviewExpanded, setReviewExpanded] = useState(true);

  useEffect(() => {
    return () => {
      if (sessionFileUrl) {
        URL.revokeObjectURL(sessionFileUrl);
      }
    };
  }, [sessionFileUrl]);

  const clearSuggestions = () => {
    if (sessionFileUrl) {
      URL.revokeObjectURL(sessionFileUrl);
    }
    setSessionFileUrl('');
    setSessionFileName('');
    setEditableSuggestions(null);
    setConfidenceMap({});
    setDuplicates(null);
    setMetaInfo(null);
    setFieldDecisions({});
    setParseError('');
    setProgressMessage('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileProcess = async (file) => {
    if (!file) return;
    setParseError('');

    const ext = (file.name || '').split('.').pop()?.toLowerCase();
    if (!['pdf', 'doc', 'docx'].includes(ext || '')) {
      setParseError('Unsupported file format. Please upload a PDF, DOC, or DOCX resume.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setParseError('Resume file exceeds the 5 MB limit.');
      return;
    }

    if (sessionFileUrl) {
      URL.revokeObjectURL(sessionFileUrl);
    }
    const nextObjectUrl = URL.createObjectURL(file);
    setSessionFileUrl(nextObjectUrl);
    setSessionFileName(file.name);

    setParsing(true);
    setProgressMessage('Validating document and extracting text...');

    try {
      const body = new FormData();
      body.append('resume', file);

      const timer = setTimeout(() => {
        setProgressMessage('Analyzing sections (or running OCR on scanned PDF pages)...');
      }, 1500);

      const res = await fetch('/api/teacher/resume/parse', {
        method: 'POST',
        body,
      });
      clearTimeout(timer);

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || 'Could not extract information from this resume.');
      }

      setEditableSuggestions(data?.suggestions || {});
      setConfidenceMap(data?.confidence || {});
      setDuplicates(data?.duplicates || null);
      setMetaInfo(data?.meta || null);
      setFieldDecisions({});
      setReviewExpanded(true);
    } catch (err) {
      setParseError(err?.message || 'Resume parsing failed. Please try another file or enter details manually.');
      setEditableSuggestions(null);
    } finally {
      setParsing(false);
      setProgressMessage('');
    }
  };

  const hasConflict = (key, suggestionVal) => {
    if (!isNonEmptyFieldValue(key, suggestionVal)) return false;
    const currentVal = getFormValueByKey(formData, key);
    if (!isNonEmptyFieldValue(key, currentVal)) return false;

    const currentStr = formatPreviewValue(key, currentVal).trim().toLowerCase();
    const suggestedStr = formatPreviewValue(key, suggestionVal).trim().toLowerCase();
    if (!currentStr || currentStr === suggestedStr) return false;

    // Protect manual edits and any existing non-default user values (like session prefilled name/email or selected India unless overridden explicitly)
    return Boolean(dirtyFields?.[key]) || key !== 'country';
  };

  const handleEditSuggestion = (key, newTextValue) => {
    setEditableSuggestions((prev) => {
      if (!prev) return prev;
      const next = { ...prev };
      if (['subject', 'exams', 'boards', 'classLevels', 'skills', 'languages', 'achievements'].includes(key)) {
        next[key] = newTextValue
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      } else {
        next[key] = newTextValue;
      }
      return next;
    });
    setFieldDecisions((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleEditQualSuggestion = (key, subField, newVal) => {
    const level = key.split('.')[1];
    setEditableSuggestions((prev) => {
      if (!prev?.qualifications?.[level]) return prev;
      return {
        ...prev,
        qualifications: {
          ...prev.qualifications,
          [level]: {
            ...prev.qualifications[level],
            [subField]: newVal,
          },
        },
      };
    });
    setFieldDecisions((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const clearSingleField = (key) => {
    setEditableSuggestions((prev) => {
      if (!prev) return prev;
      if (key.startsWith('qualifications.')) {
        const level = key.split('.')[1];
        const nextQual = { ...(prev.qualifications || {}) };
        delete nextQual[level];
        return { ...prev, qualifications: nextQual };
      }
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setFieldDecisions((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const acceptSingleField = (key) => {
    if (!editableSuggestions) return;
    const val =
      key.startsWith('qualifications.')
        ? editableSuggestions.qualifications?.[key.split('.')[1]]
        : editableSuggestions[key];
    if (!isNonEmptyFieldValue(key, val)) return;
    onApplyField(key, val);
    setFieldDecisions((prev) => ({ ...prev, [key]: 'accepted' }));
  };

  const rejectSingleField = (key) => {
    setFieldDecisions((prev) => ({ ...prev, [key]: 'rejected' }));
  };

  const keepManualField = (key) => {
    setFieldDecisions((prev) => ({ ...prev, [key]: 'kept_manual' }));
  };

  const acceptAllHighConfidence = () => {
    if (!editableSuggestions) return;
    const nextDecisions = { ...fieldDecisions };
    for (const group of FIELD_GROUPS) {
      for (const f of group.fields) {
        const val = f.key.startsWith('qualifications.')
          ? editableSuggestions.qualifications?.[f.key.split('.')[1]]
          : editableSuggestions[f.key];
        if (!isNonEmptyFieldValue(f.key, val)) continue;

        const conf = confidenceMap[f.key];
        if (conf?.level !== 'high') continue;
        if (hasConflict(f.key, val)) continue; // Never overwrite conflicts automatically

        onApplyField(f.key, val);
        nextDecisions[f.key] = 'accepted';
      }
    }
    setFieldDecisions(nextDecisions);
  };

  const extractedFieldCount = editableSuggestions
    ? FIELD_GROUPS.reduce((acc, grp) => {
        return (
          acc +
          grp.fields.filter((f) => {
            const val = f.key.startsWith('qualifications.')
              ? editableSuggestions.qualifications?.[f.key.split('.')[1]]
              : editableSuggestions[f.key];
            return isNonEmptyFieldValue(f.key, val);
          }).length
        );
      }, 0)
    : 0;

  return (
    <div className="mb-8 bg-white rounded-2xl shadow-sm border border-blue-100 overflow-hidden">
      <div className="px-6 py-4 bg-blue-50/70 border-b border-blue-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-gray-900">Resume Auto-Fill</h2>
              <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-blue-100 text-blue-700">
                Optional method
              </span>
            </div>
            <p className="text-xs text-gray-600">
              Supports PDF (text & scanned OCR), DOC, and DOCX up to 5 MB.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            clearSuggestions();
            onSwitchToManual();
          }}
          className="text-xs font-semibold text-blue-700 hover:text-blue-900 underline self-start sm:self-center"
        >
          Switch back to Manual Registration
        </button>
      </div>

      <div className="p-6 space-y-5">
        {/* Privacy Notice */}
        <div className="flex items-start gap-3 p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-emerald-900 text-xs leading-relaxed">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <p>
            Your resume is processed temporarily to extract your professional information. We do not permanently store your uploaded resume. You can review and edit all extracted details before saving your profile.
          </p>
        </div>

        {/* Upload Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            const droppedFile = e.dataTransfer?.files?.[0];
            if (droppedFile) handleFileProcess(droppedFile);
          }}
          className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
            dragActive ? 'border-blue-500 bg-blue-50/60' : 'border-gray-300 bg-gray-50/50 hover:border-blue-400'
          }`}
        >
          <input
            ref={fileInputRef}
            id="resume-upload-input"
            type="file"
            accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(e) => {
              const selected = e.target.files?.[0];
              if (selected) handleFileProcess(selected);
            }}
            className="hidden"
          />

          {parsing ? (
            <div className="py-4 flex flex-col items-center gap-3">
              <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
              <p className="text-sm font-semibold text-gray-800">{progressMessage || 'Processing resume...'}</p>
              <p className="text-xs text-gray-500">Extracting structured details in memory without saving the file.</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-full bg-white border border-gray-200 flex items-center justify-center mx-auto shadow-sm">
                <UploadCloud className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <p className="text-sm font-semibold text-gray-800">
                  Drag & drop your resume here, or{' '}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-blue-600 hover:text-blue-800 underline font-bold"
                  >
                    browse file
                  </button>
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  Accepted formats: PDF, DOC, DOCX • Max size: 5 MB • Rule-based extraction (no AI)
                </p>
              </div>
              {sessionFileName && (
                <div className="inline-flex flex-wrap items-center justify-center gap-3 text-xs bg-white px-3.5 py-2 rounded-lg border border-gray-200">
                  <span className="inline-flex items-center gap-1.5 font-medium text-gray-700">
                    <FileText className="w-3.5 h-3.5 text-blue-600" /> {sessionFileName}
                  </span>
                  {sessionFileUrl && (
                    <a
                      href={sessionFileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-blue-600 hover:underline font-semibold"
                    >
                      <Eye className="w-3.5 h-3.5" /> View (Session Only)
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 text-gray-600 hover:text-gray-900 font-semibold"
                  >
                    <RefreshCw className="w-3 h-3" /> Upload Another
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {parseError && (
          <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2.5">
            <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{parseError}</span>
          </div>
        )}

        {/* Warnings & Duplicate Detection */}
        {duplicates?.hasDuplicateProfile && (
          <div role="alert" className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
            <div className="font-bold flex items-center gap-1.5 text-sm">
              <AlertTriangle className="w-4 h-4 text-amber-600" /> Possible Existing Profile Detected
            </div>
            {duplicates.reasons?.map((r, i) => (
              <p key={i}>{r}</p>
            ))}
          </div>
        )}

        {metaInfo?.warnings?.length > 0 && (
          <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 text-amber-900 text-xs space-y-1">
            {metaInfo.warnings.map((w, idx) => (
              <p key={idx} className="flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                <span>{w}</span>
              </p>
            ))}
          </div>
        )}

        {/* Extracted Suggestions Review */}
        {editableSuggestions && (
          <div className="space-y-4 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-gray-50 border border-gray-200">
              <div>
                <h3 className="text-sm font-bold text-gray-900">
                  Review Extracted Suggestions ({extractedFieldCount} fields found)
                </h3>
                <p className="text-xs text-gray-500">
                  Nothing is saved automatically. Confirm or edit each field before saving your profile.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={acceptAllHighConfidence}
                  className="px-3 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-xs font-bold transition"
                >
                  Accept All High-Confidence Fields
                </button>
                <button
                  type="button"
                  onClick={() => setReviewExpanded((prev) => !prev)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-gray-300 hover:bg-gray-100 text-gray-700 text-xs font-semibold transition"
                >
                  {reviewExpanded ? 'Collapse Review' : 'Review All Fields'}
                </button>
                <button
                  type="button"
                  onClick={clearSuggestions}
                  className="px-3 py-1.5 rounded-lg bg-white border border-red-200 hover:bg-red-50 text-red-600 text-xs font-semibold transition inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Clear Extracted Suggestions
                </button>
              </div>
            </div>

            {reviewExpanded && (
              <div className="space-y-4">
                {FIELD_GROUPS.map((group) => {
                  const presentFields = group.fields.filter((f) => {
                    const val = f.key.startsWith('qualifications.')
                      ? editableSuggestions.qualifications?.[f.key.split('.')[1]]
                      : editableSuggestions[f.key];
                    return isNonEmptyFieldValue(f.key, val);
                  });

                  if (presentFields.length === 0) return null;

                  return (
                    <div key={group.id} className="rounded-xl border border-gray-200 overflow-hidden">
                      <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-200">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-700">{group.title}</h4>
                      </div>
                      <div className="divide-y divide-gray-100">
                        {presentFields.map((f) => {
                          const suggestedVal = f.key.startsWith('qualifications.')
                            ? editableSuggestions.qualifications?.[f.key.split('.')[1]]
                            : editableSuggestions[f.key];
                          const conf = confidenceMap[f.key] || {
                            level: 'medium',
                            reason: 'Extracted from resume',
                            requiresVerification: false,
                          };
                          const badge = CONFIDENCE_BADGES[conf.level] || CONFIDENCE_BADGES.medium;
                          const decision = fieldDecisions[f.key];
                          const conflicting = hasConflict(f.key, suggestedVal);
                          const currentManualStr = conflicting
                            ? formatPreviewValue(f.key, getFormValueByKey(formData, f.key))
                            : '';
                          const isSimpleEditable =
                            typeof suggestedVal === 'string' ||
                            ['subject', 'exams', 'boards', 'classLevels', 'skills', 'languages', 'achievements'].includes(f.key);
                          const isSingleQual = ['qualifications.ug', 'qualifications.pg', 'qualifications.doctorate'].includes(f.key);

                          return (
                            <div key={f.key} className="p-4 flex flex-col gap-2.5 bg-white">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-semibold text-gray-800">{f.label}</span>
                                  <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${badge.classes}`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                                    {badge.label}
                                  </span>
                                </div>

                                <div className="flex items-center gap-2">
                                  {decision === 'accepted' ? (
                                    <span className="inline-flex items-center gap-1 text-xs font-bold text-green-700 bg-green-50 px-2.5 py-1 rounded-lg">
                                      <CheckCircle2 className="w-3.5 h-3.5" /> Applied to Form
                                    </span>
                                  ) : decision === 'rejected' ? (
                                    <span className="text-xs font-semibold text-gray-500 bg-gray-100 px-2.5 py-1 rounded-lg">
                                      Rejected
                                    </span>
                                  ) : decision === 'kept_manual' ? (
                                    <span className="text-xs font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg">
                                      Kept Manual Value
                                    </span>
                                  ) : null}
                                </div>
                              </div>

                              <p className="text-[11px] text-gray-500">{conf.reason}</p>

                              {conflicting && decision !== 'accepted' && decision !== 'kept_manual' && (
                                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs space-y-2">
                                  <p className="font-bold text-amber-900">
                                    Conflicts with existing form value (manual value preserved):
                                  </p>
                                  <p className="text-gray-700">
                                    <strong>Current Manual:</strong> {currentManualStr}
                                  </p>
                                  <p className="text-gray-700">
                                    <strong>Resume Suggestion:</strong> {formatPreviewValue(f.key, suggestedVal)}
                                  </p>
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      onClick={() => keepManualField(f.key)}
                                      className="px-2.5 py-1 rounded bg-white border border-gray-300 text-gray-700 font-semibold hover:bg-gray-100"
                                    >
                                      Keep Manual
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => acceptSingleField(f.key)}
                                      className="px-2.5 py-1 rounded bg-amber-600 text-white font-semibold hover:bg-amber-700"
                                    >
                                      Use Resume Suggestion
                                    </button>
                                  </div>
                                </div>
                              )}

                              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                                {isSimpleEditable ? (
                                  <input
                                    type="text"
                                    aria-label={`Edit suggested ${f.label}`}
                                    value={
                                      Array.isArray(suggestedVal)
                                        ? suggestedVal.join(', ')
                                        : String(suggestedVal || '')
                                    }
                                    onChange={(e) => handleEditSuggestion(f.key, e.target.value)}
                                    className="flex-1 px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                                  />
                                ) : isSingleQual && suggestedVal && typeof suggestedVal === 'object' ? (
                                  <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-2">
                                    <input
                                      type="text"
                                      aria-label={`${f.label} Degree`}
                                      placeholder="Degree"
                                      value={suggestedVal.degree || ''}
                                      onChange={(e) => handleEditQualSuggestion(f.key, 'degree', e.target.value)}
                                      className="px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg"
                                    />
                                    <input
                                      type="text"
                                      aria-label={`${f.label} Specialization`}
                                      placeholder="Specialization"
                                      value={suggestedVal.specialization || ''}
                                      onChange={(e) => handleEditQualSuggestion(f.key, 'specialization', e.target.value)}
                                      className="px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg"
                                    />
                                    <input
                                      type="text"
                                      aria-label={`${f.label} College`}
                                      placeholder="College / Univ"
                                      value={suggestedVal.college || ''}
                                      onChange={(e) => handleEditQualSuggestion(f.key, 'college', e.target.value)}
                                      className="px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg"
                                    />
                                    <input
                                      type="text"
                                      aria-label={`${f.label} Year`}
                                      placeholder="Year"
                                      value={suggestedVal.year || ''}
                                      onChange={(e) => handleEditQualSuggestion(f.key, 'year', e.target.value)}
                                      className="px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg"
                                    />
                                  </div>
                                ) : (
                                  <div className="flex-1 px-3 py-2 text-xs bg-gray-50 border border-gray-200 rounded-lg text-gray-700">
                                    {formatPreviewValue(f.key, suggestedVal)}
                                  </div>
                                )}

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {!conflicting && (
                                    <button
                                      type="button"
                                      onClick={() => acceptSingleField(f.key)}
                                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition"
                                    >
                                      {conf.level === 'low' ? 'Verify & Accept' : 'Accept'}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => clearSingleField(f.key)}
                                    className="px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 hover:bg-gray-50 text-gray-600 text-xs font-semibold transition"
                                  >
                                    Clear
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => rejectSingleField(f.key)}
                                    className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold transition"
                                  >
                                    Reject
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={onContinueToForm}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-sm transition"
              >
                Continue Registration <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
