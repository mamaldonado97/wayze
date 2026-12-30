import { z } from 'zod';

// The data model of docs/adr/0007-firebase-backend.md, enforced by firestore.rules.
export const TRIPS = 'trips';
export const MEMBERS = 'members';
export const USER_STATE = 'userState';
/** The PDF tickets of a trip, and the pieces of each file (ADR 0024). */
export const TICKETS = 'tickets';
export const TICKET_CHUNKS = 'chunks';
export const INVITES = 'invites';

const shareRoleSchema = z.enum(['reader', 'writer']);

export const memberDocumentSchema = z.object({
  email: z.string(),
  role: shareRoleSchema,
  tripId: z.string(),
  displayName: z.string().optional(),
});

export const inviteDocumentSchema = z.object({
  tripId: z.string(),
  role: shareRoleSchema,
  createdBy: z.string(),
  createdAt: z.string(),
});
