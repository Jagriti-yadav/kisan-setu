import { env } from './env.js';
import { SystemConfig } from '../models/SystemConfig.js';

export const SYSTEM_CONFIG_DEFAULTS = [
  {
    key: 'cancellation_window_hours',
    value: 12,
    description: 'Hours before the procurement slot when a farmer can still cancel a booking.',
  },
  {
    key: 'jurisdiction',
    value: 'Uttar Pradesh',
    description: 'Initial procurement jurisdiction. Centre, rate, and slot rules stay in data.',
  },
  {
    key: 'token_prefix',
    value: '',
    description: 'Optional prefix for booking tokens. Empty uses {centreCode}-{YYYYMMDD}-{sequence}.',
  },
  {
    key: 'default_slot_duration_minutes',
    value: 60,
    description: 'Default slot length in minutes when a centre does not set its own.',
  },
  {
    key: 'max_active_bookings_per_farmer_per_crop_per_day',
    value: 1,
    description: 'Maximum active bookings for the same farmer, crop, and procurement date.',
  },
  {
    key: 'quality_deduction_enabled',
    value: false,
    description: 'Automatic moisture and quality deductions stay off until official rules are configured.',
  },
  {
    key: 'default_language',
    value: 'en',
    description: 'Default language code. English is the initial default.',
  },
  {
    key: 'supported_languages',
    value: ['en', 'hi'],
    description: 'Languages the product can present. English and Hindi.',
  },
  {
    key: 'default_centre_timezone',
    value: env.defaultTimezone,
    description: 'IANA timezone used when a procurement centre has no timezone of its own.',
  },
  {
    key: 'walk_in_bookings_enabled',
    value: false,
    description: 'Walk-in bookings are disabled until an operator workflow is approved.',
  },
];

export async function ensureSystemConfig() {
  await Promise.all(
    SYSTEM_CONFIG_DEFAULTS.map(async (item) => {
      try {
        await SystemConfig.updateOne(
          { key: item.key },
          {
            $setOnInsert: {
              key: item.key,
              value: item.value,
              description: item.description,
            },
          },
          { upsert: true },
        );
      } catch (error) {
        if (error?.code !== 11000) {
          throw error;
        }
      }
    }),
  );
}
