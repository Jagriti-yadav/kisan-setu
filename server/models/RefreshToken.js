import mongoose from 'mongoose';

const { Schema } = mongoose;

const refreshTokenSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true, trim: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
  },
  {
    timestamps: true,
    collection: 'refresh_tokens',
  },
);

refreshTokenSchema.index({ tokenHash: 1 }, { unique: true, name: 'uniq_refresh_token_hash' });
refreshTokenSchema.index({ user: 1, expiresAt: 1 }, { name: 'refresh_tokens_user' });

export const RefreshToken = mongoose.model('RefreshToken', refreshTokenSchema);
