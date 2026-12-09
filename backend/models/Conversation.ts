import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const conversationSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      default: 'New Coaching Session',
      trim: true,
      maxlength: 120,
    },
  },
  {
    timestamps: true,
  }
);

export type ConversationDoc = InferSchemaType<typeof conversationSchema> & {
  _id: string;
};
export const ConversationModel =
  mongoose.models.Conversation ||
  mongoose.model('Conversation', conversationSchema);
