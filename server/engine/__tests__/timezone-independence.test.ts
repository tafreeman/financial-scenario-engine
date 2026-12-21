/**
 * Engine dates are calendar dates ("2026-09-30" parses as UTC midnight), so
 * month and day arithmetic must give the same answer on any machine. CI runs in
 * UTC, where local-time arithmetic looks correct; this file switches TZ itself.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { calcExhaustionDate } from "../budget.js";
import { calcTimelineExtensionImpact } from "../scenarios.js";
import type { ProjectSnapshot } from "../types.js";

const project: ProjectSnapshot = {
  id: 1, name: "Project Alpha", total_budget: 1_250_000, spent_to_date: 485_000,
  start_date: "2025-10-01", end_date: "2026-09-30", status: "active",
  staffing: [],
};
const PINNED = new Date("2026-04-15T12:00:00.000Z");

const extend = (p: ProjectSnapshot, months: number): ProjectSnapshot => ({
  ...p,
  end_date: calcTimelineExtensionImpact(p, 0, months, undefined, PINNED).new_end_date,
});

// Zones on both sides of UTC, with and without daylight saving.
const ZONES = ["America/Chicago", "Pacific/Honolulu", "Europe/London", "Asia/Tokyo", "Pacific/Auckland"];

describe.each(ZONES)("engine date arithmetic under TZ=%s", zone => {
  beforeEach(() => {
    vi.stubEnv("TZ", zone);
    // Fail loudly if the runtime ignores the switch, instead of passing in UTC.
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("two 3-month extensions in a row add up to one 6-month extension", () => {
    expect(extend(extend(project, 3), 3).end_date).toBe("2027-03-30");
    expect(extend(project, 6).end_date).toBe("2027-03-30");
  });

  it("an extension keeps the day of the month", () => {
    expect(extend({ ...project, end_date: "2027-01-01" }, 2).end_date).toBe("2027-03-01");
  });

  it("the exhaustion date keeps the day of the month", () => {
    expect(calcExhaustionDate(2, new Date("2026-01-01"))).toBe("2026-03-01");
  });
});
