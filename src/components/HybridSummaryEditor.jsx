'use client';

import React, { useState, useMemo } from 'react';
import { Sparkles, Pencil, Save, X, RefreshCw, AlertCircle, CheckCircle2, FileText } from 'lucide-react';
import {
  computeSummarySourceFingerprint,
  generateTeacherSummaryDraft,
} from '@/lib/teacherSummary';

const MODE_OPTIONS = [
  { value: 'hybrid', label: 'Hybrid (Generate + Edit)' },
  { value: 'auto', label: 'Automatic Draft' },
  { value: 'manual', label: 'Manual Editing' },
];

export default function HybridSummaryEditor({
  teacherId,
  profileData,
  approvedSummary = '',
  initialDraft = '',
  initialMode = 'hybrid',
  savedFingerprint = '',
  onApprovedSummaryChange,
  onModeChange,
}) {
  const [mode, setMode] = useState(initialMode || 'hybrid');
  const [draftText, setDraftText] = useState(initialDraft || '');
  const [isEditingAreaOpen, setIsEditingAreaOpen] = useState(Boolean(initialDraft));
  const [baselineDraft, setBaselineDraft] = useState(initialDraft || '');
  const [pendingConfirmAction, setPendingConfirmAction] = useState(null); // 'regenerate' | 'manual_edit' | 'cancel' | null
  const [busyAction, setBusyAction] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [lastFingerprint, setLastFingerprint] = useState(savedFingerprint || '');

  const currentFingerprint = useMemo(
    () => computeSummarySourceFingerprint(profileData || {}),
    [profileData]
  );

  const profileDataChanged = Boolean(
    lastFingerprint && currentFingerprint && currentFingerprint !== lastFingerprint
  );

  const isDraftDirty = isEditingAreaOpen && draftText.trim() !== baselineDraft.trim();

  const handleModeSelect = (nextMode) => {
    setMode(nextMode);
    setFeedback({ type: '', text: '' });
    if (onModeChange) onModeChange(nextMode);
    if (nextMode === 'manual' && !isEditingAreaOpen) {
      setDraftText(approvedSummary || '');
      setBaselineDraft(approvedSummary || '');
      setIsEditingAreaOpen(true);
    }
  };

  const executeGenerateDraft = async () => {
    setPendingConfirmAction(null);
    setBusyAction('generate');
    setFeedback({ type: '', text: '' });

    try {
      // Preview deterministically from current form profileData without touching saved approvedSummary
      const clientDraft = generateTeacherSummaryDraft(profileData || {});

      if (teacherId) {
        const res = await fetch(`/api/teachers/${teacherId}/summary`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'generate_draft', mode }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'Failed to generate summary draft');
        }
        // Prefer deterministic draft built from latest unsaved form changes if richer, else API saved draft
        const nextDraft = clientDraft || data.draft || '';
        setDraftText(nextDraft);
        setBaselineDraft(nextDraft);
        setLastFingerprint(data.summarySourceFingerprint || currentFingerprint);
      } else {
        setDraftText(clientDraft);
        setBaselineDraft(clientDraft);
        setLastFingerprint(currentFingerprint);
      }

      setIsEditingAreaOpen(true);
      setFeedback({
        type: 'info',
        text: 'Draft ready for review. Your published summary remains unchanged until you click Save Summary.',
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to generate draft.' });
    } finally {
      setBusyAction('');
    }
  };

  const executeOpenManualEdit = () => {
    setPendingConfirmAction(null);
    setFeedback({ type: '', text: '' });
    const seed = approvedSummary || '';
    setDraftText(seed);
    setBaselineDraft(seed);
    setIsEditingAreaOpen(true);
  };

  const executeCancelChanges = async () => {
    setPendingConfirmAction(null);
    setFeedback({ type: '', text: '' });
    if (teacherId && initialDraft) {
      try {
        await fetch(`/api/teachers/${teacherId}/summary`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'discard_draft' }),
        });
      } catch {
        // Non-blocking cleanup
      }
    }
    setDraftText('');
    setBaselineDraft('');
    setIsEditingAreaOpen(false);
  };

  const handleRequestAction = (actionType) => {
    if (isDraftDirty && (actionType === 'regenerate' || actionType === 'manual_edit' || actionType === 'cancel')) {
      setPendingConfirmAction(actionType);
      return;
    }
    if (actionType === 'regenerate') executeGenerateDraft();
    else if (actionType === 'manual_edit') executeOpenManualEdit();
    else if (actionType === 'cancel') executeCancelChanges();
  };

  const handleSaveSummary = async () => {
    const trimmed = draftText.trim();
    if (!trimmed) {
      setFeedback({ type: 'error', text: 'Summary cannot be empty before saving.' });
      return;
    }
    if (trimmed.length > 4000) {
      setFeedback({ type: 'error', text: 'Summary must be 4000 characters or fewer.' });
      return;
    }

    setBusyAction('save');
    setFeedback({ type: '', text: '' });

    try {
      if (teacherId) {
        const res = await fetch(`/api/teachers/${teacherId}/summary`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'save_summary',
            summary: trimmed,
            mode,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'Failed to save summary');
        }
        setLastFingerprint(data.summarySourceFingerprint || currentFingerprint);
      } else {
        setLastFingerprint(currentFingerprint);
      }

      if (onApprovedSummaryChange) {
        onApprovedSummaryChange(trimmed, mode);
      }
      setBaselineDraft(trimmed);
      setIsEditingAreaOpen(false);
      setPendingConfirmAction(null);
      setFeedback({
        type: 'success',
        text: 'Approved summary saved and published to your public profile.',
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to save summary.' });
    } finally {
      setBusyAction('');
    }
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
        <div>
          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <FileText className="w-5 h-5 text-blue-600" aria-hidden="true" />
            Professional Summary (Hybrid Studio)
          </h3>
          <p className="text-xs text-gray-600 mt-0.5">
            Generate a structured summary from your profile details, customize it freely, and publish when ready.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="summary-mode-select" className="text-xs font-semibold text-gray-600 whitespace-nowrap">
            Mode:
          </label>
          <select
            id="summary-mode-select"
            value={mode}
            onChange={(e) => handleModeSelect(e.target.value)}
            className="text-xs font-medium bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1.5 text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          >
            {MODE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Published Summary Preview (Always preserved until explicitly saved) */}
      <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Published Public Summary
          </span>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
            Active on Public Profile
          </span>
        </div>
        <p className="text-sm text-gray-700 whitespace-pre-line leading-relaxed break-words">
          {approvedSummary?.trim() ? approvedSummary : 'No published summary saved yet.'}
        </p>
      </div>

      {/* Profile Data Changed Prompt */}
      {profileDataChanged && (
        <div role="status" className="bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-3 text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            Profile details have changed. You can generate an updated draft without affecting your published summary.
          </span>
          <button
            type="button"
            onClick={() => handleRequestAction('regenerate')}
            className="font-bold text-amber-900 underline hover:text-amber-700"
          >
            Refresh Draft
          </button>
        </div>
      )}

      {/* Feedback Banner */}
      {feedback.text && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`p-3 rounded-lg text-xs font-medium flex items-center gap-2 border ${
            feedback.type === 'error'
              ? 'bg-red-50 text-red-700 border-red-200'
              : feedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-blue-50 text-blue-800 border-blue-200'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Unsaved Draft Replacement Confirmation */}
      {pendingConfirmAction && (
        <div role="alertdialog" aria-label="Confirm draft action" className="bg-amber-50 border border-amber-300 rounded-lg p-3.5 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-3">
          <span className="font-medium">
            {pendingConfirmAction === 'cancel'
              ? 'Discard your unsaved draft edits? Your published summary will stay unchanged.'
              : 'Replace your current unsaved draft edits? Your published summary will not be overwritten.'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (pendingConfirmAction === 'regenerate') executeGenerateDraft();
                else if (pendingConfirmAction === 'manual_edit') executeOpenManualEdit();
                else executeCancelChanges();
              }}
              className="px-3 py-1.5 rounded-md bg-amber-700 text-white font-semibold hover:bg-amber-800"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setPendingConfirmAction(null)}
              className="px-3 py-1.5 rounded-md bg-white border border-gray-300 text-gray-700 font-medium hover:bg-gray-50"
            >
              Keep Editing
            </button>
          </div>
        </div>
      )}

      {/* Action Toolbar */}
      <div className="flex flex-wrap gap-2.5">
        {mode !== 'manual' && (
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => handleRequestAction('regenerate')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 transition"
          >
            {isEditingAreaOpen ? (
              <>
                <RefreshCw className={`w-4 h-4 ${busyAction === 'generate' ? 'animate-spin' : ''}`} aria-hidden="true" />
                {busyAction === 'generate' ? 'Generating...' : 'Regenerate Draft'}
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                {busyAction === 'generate' ? 'Generating...' : 'Generate Draft'}
              </>
            )}
          </button>
        )}

        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={() => handleRequestAction('manual_edit')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-60 transition"
        >
          <Pencil className="w-4 h-4" aria-hidden="true" />
          Edit Summary
        </button>
      </div>

      {/* Draft / Editable Area */}
      {isEditingAreaOpen && (
        <div className="space-y-3 pt-2 border-t border-gray-100">
          <div className="flex items-center justify-between">
            <label htmlFor="hybrid-summary-draft-textarea" className="text-sm font-semibold text-gray-800">
              Summary Draft Editor (Private until Saved)
            </label>
            <span className="text-xs text-gray-500">{draftText.length}/4000</span>
          </div>
          <textarea
            id="hybrid-summary-draft-textarea"
            rows={6}
            maxLength={4000}
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            placeholder="Write or refine your professional summary..."
            className="w-full p-3.5 bg-white border border-gray-300 rounded-lg text-sm text-gray-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={Boolean(busyAction) || !draftText.trim()}
              onClick={handleSaveSummary}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-sm font-bold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 transition shadow-sm"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              {busyAction === 'save' ? 'Saving...' : 'Save Summary'}
            </button>
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => handleRequestAction('cancel')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 disabled:opacity-60 transition"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              Cancel Changes
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
