import mongoose, { Schema, type InferSchemaType } from 'mongoose';

export const ACTIVITY_OUTCOMES = ['COMPLETED', 'MISSED', 'POSTPONED'] as const;

const taskActivitySchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    taskId: {
      type: Schema.Types.ObjectId,
      ref: 'Task',
      default: null,
    },
    scheduleItemId: {
      type: Schema.Types.ObjectId,
      ref: 'ScheduleItem',
      default: null,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      default: 'General',
      trim: true,
    },
    plannedMinutes: {
      type: Number,
      required: true,
      min: 0,
      max: 1440,
    },
    actualMinutes: {
      type: Number,
      default: 0,
      min: 0,
      max: 1440,
    },
    outcome: {
      type: String,
      enum: ACTIVITY_OUTCOMES,
      required: true,
    },
    date: {
      type: String,
      required: true,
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

export type TaskActivityDoc = InferSchemaType<typeof taskActivitySchema> & {
  _id: string;
};
export const TaskActivityModel =
  mongoose.models.TaskActivity ||
  mongoose.model('TaskActivity', taskActivitySchema);
