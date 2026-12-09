import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const habitCompletionSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    habitId: {
      type: Schema.Types.ObjectId,
      ref: 'Habit',
      required: true,
      index: true,
    },
    date: {
      type: String,
      required: true,
    },
    durationMinutes: {
      type: Number,
      default: 30,
      min: 1,
      max: 480,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

export type HabitCompletionDoc = InferSchemaType<
  typeof habitCompletionSchema
> & { _id: string };
export const HabitCompletionModel =
  mongoose.models.HabitCompletion ||
  mongoose.model('HabitCompletion', habitCompletionSchema);
