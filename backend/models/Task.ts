import mongoose, { Schema, type InferSchemaType } from 'mongoose';

export const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;
export const TASK_STATUSES = [
  'PENDING',
  'COMPLETED',
  'OVERDUE',
  'CANCELLED',
] as const;

const taskSchema = new Schema(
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
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 2000,
    },
    category: {
      type: String,
      default: 'General',
      trim: true,
      maxlength: 60,
    },
    priority: {
      type: String,
      enum: TASK_PRIORITIES,
      default: 'MEDIUM',
    },
    status: {
      type: String,
      enum: TASK_STATUSES,
      default: 'PENDING',
    },
    deadline: {
      type: Date,
      default: null,
    },
    estimatedDuration: {
      type: Number,
      default: 60,
      min: 5,
      max: 720,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export type TaskDoc = InferSchemaType<typeof taskSchema> & { _id: string };
export const TaskModel =
  mongoose.models.Task || mongoose.model('Task', taskSchema);
