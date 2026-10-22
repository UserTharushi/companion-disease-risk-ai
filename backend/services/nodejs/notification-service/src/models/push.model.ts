import { Schema, model, type Document } from "mongoose";

/**
 * One browser/device that agreed to receive push notifications. A user can
 * have several (phone, laptop). Created by POST /push/subscriptions; removed
 * when the user turns push off or the browser's push service says it is gone.
 */
export interface PushSubscriptionDocument extends Document {
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string;
  createdAt: Date;
  updatedAt: Date;
}

const PushSubscriptionSchema = new Schema<PushSubscriptionDocument>(
  {
    userId: { type: String, required: true, index: true },
    endpoint: { type: String, required: true, unique: true },
    p256dh: { type: String, required: true },
    auth: { type: String, required: true },
    userAgent: { type: String, maxlength: 300 },
  },
  { timestamps: true },
);

export const PushSubscriptionModel = model<PushSubscriptionDocument>("PushSubscription", PushSubscriptionSchema);
