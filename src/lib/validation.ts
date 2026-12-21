import { z } from "zod";
import {
  CLAIM_STATUSES,
  CONTACT_PREFERENCES,
  ITEM_CATEGORIES,
  ITEM_STATUSES,
  LOCATION_ZONES,
  REPORT_TYPES,
  USER_ROLES,
} from "./constants";

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Enter a valid email address").max(120),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(100),
  phone: z.string().trim().max(25).optional().or(z.literal("")),
  department: z.string().trim().max(80).optional().or(z.literal("")),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export const createReportSchema = z.object({
  type: z.enum(REPORT_TYPES),
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(100),
  description: z
    .string()
    .trim()
    .min(10, "Please provide a descriptive summary (at least 10 characters)")
    .max(2000),
  category: z.enum(ITEM_CATEGORIES),
  brand: z.string().trim().max(60).optional().or(z.literal("")),
  color: z.string().trim().min(2, "Select a primary color").max(40),
  secondaryColor: z.string().trim().max(40).optional().or(z.literal("")),
  serialOrIdHint: z.string().trim().max(100).optional().or(z.literal("")),
  distinguishingMarks: z.string().trim().max(500).optional().or(z.literal("")),
  locationZone: z.enum(LOCATION_ZONES),
  locationDetail: z.string().trim().max(160).optional().or(z.literal("")),
  incidentDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format"),
  incidentTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "Use HH:MM time format")
    .optional()
    .or(z.literal("")),
  rewardAmount: z.coerce.number().min(0).max(10000).optional().nullable(),
  verificationQuestion1: z.string().trim().max(200).optional().or(z.literal("")),
  verificationAnswer1: z.string().trim().max(200).optional().or(z.literal("")),
  verificationQuestion2: z.string().trim().max(200).optional().or(z.literal("")),
  verificationAnswer2: z.string().trim().max(200).optional().or(z.literal("")),
  contactPreference: z.enum(CONTACT_PREFERENCES).default("IN_APP_ONLY"),
});

export const updateReportSchema = createReportSchema.partial().extend({
  status: z.enum(ITEM_STATUSES).optional(),
  statusNote: z.string().trim().max(400).optional(),
});

export const updateStatusSchema = z.object({
  status: z.enum(ITEM_STATUSES),
  note: z.string().trim().max(400).optional(),
});

export const createClaimSchema = z.object({
  matchedReportId: z.string().trim().max(64).optional().nullable(),
  answer1: z.string().trim().min(2, "Please answer the verification prompt").max(500),
  answer2: z.string().trim().max(500).optional().or(z.literal("")),
  proofDescription: z
    .string()
    .trim()
    .min(10, "Provide ownership details or identifying proof (at least 10 characters)")
    .max(1500),
  proofMediaId: z.string().trim().max(64).optional().nullable(),
});

export const reviewClaimSchema = z.object({
  decision: z.enum(CLAIM_STATUSES),
  reviewerNote: z.string().trim().max(600).optional().or(z.literal("")),
});

export const updateMatchSchema = z.object({
  status: z.enum(["SUGGESTED", "DISMISSED", "CONFIRMED"]),
});

export const updateUserRoleSchema = z.object({
  role: z.enum(USER_ROLES),
});
