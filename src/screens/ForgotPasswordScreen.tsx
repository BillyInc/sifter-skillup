/** Email/code/password reset flow for the login screen. */
import React, { useEffect, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Brand } from "@/theme";
import { SifterButton } from "@/components/ui";
import { API } from "@/lib/api";
import { withClaimCode } from "@/lib/claimLink";
import { AuthScaffold, AuthField, AuthHeading, ErrorNote } from "./auth/authShared";

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { claim } = useLocalSearchParams<{ claim?: string | string[] }>();
  const signInHref = withClaimCode("/(auth)/sign-in", claim) as any;
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const requestCode = async () => {
    if (busy) return;
    setError("");
    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }
    setBusy(true);
    try {
      const result = await API.requestPasswordResetCode(email.trim());
      setDevCode(result.devCode ?? "");
      setSent(true);
      setCooldown(60);
    } catch (e: any) {
      setError(e?.message || "Could not send a reset code.");
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (busy) return;
    setError("");
    if (!code.trim()) {
      setError("Enter the reset code.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await API.confirmPasswordReset(email.trim(), code.trim(), password);
      router.replace(signInHref);
    } catch (e: any) {
      const message = String(e?.message || "");
      setError(/invalid reset code/i.test(message) ? "That code is not correct. Check it and try again." : message || "Could not reset your password.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthScaffold>
      {!sent ? (
        <>
          <AuthHeading title="Reset your password" body="Enter your email and we will send you a reset code." onBack={() => router.replace(signInHref)} />
          <AuthField label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" placeholder="you@example.com" autoFocus onSubmit={requestCode} />
          <ErrorNote message={error} />
          <SifterButton label="Send reset code" onPress={requestCode} loading={busy} variant="track" color={Brand.primary} size="lg" fullWidth />
        </>
      ) : (
        <>
          <AuthHeading title="Choose a new password" body={`Enter the code sent to ${email}.`} onBack={() => router.replace(signInHref)} backLabel="Back to log in" />
          <AuthField label="Reset code" value={code} onChangeText={setCode} keyboardType="number-pad" placeholder="123456" autoFocus hint={devCode ? `Development code: ${devCode}` : "Enter the code from your email"} onSubmit={confirm} />
          <AuthField label="New password" value={password} onChangeText={setPassword} secure hint="At least 6 characters" onSubmit={confirm} />
          <AuthField label="Confirm new password" value={confirmPassword} onChangeText={setConfirmPassword} secure onSubmit={confirm} />
          <ErrorNote message={error} />
          <SifterButton label="Set new password" onPress={confirm} loading={busy} variant="track" color={Brand.primary} size="lg" fullWidth />
          <SifterButton label={cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"} onPress={requestCode} disabled={cooldown > 0 || busy} variant="ghost" size="lg" fullWidth />
        </>
      )}
    </AuthScaffold>
  );
}
