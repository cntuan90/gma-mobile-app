import { AppHeader } from "@/components/AppHeader";
import { colors } from "@/theme/ThemeProvider";
import { INTEREST_TAGS, InterestKey } from "@/types/type";
import {Ionicons, MaterialCommunityIcons} from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import React from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

interface SearchScreenUIProps {
  query: string;
  setQuery: (text: string) => void;
  selected: Record<InterestKey, boolean>;
  toggleTag: (key: InterestKey) => void;
  location: string;
  setLocation: (text: string) => void;
  date: Date | null;
  setDate: (date: Date | null) => void;
  showPicker: boolean;
  setShowPicker: (show: boolean) => void;
  handleApply: () => void;
  handleReset: () => void;
  isAiLoading: boolean;
  onAiSearch: (userQuery: string) => void;
}

/**
 * @summary Renders search filters, AI hinting, and apply/reset controls for event discovery.
 * @param query - Search query text.
 * @param setQuery - Query update callback.
 * @param selected - Selected interest tag map.
 * @param toggleTag - Tag toggle callback.
 * @param location - Location filter text.
 * @param setLocation - Location update callback.
 * @param date - Selected date filter.
 * @param setDate - Date update callback; pass null to clear.
 * @param showPicker - Date picker visibility state.
 * @param setShowPicker - Date picker visibility setter.
 * @param handleApply - Standard search apply callback.
 * @param handleReset - Filter reset callback.
 * @param isAiLoading - AI search loading state.
 * @param onAiSearch - AI search callback.
 * @throws {never} UI delegates side effects to callback props.
 * @Returns {React.JSX.Element} Search form screen.
 */
export const SearchScreenUI: React.FC<SearchScreenUIProps> = ({
  query,
  setQuery,
  selected,
  toggleTag,
  location,
  setLocation,
  date,
  setDate,
  showPicker,
  setShowPicker,
  handleApply,
  handleReset,
  isAiLoading,
  onAiSearch,
}) => {
  /** When false, tag cloud is clipped to ~3 rows; tap "Show all" to reveal the rest. */
  const [showAllInterestTags, setShowAllInterestTags] = React.useState(false);

  // Determine if the query looks like a natural sentence
  const isLongQuery = query.trim().split(/\s+/).length > 4;

  return (
    <SafeAreaView style={styles.safe}>
      <AppHeader title="GMA Search" />

      <Modal transparent visible={isAiLoading}>
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Gemini is analyzing your request...</Text>
        </View>
      </Modal>

      <ScrollView contentContainerStyle={styles.container}>
        <View style={[styles.searchBar, isLongQuery && styles.searchBarAiActive]}>
          <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Try: 'I love Japanese food in Hobart...'"
              style={styles.searchInput}
              placeholderTextColor={colors.darkGrey}
              onSubmitEditing={() => (isLongQuery ? onAiSearch(query) : handleApply())}
              returnKeyType="search"
              multiline={false}
          />
          <Pressable
              onPress={() => (isLongQuery ? onAiSearch(query) : handleApply())}
              style={styles.searchIconButton}
          >
            <MaterialCommunityIcons
                name={(isLongQuery ? "creation" : "magnify") as any}
                size={24}
                color={isLongQuery ? "#8A2BE2" : colors.primary}
            />
          </Pressable>
        </View>

        {isLongQuery && (
            <Text style={styles.aiHint}>✨ Natural language detected. Tap sparkles to use AI search.</Text>
        )}

        {/* Interest tags: ~3 rows visible by default; show all / show less for the rest */}
        <Text style={styles.h1}>Interest Tags</Text>
        <View
          style={[
            styles.tagsWrap,
            !showAllInterestTags && styles.tagsWrapClipped,
          ]}
        >
          {INTEREST_TAGS.map((t) => {
            const active = selected[t.key];
            return (
              <Pressable
                key={t.key}
                onPress={() => toggleTag(t.key)}
                style={[styles.tag, active && styles.tagActive]}
              >
                <Text
                  style={[styles.tagText, active && styles.tagTextActive]}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          style={styles.showAllInterestsRow}
          onPress={() => setShowAllInterestTags(!showAllInterestTags)}
          accessibilityRole="button"
          accessibilityState={{ expanded: showAllInterestTags }}
          accessibilityLabel={
            showAllInterestTags
              ? "Show fewer interest tags"
              : "Show all interest tags"
          }
        >
          <Text style={styles.showAllInterestsText}>
            {showAllInterestTags ? "Show less" : "Show all interests"}
          </Text>
          <Ionicons
            name={showAllInterestTags ? "chevron-up" : "chevron-down"}
            size={18}
            color={colors.primary}
          />
        </Pressable>

        {/* Location Input */}
        <Text style={styles.h1}>Location</Text>
        <TextInput
          value={location}
          onChangeText={setLocation}
          placeholder="Enter location"
          style={styles.input}
          placeholderTextColor={colors.primary}
        />
        <Text style={styles.helper}>
          (Google location autocomplete can be added next; this is a free-text
          placeholder for now.)
        </Text>

        {/* Date Picker */}
        <Text style={styles.h1}>Date</Text>
        <View style={styles.dateRow}>
          <Pressable
            style={[styles.input, styles.dateField]}
            onPress={() => setShowPicker(true)}
          >
            <Text style={styles.dateText}>
              {date ? date.toLocaleDateString("en-CA") : "Select date"}
            </Text>
          </Pressable>
          {date != null && (
            <Pressable
              onPress={() => {
                setDate(null);
                setShowPicker(false);
              }}
              style={styles.clearDateButton}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Clear date filter"
            >
              <Ionicons
                name="close-circle"
                size={26}
                color={colors.darkGrey}
              />
            </Pressable>
          )}
        </View>
        {showPicker && (
          <DateTimePicker
            value={date ?? new Date()}
            mode="date"
            display="default"
            onChange={(_, selectedDate) => {
              setShowPicker(false);
              if (selectedDate) setDate(selectedDate);
            }}
          />
        )}

        <View style={styles.buttonRow}>
          <Pressable
            style={[styles.button, styles.applyButton]}
            onPress={handleApply}
          >
            <Text style={styles.applyButton}>Apply</Text>
          </Pressable>
          <Pressable
            style={[styles.button, styles.resetButton]}
            onPress={handleReset}
          >
            <Text style={styles.resetButton}>Reset</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.textOnPrimary,
  },

  container: {
    padding: 20,
    // Small bottom padding; SafeArea handles device/tab bar inset.
    paddingBottom: 12,
  },

  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.textOnPrimary,
    borderRadius: 24,
    elevation: 3,
    paddingHorizontal: 16,
    backgroundColor: colors.textOnPrimary,
  },

  searchBarAiActive: {
    borderColor: "#8A2BE2", // Purple for AI
    backgroundColor: "#FDF5FF",
    borderWidth: 2,
  },
  loadingOverlay: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.9)',
    justifyContent: 'center',
    alignItems: 'center'
  },
  searchIconButton: { padding: 4 },
  aiHint: {
    fontSize: 12,
    color: "#8A2BE2",
    marginTop: 8,
    marginLeft: 16,
    fontWeight: "600"
  },
  loadingText: { marginTop: 15, fontSize: 16, color: "#8A2BE2", fontWeight: "600" },

  searchInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 15,
  },

  h1: {
    marginTop: 18,
    marginBottom: 10,
    fontSize: 18,
    fontWeight: "800",
    color: colors.saveBtnTextColor,
  },

  tagsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },

  /** ~3 chip rows at current padding + gap; remainder hidden until "Show all". */
  tagsWrapClipped: {
    maxHeight: 144,
    overflow: "hidden",
  },

  showAllInterestsRow: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    marginTop: 6,
    marginBottom: 4,
    paddingVertical: 6,
    paddingRight: 8,
  },

  showAllInterestsText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.primary,
  },

  tag: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.textOnPrimary,
    elevation: 2,
    backgroundColor: colors.textOnPrimary,
  },

  tagText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.textOnSecondary,
  },

  tagActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },

  tagTextActive: { color: colors.textOnPrimary },

  input: {
    borderWidth: 1,
    borderColor: colors.textOnPrimary,
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 12,
    fontSize: 16,
    fontWeight: "500",
    elevation: 2,
    backgroundColor: colors.textOnPrimary,
  },

  dateText: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: "600",
  },

  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  dateField: {
    flex: 1,
    minWidth: 0,
  },

  clearDateButton: {
    padding: 4,
    justifyContent: "center",
    alignItems: "center",
  },

  helper: {
    marginTop: 8,
    color: colors.darkGrey,
    fontSize: 12,
  },

  buttonRow: {
    marginTop: 18,
    flexDirection: "row",
    gap: 12,
  },

  button: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },

  applyButton: {
    backgroundColor: colors.saveBtnColor,
    color: colors.saveBtnTextColor,
    fontSize: 16,
    fontWeight: "600",
  },

  resetButton: {
    backgroundColor: colors.darkGrey,
    color: colors.textOnPrimary,
    fontSize: 16,
    fontWeight: "600",
  },
});
