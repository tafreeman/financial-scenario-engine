import { describe, expect, it } from "vitest";
import { fmt, fmtDelta, fmtPctDelta, fmtSigned } from "../format";

describe("client money formatters", () => {
  it("puts the minus sign before the dollar sign", () => {
    expect(fmt(1234.4)).toBe("$1,234");
    expect(fmt(-1234.4)).toBe("-$1,234");
  });

  it("shows a value that rounds to zero with no sign", () => {
    expect(fmt(-0.3)).toBe("$0");
    expect(fmtDelta(-0.3)).toBe("$0");
    expect(fmtDelta(0.2)).toBe("$0");
    expect(fmtPctDelta(-0.04)).toBe("0.0%");
    expect(fmtSigned(-0.04, 1)).toBe("0.0");
  });

  it("signs a delta from the value it shows", () => {
    expect(fmtDelta(1500)).toBe("+$1,500");
    expect(fmtDelta(-1500.6)).toBe("-$1,501");
    expect(fmtPctDelta(3.25)).toBe("+3.3%");
    expect(fmtSigned(-2)).toBe("-2");
    expect(fmtSigned(0)).toBe("0");
  });
});
