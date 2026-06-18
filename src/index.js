import React from "react";
import ReactDOM from "react-dom/client";
import PagerApp from "./PagerApp";
import "./index.css";
import ErrorBoundary from "./components/ErrorBoundary";

import { GoogleOAuthProvider } from '@react-oauth/google';

const googleClientId = process.env.REACT_APP_GOOGLE_CLIENT_ID;

const root = ReactDOM.createRoot(document.getElementById("root"));

if (!googleClientId) {
  root.render(
    <div style={{ 
      color: "#ff4d4d", 
      backgroundColor: "#121214", 
      height: "100vh", 
      display: "flex", 
      flexDirection: "column", 
      justifyContent: "center", 
      alignItems: "center", 
      fontFamily: "sans-serif",
      textAlign: "center",
      padding: "20px"
    }}>
      <h2 style={{ marginBottom: "10px" }}>Configuration Error</h2>
      <p style={{ color: "#a0a0a5", maxWidth: "500px", lineHeight: "1.5" }}>
        The frontend build is missing the <code>REACT_APP_GOOGLE_CLIENT_ID</code> environment variable. 
        Please configure this variable in your hosting dashboard (Vercel) and trigger a redeploy.
      </p>
    </div>
  );
} else {
  root.render(
    <React.StrictMode>
      <ErrorBoundary>
        <GoogleOAuthProvider clientId={googleClientId}>
          <PagerApp />
        </GoogleOAuthProvider>
      </ErrorBoundary>
    </React.StrictMode>
  );
}
