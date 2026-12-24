export type ClassValue = string | false | null | undefined;

/**
 * Joins conditional class names. Deliberately tiny: the repository has no
 * clsx/tailwind-merge dependency and does not need one, because every
 * primitive exposes explicit `className` overrides rather than conflicting
 * variants.
 */
export function cn(...values: ClassValue[]): string {
  return values.filter(Boolean).join(' ');
}
