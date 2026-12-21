import type {
  ClaimStatus,
  ContactPreference,
  ItemStatus,
  ReportType,
  UserRole,
} from "./constants";

export interface UserDTO {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  phone: string | null;
  department: string | null;
  avatarColor: string;
  createdAt: string;
}

export interface ItemMediaDTO {
  id: string;
  reportId: string;
  uploaderId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  caption: string | null;
  isPrimary: boolean;
  isPrivate: boolean;
  createdAt: string;
}

export interface ReporterSummary {
  id: string;
  name: string;
  role: UserRole;
  department: string | null;
  avatarColor: string;
  email?: string;
  phone?: string | null;
}

export interface ItemReportDTO {
  id: string;
  reporterId: string;
  reporter: ReporterSummary;
  type: ReportType;
  title: string;
  description: string;
  category: string;
  brand: string | null;
  color: string;
  secondaryColor: string | null;
  distinguishingMarks: string | null;
  /** Only returned to owner or moderator/admin */
  serialOrIdHint?: string | null;
  locationZone: string;
  locationDetail: string | null;
  incidentDate: string;
  incidentTime: string | null;
  rewardAmount: number | null;
  status: ItemStatus;
  hasVerificationQuestions: boolean;
  verificationQuestion1: string | null;
  verificationQuestion2: string | null;
  contactPreference: ContactPreference;
  media: ItemMediaDTO[];
  matchCount: number;
  claimCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface MatchFactor {
  key: string;
  label: string;
  points: number;
  maxPoints: number;
  reason: string;
}

export interface MatchDTO {
  id: string;
  lostReportId: string;
  foundReportId: string;
  score: number;
  confidence: "HIGH" | "MEDIUM" | "LOW";
  breakdown: MatchFactor[];
  status: "SUGGESTED" | "DISMISSED" | "CONFIRMED";
  lostReport: ItemReportDTO;
  foundReport: ItemReportDTO;
  createdAt: string;
  updatedAt: string;
}

export interface ClaimDTO {
  id: string;
  reportId: string;
  reportTitle: string;
  reportType: ReportType;
  reportStatus: ItemStatus;
  reportPrimaryMediaUrl: string | null;
  matchedReportId: string | null;
  claimantId: string;
  claimant: ReporterSummary;
  verificationQuestion1: string | null;
  verificationQuestion2: string | null;
  answer1: string;
  answer2: string | null;
  proofDescription: string;
  proofMedia: ItemMediaDTO | null;
  answerMatchScore: number | null;
  status: ClaimStatus;
  reviewerId: string | null;
  reviewerNote: string | null;
  /** Revealed only when status === APPROVED */
  ownerContact?: {
    name: string;
    email?: string;
    phone?: string | null;
    preference: ContactPreference;
  };
  createdAt: string;
  updatedAt: string;
}

export interface NotificationDTO {
  id: string;
  userId: string;
  type: "MATCH_FOUND" | "CLAIM_SUBMITTED" | "CLAIM_DECISION" | "STATUS_CHANGED" | "SYSTEM";
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface StatusEventDTO {
  id: string;
  reportId: string;
  actorId: string | null;
  actorName: string;
  fromStatus: ItemStatus | null;
  toStatus: ItemStatus;
  note: string | null;
  createdAt: string;
}
