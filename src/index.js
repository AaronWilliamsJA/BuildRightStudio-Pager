import React from "react";
import ReactDOM from "react-dom/client";
import PagerApp from "./PagerApp";
import "./index.css";

import { GoogleOAuthProvider } from '@react-oauth/google';

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <GoogleOAuthProvider clientId="949986432538-jmrfuigt2s71tn430qpdes4pm9529opf.apps.googleusercontent.com">
      <PagerApp />
    </GoogleOAuthProvider>
  </React.StrictMode>
);
