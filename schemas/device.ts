import { z } from "zod";

export const Device = z.object({
  id: z.string(),
  name: z.string(),
  createdAt: z.iso.datetime(),
  lastSeenAt: z.iso.datetime(),
});
export type Device = z.infer<typeof Device>;

export const PairRequest = z.object({
  code: z.string().trim().min(1).max(200),
  name: z.string().trim().min(1).max(60),
});

/** What an unpaired browser is allowed to know. */
export const Session = z.object({ deviceId: z.string().nullable() });
export type Session = z.infer<typeof Session>;

export const PairingCode = z.object({ code: z.string(), expiresAt: z.iso.datetime() });
export type PairingCode = z.infer<typeof PairingCode>;

export const SaveKeyRequest = z.object({ key: z.string().trim().min(20).max(500) });

export const Settings = z.object({ hasKey: z.boolean(), devices: z.array(Device) });
export type Settings = z.infer<typeof Settings>;
