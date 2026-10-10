import React, { createContext, useCallback, useContext, useMemo, useState } from "react";

const UIContext = createContext(null);

/** Global overlays (modals/drawers) so any component can open them. */
export function UIProvider({ children }) {
  const [pageComposer, setPageComposer] = useState(null);
  const [settings, setSettings] = useState(null);
  const [profile, setProfile] = useState(null);
  const [newDm, setNewDm] = useState(false);
  const [incidentComposer, setIncidentComposer] = useState(false);
  const [drawer, setDrawer] = useState(null);

  const openPageComposer = useCallback((opts = {}) => setPageComposer(opts), []);
  const openSettings = useCallback((tab = "account") => setSettings(tab), []);
  const openProfile = useCallback((userId) => setProfile(userId), []);

  const value = useMemo(() => ({
    pageComposer, openPageComposer, closePageComposer: () => setPageComposer(null),
    settings, openSettings, closeSettings: () => setSettings(null),
    profile, openProfile, closeProfile: () => setProfile(null),
    newDm, openNewDm: () => setNewDm(true), closeNewDm: () => setNewDm(false),
    incidentComposer, openIncidentComposer: () => setIncidentComposer(true), closeIncidentComposer: () => setIncidentComposer(false),
    drawer, openDrawer: setDrawer, closeDrawer: () => setDrawer(null),
  }), [pageComposer, openPageComposer, settings, openSettings, profile, openProfile, newDm, incidentComposer, drawer]);

  return <UIContext.Provider value={value}>{children}</UIContext.Provider>;
}

export function useUI() {
  const ctx = useContext(UIContext);
  if (!ctx) throw new Error("useUI must be used inside UIProvider");
  return ctx;
}
