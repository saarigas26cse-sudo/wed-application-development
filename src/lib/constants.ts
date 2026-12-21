export const ITEM_CATEGORIES = [
  "Electronics",
  "Wallets & Cards",
  "Keys",
  "Bags & Backpacks",
  "Accessories & Jewelry",
  "Documents & IDs",
  "Books & Stationery",
  "Clothing & Wearables",
  "Sports & Gear",
  "Other",
] as const;

export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export const RELATED_CATEGORIES: Record<string, string[]> = {
  Electronics: ["Accessories & Jewelry", "Bags & Backpacks"],
  "Wallets & Cards": ["Documents & IDs", "Bags & Backpacks"],
  "Documents & IDs": ["Wallets & Cards", "Books & Stationery"],
  Keys: ["Accessories & Jewelry"],
  "Bags & Backpacks": ["Sports & Gear", "Clothing & Wearables"],
  "Accessories & Jewelry": ["Clothing & Wearables", "Electronics"],
  "Books & Stationery": ["Documents & IDs", "Bags & Backpacks"],
  "Clothing & Wearables": ["Accessories & Jewelry", "Sports & Gear"],
  "Sports & Gear": ["Clothing & Wearables", "Bags & Backpacks"],
  Other: [],
};

export const ITEM_COLORS = [
  { name: "Black", hex: "#111827", family: "dark" },
  { name: "White", hex: "#F8FAFC", family: "light" },
  { name: "Gray", hex: "#6B7280", family: "neutral" },
  { name: "Silver", hex: "#CBD5E1", family: "neutral" },
  { name: "Navy", hex: "#1E3A8A", family: "blue" },
  { name: "Blue", hex: "#2563EB", family: "blue" },
  { name: "Teal", hex: "#0D9488", family: "green" },
  { name: "Green", hex: "#16A34A", family: "green" },
  { name: "Red", hex: "#DC2626", family: "red" },
  { name: "Maroon", hex: "#7F1D1D", family: "red" },
  { name: "Orange", hex: "#EA580C", family: "warm" },
  { name: "Yellow", hex: "#EAB308", family: "warm" },
  { name: "Brown", hex: "#78350F", family: "earth" },
  { name: "Tan / Beige", hex: "#D2B48C", family: "earth" },
  { name: "Gold", hex: "#CA8A04", family: "warm" },
  { name: "Purple", hex: "#7C3AED", family: "purple" },
  { name: "Pink", hex: "#EC4899", family: "red" },
  { name: "Multi-color", hex: "#6366F1", family: "multi" },
] as const;

export const COLOR_FAMILY_MAP: Record<string, string> = ITEM_COLORS.reduce(
  (acc, c) => {
    acc[c.name.toLowerCase()] = c.family;
    return acc;
  },
  {} as Record<string, string>
);

export const LOCATION_ZONES = [
  "Main Library",
  "Engineering Block",
  "Student Center",
  "Cafeteria & Dining Hall",
  "Science Complex",
  "Auditorium & Arts Wing",
  "Sports Complex & Gym",
  "North Parking & Transit",
  "South Courtyard",
  "Dormitory & Residence Hall",
  "Admin Building",
] as const;

export type LocationZone = (typeof LOCATION_ZONES)[number];

/**
 * Adjacency graph so items lost in a building and found in a neighboring
 * walkway/parking zone still score partial proximity credit.
 */
export const ADJACENT_ZONES: Record<string, string[]> = {
  "Main Library": ["South Courtyard", "Admin Building", "Student Center"],
  "Engineering Block": ["Science Complex", "North Parking & Transit", "Cafeteria & Dining Hall"],
  "Student Center": ["Cafeteria & Dining Hall", "Main Library", "South Courtyard", "Auditorium & Arts Wing"],
  "Cafeteria & Dining Hall": ["Student Center", "Engineering Block", "Dormitory & Residence Hall"],
  "Science Complex": ["Engineering Block", "Main Library", "North Parking & Transit"],
  "Auditorium & Arts Wing": ["Student Center", "Admin Building", "South Courtyard"],
  "Sports Complex & Gym": ["Dormitory & Residence Hall", "North Parking & Transit"],
  "North Parking & Transit": ["Engineering Block", "Science Complex", "Sports Complex & Gym"],
  "South Courtyard": ["Main Library", "Student Center", "Auditorium & Arts Wing", "Admin Building"],
  "Dormitory & Residence Hall": ["Cafeteria & Dining Hall", "Sports Complex & Gym"],
  "Admin Building": ["Main Library", "South Courtyard", "Auditorium & Arts Wing"],
};

export const REPORT_TYPES = ["LOST", "FOUND"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const ITEM_STATUSES = [
  "OPEN",
  "MATCHED",
  "UNDER_REVIEW",
  "CLAIMED",
  "RETURNED",
  "CLOSED",
  "ARCHIVED",
] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export const STATUS_META: Record<
  ItemStatus,
  { label: string; description: string; badgeClass: string; dotClass: string }
> = {
  OPEN: {
    label: "Open",
    description: "Actively searching for matches",
    badgeClass: "bg-sky-50 text-sky-700 ring-sky-200",
    dotClass: "bg-sky-500",
  },
  MATCHED: {
    label: "Matched",
    description: "Automated match candidate(s) found",
    badgeClass: "bg-indigo-50 text-indigo-700 ring-indigo-200",
    dotClass: "bg-indigo-500",
  },
  UNDER_REVIEW: {
    label: "Under Review",
    description: "Private ownership verification in progress",
    badgeClass: "bg-amber-50 text-amber-700 ring-amber-200",
    dotClass: "bg-amber-500",
  },
  CLAIMED: {
    label: "Claimed",
    description: "Ownership verified; awaiting handoff",
    badgeClass: "bg-teal-50 text-teal-700 ring-teal-200",
    dotClass: "bg-teal-500",
  },
  RETURNED: {
    label: "Returned",
    description: "Successfully reunited with owner",
    badgeClass: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    dotClass: "bg-emerald-500",
  },
  CLOSED: {
    label: "Closed",
    description: "Closed without return",
    badgeClass: "bg-slate-100 text-slate-700 ring-slate-200",
    dotClass: "bg-slate-500",
  },
  ARCHIVED: {
    label: "Archived",
    description: "Archived by owner or moderator",
    badgeClass: "bg-zinc-100 text-zinc-600 ring-zinc-200",
    dotClass: "bg-zinc-400",
  },
};

export const ALLOWED_STATUS_TRANSITIONS: Record<ItemStatus, ItemStatus[]> = {
  OPEN: ["MATCHED", "UNDER_REVIEW", "CLAIMED", "RETURNED", "CLOSED", "ARCHIVED"],
  MATCHED: ["OPEN", "UNDER_REVIEW", "CLAIMED", "RETURNED", "CLOSED", "ARCHIVED"],
  UNDER_REVIEW: ["OPEN", "MATCHED", "CLAIMED", "RETURNED", "CLOSED", "ARCHIVED"],
  CLAIMED: ["UNDER_REVIEW", "RETURNED", "CLOSED", "ARCHIVED"],
  RETURNED: ["CLOSED", "ARCHIVED"],
  CLOSED: ["OPEN", "ARCHIVED"],
  ARCHIVED: ["OPEN"],
};

export const CLAIM_STATUSES = [
  "PENDING",
  "MORE_INFO",
  "APPROVED",
  "REJECTED",
  "WITHDRAWN",
] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const CLAIM_STATUS_META: Record<
  ClaimStatus,
  { label: string; badgeClass: string }
> = {
  PENDING: { label: "Pending Review", badgeClass: "bg-amber-50 text-amber-700 ring-amber-200" },
  MORE_INFO: { label: "More Info Requested", badgeClass: "bg-blue-50 text-blue-700 ring-blue-200" },
  APPROVED: { label: "Verified & Approved", badgeClass: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  REJECTED: { label: "Rejected", badgeClass: "bg-rose-50 text-rose-700 ring-rose-200" },
  WITHDRAWN: { label: "Withdrawn", badgeClass: "bg-slate-100 text-slate-600 ring-slate-200" },
};

export const USER_ROLES = ["USER", "MODERATOR", "ADMIN"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const CONTACT_PREFERENCES = [
  "IN_APP_ONLY",
  "EMAIL_AFTER_APPROVAL",
  "PHONE_AFTER_APPROVAL",
] as const;
export type ContactPreference = (typeof CONTACT_PREFERENCES)[number];

export const LIFECYCLE_STEPS: ItemStatus[] = [
  "OPEN",
  "MATCHED",
  "UNDER_REVIEW",
  "CLAIMED",
  "RETURNED",
];

export const MAX_UPLOAD_BYTES =
  (Number(process.env.MAX_UPLOAD_MB) > 0 ? Number(process.env.MAX_UPLOAD_MB) : 5) *
  1024 *
  1024;

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;
