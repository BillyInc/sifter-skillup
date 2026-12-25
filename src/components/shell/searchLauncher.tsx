import React, { createContext, useContext } from "react";
import type { SearchScope } from "@/types/career";

type SearchLauncher = (query?: string, scope?: SearchScope) => void;

const SearchLauncherContext = createContext<SearchLauncher>(() => {});
const ClearSearchFieldContext = createContext<() => void>(() => {});

export function SearchLauncherProvider({ children, onOpen, onClear }: { children: React.ReactNode; onOpen: SearchLauncher; onClear: () => void }) {
  return (
    <SearchLauncherContext.Provider value={onOpen}>
      <ClearSearchFieldContext.Provider value={onClear}>{children}</ClearSearchFieldContext.Provider>
    </SearchLauncherContext.Provider>
  );
}

export function useSearchLauncher(): SearchLauncher {
  return useContext(SearchLauncherContext);
}

/** Empties the header's search field. Does nothing where there is no such field. */
export function useClearSearchField(): () => void {
  return useContext(ClearSearchFieldContext);
}
