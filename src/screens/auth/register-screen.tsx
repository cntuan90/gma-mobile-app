import { PronounPicker } from "@/components/PronounPicker";
import type { PronounValue } from "@/constants/pronouns";
import { RegisterData } from "@/services/authService";
import { colors } from "@/theme/ThemeProvider";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import {
  PLATFORM_DOCUMENTATION_LABELS,
  type PlatformDocumentationKey,
} from "@/config/adminStoragePaths";
import { getPlatformLegalDocuments } from "@/services/platformLegal";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Defs, RadialGradient, Rect, Stop, Svg } from "react-native-svg";

async function openExternalUrl(url: string) {
  const supported = await Linking.canOpenURL(url);
  if (supported) {
    await Linking.openURL(url);
  } else {
    Alert.alert("Unable to open link", "Please try again later.");
  }
}

/**
 * @summary Displays a password strength hint indicating whether the password meets the minimum length requirement.
 * @param password - The current password string entered by the user.
 * @throws {never} Pure display helper does not throw.
 * @Returns {React.JSX.Element | null} Password strength hint or null when empty.
 */
function PasswordStrengthHint({ password }: { password: string }) {
  if (!password) return null;
  const isValid = password.length >= 10 &&
  password.length <= 64 &&
  /[A-Z]/.test(password) &&
  /[a-z]/.test(password) &&
  /[0-9]/.test(password) &&
  /[^A-Za-z0-9]/.test(password);
  return (
    <Text
      style={[
        styles.passwordHint,
        isValid ? styles.hintValid : styles.hintInvalid,
      ]}
    >
      {isValid
        ? "✓ Password strong"
        : "Password must be 10-64 characters with uppercase, lowercase, number & special character"}
    </Text>
  );
}

interface RegisterUIProps {
  onRegisterPress: (email: string, pass: string, profile: RegisterData) => void;
  onLoginPress: () => void;
  loading?: boolean;
}

/**
 * @summary Renders the registration form with fields for name, date of birth, pronouns, email, password, and terms agreement.
 * @param onRegisterPress - Callback invoked with the collected email, password, and profile data when the register button is pressed.
 * @param onLoginPress - Callback to navigate back to the login screen.
 * @param loading - When true, disables submission and shows an activity indicator.
 * @throws {never} Validation feedback is handled in UI alerts.
 * @Returns {React.JSX.Element} Registration form screen.
 */
export function RegisterScreen({
  onRegisterPress,
  onLoginPress,
  loading,
}: RegisterUIProps) {
  // Stores registration form field state and validation flags.
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [confirmPasswordTouched, setConfirmPasswordTouched] = useState(false);
  const [pronouns, setPronouns] = useState<PronounValue | "">("");
  const [agreed, setAgreed] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [legalUrls, setLegalUrls] = useState<
    Partial<Record<PlatformDocumentationKey, string>>
  >({});

  const passwordsMatch = password === confirmPassword;

  useEffect(() => {
    let cancelled = false;
    void getPlatformLegalDocuments().then((docs) => {
      if (!cancelled) {
        setLegalUrls({
          termsAndConditions: docs.termsAndConditions?.fileURL ?? "",
          privacyPolicy: docs.privacyPolicy?.fileURL ?? "",
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const openLegalDocument = (key: PlatformDocumentationKey) => {
    const url = legalUrls[key];
    if (!url) {
      Alert.alert(
        "Unavailable",
        `${PLATFORM_DOCUMENTATION_LABELS[key]} has not been uploaded yet.`,
      );
      return;
    }
    void openExternalUrl(url);
  };

  const renderLegalLink = (key: PlatformDocumentationKey) => {
    const available = Boolean(legalUrls[key]);
    return (
      <Text
        style={available ? styles.linkText : styles.linkTextUnavailable}
        onPress={() => openLegalDocument(key)}
      >
        {PLATFORM_DOCUMENTATION_LABELS[key]}
        {!available ? (
          <Text style={styles.unavailableHint}> (not available)</Text>
        ) : null}
      </Text>
    );
  };

  // Date Picker States
  const [dateOfBirth, setDateOfBirth] = useState<Date | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [dateOfBirthError, setDateOfBirthError] = useState("");
  const validateEmail = (email: string) => {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
};

const validatePassword = (password: string) => {
  return (
    password.length >= 10 &&
    password.length <= 64 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
};
  /**
   * @summary Validates registration inputs and forwards normalized payload to parent handler.
   * @throws {never} Validation errors are shown through alerts/messages.
   * @Returns {void} Submits form when valid.
   */
  const handleSubmit = () => {
    if (
      !firstName ||
      !lastName ||
      !email ||
      !password ||
      !confirmPassword ||
      !pronouns
    ) {
      Alert.alert("Error", "Please fill in all fields.");
      return;
    }

    if (!validateEmail(email.trim())) {
      Alert.alert("Invalid Email", "Please enter a valid email address.");
      return;
    }

    if (!validatePassword(password)) {
      Alert.alert(
      "Invalid Password",
      "Password must be 10-64 characters and include uppercase, lowercase, number, and special character.");
      return;
    }

    if (!dateOfBirth) {
      setDateOfBirthError("Please select your date of birth.");
      return;
    }

    if (!passwordsMatch) {
      Alert.alert("Error", "Passwords do not match.");
      return;
    }

    if (!agreed) {
      Alert.alert(
        "Required",
        "Please confirm you agree to GMA's Terms and Conditions and Privacy Policy.",
      );
      return;
    }

    onRegisterPress(email.trim().toLowerCase(), password, {
      firstName,
      lastName,
      pronouns,
      dateOfBirth: dateOfBirth,
    });
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      {/* Vignette overlay fills the entire screen and is positioned absolutely */}
      <View style={styles.vignetteWrapper} pointerEvents="none">
        <Svg width="100%" height="100%" viewBox="0 0 412 917">
          <Defs>
            <RadialGradient id="vignette" cx="50%" cy="38%" rx="75%" ry="55%">
              <Stop offset="0%" stopColor="#000000" stopOpacity="0.00" />
              <Stop offset="45%" stopColor="#000000" stopOpacity="0.05" />
              <Stop offset="75%" stopColor="#5E0A3D" stopOpacity="0.22" />
              <Stop offset="100%" stopColor="#4A0830" stopOpacity="0.45" />
            </RadialGradient>
          </Defs>

          <Rect width="412" height="917" fill="url(#vignette)" />
        </Svg>
      </View>

      <ScrollView
        contentContainerStyle={styles.formScrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Logo (in scroll flow so it can't overlap the form) */}
        <View style={styles.logoContainer}>
          <Image
            source={require("../../../assets/images/gma-in-app-white-logo.png")}
            style={styles.logo}
            resizeMode="contain"
          />
        </View>

        {/* Registration Form */}
        <View style={styles.registerBox}>
          <TextInput
            style={styles.input}
            placeholder="First Name"
            placeholderTextColor={colors.darkGrey}
            value={firstName}
            onChangeText={setFirstName}
          />
          <TextInput
            style={styles.input}
            placeholder="Last Name"
            placeholderTextColor={colors.darkGrey}
            value={lastName}
            onChangeText={setLastName}
          />

          {/* Date of Birth Picker Menu Trigger */}
          <Pressable
            style={[styles.input, { justifyContent: "center" }]}
            onPress={() => setShowPicker(true)}
          >
            <Text
              style={{
                color: dateOfBirth ? colors.saveBtnTextColor : colors.darkGrey,
                fontSize: 14,
              }}
            >
              {dateOfBirth
                ? dateOfBirth.toLocaleDateString("en-GB")
                : "Date of Birth (DD/MM/YYYY)"}
            </Text>
          </Pressable>

          {showPicker && (
            <DateTimePicker
              value={dateOfBirth ?? new Date(2000, 0, 1)}
              mode="date"
              display={Platform.OS === "ios" ? "spinner" : "default"}
              maximumDate={new Date()}
              onChange={(_, selectedDate) => {
                setShowPicker(false);
                if (selectedDate) {
                  setDateOfBirth(selectedDate);
                  setDateOfBirthError("");
                }
              }}
            />
          )}

          {dateOfBirthError ? (
            <Text style={styles.errorText}>{dateOfBirthError}</Text>
          ) : null}

          <PronounPicker value={pronouns} onChange={setPronouns} />

          <TextInput
            style={styles.input}
            placeholder="Email"
            placeholderTextColor={colors.darkGrey}
            keyboardType="email-address"
            value={email}
            onChangeText={(text) => {
            setEmail(text);
            setEmailTouched(true);
            }}
            autoCapitalize="none"
          />

        {emailTouched && !validateEmail(email) && (
          <Text style={[styles.passwordHint, styles.hintInvalid]}>
           Email must include @ and . with no spaces
          </Text>
        )}
          <TextInput
            style={styles.input}
            placeholder="Password"
            placeholderTextColor={colors.darkGrey}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
          <PasswordStrengthHint password={password} />

          <TextInput
            style={styles.input}
            placeholder="Confirm Password"
            placeholderTextColor={colors.darkGrey}
            secureTextEntry
            value={confirmPassword}
            onChangeText={(text) => {
              setConfirmPassword(text);
              setConfirmPasswordTouched(true);
            }}
          />

          {confirmPasswordTouched && !passwordsMatch ? (
            <Text style={[styles.passwordHint, styles.hintInvalid]}>
              Passwords do not match
            </Text>
          ) : null}

          <View style={styles.checkboxRow}>
            <TouchableOpacity
              onPress={() => setAgreed(!agreed)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: agreed }}
            >
              <Ionicons
                name={agreed ? "checkbox" : "square-outline"}
                size={20}
                color={colors.primary}
              />
            </TouchableOpacity>

            <Text style={styles.checkboxText}>
              I agree to GMA's {renderLegalLink("termsAndConditions")} and{" "}
              {renderLegalLink("privacyPolicy")}.
            </Text>
          </View>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={handleSubmit}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color={colors.textOnPrimary} />
            ) : (
              <Text style={styles.primaryButtonText}>Register</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity onPress={onLoginPress}>
            <Text style={styles.redirectionText}>
              Already have an account? Log in
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.primary,
  },

  // Vignette overlay fills the entire screen and is positioned absolutely
  vignetteWrapper: {
    ...StyleSheet.absoluteFillObject,
  },

  logoContainer: {
    alignItems: "center",
    marginTop: 28,
    marginBottom: 18,
  },

  logo: {
    width: 190,
    height: 105,
  },

  formScrollContent: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "flex-start",
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 32,
  },

  registerBox: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: colors.background,
    borderRadius: 12,
    paddingTop: 40,
    paddingHorizontal: 24,
    paddingBottom: 30,
    alignItems: "center",
    elevation: 5,
    marginBottom: 30,
  },

  title: {
    fontSize: 32,
    fontWeight: "800",
    color: colors.textOnPrimary,
    marginBottom: 32,
    textAlign: "center",
  },

  input: {
    width: "100%",
    backgroundColor: colors.textOnPrimary,
    borderWidth: 1,
    borderColor: colors.lightGrey,
    elevation: 2,
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    minHeight: 48,
  },

  primaryButton: {
    backgroundColor: colors.primary,
    width: "100%",
    height: 48,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 10,
  },

  primaryButtonText: {
    color: colors.textOnPrimary,
    fontSize: 16,
    fontWeight: "600",
  },

  errorText: {
    color: "#B00020",
    fontSize: 13,
    marginTop: -6,
    marginBottom: 12,
    marginLeft: 2,
    alignSelf: "flex-start",
  },

  redirectionText: {
    marginTop: 16,
    color: colors.saveBtnTextColor,
    textDecorationLine: "underline",
    fontSize: 14,
    textAlign: "center",
    fontWeight: "500",
  },

  passwordHint: {
    fontSize: 12,
    marginBottom: 12,
    marginTop: -8,
    alignSelf: "flex-start",
  },

  hintValid: {
    color: "green",
    alignSelf: "flex-start",
  },

  hintInvalid: {
    color: colors.primary,
    alignSelf: "flex-start",
  },

  checkboxRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    margin: 10,
    gap: 10,
  },

  checkbox: {
    width: 20,
    height: 20,
    borderWidth: 1.5,
    borderColor: colors.saveBtnTextColor,
    borderRadius: 4,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 8,
  },

  checkboxChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },

  checkboxText: {
    flex: 1,
    fontSize: 13,
    color: colors.saveBtnTextColor,
  },

  linkText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: "600",
    textDecorationLine: "underline",
  },

  linkTextUnavailable: {
    color: colors.darkGrey,
    fontSize: 13,
    fontWeight: "500",
    textDecorationLine: "none",
  },

  unavailableHint: {
    color: colors.darkGrey,
    fontSize: 12,
    fontStyle: "italic",
    fontWeight: "400",
  },
});