import mongoose, { Schema, type InferSchemaType } from 'mongoose';

export const SCHEDULE_ITEM_TYPES = [
  'TASK_SESSION',
  'HABIT_SESSION',
  'EVENT',
] as const;

export const SCHEDULE_ITEM_STATUSES = [
  'SCHEDULED',
  'COMPLETED',
  'MISSED',
  'POSTPONED',
] as const;

const scheduleItemSchema = new Schema(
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
      maxlength: 160,
    },
    itemType: {
      type: String,
      enum: SCHEDULE_ITEM_TYPES,
      required: true,
    },
    refId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    category: {
      type: String,
      default: 'General',
      trim: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    date: {
      type: String,
      required: true,
      index: true,
    },
    startTime: {
      type: Date,
      required: true,
    },
    endTime: {
      type: Date,
      required: true,
    },
    plannedDuration: {
      type: Number,
      required: true,
      min: 5,
      max: 720,
    },
    actualDuration: {
      type: Number,
      default: null,
    },
    status: {
      type: String,
      enum: SCHEDULE_ITEM_STATUSES,
      default: 'SCHEDULED',
    },
    isRescheduled: {
      type: Boolean,
      default: false,
    },
    previousStartTime: {
      type: Date,
      default: null,
    },
    previousEndTime: {
      type: Date,
      default: null,
    },
    previousDate: {
      type: String,
      default: null,
    },
    rescheduledAt: {
      type: Date,
      default: null,
    },
    isHabitSkipped: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

export type ScheduleItemDoc = InferSchemaType<typeof scheduleItemSchema> & {
  _id: string;
};
export const ScheduleItemModel =
  mongoose.models.ScheduleItem ||
  mongoose.model('ScheduleItem', scheduleItemSchema);
