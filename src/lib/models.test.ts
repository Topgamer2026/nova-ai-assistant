import { describe, it, expect } from "vitest";
import { pickModel } from "./models";

describe("model tiers", () => {
  it("gives account holders the strongest model", () => {
    expect(pickModel(true)).toBe("openai/gpt-6.3-astra");
  });
  it("gives guests the standard model", () => {
    expect(pickModel(false)).toBe("openai/gpt-6-astra");
  });
});
