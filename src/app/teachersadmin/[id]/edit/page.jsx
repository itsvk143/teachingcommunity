'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import {
  User, BookOpen, Briefcase, FileText,
  ChevronRight, ChevronLeft, CheckCircle,
  Upload, Calendar, MapPin, IndianRupee, Loader2, AlertCircle, School, Layers, Globe, Languages, Plus, Trash2
} from 'lucide-react';
import { TEACHING_CATEGORIES, ALL_EXAMS } from '@/utils/teachingCategories';
import { STATE_OPTIONS } from '@/utils/indianCities';
import {
  COUNTRY_OPTIONS,
  TEACHER_LANGUAGE_OPTIONS,
  getStatesForCountry,
  getCitiesForState,
  normalizeLanguagesInput,
} from '@/utils/locations';
import { EDUCATION_CONFIG } from '@/utils/educationConfig';
import { validateWorkHistory } from '@/lib/teacherProfileUtils';
import SearchableComboSelect from '@/components/ui/SearchableComboSelect';
import SearchableMultiSelect from '@/components/ui/SearchableMultiSelect';
import HybridSummaryEditor from '@/components/HybridSummaryEditor';

// Constants (reused to ensure consistency)
const COLLEGE_OPTIONS = ['IIT', 'NIT', 'Other', 'NA'];
const GENDER = ['FEMALE', 'MALE', 'Other'];
const MARITAL_STATUS_OPTIONS = ['Single', 'Married', 'Divorced', 'Widowed'];
const UNDERGRADUATE_DEGREES = ['B.Tech', 'BSc', 'MBBS', 'Other'];
const POSTGRADUATE_DEGREES = ['M.Tech', 'MSc', 'Masters', 'Other', 'NA'];
const WORK_PLACE_OPTIONS = ['School', 'Coaching', 'SIP', 'Online Coaching', 'Offline Coaching', 'Other'];
const DESIGNATION_OPTIONS = ['LECTURER', 'HOD', 'BRANCH HEAD', 'CITY HEAD', 'STATE HEAD', 'CLUSTER HEAD'];
// STATE_OPTIONS removed from here as it is imported
const PREFERED_STATE_OPTIONS = ['PAN India', ...STATE_OPTIONS];

const DOB_VISIBILITY_OPTIONS = [
  { label: 'Visible to Everyone', value: 'everyone' },
  { label: 'Show to HR, Coaching & School Owners', value: 'hr_only' },
  { label: 'Mask Year of Birth (dd/mm/XXXX)', value: 'mask_year' }
];

const CONTACT_VISIBILITY_OPTIONS = [
  { label: 'Visible to Everyone', value: 'everyone' },
  { label: 'Show to HR, Coaching & School Owners', value: 'hr_only' }
];

const AVATAR_OPTIONS = [
  '/logo.png',
  '/avatars/avatar_1.svg',
  '/avatars/avatar_2.svg',
  '/avatars/avatar_3.svg',
  '/avatars/avatar_4.svg',
];

// Helper Components
const FormField = ({ label, name, type = "text", value, onChange, required = false, placeholder = "", options = null, rows = null, maxLength = null, className = "", icon: Icon }) => {
  const baseInputClasses = "w-full pl-10 pr-3 py-2.5 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-gray-700 placeholder-gray-400";

  return (
    <div className={`relative group ${className}`}>
      <label className="block text-sm font-medium text-gray-700 mb-1.5 ml-1">
        {label} {required && <span className="text-red-400">*</span>}
      </label>

      <div className="relative">
        {Icon && (
          <div className="absolute left-3 top-3 text-gray-400 group-focus-within:text-blue-500 transition-colors">
            <Icon className="w-4 h-4" />
          </div>
        )}

        {options ? (
          <select
            name={name}
            value={value || ''}
            onChange={onChange}
            required={required}
            className={`${baseInputClasses} ${!Icon ? 'pl-3' : ''} appearance-none cursor-pointer`}
          >
            <option value="">{placeholder || `Select ${label}`}</option>
            {options.map((opt) => (
              <option key={opt.value || opt} value={opt.value || opt}>
                {opt.label || opt}
              </option>
            ))}
          </select>
        ) : rows ? (
          <textarea
            name={name}
            value={value || ''}
            onChange={onChange}
            required={required}
            rows={rows}
            className={`${baseInputClasses} ${!Icon ? 'pl-3' : ''}`}
            placeholder={placeholder}
          />
        ) : (
          <input
            type={type}
            name={name}
            value={value || ''}
            onChange={onChange}
            required={required}
            maxLength={maxLength}
            className={`${baseInputClasses} ${!Icon ? 'pl-3' : ''}`}
            placeholder={placeholder}
          />
        )}
      </div>
    </div>
  );
};

const MultiSelect = ({ label, options, selected, onChange, placeholder, icon: Icon }) => {
  const [isOpen, setIsOpen] = useState(false);

  // Helper to ensure options are array (sometimes derived values might be undefined if categories not set)
  const safeOptions = Array.isArray(options) ? options : [];

  const toggleOption = (optionValue) => {
    const newSelected = selected.includes(optionValue)
      ? selected.filter(item => item !== optionValue)
      : [...selected, optionValue];
    onChange(newSelected);
  };

  const getLabel = (val) => {
    if (safeOptions.length > 0 && typeof safeOptions[0] === 'object') {
      const found = safeOptions.find(o => o.value === val);
      return found ? found.label : val;
    }
    return val;
  };

  return (
    <div className="relative group">
      <label className="block text-sm font-medium text-gray-700 mb-1.5 ml-1">{label}</label>
      <div className="relative">
        {Icon && (
          <div className="absolute left-3 top-3 text-gray-400">
            <Icon className="w-4 h-4" />
          </div>
        )}
        <div
          className="w-full pl-10 pr-3 py-2.5 bg-white border border-gray-200 rounded-lg cursor-pointer focus:ring-2 focus:ring-blue-500/20 min-h-[44px] flex flex-wrap gap-2 items-center"
          onClick={() => setIsOpen(!isOpen)}
        >
          {selected.length === 0 ? (
            <span className="text-gray-400">{placeholder}</span>
          ) : (
            selected.map(item => (
              <span key={item} className="bg-blue-50 text-blue-700 px-2 py-0.5 rounded text-xs font-medium border border-blue-100 flex items-center gap-1">
                {getLabel(item)}
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); toggleOption(item); }}
                  className="hover:text-red-500"
                >
                  ×
                </button>
              </span>
            ))
          )}
        </div>

        {isOpen && (
          <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto">
            {safeOptions.map(option => {
              const value = typeof option === 'object' ? option.value : option;
              const label = typeof option === 'object' ? option.label : option;
              return (
                <div
                  key={value}
                  className={`px-4 py-2 text-sm cursor-pointer hover:bg-gray-50 flex items-center justify-between ${selected.includes(value) ? 'bg-blue-50 text-blue-700' : 'text-gray-700'
                    }`}
                  onClick={() => toggleOption(value)}
                >
                  {label}
                  {selected.includes(value) && <CheckCircle className="w-4 h-4" />}
                </div>
              );
            })}
          </div>
        )}
      </div>
      {isOpen && (
        <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
      )}
    </div>
  );
};

export default function EditTeacher() {
  const router = useRouter();
  const params = useParams();
  const { id } = params;
  const { data: session } = useSession();

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [showCustomUrl, setShowCustomUrl] = useState(false);

  const [formData, setFormData] = useState({
    name: '', email: '', phone: '', whatsapp: '', contactVisibility: 'everyone', gender: '', maritalStatus: '', designation: 'LECTURER', dob: '', dobVisibility: 'everyone', age: '', photoUrl: '',
    maxQualification: '', maxQualificationCollege: '', maxQualificationCollegeSpecific: '', graduationQualification: '', graduationCollege: '', education: '',
    class10: { boardUniv: '', year: '', percentage: '', medium: '', schoolName: '' },
    class12: { boardUniv: '', year: '', percentage: '', medium: '', schoolName: '' },
    qualifications: {
      ug: { degree: '', specialization: '', college: '', year: '' },
      pg: { degree: '', specialization: '', college: '', year: '' },
      doctorate: { degree: '', specialization: '', college: '', year: '' },
      professional: [],
    },
    categories: [], subject: [], experience: '', currentlyWorkingIn: '', otherWorkPlace: '', currentInstitute: '', previousInstitutes: '',
    currentEmployeeCode: '', previousEmployeeCodes: '', examAchievements: [], workHistory: [],
    ctc: '', preferedState: '', country: 'India', customCountry: '', state: '', nativeState: '', city: '', languages: [], otherLanguages: '', exams: [],
    resumeLink: '', teachingVideoLink: '', about: 'I am a dedicated, student-centered educator focused on creating an engaging, inclusive, and fun classroom environment. As a patient mentor, I blend passion with modern, creative, and active learning strategies to help students reach their full potential.',
    aboutDraft: '', summaryMode: 'hybrid', summarySourceFingerprint: '',
    socialLinks: { facebook: '', twitter: '', linkedin: '', instagram: '' }
  });

  useEffect(() => {
    async function fetchTeacher() {
      try {
        const response = await fetch(`/api/teachers/${id}`);
        if (!response.ok) throw new Error('Failed to fetch teacher data');
        const data = await response.json();

        // Data Normalization
        let workingIn = data.currentlyWorkingIn || '';
        let otherPlace = '';
        if (workingIn && !WORK_PLACE_OPTIONS.includes(workingIn) && workingIn !== 'Other') {
          otherPlace = workingIn;
          workingIn = 'Other';
        }

        const rawCountry = data.country || 'India';
        const isMappedCountry = COUNTRY_OPTIONS.includes(rawCountry);
        const rawLanguages = Array.isArray(data.languages) ? data.languages : [];
        const presetLangs = rawLanguages.filter((l) => TEACHER_LANGUAGE_OPTIONS.includes(l) && l !== 'Other');
        const customLangs = rawLanguages.filter((l) => !TEACHER_LANGUAGE_OPTIONS.includes(l));

        const normalizedData = {
          name: data.name || '',
          email: data.email || '',
          phone: data.phone || '',
          whatsapp: data.whatsapp || '',
          contactVisibility: data.contactVisibility || 'everyone',
          categories: Array.isArray(data.categories) ? data.categories : (data.category ? [data.category] : []),
          category: Array.isArray(data.categories) && data.categories.length > 0 ? data.categories[0] : (data.category || ''), // UI State
          designation: data.designation || 'LECTURER',
          qualifications: data.qualifications || {
            ug: { degree: '', specialization: '', college: '', year: '' },
            pg: { degree: '', specialization: '', college: '', year: '' },
            doctorate: { degree: '', specialization: '', college: '', year: '' },
            professional: [],
          },
          subject: Array.isArray(data.subject) ? data.subject : (data.subject ? [data.subject] : []),
          gender: data.gender || '',
          maritalStatus: data.maritalStatus || '',
          examAchievements: data.examAchievements || [],
          workHistory: Array.isArray(data.workHistory) ? data.workHistory : [],
          education: data.education || '',
          experience: data.experience || '',
          country: isMappedCountry ? rawCountry : 'Other',
          customCountry: isMappedCountry ? '' : rawCountry,
          state: data.state || '',
          nativeState: data.nativeState || '',
          preferedState: Array.isArray(data.preferedState) ? data.preferedState[0] : (data.preferedState || ''),
          dob: (data.dob && !isNaN(new Date(data.dob).getTime())) ? new Date(data.dob).toISOString().split('T')[0] : '',
          dobVisibility: data.dobVisibility || 'everyone',
          age: data.age || '',
          photoUrl: data.photoUrl || '',
          about: data.about ?? 'I am a dedicated, student-centered educator focused on creating an engaging, inclusive, and fun classroom environment. As a patient mentor, I blend passion with modern, creative, and active learning strategies to help students reach their full potential.',
          aboutDraft: data.aboutDraft || '',
          summaryMode: data.summaryMode || 'hybrid',
          summarySourceFingerprint: data.summarySourceFingerprint || '',
          languages: customLangs.length > 0 ? [...presetLangs, 'Other'] : presetLangs,
          otherLanguages: customLangs.join(', '),
          maxQualification: data.maxQualification || '',
          maxQualificationCollege: data.maxQualificationCollege || '',
          maxQualificationCollegeSpecific: data.maxQualificationCollegeSpecific || '',
          graduationQualification: data.graduationQualification || '',
          graduationCollege: data.graduationCollege || '',
          currentInstitute: data.currentInstitute || '',
          currentEmployeeCode: data.currentEmployeeCode || '',
          previousInstitutes: data.previousInstitutes || '',
          previousEmployeeCodes: data.previousEmployeeCodes || '',
          currentlyWorkingIn: workingIn,
          city: data.city || '',
          exams: Array.isArray(data.exams) ? data.exams : (data.exams ? data.exams.split(',').map(e => e.trim()) : []),
          otherWorkPlace: otherPlace,
          ctc: data.ctc || '',
          resumeLink: data.resumeLink || '',
          teachingVideoLink: data.teachingvideoLink || data.teachingVideoLink || '',
          socialLinks: {
            facebook: data.socialLinks?.facebook || '',
            twitter: data.socialLinks?.twitter || '',
            linkedin: data.socialLinks?.linkedin || '',
            instagram: data.socialLinks?.instagram || ''
          },
          class10: data.educationalQualification?.find(q => q.qualification === 'Class 10') || { boardUniv: '', year: '', percentage: '', medium: '', schoolName: '' },
          class12: data.educationalQualification?.find(q => q.qualification === 'Class 12') || { boardUniv: '', year: '', percentage: '', medium: '', schoolName: '' },
        };

        setFormData(normalizedData);

        // Check if current photo is custom
        if (normalizedData.photoUrl && !AVATAR_OPTIONS.includes(normalizedData.photoUrl)) {
          setShowCustomUrl(true);
        }

        setLoading(false);
      } catch (err) {
        setError(err.message);
        setLoading(false);
      }
    }
    if (id) fetchTeacher();
  }, [id]);

  const calculateAge = (dobString) => {
    if (!dobString) return '';
    const birthDate = new Date(dobString);
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) age--;
    return age.toString();
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'dob') {
      const age = calculateAge(value);
      setFormData(prev => ({ ...prev, dob: value, age }));
    } else if (name === 'phone' || name === 'whatsapp') {
      const val = value.replace(/\D/g, '');
      if (val.length <= 10) setFormData(prev => ({ ...prev, [name]: val }));
    } else if (name.includes('.')) {
      const [parent, key] = name.split('.');
      setFormData(prev => ({ ...prev, [parent]: { ...prev[parent], [key]: value } }));
    } else if (name === 'category') {
      // Reset subject and exams only if explicitly changing category by user interaction? 
      // Currently simple logic: if category changes, clear dependents.
      setFormData(prev => ({ ...prev, category: value, subject: [], exams: [] }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleNext = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (step < steps.length) {
      setStep(s => s + 1);
    }
  };

  const handleBack = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (step > 1) {
      setStep(s => s - 1);
    }
  };


  const handleQualificationChange = (level, field, value) => {
    setFormData(prev => ({
      ...prev,
      qualifications: {
        ...prev.qualifications,
        [level]: { ...prev.qualifications[level], [field]: value }
      }
    }));
  };

  const addProfessionalQualification = () => {
    setFormData(prev => ({
      ...prev,
      qualifications: {
        ...prev.qualifications,
        professional: [...prev.qualifications.professional, { degree: '', specialization: '', college: '', year: '' }]
      }
    }));
  };

  const removeProfessionalQualification = (index) => {
    setFormData(prev => ({
      ...prev,
      qualifications: {
        ...prev.qualifications,
        professional: prev.qualifications.professional.filter((_, i) => i !== index)
      }
    }));
  };

  const handleProfessionalChange = (index, field, value) => {
    const updated = [...formData.qualifications.professional];
    updated[index][field] = value;
    setFormData(prev => ({
      ...prev,
      qualifications: { ...prev.qualifications, professional: updated }
    }));
  };
  const handleExamAchievementChange = (index, field, value) => {
    const updated = [...formData.examAchievements];
    updated[index][field] = value;
    setFormData(prev => ({ ...prev, examAchievements: updated }));
  };

  const addExamAchievement = () => {
    setFormData(prev => ({
      ...prev,
      examAchievements: [...prev.examAchievements, { exam: '', year: '', result: '' }]
    }));
  };

  const removeExamAchievement = (index) => {
    setFormData(prev => ({
      ...prev,
      examAchievements: prev.examAchievements.filter((_, i) => i !== index)
    }));
  };

  const addWorkHistoryEntry = () => {
    setFormData(prev => ({
      ...prev,
      workHistory: [
        ...(prev.workHistory || []),
        { organization: '', designation: '', startDate: '', endDate: '', isCurrent: false, responsibilities: '', achievements: '' },
      ],
    }));
  };

  const removeWorkHistoryEntry = (index) => {
    setFormData(prev => ({
      ...prev,
      workHistory: (prev.workHistory || []).filter((_, i) => i !== index),
    }));
  };

  const handleWorkHistoryChange = (index, field, value) => {
    setFormData(prev => {
      const updated = [...(prev.workHistory || [])];
      const nextItem = { ...updated[index], [field]: value };
      if (field === 'isCurrent' && value === true) {
        nextItem.endDate = '';
      }
      updated[index] = nextItem;
      return { ...prev, workHistory: updated };
    });
  };

  const stateOptionsForCountry = getStatesForCountry(formData.country);
  const cityOptionsForState = getCitiesForState(formData.country, formData.state);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError('');

    if (formData.phone?.length !== 10 || formData.whatsapp?.length !== 10) {
      setError('Mobile numbers must be exactly 10 digits.');
      setIsSubmitting(false);
      return;
    }

    const workCheck = validateWorkHistory(formData.workHistory || []);
    if (!workCheck.ok) {
      setError(workCheck.error);
      setIsSubmitting(false);
      return;
    }

    const finalCountry = formData.country === 'Other'
      ? (formData.customCountry || '').trim()
      : (formData.country || '').trim();
    const resolvedLanguages = normalizeLanguagesInput(formData.languages, formData.otherLanguages);

    if (Array.isArray(formData.languages) && formData.languages.includes('Other') && !(formData.otherLanguages || '').trim()) {
      setError('Please enter additional language name(s) when Other is selected.');
      setIsSubmitting(false);
      return;
    }

    const payload = {
      ...formData,
      country: finalCountry || 'India',
      workHistory: workCheck.entries,
      categories: formData.category ? [formData.category] : [], // Map UI category back to array
      exams: formData.exams, // Already an array
      currentlyWorkingIn: formData.currentlyWorkingIn === 'Other' ? formData.otherWorkPlace : formData.currentlyWorkingIn,
      educationalQualification: [
        ...(formData.class10.year ? [{ ...formData.class10, qualification: 'Class 10' }] : []),
        ...(formData.class12.year ? [{ ...formData.class12, qualification: 'Class 12' }] : [])
      ]
    };

    if (resolvedLanguages.length > 0) {
      payload.languages = resolvedLanguages;
    } else {
      delete payload.languages;
    }

    // Cleanup transient UI state (never push aboutDraft via generic PUT)
    delete payload.otherWorkPlace;
    delete payload.class10;
    delete payload.class12;
    delete payload.customCountry;
    delete payload.otherLanguages;
    delete payload.aboutDraft;
    delete payload.summaryMode;
    delete payload.summarySourceFingerprint;

    try {
      const res = await fetch(`/api/teachers/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) throw new Error('Update failed');

      const redirectPath = session?.user?.role === 'admin' ? '/teachersadmin' : '/dashboard';
      router.push(redirectPath);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const steps = [
    { title: "Personal Details", icon: User },
    { title: "Education", icon: BookOpen },
    { title: "Professional", icon: Briefcase },
    { title: "Additional", icon: FileText }
  ];

  const totalSteps = steps.length;
  const progress = (step / totalSteps) * 100;

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50/50 py-12 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-4xl mx-auto">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Edit Teacher Profile</h1>
          <p className="mt-2 text-gray-500">Update your information and keep your profile fresh</p>
        </div>

        {/* Progress Bar */}
        <div className="mb-8 max-w-2xl mx-auto">
          <div className="flex justify-between mb-2">
            {steps.map((s, i) => (
              <div key={i} className={`flex flex-col items-center ${step > i ? 'text-blue-600' : step === i + 1 ? 'text-blue-600' : 'text-gray-400'}`}>
                <div className={`w-10 h-10 rounded-full flex items-center justify-center border-2 transition-all ${step > i + 1 ? 'bg-blue-600 border-blue-600 text-white' :
                  step === i + 1 ? 'bg-white border-blue-600 text-blue-600' :
                    'bg-white border-gray-300 text-gray-400'
                  }`}>
                  <s.icon className="w-5 h-5" />
                </div>
                <span className="text-xs font-semibold mt-2">{s.title}</span>
              </div>
            ))}
          </div>
          <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
            <div className="h-full bg-blue-600 transition-all duration-500 ease-out" style={{ width: `${progress}%` }}></div>
          </div>
        </div>

        {/* Form Card */}
        <div className="bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden">
          {error && (
            <div className="bg-red-50 border-l-4 border-red-500 p-4 m-6 mb-0 rounded-r text-red-700 text-sm flex items-center">
              <AlertCircle className="w-5 h-5 mr-2" />
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="p-8">
            {/* Step 1: Personal */}
            {step === 1 && (
              <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                <h2 className="text-xl font-bold text-gray-800 border-b pb-3 mb-6">Personal Information</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField label="Full Name" name="name" value={formData.name} onChange={handleChange} required icon={User} />
                  <FormField label="Email" name="email" type="email" value={formData.email} onChange={handleChange} required icon={User} />
                  <FormField label="Phone" name="phone" type="tel" value={formData.phone} onChange={handleChange} required maxLength={10} icon={User} />
                  <FormField label="WhatsApp" name="whatsapp" type="tel" value={formData.whatsapp} onChange={handleChange} required maxLength={10} icon={User} />
                  <FormField label="Contact Visibility" name="contactVisibility" value={formData.contactVisibility} onChange={handleChange} required options={CONTACT_VISIBILITY_OPTIONS} icon={User} />
                  <FormField label="Gender" name="gender" value={formData.gender} onChange={handleChange} required options={GENDER} icon={User} />
                  <FormField label="Marital Status" name="maritalStatus" value={formData.maritalStatus} onChange={handleChange} required options={MARITAL_STATUS_OPTIONS} icon={User} />
                  <FormField label="Date of Birth" name="dob" type="date" value={formData.dob} onChange={handleChange} required icon={Calendar} />
                  <FormField label="DOB Visibility" name="dobVisibility" value={formData.dobVisibility} onChange={handleChange} required options={DOB_VISIBILITY_OPTIONS} icon={Calendar} />
                  <div className="md:col-span-2">
                    <div className="flex justify-between items-center mb-3">
                      <label className="block text-sm font-medium text-gray-700 ml-1">
                        Profile Photo
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowCustomUrl(!showCustomUrl)}
                        className="text-xs text-blue-600 hover:text-blue-800 underline"
                      >
                        {showCustomUrl ? 'Choose from Default Avatars' : 'Use Custom URL'}
                      </button>
                    </div>

                    {showCustomUrl ? (
                      <FormField
                        label="Photo URL"
                        name="photoUrl"
                        value={formData.photoUrl}
                        onChange={handleChange}
                        placeholder="https://example.com/photo.jpg"
                        icon={Upload}
                      />
                    ) : (
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-4">
                        {AVATAR_OPTIONS.map((avatar, idx) => (
                          <div
                            key={idx}
                            onClick={() => setFormData(prev => ({ ...prev, photoUrl: avatar }))}
                            className={`relative cursor-pointer rounded-xl overflow-hidden aspect-square border-2 transition-all ${formData.photoUrl === avatar
                              ? 'border-blue-600 ring-4 ring-blue-100 scale-105'
                              : 'border-gray-200 hover:border-gray-300 hover:scale-105'
                              }`}
                          >
                            <img
                              src={avatar}
                              alt={`Avatar ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                            {formData.photoUrl === avatar && (
                              <div className="absolute top-2 right-2 bg-blue-600 text-white rounded-full p-0.5 shadow-sm">
                                <CheckCircle className="w-3 h-3" />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Step 2: Education */}
            {step === 2 && (
              <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">

                {/* UG (Compulsory) */}
                <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm">
                  <h2 className="text-xl font-bold text-gray-800 border-b pb-3 mb-6 flex items-center">
                    <span className="bg-blue-100 text-blue-600 rounded-full w-8 h-8 flex items-center justify-center text-sm mr-3">UG</span>
                    Graduation (Compulsory)
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="col-span-1">
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Degree *</label>
                      <select
                        value={formData.qualifications?.ug?.degree || ''}
                        onChange={(e) => handleQualificationChange('ug', 'degree', e.target.value)}
                        className="w-full p-2.5 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 outline-none"
                      >
                        <option value="">Select Degree</option>
                        {EDUCATION_CONFIG.UG.degrees.map(d => <option key={d.degree} value={d.degree}>{d.label}</option>)}
                      </select>
                    </div>

                    <div className="col-span-1">
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Specialization</label>
                      {(() => {
                        const selectedDegree = EDUCATION_CONFIG.UG.degrees.find(d => d.degree === formData.qualifications?.ug?.degree);
                        if (selectedDegree && selectedDegree.specializations && selectedDegree.specializations.length > 0) {
                          return (
                            <select
                              value={formData.qualifications?.ug?.specialization || ''}
                              onChange={(e) => handleQualificationChange('ug', 'specialization', e.target.value)}
                              className="w-full p-2.5 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 outline-none"
                            >
                              <option value="">Select Specialization</option>
                              {selectedDegree.specializations.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                          );
                        } else {
                          return <input
                            type="text"
                            value={formData.qualifications?.ug?.specialization || ''}
                            onChange={(e) => handleQualificationChange('ug', 'specialization', e.target.value)}
                            placeholder="Specialization (Optional)"
                            className="w-full p-2.5 border border-gray-200 rounded-lg outline-none"
                          />;
                        }
                      })()}
                    </div>

                    <FormField label="College / University" name="ug_college" value={formData.qualifications?.ug?.college || ''} onChange={(e) => handleQualificationChange('ug', 'college', e.target.value)} placeholder="University Name" icon={School} />
                    <FormField label="Year of Passing" name="ug_year" value={formData.qualifications?.ug?.year || ''} onChange={(e) => handleQualificationChange('ug', 'year', e.target.value)} placeholder="YYYY" />
                  </div>
                </div>

                {/* PG (Optional) */}
                <div className="bg-gray-50 p-6 rounded-xl border border-gray-100">
                  <h3 className="text-lg font-bold text-gray-700 mb-4 flex items-center justify-between">
                    <span className="flex items-center"><span className="bg-gray-200 text-gray-600 rounded-full w-8 h-8 flex items-center justify-center text-sm mr-3">PG</span> Post Graduation</span>
                    <span className="text-xs font-normal text-gray-500 bg-white px-2 py-1 rounded border">Optional</span>
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="col-span-1">
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Degree</label>
                      <select
                        value={formData.qualifications?.pg?.degree || ''}
                        onChange={(e) => handleQualificationChange('pg', 'degree', e.target.value)}
                        className="w-full p-2.5 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 outline-none"
                      >
                        <option value="">Select Degree</option>
                        {EDUCATION_CONFIG.PG.degrees.map(d => <option key={d.degree} value={d.degree}>{d.label}</option>)}
                      </select>
                    </div>

                    {formData.qualifications?.pg?.degree && (
                      <>
                        <div className="col-span-1">
                          <label className="block text-sm font-medium text-gray-700 mb-1.5">Specialization</label>
                          {(() => {
                            const selectedDegree = EDUCATION_CONFIG.PG.degrees.find(d => d.degree === formData.qualifications?.pg?.degree);
                            if (selectedDegree && selectedDegree.specializations && selectedDegree.specializations.length > 0) {
                              return (
                                <select
                                  value={formData.qualifications?.pg?.specialization || ''}
                                  onChange={(e) => handleQualificationChange('pg', 'specialization', e.target.value)}
                                  className="w-full p-2.5 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 outline-none"
                                >
                                  <option value="">Select Specialization</option>
                                  {selectedDegree.specializations.map(s => <option key={s} value={s}>{s}</option>)}
                                </select>
                              );
                            } else {
                              return <input type="text" value={formData.qualifications?.pg?.specialization || ''} onChange={(e) => handleQualificationChange('pg', 'specialization', e.target.value)} className="w-full p-2.5 border border-gray-200 rounded-lg" />;
                            }
                          })()}
                        </div>
                        <FormField label="College / University" name="pg_college" value={formData.qualifications?.pg?.college || ''} onChange={(e) => handleQualificationChange('pg', 'college', e.target.value)} placeholder="University Name" icon={School} />
                        <FormField label="Year of Passing" name="pg_year" value={formData.qualifications?.pg?.year || ''} onChange={(e) => handleQualificationChange('pg', 'year', e.target.value)} placeholder="YYYY" />
                      </>
                    )}
                  </div>
                </div>

                {/* Doctorate (Optional) */}
                <div className="bg-gray-50 p-6 rounded-xl border border-gray-100">
                  <h3 className="text-lg font-bold text-gray-700 mb-4 flex items-center justify-between">
                    <span className="flex items-center"><span className="bg-gray-200 text-gray-600 rounded-full w-8 h-8 flex items-center justify-center text-sm mr-3">Dr</span> Doctorate (PhD)</span>
                    <span className="text-xs font-normal text-gray-500 bg-white px-2 py-1 rounded border">Optional</span>
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="col-span-1">
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">Degree</label>
                      <select
                        value={formData.qualifications?.doctorate?.degree || ''}
                        onChange={(e) => handleQualificationChange('doctorate', 'degree', e.target.value)}
                        className="w-full p-2.5 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 outline-none"
                      >
                        <option value="">Select Degree</option>
                        {EDUCATION_CONFIG.Doctorate.degrees.map(d => <option key={d.degree} value={d.degree}>{d.label}</option>)}
                      </select>
                    </div>
                    {formData.qualifications?.doctorate?.degree && (
                      <>
                        <div className="col-span-1">
                          <label className="block text-sm font-medium text-gray-700 mb-1.5">Specialization</label>
                          <select
                            value={formData.qualifications?.doctorate?.specialization || ''}
                            onChange={(e) => handleQualificationChange('doctorate', 'specialization', e.target.value)}
                            className="w-full p-2.5 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500/20 outline-none"
                          >
                            <option value="">Select Specialization</option>
                            {EDUCATION_CONFIG.Doctorate.degrees[0].specializations.map(s => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </div>
                        <FormField label="University" name="doc_college" value={formData.qualifications?.doctorate?.college || ''} onChange={(e) => handleQualificationChange('doctorate', 'college', e.target.value)} placeholder="University Name" icon={School} />
                        <FormField label="Year" name="doc_year" value={formData.qualifications?.doctorate?.year || ''} onChange={(e) => handleQualificationChange('doctorate', 'year', e.target.value)} placeholder="YYYY" />
                      </>
                    )}
                  </div>
                </div>

                {/* Professional Qualifications */}
                <div className="bg-gray-50 p-6 rounded-xl border border-gray-100">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-bold text-gray-700 flex items-center">
                      <span className="bg-gray-200 text-gray-600 rounded-full w-8 h-8 flex items-center justify-center text-sm mr-3">Pro</span>
                      Professional Qualifications
                    </h3>
                    <button type="button" onClick={addProfessionalQualification} className="text-xs bg-blue-100 text-blue-700 px-3 py-1.5 rounded hover:bg-blue-200">+ Add</button>
                  </div>

                  {formData.qualifications?.professional?.map((qual, index) => (
                    <div key={index} className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4 p-4 bg-white rounded border border-gray-200 relative">
                      <button type="button" onClick={() => removeProfessionalQualification(index)} className="absolute top-2 right-2 text-red-400 hover:text-red-600">×</button>
                      <div className="col-span-1">
                        <label className="block text-xs font-medium text-gray-500 mb-1">Degree/Exam</label>
                        <select
                          value={qual.degree}
                          onChange={(e) => handleProfessionalChange(index, 'degree', e.target.value)}
                          className="w-full p-2 text-sm border border-gray-200 rounded focus:ring-1 focus:ring-blue-500 outline-none"
                        >
                          <option value="">Select Qualification</option>
                          {EDUCATION_CONFIG.Professional.degrees.map(d => <option key={d.degree} value={d.degree}>{d.label}</option>)}
                        </select>
                      </div>
                      <div className="col-span-1">
                        <label className="block text-xs font-medium text-gray-500 mb-1">Year/Details</label>
                        <input type="text" value={qual.year} onChange={(e) => handleProfessionalChange(index, 'year', e.target.value)} placeholder="Year or Score" className="w-full p-2 text-sm border border-gray-200 rounded" />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Optional Schooling */}
                <div className="bg-gray-50 p-6 rounded-xl border border-gray-100">
                  <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-4">Schooling (Optional)</h3>

                  {/* Class 10th */}
                  <div className="mb-6 border-b border-gray-100 pb-4">
                    <h4 className="font-semibold text-gray-700 mb-2">Class 10th</h4>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
                      <div className="col-span-2 md:col-span-4">
                        <FormField label="School Name" name="class10.schoolName" value={formData.class10.schoolName} onChange={handleChange} placeholder="School Name" icon={School} />
                      </div>
                      <FormField label="Board" name="class10.boardUniv" value={formData.class10.boardUniv} onChange={handleChange} />
                      <FormField label="Year" name="class10.year" value={formData.class10.year} onChange={handleChange} />
                      <FormField label="%" name="class10.percentage" value={formData.class10.percentage} onChange={handleChange} />
                      <FormField label="Medium" name="class10.medium" value={formData.class10.medium} onChange={handleChange} />
                    </div>
                  </div>

                  {/* Class 12th */}
                  <div className="mb-4">
                    <h4 className="font-semibold text-gray-700 mb-2">Class 12th</h4>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div className="col-span-2 md:col-span-4">
                        <FormField label="School Name" name="class12.schoolName" value={formData.class12.schoolName} onChange={handleChange} placeholder="School Name" icon={School} />
                      </div>
                      <FormField label="Board" name="class12.boardUniv" value={formData.class12.boardUniv} onChange={handleChange} />
                      <FormField label="Year" name="class12.year" value={formData.class12.year} onChange={handleChange} />
                      <FormField label="%" name="class12.percentage" value={formData.class12.percentage} onChange={handleChange} />
                      <FormField label="Medium" name="class12.medium" value={formData.class12.medium} onChange={handleChange} />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Step 3: Professional */}
            {step === 3 && (
              <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                <h2 className="text-xl font-bold text-gray-800 border-b pb-3 mb-6">Professional Details</h2>

                {/* Category Selection */}
                <div className="mb-6">
                  <FormField
                    label="Teaching Category"
                    name="category"
                    value={formData.category}
                    onChange={handleChange}
                    required
                    options={Object.entries(TEACHING_CATEGORIES).map(([key, val]) => ({ label: val.label, value: key }))}
                    icon={Layers}
                  />
                  {formData.category && (
                    <p className="text-sm text-gray-500 mt-2 ml-1">
                      {TEACHING_CATEGORIES[formData.category]?.description}
                    </p>
                  )}

                  <FormField
                    label="Designation"
                    name="designation"
                    value={formData.designation}
                    onChange={handleChange}
                    required
                    options={DESIGNATION_OPTIONS}
                    icon={Briefcase}
                    className="mt-6"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

                  {/* Dynamic Subjects & Exams */}
                  <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-6">
                    {(() => {
                      const currentCat = formData.category ? TEACHING_CATEGORIES[formData.category] : null;
                      const hasMap = currentCat?.exam_subject_map;

                      let availableExams = [];
                      let availableSubjects = [];
                      let subjectPlaceholder = formData.category ? "Select Subjects" : "Select Category First";

                      if (hasMap) {
                        availableExams = currentCat.exam_subject_map.map(e => e.exam_name);

                        if (formData.exams && formData.exams.length > 0) {
                          const selectedMapItems = currentCat.exam_subject_map.filter(item => formData.exams.includes(item.exam_name));
                          const subjectSet = new Set();
                          selectedMapItems.forEach(item => item.subjects.forEach(s => subjectSet.add(s)));
                          availableSubjects = Array.from(subjectSet).sort();
                        } else {
                          subjectPlaceholder = "Select Exams First";
                          availableSubjects = [];
                        }
                      } else {
                        availableExams = currentCat?.exams || [];
                        availableSubjects = currentCat?.subjects || [];
                      }

                      return (
                        <>
                          <MultiSelect
                            label="Exams Taught"
                            options={availableExams}
                            selected={formData.exams}
                            onChange={(newExams) => {
                              let newSubjects = formData.subject;
                              // If using map logic, filter out subjects that are no longer valid for the new set of exams
                              if (hasMap) {
                                const validSubjects = new Set();
                                const selectedMapItems = currentCat.exam_subject_map.filter(item => newExams.includes(item.exam_name));
                                selectedMapItems.forEach(item => item.subjects.forEach(s => validSubjects.add(s)));
                                newSubjects = formData.subject.filter(s => validSubjects.has(s));
                              }
                              setFormData({ ...formData, exams: newExams, subject: newSubjects });
                            }}
                            placeholder={formData.category ? "Select Exams" : "Select Category First"}
                            icon={BookOpen}
                          />

                          <MultiSelect
                            label="Subjects"
                            options={availableSubjects}
                            selected={formData.subject}
                            onChange={(newSub) => setFormData({ ...formData, subject: newSub })}
                            placeholder={subjectPlaceholder}
                            icon={BookOpen}
                          />
                        </>
                      );
                    })()}
                  </div>

                  <FormField label="Experience (Yrs)" name="experience" type="number" value={formData.experience} onChange={handleChange} required icon={Briefcase} />
                  <FormField label="Currently Working In" name="currentlyWorkingIn" value={formData.currentlyWorkingIn} onChange={handleChange} required options={WORK_PLACE_OPTIONS} icon={Briefcase} />

                  {formData.currentlyWorkingIn === 'Other' && (
                    <FormField label="Specific Workplace" name="otherWorkPlace" value={formData.otherWorkPlace} onChange={handleChange} required />
                  )}

                  <FormField label="Current CTC" name="ctc" value={formData.ctc} onChange={handleChange} icon={IndianRupee} />
                  <FormField label="Preferred State" name="preferedState" value={formData.preferedState} onChange={handleChange} required options={PREFERED_STATE_OPTIONS} icon={MapPin} />
                </div>

                <div className="space-y-4 pt-2">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField label="Current Institute Name" name="currentInstitute" value={formData.currentInstitute} onChange={handleChange} required icon={Briefcase} />
                    <FormField label="Employee Code (Optional)" name="currentEmployeeCode" value={formData.currentEmployeeCode} onChange={handleChange} placeholder="e.g. EMP123" />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField label="Previous Institutes" name="previousInstitutes" value={formData.previousInstitutes} onChange={handleChange} icon={Briefcase} />
                    <FormField label="Prev. Employee Codes (Optional)" name="previousEmployeeCodes" value={formData.previousEmployeeCodes} onChange={handleChange} placeholder="e.g. EMP456, EMP789" />
                  </div>
                </div>

                {/* Structured Work Experience Timeline */}
                <div className="bg-gray-50 p-5 rounded-xl border border-gray-200 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-gray-800">Detailed Employment Timeline (Optional)</h3>
                      <p className="text-xs text-gray-600">Add specific organizations, dates, responsibilities, and achievements.</p>
                    </div>
                    <button
                      type="button"
                      onClick={addWorkHistoryEntry}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Role
                    </button>
                  </div>

                  {(formData.workHistory || []).map((entry, idx) => (
                    <div key={idx} className="bg-white p-4 rounded-xl border border-gray-200 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-gray-600 uppercase">Experience #{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => removeWorkHistoryEntry(idx)}
                          className="text-xs text-red-600 hover:text-red-800 inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove
                        </button>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <input
                          type="text"
                          placeholder="Organization Name *"
                          value={entry.organization || ''}
                          onChange={(e) => handleWorkHistoryChange(idx, 'organization', e.target.value)}
                          className="w-full p-2.5 border border-gray-200 rounded-lg text-sm"
                        />
                        <input
                          type="text"
                          placeholder="Designation (e.g. Senior Chemistry Lecturer)"
                          value={entry.designation || ''}
                          onChange={(e) => handleWorkHistoryChange(idx, 'designation', e.target.value)}
                          className="w-full p-2.5 border border-gray-200 rounded-lg text-sm"
                        />
                        <div>
                          <label className="block text-[11px] font-semibold text-gray-600 mb-1">Start Month</label>
                          <input
                            type="month"
                            value={entry.startDate || ''}
                            onChange={(e) => handleWorkHistoryChange(idx, 'startDate', e.target.value)}
                            className="w-full p-2 border border-gray-200 rounded-lg text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-gray-600 mb-1">End Month</label>
                          <input
                            type="month"
                            disabled={Boolean(entry.isCurrent)}
                            value={entry.isCurrent ? '' : (entry.endDate || '')}
                            onChange={(e) => handleWorkHistoryChange(idx, 'endDate', e.target.value)}
                            className="w-full p-2 border border-gray-200 rounded-lg text-sm disabled:bg-gray-100"
                          />
                          <label className="inline-flex items-center gap-1.5 mt-1.5 text-xs text-gray-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(entry.isCurrent)}
                              onChange={(e) => handleWorkHistoryChange(idx, 'isCurrent', e.target.checked)}
                            />
                            Currently working here
                          </label>
                        </div>
                      </div>
                      <input
                        type="text"
                        placeholder="Key Responsibilities (optional)"
                        value={entry.responsibilities || ''}
                        onChange={(e) => handleWorkHistoryChange(idx, 'responsibilities', e.target.value)}
                        className="w-full p-2.5 border border-gray-200 rounded-lg text-sm"
                      />
                      <input
                        type="text"
                        placeholder="Key Achievements (optional)"
                        value={entry.achievements || ''}
                        onChange={(e) => handleWorkHistoryChange(idx, 'achievements', e.target.value)}
                        className="w-full p-2.5 border border-gray-200 rounded-lg text-sm"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
                  <SearchableComboSelect
                    label="Country"
                    name="country"
                    value={formData.country}
                    onChange={(newCountry) =>
                      setFormData(prev => ({
                        ...prev,
                        country: newCountry,
                        customCountry: newCountry === 'Other' ? prev.customCountry : '',
                        state: '',
                        city: '',
                      }))
                    }
                    options={COUNTRY_OPTIONS}
                    required
                    placeholder="Select Country"
                    searchPlaceholder="Search country..."
                    icon={Globe}
                  />
                  {formData.country === 'Other' && (
                    <FormField
                      label="Specify Country"
                      name="customCountry"
                      value={formData.customCountry}
                      onChange={handleChange}
                      required
                      icon={Globe}
                      placeholder="Enter country name"
                    />
                  )}
                  <SearchableComboSelect
                    label="Current State"
                    name="state"
                    value={formData.state}
                    onChange={(newState) => setFormData(prev => ({ ...prev, state: newState, city: '' }))}
                    options={stateOptionsForCountry}
                    required
                    allowCustom={stateOptionsForCountry.length === 0}
                    disabled={!formData.country}
                    placeholder={stateOptionsForCountry.length > 0 ? 'Select State / UT' : 'Enter State / Province'}
                    searchPlaceholder="Search state / UT..."
                    icon={MapPin}
                  />
                  <SearchableComboSelect
                    label="Current City"
                    name="city"
                    value={formData.city}
                    onChange={(newCity) => setFormData(prev => ({ ...prev, city: newCity }))}
                    options={cityOptionsForState}
                    required
                    allowCustom
                    disabled={!formData.state}
                    placeholder={formData.state ? 'Select or Type City' : 'Select State First'}
                    searchPlaceholder="Search or type city..."
                    icon={MapPin}
                  />
                  <FormField label="Native State" name="nativeState" value={formData.nativeState} onChange={handleChange} required options={STATE_OPTIONS} icon={MapPin} />
                  <div className="md:col-span-2 space-y-4">
                    <SearchableMultiSelect
                      label="Languages Known"
                      options={TEACHER_LANGUAGE_OPTIONS}
                      selected={formData.languages || []}
                      onChange={(newLangs) =>
                        setFormData(prev => ({
                          ...prev,
                          languages: newLangs,
                          otherLanguages: newLangs.includes('Other') ? prev.otherLanguages : '',
                        }))
                      }
                      placeholder="Select Languages Known"
                      searchPlaceholder="Search languages..."
                      icon={Languages}
                    />
                    {(formData.languages || []).includes('Other') && (
                      <FormField
                        label="Specify Other Language(s)"
                        name="otherLanguages"
                        value={formData.otherLanguages}
                        onChange={handleChange}
                        icon={Languages}
                        placeholder="e.g. French, Spanish (comma-separated)"
                      />
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Step 4: Additional */}
            {step === 4 && (
              <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                <h2 className="text-xl font-bold text-gray-800 border-b pb-3 mb-6">Final Details</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField label="Resume Link" name="resumeLink" value={formData.resumeLink} onChange={handleChange} icon={FileText} placeholder="Google Drive / Dropbox link (Optional)" />
                  <FormField label="Demo Video Link" name="teachingVideoLink" value={formData.teachingVideoLink} onChange={handleChange} icon={Upload} />
                </div>

                <HybridSummaryEditor
                  teacherId={id}
                  profileData={{
                    ...formData,
                    categories: formData.category ? [formData.category] : formData.categories,
                    languages: normalizeLanguagesInput(formData.languages, formData.otherLanguages),
                  }}
                  approvedSummary={formData.about}
                  initialDraft={formData.aboutDraft}
                  initialMode={formData.summaryMode}
                  savedFingerprint={formData.summarySourceFingerprint}
                  onApprovedSummaryChange={(nextSummary, nextMode) =>
                    setFormData(prev => ({
                      ...prev,
                      about: nextSummary,
                      aboutDraft: '',
                      summaryMode: nextMode || prev.summaryMode,
                    }))
                  }
                />

                <div className="bg-gray-50 p-6 rounded-xl border border-gray-100">
                  <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-4">Social Links (Optional)</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField label="LinkedIn" name="socialLinks.linkedin" value={formData.socialLinks.linkedin} onChange={handleChange} />
                    <FormField label="Facebook" name="socialLinks.facebook" value={formData.socialLinks.facebook} onChange={handleChange} />
                    <FormField label="Twitter" name="socialLinks.twitter" value={formData.socialLinks.twitter} onChange={handleChange} />
                    <FormField label="Instagram" name="socialLinks.instagram" value={formData.socialLinks.instagram} onChange={handleChange} />
                  </div>
                </div>
              </div>
            )}

            {/* Navigation Buttons */}
            <div className="flex justify-between items-center mt-8 pt-6 border-t border-gray-100">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={handleBack}
                  className="flex items-center px-6 py-2.5 border border-gray-300 text-gray-700 font-medium rounded-lg hover:bg-gray-50 transition-colors"
                >
                  <ChevronLeft className="w-4 h-4 mr-2" /> Back
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => router.back()}
                  className="px-6 py-2.5 text-gray-500 font-medium hover:text-gray-700 transition-colors"
                >
                  Cancel
                </button>
              )}

              {step < totalSteps ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="flex items-center px-8 py-2.5 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 shadow-md hover:shadow-lg transition-all"
                >
                  Next <ChevronRight className="w-4 h-4 ml-2" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex items-center px-8 py-2.5 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 shadow-md hover:shadow-lg transition-all disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? 'Updating...' : 'Update Profile'}
                  {!isSubmitting && <CheckCircle className="w-5 h-5 ml-2" />}
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}