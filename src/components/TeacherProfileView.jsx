"use client";

import React, { useState, useEffect, useRef } from 'react';
import { useSession } from 'next-auth/react';
import {
  Mail, Phone, MapPin, Briefcase, GraduationCap,
  User, FileText, Video, Linkedin,
  Facebook, Instagram, Twitter, MessageCircle, Link as LinkIcon,
  Award, Calendar, CheckCircle2, Building2, Send, X, Sparkles
} from 'lucide-react';
import { TEACHING_CATEGORIES } from '@/utils/teachingCategories';
import { isSafeHttpUrl, normalizeImageUrl } from '@/lib/imageUtils';
import {
  buildWorkTimeline,
  calculateNonOverlappingExperience,
  groupExamsByCategory,
} from '@/lib/teacherProfileUtils';
import HybridSummaryEditor from '@/components/HybridSummaryEditor';

const getDirectImageUrl = normalizeImageUrl;

const ensureAbsoluteUrl = (url) => {
  if (!url || typeof url !== 'string') return '#';
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('//')) return '#';
  if (trimmed.startsWith('/')) return trimmed;
  if (isSafeHttpUrl(trimmed)) return trimmed;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return '#';
  return `https://${trimmed}`;
};

const TeacherProfileView = ({
  teacher,
  canViewSalary,
  canMessage,
  allowOwnerSummaryEdit = false,
}) => {
  const { data: session } = useSession();
  const [isMessageModalOpen, setIsMessageModalOpen] = useState(false);
  const [messageForm, setMessageForm] = useState({ subject: '', content: '' });
  const [isSending, setIsSending] = useState(false);
  const [messageFeedback, setMessageFeedback] = useState({ type: '', text: '' });
  const [canMessageOverride, setCanMessageOverride] = useState(null);
  const [showSummaryManager, setShowSummaryManager] = useState(false);
  const [publishedAbout, setPublishedAbout] = useState(teacher?.about || '');
  const subjectInputRef = useRef(null);

  useEffect(() => {
    setPublishedAbout(teacher?.about || '');
  }, [teacher?.about]);

  useEffect(() => {
    if (session?.user?.email && session.user.email !== teacher?.email) {
      fetch('/api/user/can-message')
        .then((res) => res.json())
        .then((data) => setCanMessageOverride(data.canMessage))
        .catch(() => setCanMessageOverride(false));
    }
  }, [session, teacher?.email]);

  useEffect(() => {
    if (!isMessageModalOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsMessageModalOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    setTimeout(() => subjectInputRef.current?.focus(), 0);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isMessageModalOpen]);

  if (!teacher) return null;

  const isOwner = Boolean(
    teacher.isOwner ||
      (session?.user?.email &&
        teacher.email &&
        session.user.email.trim().toLowerCase() === String(teacher.email).trim().toLowerCase())
  );

  const isInstituteOrConsultant =
    canMessage !== undefined
      ? canMessage
      : canMessageOverride !== null
        ? canMessageOverride
        : session?.user &&
          ['coaching', 'school', 'consultant', 'admin', 'hr', 'parent', 'student'].includes(
            session.user.role
          ) &&
          session.user.email !== teacher?.email;

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!teacher.email && !teacher._id) {
      setMessageFeedback({ type: 'error', text: 'This profile cannot receive messages.' });
      return;
    }

    setIsSending(true);
    setMessageFeedback({ type: '', text: '' });
    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          receiverEmail: teacher.email || undefined,
          receiverId: teacher._id,
          receiverType: 'teacher',
          subject: messageForm.subject,
          content: messageForm.content,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send message');

      setMessageFeedback({ type: 'success', text: 'Message sent successfully!' });
      setMessageForm({ subject: '', content: '' });
      setTimeout(() => {
        setIsMessageModalOpen(false);
        setMessageFeedback({ type: '', text: '' });
      }, 1200);
    } catch (error) {
      setMessageFeedback({ type: 'error', text: error.message || 'Failed to send message' });
    } finally {
      setIsSending(false);
    }
  };

  const social = teacher.socialLinks || {};
  const validPhotoUrl = getDirectImageUrl(teacher.photoUrl);

  const calculateAge = (dob) => {
    if (!dob) return null;
    const birthDate = new Date(dob);
    if (Number.isNaN(birthDate.getTime())) return null;
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age;
  };

  const displayAge =
    (teacher.dobVisibility === 'hr_only' && !canViewSalary) ||
    teacher.dobVisibility === 'mask_year'
      ? null
      : calculateAge(teacher.dob) || teacher.age;

  const formatDob = (dob, visibility) => {
    if (!dob) return null;
    if (typeof dob === 'string' && /^\d{2}\/\d{2}\/XXXX$/i.test(dob.trim())) {
      return dob.trim();
    }
    const d = new Date(dob);
    if (Number.isNaN(d.getTime())) return null;
    if (visibility === 'mask_year') {
      const day = d.getDate().toString().padStart(2, '0');
      const month = (d.getMonth() + 1).toString().padStart(2, '0');
      return `${day}/${month}/XXXX`;
    }
    return d.toLocaleDateString('en-GB');
  };

  const showDob =
    teacher.dobVisibility === 'everyone' ||
    teacher.dobVisibility === 'mask_year' ||
    (teacher.dobVisibility === 'hr_only' && canViewSalary);
  const showContact =
    teacher.canViewContact !== undefined
      ? teacher.canViewContact
      : !teacher.contactVisibility ||
        teacher.contactVisibility === 'everyone' ||
        (teacher.contactVisibility === 'hr_only' && canViewSalary);

  // Derived structured timeline & grouped exams
  const timelineItems = buildWorkTimeline(teacher);
  const nonOverlappingExp = calculateNonOverlappingExperience(teacher.workHistory);
  const examGroups = groupExamsByCategory(teacher.exams);

  // Connect channels actually enabled by the teacher & permitted by visibility
  const hasWhatsApp = Boolean(teacher.whatsapp && showContact);
  const hasEmailContact = Boolean(teacher.email && showContact);
  const enabledSocialLinks = [
    { key: 'linkedin', label: 'LinkedIn', href: social.linkedin, icon: Linkedin, hoverClass: 'hover:bg-[#0077b5]' },
    { key: 'twitter', label: 'Twitter / X', href: social.twitter, icon: Twitter, hoverClass: 'hover:bg-[#1DA1F2]' },
    { key: 'facebook', label: 'Facebook', href: social.facebook, icon: Facebook, hoverClass: 'hover:bg-[#4267B2]' },
    { key: 'instagram', label: 'Instagram', href: social.instagram, icon: Instagram, hoverClass: 'hover:bg-[#E1306C]' },
  ].filter((item) => typeof item.href === 'string' && item.href.trim().length > 0);
  const showConnectCard = hasWhatsApp || hasEmailContact || enabledSocialLinks.length > 0;

  // Personal Details rows (clean label/value format preserving saved values & privacy)
  const categoryLabels =
    teacher.categories?.length > 0
      ? teacher.categories.map((c) => TEACHING_CATEGORIES[c]?.label || c).join(', ')
      : teacher.category
        ? TEACHING_CATEGORIES[teacher.category]?.label || teacher.category
        : '-';

  const personalRows = [
    {
      label: 'Subject',
      value: Array.isArray(teacher.subject)
        ? teacher.subject.filter(Boolean).join(', ') || '-'
        : teacher.subject || '-',
    },
    { label: 'Categories', value: categoryLabels },
    {
      label: 'Date of Birth',
      value: showDob ? formatDob(teacher.dob, teacher.dobVisibility) || '-' : 'Confidential',
    },
    { label: 'Age', value: displayAge ? `${displayAge} Years` : '-' },
    { label: 'Gender', value: teacher.gender || '-', capitalize: true },
    { label: 'Marital Status', value: teacher.maritalStatus || '-' },
    { label: 'Country', value: teacher.country || 'India' },
    { label: 'Native State', value: teacher.nativeState || '-' },
    ...(teacher.languages?.length > 0
      ? [{ label: 'Languages Known', value: teacher.languages.join(', ') }]
      : []),
  ];

  const locationSummary = [teacher.city, teacher.state, teacher.country].filter(Boolean).join(', ');

  return (
    <>
      <div className="bg-gray-50/50 min-h-full font-sans">
        {/* 1. PROFESSIONAL HEADER */}
        <div className="relative bg-white border-b border-gray-100 overflow-hidden mb-6 sm:mb-8 shadow-sm">
          <div className="absolute inset-0 bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:16px_16px] opacity-30" />

          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 relative z-10">
            <div className="flex flex-col md:flex-row gap-6 sm:gap-8 items-start">
              {/* Avatar */}
              <div className="shrink-0 relative">
                <div className="w-28 h-28 sm:w-32 sm:h-32 md:w-40 md:h-40 relative rounded-2xl overflow-hidden shadow-xl ring-4 ring-white bg-white flex items-center justify-center">
                  <img
                    src={validPhotoUrl || '/logo.png'}
                    alt={teacher.name || 'Teaching Community'}
                    width={160}
                    height={160}
                    decoding="async"
                    fetchPriority="high"
                    className={`w-full h-full ${validPhotoUrl ? 'object-cover' : 'object-contain p-2'}`}
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src = '/logo.png';
                      e.target.className = 'w-full h-full object-contain p-2';
                    }}
                  />
                </div>
                {teacher.isVerified && (
                  <div
                    className="absolute -bottom-3 -right-3 bg-blue-600 text-white p-1.5 rounded-full border-4 border-white shadow-sm"
                    title="Verified Educator"
                  >
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                )}
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0 space-y-4 pt-1 sm:pt-2">
                <div>
                  <div className="mb-2">
                    <span className="inline-block bg-indigo-100 text-indigo-800 text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider border border-indigo-200">
                      {teacher.designation || 'LECTURER'}
                    </span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900 tracking-tight break-words">
                    {teacher.name}
                  </h1>
                  <p className="text-base sm:text-lg text-gray-600 font-medium mt-1 break-words">
                    {teacher.currentInstitute || 'Educator'}
                    {teacher.city && ` • ${teacher.city}`}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2.5 sm:gap-3">
                  <span className="flex items-center gap-1.5 bg-slate-100 text-slate-700 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold border border-slate-200">
                    <Briefcase className="w-4 h-4 shrink-0" />
                    {Array.isArray(teacher.subject) ? teacher.subject[0] || 'General' : teacher.subject || 'General'}
                  </span>
                  <span className="flex items-center gap-1.5 bg-blue-50 text-blue-700 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold border border-blue-100">
                    <Award className="w-4 h-4 shrink-0" />
                    {teacher.experience
                      ? `${teacher.experience} Years Exp.`
                      : nonOverlappingExp.formattedYears
                        ? `${nonOverlappingExp.formattedYears} Exp.`
                        : '0 Years Exp.'}
                  </span>
                  {locationSummary && (
                    <span className="flex items-center gap-1.5 bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold border border-emerald-100">
                      <MapPin className="w-4 h-4 shrink-0" />
                      <span className="break-words">{locationSummary}</span>
                    </span>
                  )}
                </div>

                {/* Quick Contact Row */}
                <div className="flex flex-wrap gap-4 sm:gap-6 text-sm text-gray-600 font-medium pt-1">
                  {teacher.email && showContact && (
                    <a
                      href={`mailto:${teacher.email}`}
                      className="flex items-center gap-2 hover:text-blue-600 transition-colors break-all"
                    >
                      <Mail className="w-4 h-4 shrink-0" /> {teacher.email}
                    </a>
                  )}
                  {teacher.phone && showContact && (
                    <a
                      href={`tel:${teacher.phone}`}
                      className="flex items-center gap-2 hover:text-blue-600 transition-colors"
                    >
                      <Phone className="w-4 h-4 shrink-0" /> +91 {teacher.phone}
                    </a>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-col gap-3 w-full md:w-auto items-center md:items-stretch shrink-0">
                {isInstituteOrConsultant && (
                  <button
                    type="button"
                    onClick={() => setIsMessageModalOpen(true)}
                    className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl font-semibold transition shadow-lg shadow-blue-200 w-full"
                  >
                    <Send className="w-4 h-4" /> Message / Offer
                  </button>
                )}
                {isSafeHttpUrl(teacher.resumeLink) && showContact && (
                  <a
                    href={ensureAbsoluteUrl(teacher.resumeLink)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-6 py-2.5 rounded-xl font-semibold transition shadow-lg shadow-slate-200 w-full"
                  >
                    <FileText className="w-4 h-4" /> View Resume
                  </a>
                )}
                {isSafeHttpUrl(teacher.teachingVideoLink) && (
                  <a
                    href={ensureAbsoluteUrl(teacher.teachingVideoLink)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 px-6 py-2.5 rounded-xl font-semibold transition shadow-sm w-full"
                  >
                    <Video className="w-4 h-4 text-red-500" /> Demo Video
                  </a>
                )}
                {teacher.unique_id && (
                  <div className="text-center mt-1">
                    <span className="inline-flex items-center gap-1.5 bg-purple-50 text-purple-700 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide border border-purple-100">
                      ID: {teacher.unique_id}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* TWO-COLUMN PROFILE BODY (~65:35 Desktop, Top-Aligned, Ordered 1..6 on Mobile) */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* LEFT COLUMN (~66.7%): 1. Professional Summary, 2. Work Experience, 3. Education */}
            <div className="lg:col-span-8 space-y-6 lg:space-y-8 min-w-0">
              {/* 1. PROFESSIONAL SUMMARY (Always displays teacher-approved `about` publicly) */}
              <section aria-labelledby="section-professional-summary" className="bg-white p-5 sm:p-8 rounded-2xl shadow-sm border border-gray-100">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <h2 id="section-professional-summary" className="text-xl font-bold text-gray-900 flex items-center gap-2">
                    <User className="w-5 h-5 text-indigo-500 shrink-0" aria-hidden="true" />
                    Professional Summary
                  </h2>
                  {allowOwnerSummaryEdit && isOwner && (
                    <button
                      type="button"
                      onClick={() => setShowSummaryManager((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 transition"
                    >
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      {showSummaryManager ? 'Close Summary Studio' : 'Manage Summary'}
                    </button>
                  )}
                </div>

                {showSummaryManager && allowOwnerSummaryEdit && isOwner ? (
                  <HybridSummaryEditor
                    teacherId={teacher._id}
                    profileData={teacher}
                    approvedSummary={publishedAbout}
                    initialDraft={teacher.aboutDraft || ''}
                    initialMode={teacher.summaryMode || 'hybrid'}
                    savedFingerprint={teacher.summarySourceFingerprint || ''}
                    onApprovedSummaryChange={(nextSummary) => setPublishedAbout(nextSummary)}
                  />
                ) : (
                  <div className="prose prose-sm max-w-none text-gray-700 leading-relaxed whitespace-pre-line break-words">
                    {publishedAbout?.trim() || 'No professional summary provided.'}
                  </div>
                )}
              </section>

              {/* 2. WORK EXPERIENCE TIMELINE */}
              <section aria-labelledby="section-work-experience" className="bg-white p-5 sm:p-8 rounded-2xl shadow-sm border border-gray-100">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-6 sm:mb-8">
                  <h2 id="section-work-experience" className="text-xl font-bold text-gray-900 flex items-center gap-2">
                    <Briefcase className="w-5 h-5 text-indigo-500 shrink-0" aria-hidden="true" />
                    Work Experience
                  </h2>
                  {nonOverlappingExp.formattedYears && (
                    <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full border border-indigo-100">
                      Timeline Total: {nonOverlappingExp.formattedYears}
                    </span>
                  )}
                </div>

                {timelineItems.length > 0 ? (
                  <div className="relative pl-4 sm:pl-5 border-l-2 border-gray-100 space-y-8">
                    {timelineItems.map((item) => (
                      <div key={item.id} className="relative pl-5 sm:pl-6">
                        <div
                          className={`absolute -left-[25px] sm:-left-[27px] top-0.5 w-9 h-9 rounded-full border-4 border-white flex items-center justify-center shadow-sm ${
                            item.isCurrent ? 'bg-indigo-100 text-indigo-700' : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {item.isCurrent ? (
                            <Building2 className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Calendar className="w-4 h-4" aria-hidden="true" />
                          )}
                        </div>

                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {item.isCurrent && (
                              <span className="inline-block px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[11px] font-bold uppercase tracking-wide">
                                Current Employment
                              </span>
                            )}
                            {item.periodLabel && (
                              <span className="text-xs font-semibold text-gray-600 bg-gray-100 px-2.5 py-0.5 rounded-full">
                                {item.periodLabel}
                              </span>
                            )}
                          </div>

                          <h3 className="text-base sm:text-lg font-bold text-gray-900 break-words">
                            {item.organization}
                          </h3>

                          {(item.designation || item.subtitle) && (
                            <p className="text-sm font-medium text-gray-600 break-words">
                              {item.designation || item.subtitle}
                            </p>
                          )}

                          {item.responsibilities && (
                            <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-line break-words pt-1">
                              {item.responsibilities}
                            </p>
                          )}

                          {item.achievements && (
                            <div className="mt-2 bg-emerald-50/70 border border-emerald-100 rounded-lg px-3 py-2 text-xs text-emerald-900 break-words">
                              <span className="font-semibold">Achievements: </span>
                              {item.achievements}
                            </div>
                          )}

                          {item.isCurrent && teacher.ctc && canViewSalary && (
                            <div className="mt-2 inline-flex items-center gap-2 bg-green-50 text-green-700 px-3 py-1.5 rounded-lg text-sm font-semibold border border-green-100">
                              <span>CTC: {teacher.ctc}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-600">No employment records added yet.</p>
                )}
              </section>

              {/* 3. EDUCATION CARDS */}
              <section aria-labelledby="section-education" className="bg-white p-5 sm:p-8 rounded-2xl shadow-sm border border-gray-100">
                <h2 id="section-education" className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-indigo-500 shrink-0" aria-hidden="true" />
                  Education
                </h2>

                <div className="space-y-4">
                  {/* UG */}
                  {teacher.qualifications?.ug?.degree && (
                    <div className="bg-gradient-to-br from-indigo-50 to-white p-5 rounded-xl border border-indigo-100">
                      <h4 className="text-xs font-bold text-indigo-600 uppercase tracking-wider mb-1">
                        Graduation (UG)
                      </h4>
                      <div className="flex flex-wrap justify-between items-start gap-2">
                        <div className="min-w-0">
                          <h3 className="text-lg font-bold text-gray-900 break-words">
                            {teacher.qualifications.ug.degree}
                          </h3>
                          {teacher.qualifications.ug.specialization && (
                            <p className="text-indigo-700 font-medium text-sm break-words">
                              {teacher.qualifications.ug.specialization}
                            </p>
                          )}
                          {teacher.qualifications.ug.college && (
                            <p className="font-bold text-gray-800 text-sm mt-1 flex items-center gap-1 break-words">
                              <Building2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                              {teacher.qualifications.ug.college}
                            </p>
                          )}
                        </div>
                        {teacher.qualifications.ug.year && (
                          <span className="text-xs bg-white px-2 py-1 rounded border border-gray-200 text-gray-600 font-medium">
                            {teacher.qualifications.ug.year}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* PG */}
                  {teacher.qualifications?.pg?.degree && (
                    <div className="bg-gray-50 p-5 rounded-xl border border-gray-200">
                      <h4 className="text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">
                        Post Graduation (PG)
                      </h4>
                      <div className="flex flex-wrap justify-between items-start gap-2">
                        <div className="min-w-0">
                          <h3 className="text-lg font-bold text-gray-900 break-words">
                            {teacher.qualifications.pg.degree}
                          </h3>
                          {teacher.qualifications.pg.specialization && (
                            <p className="text-gray-700 font-medium text-sm break-words">
                              {teacher.qualifications.pg.specialization}
                            </p>
                          )}
                          {teacher.qualifications.pg.college && (
                            <p className="font-bold text-gray-800 text-sm mt-1 flex items-center gap-1 break-words">
                              <Building2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                              {teacher.qualifications.pg.college}
                            </p>
                          )}
                        </div>
                        {teacher.qualifications.pg.year && (
                          <span className="text-xs bg-white px-2 py-1 rounded border border-gray-200 text-gray-600 font-medium">
                            {teacher.qualifications.pg.year}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Doctorate */}
                  {teacher.qualifications?.doctorate?.degree && (
                    <div className="bg-gray-50 p-5 rounded-xl border border-gray-200">
                      <h4 className="text-xs font-bold text-gray-600 uppercase tracking-wider mb-1">
                        Doctorate
                      </h4>
                      <div className="flex flex-wrap justify-between items-start gap-2">
                        <div className="min-w-0">
                          <h3 className="text-lg font-bold text-gray-900 break-words">
                            {teacher.qualifications.doctorate.degree}
                          </h3>
                          {teacher.qualifications.doctorate.specialization && (
                            <p className="text-gray-700 font-medium text-sm break-words">
                              {teacher.qualifications.doctorate.specialization}
                            </p>
                          )}
                          {teacher.qualifications.doctorate.college && (
                            <p className="font-bold text-gray-800 text-sm mt-1 flex items-center gap-1 break-words">
                              <Building2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                              {teacher.qualifications.doctorate.college}
                            </p>
                          )}
                        </div>
                        {teacher.qualifications.doctorate.year && (
                          <span className="text-xs bg-white px-2 py-1 rounded border border-gray-200 text-gray-600 font-medium">
                            {teacher.qualifications.doctorate.year}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Professional */}
                  {teacher.qualifications?.professional?.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {teacher.qualifications.professional.map((qual, idx) => (
                        <div key={idx} className="bg-gray-50 p-4 rounded-xl border border-gray-200">
                          <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
                            Professional
                          </h4>
                          <h3 className="font-bold text-gray-800">{qual.degree}</h3>
                          <p className="text-sm text-gray-600">{qual.year}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Legacy Education Fallback */}
                  {!teacher.qualifications?.ug &&
                    !teacher.qualifications?.pg &&
                    (teacher.graduationQualification || teacher.maxQualification) && (
                      <div className="bg-amber-50 p-4 rounded-xl border border-amber-100 text-amber-800 text-sm">
                        <p>
                          <strong>Note:</strong> Displaying legacy education data.
                        </p>
                        {teacher.graduationQualification && (
                          <div className="mt-1">
                            UG: {teacher.graduationQualification} ({teacher.graduationCollege})
                          </div>
                        )}
                        {teacher.maxQualification && (
                          <div className="mt-1">
                            PG: {teacher.maxQualification} ({teacher.maxQualificationCollege})
                          </div>
                        )}
                      </div>
                    )}

                  {/* Past Academics */}
                  {teacher.educationalQualification?.map((edu, idx) => (
                    <div
                      key={idx}
                      className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex flex-wrap justify-between items-center gap-2"
                    >
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-0.5">
                          {edu.qualification}
                        </h4>
                        <h3 className="font-bold text-gray-800 break-words">{edu.boardUniv}</h3>
                        {edu.schoolName && (
                          <p className="text-sm text-gray-600 break-words">{edu.schoolName}</p>
                        )}
                      </div>
                      <div className="text-right text-xs text-gray-600 font-medium">
                        {edu.year && <div className="bg-gray-100 px-2 py-1 rounded mb-1">{edu.year}</div>}
                        {edu.percentage && <div>{edu.percentage}</div>}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* RIGHT COLUMN (~33.3%): 4. Exams Taught, 5. Personal Details, 6. Connect */}
            <div className="lg:col-span-4 space-y-6 min-w-0">
              {/* 4. EXAMS TAUGHT (Grouped Badges) */}
              {examGroups.length > 0 && (
                <section aria-labelledby="section-exams-taught" className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-gray-100">
                  <h3 id="section-exams-taught" className="font-bold text-gray-900 mb-4 flex items-center gap-2">
                    <Award className="w-4 h-4 text-indigo-500 shrink-0" aria-hidden="true" />
                    Exams Taught
                  </h3>
                  <div className="space-y-4">
                    {examGroups.map((group) => (
                      <div key={group.category} className="space-y-2">
                        <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                          {group.category}
                        </h4>
                        <div className="flex flex-wrap gap-2">
                          {group.exams.map((exam) => (
                            <span
                              key={exam}
                              className="inline-flex items-center bg-slate-50 text-slate-800 px-2.5 py-1 rounded-md text-xs font-semibold border border-slate-200 break-words"
                            >
                              {exam}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* 5. PERSONAL DETAILS */}
              <section aria-labelledby="section-personal-details" className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-gray-100">
                <h3 id="section-personal-details" className="font-bold text-gray-900 mb-4 flex items-center gap-2">
                  <User className="w-4 h-4 text-indigo-500 shrink-0" aria-hidden="true" />
                  Personal Details
                </h3>
                <dl className="divide-y divide-gray-100 text-sm">
                  {personalRows.map((row) => (
                    <div key={row.label} className="py-2.5 flex items-start justify-between gap-4">
                      <dt className="text-gray-500 shrink-0">{row.label}</dt>
                      <dd
                        className={`font-medium text-gray-900 text-right break-words min-w-0 ${
                          row.capitalize ? 'capitalize' : ''
                        }`}
                      >
                        {row.value}
                      </dd>
                    </div>
                  ))}
                  <div className="pt-3">
                    <dt className="text-gray-500 mb-1.5">Preferred Locations</dt>
                    <dd className="bg-gray-50 px-3 py-2 rounded-lg text-gray-800 text-xs font-medium border border-gray-200 break-words leading-relaxed">
                      {Array.isArray(teacher.preferedState)
                        ? teacher.preferedState.filter(Boolean).join(', ') || 'No preference'
                        : teacher.preferedState || 'No preference'}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* 6. CONNECT */}
              {showConnectCard && (
                <section aria-labelledby="section-connect" className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-gray-100">
                  <h3 id="section-connect" className="font-bold text-gray-900 mb-4 flex items-center gap-2">
                    <LinkIcon className="w-4 h-4 text-indigo-500 shrink-0" aria-hidden="true" />
                    Connect
                  </h3>

                  <div className="space-y-3">
                    {hasWhatsApp && (
                      <a
                        href={`https://wa.me/${teacher.whatsapp.replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-2 w-full bg-[#16a34a] hover:bg-[#15803d] text-white py-2.5 px-4 rounded-xl text-sm font-bold transition shadow-sm"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        Chat on WhatsApp
                      </a>
                    )}

                    {hasEmailContact && (
                      <a
                        href={`mailto:${teacher.email}`}
                        className="flex items-center justify-center gap-2 w-full bg-slate-50 hover:bg-blue-50 text-slate-800 hover:text-blue-700 border border-slate-200 hover:border-blue-200 py-2.5 px-4 rounded-xl text-sm font-semibold transition break-all"
                      >
                        <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{teacher.email}</span>
                      </a>
                    )}

                    {enabledSocialLinks.length > 0 && (
                      <div className="grid grid-cols-4 gap-2.5 pt-1">
                        {enabledSocialLinks.map((item) => {
                          const SocialIcon = item.icon;
                          return (
                            <a
                              key={item.key}
                              href={ensureAbsoluteUrl(item.href)}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={item.label}
                              title={item.label}
                              className={`flex items-center justify-center h-11 rounded-xl bg-gray-100 text-gray-600 ${item.hoverClass} hover:text-white transition-all`}
                            >
                              <SocialIcon className="w-5 h-5" aria-hidden="true" />
                            </a>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Message Modal */}
      {isMessageModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="message-teacher-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
        >
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95">
            <div className="flex justify-between items-center p-6 border-b border-gray-100 bg-gray-50/50">
              <h3 id="message-teacher-modal-title" className="text-xl font-bold text-gray-900">
                Message {teacher.name.split(' ')[0]}
              </h3>
              <button
                type="button"
                aria-label="Close message dialog"
                onClick={() => setIsMessageModalOpen(false)}
                className="text-gray-500 hover:bg-gray-200 hover:text-gray-700 p-2 rounded-full transition-colors"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSendMessage} className="p-6 space-y-4">
              {messageFeedback.text && (
                <div
                  role={messageFeedback.type === 'error' ? 'alert' : 'status'}
                  className={`p-3 rounded-lg text-sm font-medium border ${
                    messageFeedback.type === 'error'
                      ? 'bg-red-50 text-red-700 border-red-200'
                      : 'bg-green-50 text-green-800 border-green-200'
                  }`}
                >
                  {messageFeedback.text}
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="teacher-msg-subject" className="text-sm font-semibold text-gray-700">
                  Subject
                </label>
                <input
                  id="teacher-msg-subject"
                  ref={subjectInputRef}
                  type="text"
                  required
                  placeholder="e.g. Interview Invitation"
                  className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all outline-none text-gray-800"
                  value={messageForm.subject}
                  onChange={(e) => setMessageForm({ ...messageForm, subject: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="teacher-msg-content" className="text-sm font-semibold text-gray-700">
                  Message
                </label>
                <textarea
                  id="teacher-msg-content"
                  required
                  rows={5}
                  placeholder={`Hi ${teacher.name.split(' ')[0]},\n\nWe saw your profile and would like to discuss an opportunity...`}
                  className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all outline-none text-gray-800 resize-none"
                  value={messageForm.content}
                  onChange={(e) => setMessageForm({ ...messageForm, content: e.target.value })}
                />
              </div>

              <div className="pt-4 flex gap-3">
                <button
                  type="button"
                  onClick={() => setIsMessageModalOpen(false)}
                  className="flex-1 px-4 py-2.5 bg-gray-100 text-gray-700 font-semibold rounded-lg hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSending}
                  className="flex-[2] px-4 py-2.5 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {isSending ? (
                    'Sending...'
                  ) : (
                    <>
                      <Send className="w-4 h-4" aria-hidden="true" /> Send Message
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default TeacherProfileView;
