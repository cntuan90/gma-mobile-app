import { SearchScreenUI } from "@/screens/search/search-UI";
import { INTEREST_TAGS, InterestKey } from "@/types/type";
import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import React, { useCallback, useMemo, useRef, useState } from "react";
import { logSearch } from "@/components/utils";

/**
 * @summary Manages search form state for event search routes.
 * @throws {never} Errors are handled with safe fallbacks.
 * @Returns {React.JSX.Element} Search screen logic wrapper.
 */
export default function SearchScreenLogic() {
  // Stores the navigation tool in the router var.
  const router = useRouter();
  /** When true, the next time this tab gains focus we clear filters (after returning from Search Results). */
  const clearFiltersAfterResultsRef = useRef(false);

  // Stores the user's typed inputs and date selections in vars.
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState("");
  const [date, setDate] = useState<Date | null>(null);
  const [showPicker, setShowPicker] = useState(false);

  // Automatically creates a starting dictionary where every single tag is set to 'false'.
  const initialTags = useMemo(() => {
    return INTEREST_TAGS.reduce(
      (acc, tag) => {
        acc[tag.key] = false;
        return acc;
      },
      {} as Record<InterestKey, boolean>,
    );
  }, []);

  // Stores the active/inactive status of every tag in the selected var using the generated dictionary.
  const [selected, setSelected] =
    useState<Record<InterestKey, boolean>>(initialTags);

  // Stores the function instruction in itoggleTag var.
  /**
   * @summary Toggles the selected state for a single interest tag.
   * @param key - Interest tag key to toggle.
   * @throws {never} Pure state update does not throw.
   * @Returns {void} Updates selected tag map.
   */
  const toggleTag = (key: InterestKey) => {
    // Logic: Copies the previous dictionary but flips the boolean of the clicked tag.
    setSelected((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  /**
   * @summary Clears all query inputs and resets selected tags.
   * @throws {never} Pure state update does not throw.
   * @Returns {void} Resets search form state.
   */
  const handleReset = useCallback(() => {
    setQuery("");
    setLocation("");
    setDate(null);
    setShowPicker(false);
    setSelected(initialTags);
  }, [initialTags]);

  useFocusEffect(
    useCallback(() => {
      if (!clearFiltersAfterResultsRef.current) return;
      clearFiltersAfterResultsRef.current = false;
      handleReset();
    }, [handleReset]),
  );

  // Stores the function instructions in the handleApply var.
  /**
   * @summary Applies current filters and navigates to search results.
   * @throws {never} Navigation/state logic does not throw.
   * @Returns {void} Pushes filtered search route when input exists.
   */
  const handleApply = () => {
    const selectedTags = (Object.keys(selected) as InterestKey[]).filter(
        (k) => selected[k],
    );

    // Logic: Prevents the user from applying the search if they haven't typed anything.
    if (!query.trim() && !location && !date && selectedTags.length === 0) {
      return;
    }

    // Uses the router tool to navigate to the results screen,
    // passing the current stores as URL parameters.
    clearFiltersAfterResultsRef.current = true;
    router.push({
      pathname: "/search-results",
      params: {
        query,
        location,
        date: date ? date.toISOString() : "",
        tags: selectedTags.join(","),
      },
    } as any);
    if (query.trim()) {
      void logSearch(null, {
        search_term: query.trim(),
      });
    }
  };

  return (
      // Passes all the values of var's and function instructions down to search-screen.
      <SearchScreenUI
          query={query}
          setQuery={setQuery}
          selected={selected}
          toggleTag={toggleTag}
          location={location}
          setLocation={setLocation}
          date={date}
          setDate={setDate}
          showPicker={showPicker}
          setShowPicker={setShowPicker}
          handleApply={handleApply}
          handleReset={handleReset}
          isAiLoading={false}
          onAiSearch={async () => {}}
      />
  );
}