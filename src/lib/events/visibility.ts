export const eventVisibilityModes = ["private", "public"] as const;

export type EventVisibility = (typeof eventVisibilityModes)[number];

export const defaultEventVisibility: EventVisibility = "private";

export function parseEventVisibility(value: FormDataEntryValue | null): EventVisibility {
  return value === "public" ? "public" : "private";
}

export function isPublicEvent(visibility: string | null | undefined): boolean {
  return visibility === "public";
}

/** Public events, or private events the host marked shareable for community posts. */
export function isCommunityShareableEvent(event: {
  visibility?: string | null;
  community_share?: boolean | number | null;
}): boolean {
  if (isPublicEvent(event.visibility)) return true;
  return event.community_share === true || event.community_share === 1;
}
