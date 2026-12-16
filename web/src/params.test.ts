import { describe, expect, it } from "vitest";
import { esEntero, params } from "./params.ts";

describe("params", () => {
  it("entero acepta enteros positivos y deja el texto", () => {
    expect(esEntero("12")).toBe("12");
    for (const malo of ["0", "012", "-3", "1.5", "abc", ""])
      expect(esEntero(malo)).toBeUndefined();
  });

  it("cada matcher tiene la forma que pide SvelteKit", () => {
    const v = params.entero["~standard"].validate("7") as {
      value?: unknown;
      issues?: unknown;
    };
    expect(v.value).toBe("7");
    expect(
      (params.entero["~standard"].validate("x") as { issues?: unknown }).issues,
    ).toBeTruthy();
  });
});
