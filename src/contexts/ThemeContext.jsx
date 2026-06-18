import React, { createContext, useState } from "react";
import { STATUS_COLORS } from "../utils/constants";

export const ThemeContext = createContext(null);

export const ThemeProvider = ({ children }) => {
  const [theme, setTheme] = useState("dark");
  const [bgShadersEnabled, setBgShadersEnabled] = useState(true);

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        toggleTheme,
        bgShadersEnabled,
        setBgShadersEnabled,
        statusColors: STATUS_COLORS,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};
