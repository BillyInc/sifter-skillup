import React from "react";
import { render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "../theme";
import { AdmissionEntryCard } from "./ExploreScreen";
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));

const renderCard = (props: { undergraduate: boolean; graduate?: boolean; professional?: boolean; isGuest?: boolean }) =>
  render(
    <ThemeProvider>
      <AdmissionEntryCard isGuest={Boolean(props.isGuest)} undergraduate={props.undergraduate} graduate={props.graduate} professional={props.professional} onPress={() => undefined} />
    </ThemeProvider>,
  );

describe("Explore entry card by user type", () => {
  it("treats a graduate's programme as completed background, with no admission push or promise", () => {
    renderCard({ undergraduate: false, graduate: true });
    expect(screen.getByText("MY PROGRAMME")).toBeTruthy();
    expect(screen.getByText("Explore the programme I completed")).toBeTruthy();
    expect(screen.getByText(/not guaranteed outcomes/)).toBeTruthy();
    expect(screen.queryByText(/Start matching|university and programme|Find a programme and university/i)).toBeNull();
  });

  it("keeps the undergraduate and default copy", () => {
    renderCard({ undergraduate: true });
    expect(screen.getByText("I’m studying this programme")).toBeTruthy();
  });

  it("keeps the admission copy for everyone else", () => {
    renderCard({ undergraduate: false });
    expect(screen.getByText("Find a programme and university")).toBeTruthy();
  });

  it("gives a professional their own start from current work, with no admission copy or promise", () => {
    renderCard({ undergraduate: false, professional: true });
    expect(screen.getByText("MY WORK")).toBeTruthy();
    expect(screen.getByText("Explore roles and fields")).toBeTruthy();
    expect(screen.getByText(/not a recommendation or a promise/)).toBeTruthy();
    expect(screen.queryByText(/Start matching|Find a programme and university|PROGRAMME \+ UNIVERSITY/i)).toBeNull();
  });

  it("does not show the professional card to a guest", () => {
    renderCard({ undergraduate: false, professional: true, isGuest: true });
    expect(screen.queryByText("MY WORK")).toBeNull();
    expect(screen.getByText(/Create account to start/)).toBeTruthy();
  });
});
