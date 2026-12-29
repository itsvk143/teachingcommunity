import mongoose from 'mongoose';

const TeacherSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Please provide a name'],
      trim: true,
    },

    email: {
      type: String,
      required: [true, 'Please provide an email'],
      unique: true,
      trim: true,
    },

    phone: {
      type: String,
      trim: true,
      match: [/^[0-9]{10}$/, 'Phone number must be exactly 10 digits'],
    },
    whatsapp: {
      type: String,
      trim: true,
      match: [/^[0-9]{10}$/, 'WhatsApp number must be exactly 10 digits'],
    },
    contactVisibility: {
      type: String,
      enum: ['everyone', 'hr_only'],
      default: 'everyone',
    },

    categories: { type: [String], default: [] },
    category: { type: String, trim: true }, // Legacy/Fallback field

    designation: {
      type: String,
      enum: ['LECTURER', 'HOD', 'BRANCH HEAD', 'CITY HEAD', 'STATE HEAD', 'CLUSTER HEAD'],
      default: 'LECTURER',
      trim: true
    },

    gender: { type: String, trim: true },
    maritalStatus: { type: String, trim: true },

    subject: {
      type: [String],
      trim: true,
    },

    education: { type: String, trim: true },

    experience: { type: String, trim: true },

    country: { type: String, default: 'India', trim: true },
    state: { type: String, trim: true },
    nativeState: { type: String, trim: true },

    preferedState: {
      type: [String],
      trim: true,
    },

    currentlyWorkingIn: { type: String, trim: true },
    city: { type: String, trim: true, index: true },
    languages: {
      type: [String],
      default: [],
    },
    exams: {
      type: [String],
      trim: true,
      index: true,
    },
    age: { type: String, trim: true },
    dob: { type: Date },
    dobVisibility: {
      type: String,
      enum: ['everyone', 'hr_only', 'mask_year'],
      default: 'everyone',
    },
    photoUrl: { type: String, trim: true },
    about: { type: String, trim: true },
    aboutDraft: { type: String, trim: true },
    summaryMode: {
      type: String,
      enum: ['auto', 'manual', 'hybrid'],
      default: 'hybrid',
    },
    summaryUpdatedAt: { type: Date },
    summarySourceFingerprint: { type: String, trim: true },
    workHistory: [
      {
        organization: { type: String, required: true, trim: true },
        designation: { type: String, trim: true },
        startDate: { type: String, trim: true },
        endDate: { type: String, trim: true },
        isCurrent: { type: Boolean, default: false },
        responsibilities: { type: String, trim: true },
        achievements: { type: String, trim: true },
      },
    ],
    qualifications: {
      ug: {
        degree: { type: String, trim: true },
        specialization: { type: String, trim: true },
        college: { type: String, trim: true },
        year: { type: String, trim: true },
      },
      pg: {
        degree: { type: String, trim: true },
        specialization: { type: String, trim: true },
        college: { type: String, trim: true },
        year: { type: String, trim: true },
      },
      doctorate: {
        degree: { type: String, trim: true },
        specialization: { type: String, trim: true },
        college: { type: String, trim: true },
        year: { type: String, trim: true },
      },
      professional: [
        {
          degree: { type: String, trim: true },
          specialization: { type: String, trim: true },
          college: { type: String, trim: true }, // Optional or Institute
          year: { type: String, trim: true },
        },
      ],
    },

    maxQualification: { type: String, trim: true },
    graduationQualification: { type: String, trim: true },
    maxQualificationCollege: { type: String, trim: true },
    graduationCollege: { type: String, trim: true },

    educationalQualification: [
      {
        qualification: { type: String, trim: true }, // e.g. 10th, 12th
        boardUniv: { type: String, trim: true },
        year: { type: String, trim: true },
        percentage: { type: String, trim: true },
        medium: { type: String, trim: true }, // English/Hindi
        schoolName: { type: String, trim: true }, // Optional School Name
      },
    ],

    currentInstitute: { type: String, trim: true },
    currentEmployeeCode: { type: String, trim: true }, // Optional
    previousInstitutes: { type: String, trim: true },
    previousEmployeeCodes: { type: String, trim: true }, // Optional
    ctc: { type: String, trim: true },
    isImmediateAvailable: { type: Boolean, default: false },
    noticePeriod: { type: String, trim: true, maxlength: 80 },
    boards: { type: [String], default: undefined },
    classLevels: { type: [String], default: undefined },
    skills: { type: [String], default: undefined },
    certifications: {
      type: [
        {
          name: { type: String, required: true, trim: true },
          issuer: { type: String, trim: true },
          year: { type: String, trim: true },
        },
      ],
      default: undefined,
    },
    achievements: { type: [String], default: undefined },

    resumeLink: { type: String, trim: true },
    teachingVideoLink: { type: String, trim: true },

    socialLinks: {
      facebook: { type: String, trim: true },
      twitter: { type: String, trim: true },
      linkedin: { type: String, trim: true },
      instagram: { type: String, trim: true },
    },

    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    isVerified: {
      type: Boolean,
      default: false,
    },

    /* ======================
       ⭐ SEQUENCE FIELD
       ====================== */
    /* ======================
       ⭐ SEQUENCE FIELD
       ====================== */
    sequence: {
      type: Number,
      default: 0,
    },

    unique_id: {
      type: String,
      unique: true,
    },
  },
  {
    timestamps: true,
  }
);

// Supports directory default pagination sort ({ sequence: 1, createdAt: 1 }) and max-sequence lookup on M0
TeacherSchema.index({ sequence: 1, createdAt: 1 });

TeacherSchema.pre('save', async function (next) {
  if (!this.unique_id) {
    try {
      const Counter = mongoose.models.Counter || (await import('./Counter')).default;
      const counter = await Counter.findByIdAndUpdate(
        { _id: 'teacher' },
        { $inc: { seq: 1 } },
        { new: true, upsert: true }
      );
      this.unique_id = `T${counter.seq}`;
    } catch (error) {
      return next(error as Error);
    }
  }
  next();
});

// Prevent model overwrite in dev
const Teacher =
  mongoose.models.Teacher || mongoose.model('Teacher', TeacherSchema);

export default Teacher;
