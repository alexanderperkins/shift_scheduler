import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { seedAttendance } from "@/lib/repositories/seed-attendance";
import { signedOut, volunteer } from "../helpers/users";

vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: vi.fn() }));

const { getCurrentUser } = await import("@/lib/auth/current-user");
const { GET } = await import("@/app/volunteer/hours.csv/route");

describe("GET /volunteer/hours.csv", () => {
  beforeEach(() => vi.stubEnv("DATABASE_URL", ""));
  afterEach(() => vi.unstubAllEnvs());

  it("downloads the signed-in volunteer's own confirmed hours as CSV", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(volunteer("vol-ana"));

    const response = await GET();
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("Content-Disposition")).toBe(
      'attachment; filename="service-hours.csv"',
    );
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    const lines = body.split("\r\n");
    expect(lines[0]).toMatch(/^Event,Shift start \(UTC\)/);
    // vol-ana's seed: shift-setup confirmed (120 min after clamping), shift-tickets still pending.
    expect(lines.filter((line) => line.includes(",2027-04-17T13:00:00.000Z,"))).toHaveLength(1);
    expect(body).not.toContain("2027-04-17T18:00:00.000Z,2027-04-17T15:00:00.000Z");
    expect(lines.at(-2)).toBe("Total,,,,,120");
  });

  it("never includes another volunteer's hours", async () => {
    const ben = seedAttendance.find((r) => r.volunteerId === "vol-ben" && r.confirmed);
    expect(ben).toBeDefined();
    vi.mocked(getCurrentUser).mockResolvedValue(volunteer("vol-ana"));

    const body = await (await GET()).text();

    expect(body.split("\r\n").filter((l) => l.startsWith("Spring"))).toHaveLength(1);
  });

  it("refuses a signed-out visitor", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(signedOut);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(await response.text()).not.toContain("Event,");
  });
});
