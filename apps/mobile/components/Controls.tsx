import {
  Text,
  TextInput,
  Pressable,
  View,
  useColorScheme,
  type TextInputProps,
} from "react-native";
export function useTheme() {
  const dark = useColorScheme() === "dark";
  return dark
    ? {
        bg: "#151525",
        card: "#232339",
        text: "#f4f1ff",
        accent: "#ad9cff",
        line: "#424158",
      }
    : {
        bg: "#f6f6fc",
        card: "white",
        text: "#23213c",
        accent: "#644aca",
        line: "#dfdfeb",
      };
}
export function Label({
  children,
  big = false,
}: {
  children: React.ReactNode;
  big?: boolean;
}) {
  const c = useTheme();
  return (
    <Text
      style={{
        color: c.text,
        fontSize: big ? 22 : 16,
        fontWeight: big ? "700" : "400",
        marginVertical: 4,
      }}
    >
      {children}
    </Text>
  );
}
export function Card({ children }: { children: React.ReactNode }) {
  const c = useTheme();
  return (
    <View
      style={{ backgroundColor: c.card, padding: 16, borderRadius: 18, gap: 6 }}
    >
      {children}
    </View>
  );
}
export function Button({
  text,
  on,
  primary = false,
  disabled = false,
}: {
  text: string;
  on: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  const c = useTheme();
  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="button"
      onPress={on}
      style={({ pressed }) => ({
        backgroundColor: primary ? "#6348cc" : c.card,
        opacity: pressed || disabled ? 0.55 : 1,
        paddingVertical: 12,
        paddingHorizontal: 10,
        borderRadius: 12,
      })}
    >
      <Text
        style={{
          fontSize: 15,
          fontWeight: "600",
          textAlign: "center",
          color: primary ? "white" : c.accent,
        }}
      >
        {text}
      </Text>
    </Pressable>
  );
}
export function Input(props: TextInputProps) {
  const c = useTheme();
  return (
    <TextInput
      {...props}
      placeholderTextColor={c.accent}
      style={{
        backgroundColor: c.card,
        borderColor: c.line,
        borderWidth: 1,
        color: c.text,
        padding: 12,
        borderRadius: 12,
        fontSize: 16,
      }}
    />
  );
}
