import React, { useEffect, useMemo, useState } from "react";
import { BellRing, Siren } from "lucide-react";
import { useStore } from "../../contexts/AppStore";
import { Button, EmptyState, Spinner } from "../../components/ui/primitives";
import { AppHeader } from "../AppHeader";
import { useUI } from "../UIContext";
import { PageCard } from "./PageCard";

export function AlertsView() {
  const { state, loadPages } = useStore();
  const { openPageComposer } = useUI();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadPages().catch(() => {}).finally(() => setLoading(false));
  }, [loadPages]);

  const { open, history } = useMemo(() => {
    const all = Object.values(state.pages).sort((a, b) => b.created_at.localeCompare(a.created_at));
    return {
      open: all.filter((p) => ["active", "unanswered", "acknowledged"].includes(p.status)),
      history: all.filter((p) => p.status === "resolved").slice(0, 40),
    };
  }, [state.pages]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppHeader actions={<Button size="sm" variant="danger" icon={Siren} onClick={() => openPageComposer({})}>New page</Button>}>
        <BellRing className="h-5 w-5 text-zinc-500" />
        <span className="text-[15px] font-semibold text-white">Alerts</span>
      </AppHeader>
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        <div className="mx-auto max-w-3xl space-y-8 px-4 py-6 sm:px-6">
          <section>
            <h2 className="mb-3 text-xs font-bold uppercase tracking-[0.1em] text-zinc-500">Open pages</h2>
            {loading && open.length === 0 ? (
              <div className="flex justify-center py-8"><Spinner /></div>
            ) : open.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10">
                <EmptyState icon={BellRing} title="All quiet">
                  No open pages. When something needs attention, send a page and everyone's devices will ring.
                </EmptyState>
              </div>
            ) : (
              <div className="space-y-3">{open.map((p) => <PageCard key={p.id} page={p} />)}</div>
            )}
          </section>
          {history.length > 0 && (
            <section>
              <h2 className="mb-3 text-xs font-bold uppercase tracking-[0.1em] text-zinc-500">Recently resolved</h2>
              <div className="space-y-2 opacity-80">{history.map((p) => <PageCard key={p.id} page={p} compact />)}</div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
