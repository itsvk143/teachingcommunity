import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  email: {
    type: String,
    required: [true, "Email is required"],
    unique: true,
    lowercase: true,
    trim: true,
  },
  password: String,
  role: {
    type: String,
    enum: [
      "user",
      "admin",
      "hr",
      "coaching",
      "consultant",
      "teacher",
      "non-teacher",
      "school",
      "parent",
      "student",
    ],
    default: "user",
  },
  isSuspended: { type: Boolean, default: false },
  suspensionEndDate: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.models.User || mongoose.model("User", userSchema);
