import { request } from "./api";
import { error, type DataState } from "@/types/career";
import type {
  EntrepreneurshipEntryMode,
  EntrepreneurshipOpportunityMap,
  EntrepreneurshipRole,
  OpportunityLens,
  VentureMode,
} from "@/types/entrepreneurship";

export interface BuildIdeaFilters {
  /** Only ideas linked to this domain; null means every domain. */
  domainId: string | null;
  ventureModes: VentureMode[];
  lenses: OpportunityLens[];
}

export const entrepreneurshipData = {
  /**
   * Reviewed build ideas, exactly as the API returns them. There is no built-in
   * sample content: a failed request is an error the screen can retry, never a
   * made-up list.
   */
  async getOpportunityMap(params: {
    domainId?: string;
    programmeName?: string;
  } = {}): Promise<DataState<EntrepreneurshipOpportunityMap>> {
    const qs = new URLSearchParams();
    const entryMode: EntrepreneurshipEntryMode | null = params.domainId
      ? "domain"
      : params.programmeName
        ? "programme"
        : null;
    if (entryMode) qs.set("entry_mode", entryMode);
    if (params.domainId) qs.set("domain_id", params.domainId);
    if (params.programmeName) qs.set("programme_name", params.programmeName);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    try {
      return await request<DataState<EntrepreneurshipOpportunityMap>>(
        `/api/entrepreneurship/opportunity-map${suffix}`,
      );
    } catch {
      return error<EntrepreneurshipOpportunityMap>(
        "We could not load build ideas. Please check your connection.",
      );
    }
  },

  filterRoles(roles: EntrepreneurshipRole[], filters: BuildIdeaFilters): EntrepreneurshipRole[] {
    return roles.filter(
      (role) =>
        (!filters.domainId || role.domainIds.includes(filters.domainId)) &&
        (!filters.ventureModes.length || role.ventureModes.some((mode) => filters.ventureModes.includes(mode))) &&
        (!filters.lenses.length || role.lenses.some((lens) => filters.lenses.includes(lens))),
    );
  },

  /**
   * Filter options that exist in the given rows. A group with a single option
   * cannot narrow anything, so it is returned empty and the screen hides it.
   */
  filterOptions(roles: EntrepreneurshipRole[]): { ventureModes: VentureMode[]; lenses: OpportunityLens[] } {
    const useful = <T,>(values: T[]): T[] => {
      const unique = Array.from(new Set(values));
      return unique.length > 1 ? unique : [];
    };
    return {
      ventureModes: useful(roles.flatMap((role) => role.ventureModes)),
      lenses: useful(roles.flatMap((role) => role.lenses)),
    };
  },
};
