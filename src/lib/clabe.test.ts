import { describe, expect, it } from "vitest";

import { isValidClabe, maskClabe, normalizeClabe } from "./clabe";

describe("CLABE", () => {
  it("normaliza espacios y separadores", () => {
    expect(normalizeClabe("123 456-78901234567 3")).toBe("123456789012345673");
  });

  it("valida los 18 dígitos y el dígito verificador", () => {
    expect(isValidClabe("123456789012345673")).toBe(true);
    expect(isValidClabe("123456789012345674")).toBe(false);
    expect(isValidClabe("12345678901234567")).toBe(false);
  });

  it("oculta la CLABE al mostrar el resumen", () => {
    expect(maskClabe("123456789012345673")).toBe("•••• 5673");
  });
});
