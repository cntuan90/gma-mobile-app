import { AppHeader } from "@/components/AppHeader";
import { colors } from "@/theme/ThemeProvider";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type ProfileUIProps = {
  userName: string;
  photoURL?: string;
  loading: boolean;
  onLogout: () => void;
  onBack: () => void;
  onNavigate: (path: string) => void;
};

/**
 * @summary Renders profile overview with account navigation links and logout action.
 * @param userName - Display name shown in profile header.
 * @param loading - Loading state while profile data resolves.
 * @param onLogout - Logout callback.
 * @param onBack - Back navigation callback.
 * @param onNavigate - Callback to navigate to sub-routes.
 * @throws {never} UI delegates side effects to callback props.
 * @Returns {React.JSX.Element} Profile screen UI.
 */
export default function ProfileUI({
  userName,
  photoURL,
  loading,
  onLogout,
  onBack,
  onNavigate,
}: ProfileUIProps) {
  // Array defining the navigation options on the profile screen.
  const menuItems = [
    { id: "edit", label: "Edit Profile", path: "/edit-profile" },
    {
      id: "interests",
      label: "Update Interests",
      path: "/(profile)/edit-interests",
    },
    {
      id: "bookings",
      label: "My Bookings",
      path: "/(profile)/booked-events", 
    },

    {
      id: "notifs",
      label: "Settings",
      path: "(profile)/settings",
    },
    
    {
    id: "membership",
    label: "My Membership",
    path: "/(profile)/membership",
    },
    
    { id: "bookmarks",
      label: "Bookmarks",
       path: "/(profile)/bookmarks" },
  ];

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <AppHeader title="Profile" showBack={true} onPressBack={onBack} />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Top Section */}
        <View style={styles.profileTop}>
          {photoURL ? (
            <Image
              source={{ uri: photoURL }}
              style={styles.profilePhoto}
              contentFit="cover"
              cachePolicy="disk"
            />
          ) : (
            <Ionicons
              name="person-circle-outline"
              size={130}
              color={colors.primary}
            />
          )}
          {/* Displays the Busy spinner while data is being fetched, otherwise shows name */}
          {loading ? (
            <ActivityIndicator
              color={colors.primary}
              style={{ marginTop: 8 }}
            />
          ) : (
            <Text style={styles.userName}>{userName}</Text>
          )}
        </View>

        {/* Menu Items */}
        <View style={styles.menuList}>
          {menuItems.map((item) => (
            <Pressable
              key={item.id}
              style={styles.menuRow}
              onPress={() => onNavigate(item.path)}
            >
              <Text style={styles.menuText}>{item.label}</Text>
              <Ionicons
                name="chevron-forward"
                size={20}
                color={colors.primary}
              />
            </Pressable>
          ))}
        </View>

        {/* Logout Button */}
        <Pressable style={styles.logoutButton} onPress={onLogout}>
          <Text style={styles.logoutButtonText}>Log out</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 26,
    paddingBottom: 36,
  },
  profileTop: {
    alignItems: "center",
    marginBottom: 24,
  },
  profilePhoto: {
    width: 130,
    height: 130,
    borderRadius: 65,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: "#F0F1F5",
  },
  userName: {
    marginTop: 8,
    fontSize: 24,
    fontWeight: "700",
    color: colors.primary,
  },
  menuList: {
    gap: 10,
    marginBottom: 34,
  },
  menuRow: {
    minHeight: 54,
    backgroundColor: "#ffffff",
    borderRadius: 12,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  menuText: {
    fontSize: 16,
    fontWeight: "500",
    color: colors.primary,
  },
  logoutButton: {
    alignSelf: "center",
    width: "62%",
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  logoutButtonText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "700",
  },
});