import type { Location } from "react-router-dom";

export function buildAssistantEntryContext(
  location: Location,
  extra?: Record<string, unknown>
): { entry_page: string; entry_context: Record<string, unknown> } {
  const entry_page = location.pathname;
  const entry_context: Record<string, unknown> = {
    path: entry_page,
    search: location.search || undefined,
    ...extra,
  };

  return { entry_page, entry_context };
}
