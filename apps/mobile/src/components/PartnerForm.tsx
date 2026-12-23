import Animated from "react-native-reanimated";
import { enterPanel } from "./Motion";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { applyForPartnership, partnerFields, type PartnerRole } from "@omino/shared";
import { API_URL } from "@/lib/api";

export function PartnerForm({ role }: { role: PartnerRole }) {
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await applyForPartnership(API_URL, role, fields);
      setFields({});
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit application.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.card}>
      {!submitted && <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} disabled={busy}
        onPress={() => { setOpen(!open); setError(""); setFields({}); }}>
        <Text style={styles.title}>{open ? "Close application" : role === "merchant" ? "Register your store" : "Apply to deliver"}</Text>
      </Pressable>}
      {submitted ? <Text accessibilityLiveRegion="polite">Application received. Sign in after an OMINO admin approves your application.</Text> : open && (
        <Animated.View entering={enterPanel} style={{ gap: 12 }}>
          <Text>We’ll review your application before you can sign in.</Text>
          {partnerFields(role).map(([field, label]) => (
            <View key={field}>
              <Text style={styles.label}>{label}</Text>
              <TextInput accessibilityLabel={label} style={styles.input} editable={!busy}
                value={fields[field] ?? ""} autoCorrect={false} autoCapitalize="none"
                keyboardType={field === "email" ? "email-address" : ["phone", "pincode"].includes(field) ? "number-pad" : "default"}
                secureTextEntry={field === "password"}
                onChangeText={text => setFields(current => ({ ...current, [field]: text }))} />
            </View>
          ))}
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          <Pressable accessibilityRole="button" disabled={busy} style={styles.submit} onPress={submit}>
            <Text style={styles.action}>{busy ? "Sending…" : "Submit for approval"}</Text>
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: "#F2EFFF", padding: 18, borderRadius: 18, gap: 14, marginTop: 14, width: "100%" },
  title: { fontWeight: "800", color: "#5141C5", fontSize: 16, textAlign: "center", paddingVertical: 6 },
  label: { fontSize: 13, fontWeight: "600", color: "#292245", marginBottom: 5 },
  input: { backgroundColor: "white", borderRadius: 10, padding: 12, color: "#17152B", fontSize: 16 },
  error: { color: "#A31131" },
  submit: { borderRadius: 12, backgroundColor: "#5141C5", padding: 15 },
  action: { textAlign: "center", color: "white", fontWeight: "800" },
});
