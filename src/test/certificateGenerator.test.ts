import { describe, it, expect } from "vitest";
import {
  CERTIFICATE_THEME_PRESETS,
  DEFAULT_CERTIFICATE_THEME,
  buildCertificateId,
  formatCertificateDate,
  formatCertificateFilename,
} from "@/lib/certificateGenerator";

describe("certificateGenerator helpers", () => {
  it("formats deterministic certificate filenames and IDs", () => {
    const id = buildCertificateId("a1b2c3d4-9999", 0);
    expect(id).toBe("IEPRN-CERT-A1B2C3-001");

    expect(formatCertificateFilename("Adil Hassan", id, "pdf")).toBe(
      "ADIL_HASSAN_IEPRN_IEPRN-CERT-A1B2C3-001.pdf"
    );
    expect(formatCertificateFilename("Adil/Hassan?", id, "png")).toBe(
      "ADILHASSAN_IEPRN_IEPRN-CERT-A1B2C3-001.png"
    );
  });

  it("formats dates cleanly and falls back gracefully", () => {
    expect(formatCertificateDate(null)).toBe("Date TBA");
    expect(formatCertificateDate("2026-12-19")).toContain("2026");
  });

  it("provides valid preset theme colors", () => {
    expect(DEFAULT_CERTIFICATE_THEME.titleText).toBe("CERTIFICATE OF PARTICIPATION");
    expect(CERTIFICATE_THEME_PRESETS.evergreen.primaryColor).toMatch(/^#[0-9a-f]{6}$/i);
    expect(CERTIFICATE_THEME_PRESETS.gold.primaryColor).toMatch(/^#[0-9a-f]{6}$/i);
  });
});

