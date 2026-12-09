import mongoose, { Schema, type InferSchemaType } from 'mongoose';

export const MESSAGE_ROLES = ['USER', 'ASSISTANT'] as const;

const proposedActionSchema = new Schema(
  {
    actionId: { type: String, required: true },
    action: {
      type: String,
      enum: [
        'CREATE_TASK',
        'CREATE_TASKS_BATCH',
        'CREATE_EVENT',
        'CREATE_SCHEDULE_ITEM',
        'RESCHEDULE_ITEM',
        'CREATE_REMINDER',
      ],
      required: true,
    },
    requiresConfirmation: { type: Boolean, default: true },
    summary: { type: String, required: true },
    applied: { type: Boolean, default: false },
    dismissed: { type: Boolean, default: false },
    data: { type: Schema.Types.Mixed, required: true },
  },
  { _id: false }
);

const messageSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: MESSAGE_ROLES,
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    responseType: {
      type: String,
      default: 'general',
    },
    intent: {
      type: String,
      default: 'GENERAL',
    },
    actions: {
      type: [proposedActionSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

export type MessageDoc = InferSchemaType<typeof messageSchema> & { _id: string };
export const MessageModel =
  mongoose.models.Message || mongoose.model('Message', messageSchema);
