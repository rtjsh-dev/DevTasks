import { model, Schema, type HydratedDocument, type InferSchemaType } from 'mongoose';

const userSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    /** Empty for people who only log in with Google. */
    passwordHash: { type: String, default: null },
    /** Google's permanent id for the person. Left out, not null, so the unique index skips it. */
    googleId: { type: String, unique: true, sparse: true },
    /** False until the emailed code is entered. Missing on accounts from before codes existed, which are not asked. */
    emailVerified: { type: Boolean },
    emailCode: {
      hash: { type: String },
      sentAt: { type: Date },
      expiresAt: { type: Date },
      tries: { type: Number },
    },
    timeZone: { type: String, required: true, default: 'UTC' },
    prefs: {
      emailReminders: { type: Boolean, required: true, default: true },
      inAppReminders: { type: Boolean, required: true, default: true },
      deadlineLeadDays: { type: Number, required: true, default: 1 },
      /** How long before a start time. */
      startLeadMinutes: { type: Number, required: true, default: 15 },
      /** How many days in Waiting before a nudge. */
      waitingDays: { type: Number, required: true, default: 3 },
    },
    sessions: [
      {
        _id: false,
        tokenHash: { type: String, required: true },
        expiresAt: { type: Date, required: true },
      },
    ],
    passwordReset: {
      tokenHash: { type: String, default: null },
      expiresAt: { type: Date, default: null },
    },
  },
  { timestamps: true },
);

userSchema.index({ 'sessions.tokenHash': 1 });

export const User = model('User', userSchema);
export type UserDoc = HydratedDocument<InferSchemaType<typeof userSchema>>;

export const publicUser = (user: UserDoc) => ({
  id: user.id as string,
  name: user.name,
  email: user.email,
  emailVerified: user.emailVerified !== false,
  timeZone: user.timeZone,
  prefs: {
    emailReminders: user.prefs!.emailReminders,
    inAppReminders: user.prefs!.inAppReminders,
    deadlineLeadDays: user.prefs!.deadlineLeadDays,
    startLeadMinutes: user.prefs!.startLeadMinutes,
    waitingDays: user.prefs!.waitingDays,
  },
});
