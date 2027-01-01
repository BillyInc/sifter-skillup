import { fireEvent, screen } from "@testing-library/react-native";

/** Opens the closed lines of a detail page, as a reader does to get the full detail. */
export function openDetailLines() {
  for (const button of screen.queryAllByRole("button", { name: /^(More about |See what to learn$)/ })) fireEvent.press(button);
}
