import React from "react";
import { StyleSheet, Text } from "react-native";
import { CompassFonts, FontSize, useTheme } from "@/theme";

function Unavailable({ message }: { message: string }) {
  const { colors } = useTheme();
  return <Text style={[styles.text, CompassFonts.body, { color: colors.textRole.muted }]}>{message}</Text>;
}

/** Keeps a row or section that cannot be drawn from taking the whole page down. */
export class RowBoundary extends React.Component<{ message: string; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    // The kind of error only: its text could hold the learner's own words.
    console.error("RowBoundary:", error.name);
  }

  componentDidUpdate(previous: { children: React.ReactNode }) {
    // New data may be fine, so try again with it.
    if (this.state.failed && previous.children !== this.props.children) this.setState({ failed: false });
  }

  render() {
    return this.state.failed ? <Unavailable message={this.props.message} /> : this.props.children;
  }
}

const styles = StyleSheet.create({ text: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.4 } });
