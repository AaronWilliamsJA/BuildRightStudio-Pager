import React from "react";
import { Menu, Users } from "lucide-react";
import { IconButton } from "../components/ui/primitives";
import { useUI } from "./UIContext";

export function AppHeader({ children, actions, showMembersToggle = false, onToggleMembers, membersOpen }) {
  const { openDrawer } = useUI();
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-white/5 bg-[#0d0d10]/80 px-2 backdrop-blur-xl sm:px-4">
      <IconButton label="Open navigation" className="lg:hidden" onClick={() => openDrawer("nav")}>
        <Menu className="h-5 w-5" />
      </IconButton>
      <div className="flex min-w-0 flex-1 items-center gap-2">{children}</div>
      <div className="flex shrink-0 items-center gap-1">
        {actions}
        {showMembersToggle && (
          <>
            <IconButton label="Members" className="hidden xl:inline-flex" active={membersOpen} onClick={onToggleMembers}>
              <Users className="h-5 w-5" />
            </IconButton>
            <IconButton label="Members" className="xl:hidden" onClick={() => openDrawer("members")}>
              <Users className="h-5 w-5" />
            </IconButton>
          </>
        )}
      </div>
    </header>
  );
}
