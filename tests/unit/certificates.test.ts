import { describe, expect, it } from "vitest";
import { newCode, normalizeCode } from "@/lib/learn/certificates";
import { cleanPath } from "@/lib/monitoring/errors";

describe("certificate IDs", () => {
  it("look like DS-XXXX-XXXX-XXXX without look-alike letters", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const c = newCode();
      expect(c).toMatch(/^DS-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
      seen.add(c);
    }
    expect(seen.size).toBe(500);
  });

  it("round-trip through the lookup", () => {
    const c = newCode();
    expect(normalizeCode(c)).toBe(c);
  });

  it("accept an ID typed loosely", () => {
    expect(normalizeCode(" ds 7k2m-9pq4 xz0w ")).toBe("DS-7K2M-9PQ4-XZ0W");
    expect(normalizeCode("7K2M9PQ4XZOW")).toBe("DS-7K2M-9PQ4-XZ0W");
    expect(normalizeCode("DS-7K2M-9PQ4-XZ1l")).toBe("DS-7K2M-9PQ4-XZ11");
  });

  it("reject anything else", () => {
    for (const v of ["", "DS-123", "DS-7K2M-9PQ4-XZ0WX", "DS-7K2M-9PQ4-XZ0U", "<script>", null, 42]) expect(normalizeCode(v)).toBeNull();
  });
});

describe("error log paths", () => {
  it("drop query strings and hashes, which can carry tokens", () => {
    expect(cleanPath("/reset-password?token=secret")).toBe("/reset-password");
    expect(cleanPath("/learn/x#part-2")).toBe("/learn/x");
    expect(cleanPath("/" + "a".repeat(500)).length).toBe(200);
  });
});
