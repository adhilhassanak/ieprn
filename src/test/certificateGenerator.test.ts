import { describe, it, expect } from "vitest";
import {
  CERTIFICATE_THEME_PRESETS,
  DEFAULT_CERTIFICATE_THEME,
  buildCertificateId,
  formatCertificateDate,
  formatCertificateFilename,
  resolveCertificateCopy,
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

  it("resolves participation, appreciation, volunteer, and winner position copy", () => {
    const partCopy = resolveCertificateCopy(
      { id: "1", fullName: "Asha", email: "a@x.com", included: true, category: "participant" },
      DEFAULT_CERTIFICATE_THEME
    );
    expect(partCopy.titleText).toBe("CERTIFICATE OF PARTICIPATION");

    const volCopy = resolveCertificateCopy(
      { id: "2", fullName: "Bala", email: "b@x.com", included: true, category: "volunteer", certificateType: "appreciation" },
      DEFAULT_CERTIFICATE_THEME
    );
    expect(volCopy.titleText).toBe("CERTIFICATE OF APPRECIATION");
    expect(volCopy.sidebarValue).toBe("VOLUNTEER");

    const winCopy = resolveCertificateCopy(
      {
        id: "3",
        fullName: "Chitra",
        email: "c@x.com",
        included: true,
        category: "winner",
        certificateType: "appreciation",
        winnerPosition: "1st Place",
      },
      DEFAULT_CERTIFICATE_THEME
    );
    expect(winCopy.titleText).toBe("CERTIFICATE OF APPRECIATION");
    expect(winCopy.recognitionText).toContain("1ST PLACE");
    expect(winCopy.sidebarValue).toBe("1ST PLACE");
  });
});

