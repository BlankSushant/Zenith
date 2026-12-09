import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const userSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    dailyFocusCapacityMinutes: {
      type: Number,
      default: 480,
      min: 60,
      max: 960,
    },
    isDemo: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

export type UserDoc = InferSchemaType<typeof userSchema> & { _id: string };
export const UserModel =
  mongoose.models.User || mongoose.model('User', userSchema);
