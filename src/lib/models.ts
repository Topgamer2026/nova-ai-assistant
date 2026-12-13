/** Guests use the standard model; signed-in account holders get the strongest one. */
export const GUEST_MODEL = "openai/gpt-6-astra" as const;
export const MEMBER_MODEL = "openai/gpt-6.3-astra" as const;

export function pickModel(signedIn: boolean) {
  return signedIn ? MEMBER_MODEL : GUEST_MODEL;
}

export const MODEL_LABEL = {
  [GUEST_MODEL]: "Lumen Standard",
  [MEMBER_MODEL]: "Lumen Pro",
} as const;
