// Shared student types/constants (safe for server and client).

export const LEVELS = ["Beginner", "Intermediate", "Advanced"] as const;
export type Level = (typeof LEVELS)[number];

export const LEVEL_BADGE: Record<Level, string> = {
  Beginner: "bg-secondary-container text-on-secondary-container",
  Intermediate: "bg-tertiary-fixed text-on-tertiary-fixed-variant",
  Advanced: "bg-primary-fixed text-on-primary-fixed-variant",
};

export const ATTENDANCE_STATUSES = ["present", "absent", "no_class"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const PHOTO_BUCKET = "student-photos";
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const MIN_PASSWORD = 8;

export type Student = {
  id: string;
  auth_user_id: string | null;
  student_code: string;
  full_name: string;
  age: number | null;
  date_joined: string;
  level: Level;
  photo_url: string | null; // Storage path in PHOTO_BUCKET
  parent_name: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  lichess_username: string | null;
  fide_id: string | null;
  coach_note: string | null;
  homework: string | null;
  created_at: string;
};

/** Student plus a short-lived signed URL for its photo. */
export type StudentRow = Student & { photo_signed_url: string | null };

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function nextStudentCode(codes: string[]) {
  const max = codes.reduce((m, c) => Math.max(m, Number(c.split("-")[1]) || 0), 100);
  return `PSCA-${max + 1}`;
}

export function whatsappMessage(portalUrl: string, code: string, password: string) {
  return [
    "♞ *Prime Square Chess Academy — Student Portal*",
    "",
    `Login: ${portalUrl}/login`,
    `Student ID: ${code}`,
    `Password: ${password}`,
    "",
    "Please keep these details private.",
  ].join("\n");
}
