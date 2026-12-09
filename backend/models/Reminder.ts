import mongoose, { Schema, type InferSchemaType } from 'mongoose';

export const REMINDER_STATUSES = ['PENDING', 'DONE', 'DISMISSED'] as const;

const reminderSchema = new Schema(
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
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    remindAt: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: REMINDER_STATUSES,
      default: 'PENDING',
    },
  },
  {
    timestamps: true,
  }
);

export type ReminderDoc = InferSchemaType<typeof reminderSchema> & {
  _id: string;
};
export const ReminderModel =
  mongoose.models.Reminder || mongoose.model('Reminder', reminderSchema);
