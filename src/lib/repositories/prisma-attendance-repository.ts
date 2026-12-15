import type { Prisma } from "@/generated/prisma/client";
import type { AttendanceRepository } from "@/lib/repositories/attendance-repository";
import { include as shiftInclude, type ShiftRow } from "@/lib/repositories/prisma-shift-repository";

/** The columns this repository reads from the `Attendance` table. */
export type AttendanceRow = {
  id: string;
  volunteerId: string;
  shiftId: string;
  checkIn: Date;
  checkOut: Date | null;
  confirmedById: string | null;
};

export const attendanceSelect = {
  id: true,
  volunteerId: true,
  shiftId: true,
  checkIn: true,
  checkOut: true,
  confirmedById: true,
} satisfies Prisma.AttendanceSelect;

export const attendanceOrder = [
  { checkIn: "asc" },
  { id: "asc" },
] satisfies Prisma.AttendanceOrderByWithRelationInput[];

type VolunteerShift = { volunteerId_shiftId: { volunteerId: string; shiftId: string } };

/** The slice of a Prisma interactive-transaction client that checkIn uses. */
export interface AttendanceTx {
  /** Tagged-template raw query: values are sent as parameters, never spliced into the SQL. */
  $queryRaw(query: TemplateStringsArray, ...values: unknown[]): Promise<unknown>;
  shift: {
    findUnique(args: {
      where: { id: string };
      include: typeof shiftInclude;
    }): Promise<ShiftRow | null>;
  };
  attendance: {
    findUnique(args: {
      where: VolunteerShift;
      select: typeof attendanceSelect;
    }): Promise<AttendanceRow | null>;
    create(args: {
      data: { volunteerId: string; shiftId: string; checkIn: Date };
    }): Promise<unknown>;
  };
}

/** The slice of PrismaClient this repository needs. Tests pass a fake; the app passes the real client. */
export interface AttendanceRowSource {
  $transaction<T>(fn: (tx: AttendanceTx) => Promise<T>): Promise<T>;
  attendance: {
    findMany(args: {
      where: { volunteerId: string } | { shiftId: { in: string[] } };
      orderBy: typeof attendanceOrder;
      select: typeof attendanceSelect;
    }): Promise<AttendanceRow[]>;
    findUnique(args: {
      where: { id: string } | VolunteerShift;
      select: typeof attendanceSelect;
    }): Promise<AttendanceRow | null>;
    updateMany(args: {
      where:
        | { id: string; checkOut: null; volunteerId: string }
        | { id: string; confirmedById: null; checkOut: { not: null } };
      data: { checkOut: Date } | { confirmedById: string; confirmedAt: Date };
    }): Promise<{ count: number }>;
  };
}

export function createPrismaAttendanceRepository(_db: AttendanceRowSource): AttendanceRepository {
  throw new Error("not implemented yet");
}
