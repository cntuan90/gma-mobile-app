export const PRONOUN_OPTIONS = [
  { value: "he_him", label: "He/Him" },
  { value: "she_her", label: "She/Her" },
  { value: "they_them", label: "They/Them" },
  { value: "other", label: "Other" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
] as const;

export type PronounValue = (typeof PRONOUN_OPTIONS)[number]["value"];

const PRONOUN_VALUE_SET = new Set<string>(
  PRONOUN_OPTIONS.map((option) => option.value),
);

const LABEL_TO_VALUE: Record<string, PronounValue> = Object.fromEntries(
  PRONOUN_OPTIONS.map((option) => [option.label.toLowerCase(), option.value]),
) as Record<string, PronounValue>;

export function pronounLabel(value: string | null | undefined): string {
  const match = PRONOUN_OPTIONS.find((option) => option.value === value);
  return match?.label ?? "";
}

export function resolvePronounValue(pronouns?: string | null): PronounValue | "" {
  const rawPronouns = pronouns?.trim().toLowerCase();
  if (!rawPronouns) return "";

  if (PRONOUN_VALUE_SET.has(rawPronouns)) {
    return rawPronouns as PronounValue;
  }
  const fromLabel = LABEL_TO_VALUE[rawPronouns];
  return fromLabel ?? "";
}
