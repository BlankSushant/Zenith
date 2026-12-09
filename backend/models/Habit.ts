import mongoose, { Schema, type InferSchemaType } from 'mongoose';

export const HABIT_FREQUENCIES = ['DAILY', 'WEEKDAYS', 'CUSTOM_DAYS'] as const;

const habitSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 120,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    category: {
      type: String,
      default: 'Personal',
      trim: true,
    },
    frequency: {
      type: String,
      enum: HABIT_FREQUENCIES,
      default: 'DAILY',
    },
    daysOfWeek: {
      type: [Number],
      default: [0, 1, 2, 3, 4, 5, 6],
    },
    targetDuration: {
      type: Number,
      default: 30,
      min: 5,
      max: 480,
    },
    preferredTime: {
      type: String,
      default: '',
    },
    startDate: {
      type: String,
      required: true,
    },
    endDate: {
      type: String,
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

export type HabitDoc = InferSchemaType<typeof habitSchema> & { _id: string };
export const HabitModel =
  mongoose.models.Habit || mongoose.model('Habit', habitSchema);
