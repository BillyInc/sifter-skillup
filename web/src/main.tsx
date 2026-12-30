import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { WebApp } from "./WebApp";
import { WebErrorBoundary } from "./WebErrorBoundary";
import "./fonts.css";
import "./styles.css";
// Class rules shared with the Expo web export (admin shell, skip link, tokens).
import "../../src/styles/sharedWebStyles.web";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <WebErrorBoundary>
      <WebApp />
    </WebErrorBoundary>
  </StrictMode>,
);
