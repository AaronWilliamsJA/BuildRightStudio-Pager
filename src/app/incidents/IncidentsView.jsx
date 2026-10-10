import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ClipboardList, MessageSquare, Plus } from "lucide-react";
import { useStore } from "../../contexts/AppStore";
import { Avatar, Button, EmptyState, Spinner } from "../../components/ui/primitives";
import { cn } from "../../lib/utils";
import { INCIDENT_STATUS_META, PRIORITY_META, relativeTime } from "../../lib/format";
import { AppHeader } from "../AppHeader";
import { useUI } from "../UIContext";
import { IncidentDetail } from "./IncidentDetail";

const FILTERS = [
  { id: "active", label: "Active" },
  { id: "resolved", label: "Resolved" },
  { id: "all", label: "All" },
];
const PRIORITY_ORDER = ["critical", "high", "medium", "low"];

export function IncidentsView() {
  const { incidentId } = useParams();
  const navigate = useNavigate();
  const { state, loadIncidents } = useStore();
  const { openIncidentComposer } = useUI();
  const [filter, setFilter] = useState("active");
  const [loading, setLoading] = useState(true);
  const selected = incidentId ? Number(incidentId) : null;

  useEffect(() => {
    setLoading(true);
    loadIncidents(filter === "all" ? "" : filter).catch(() => {}).finally(() => setLoading(false));
  }, [filter, loadIncidents]);

  const list = useMemo(() => {
    return Object.values(state.incidents)
      .filter((i) => (filter === "active" ? i.status !== "resolved" : filter === "resolved" ? i.status === "resolved" : true))
      .sort((a, b) =>
        Number(a.status === "resolved") - Number(b.status === "resolved") ||
        PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority) ||
        b.id - a.id
      );
  }, [state.incidents, filter]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppHeader actions={<Button size="sm" icon={Plus} onClick={openIncidentComposer}>New incident</Button>}>
        <ClipboardList className="h-5 w-5 text-zinc-500" />
        <span className="text-[15px] font-semibold text-white">Incidents</span>
      </AppHeader>
      <div className="flex min-h-0 flex-1">
        <div className={cn("flex min-h-0 w-full flex-col border-r border-white/5 lg:w-[380px] lg:shrink-0", selected && "hidden lg:flex")}>
          <div className="flex gap-1 p-3">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={cn("rounded-lg px-3 py-1.5 text-xs font-semibold transition", filter === f.id ? "bg-white/10 text-white" : "text-zinc-400 hover:text-white")}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto px-3 pb-4 custom-scrollbar">
            {loading && list.length === 0 && <div className="flex justify-center py-8"><Spinner /></div>}
            {!loading && list.length === 0 && (
              <EmptyState icon={ClipboardList} title={filter === "resolved" ? "Nothing resolved yet" : "No active incidents"}
                action={filter !== "resolved" && <Button size="sm" icon={Plus} onClick={openIncidentComposer}>Open an incident</Button>}>
                Incidents give an issue an owner, a status and a shared timeline.
              </EmptyState>
            )}
            {list.map((i) => {
              const p = PRIORITY_META[i.priority];
              const s = INCIDENT_STATUS_META[i.status];
              return (
                <button
                  key={i.id}
                  type="button"
                  onClick={() => navigate(`/app/incidents/${i.id}`)}
                  className={cn(
                    "relative w-full overflow-hidden rounded-2xl border p-3.5 text-left transition",
                    selected === i.id ? "border-cyan-400/40 bg-cyan-400/[0.06]" : "border-white/[0.07] bg-white/[0.02] hover:bg-white/[0.04]"
                  )}
                >
                  <span className={cn("absolute inset-y-0 left-0 w-1", p.dot)} />
                  <div className="flex items-center gap-2 pl-1 text-[11px]">
                    <span className="font-semibold text-zinc-500">#{i.id}</span>
                    <span className={cn("rounded-full border px-1.5 py-px font-semibold", p.cls)}>{p.label}</span>
                    <span className={cn("rounded-full border px-1.5 py-px font-semibold", s.cls)}>{s.label}</span>
                    <span className="ml-auto text-zinc-500">{relativeTime(i.updated_at)}</span>
                  </div>
                  <div className="mt-1.5 line-clamp-2 pl-1 text-sm font-semibold text-white">{i.title}</div>
                  <div className="mt-2 flex items-center gap-2 pl-1">
                    <div className="flex -space-x-1.5">
                      {i.assignee_ids.slice(0, 4).map((uid) => <Avatar key={uid} user={state.users[uid]} size={20} showStatus={false} className="ring-2 ring-[#0d0d10] rounded-full" />)}
                    </div>
                    {i.comment_count > 0 && (
                      <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-zinc-500"><MessageSquare className="h-3 w-3" />{i.comment_count}</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
        <div className={cn("min-h-0 flex-1 flex-col", selected ? "flex" : "hidden lg:flex")}>
          {selected ? (
            <IncidentDetail key={selected} id={selected} onBack={() => navigate("/app/incidents")} />
          ) : (
            <div className="flex flex-1 items-center justify-center">
              <EmptyState icon={ClipboardList} title="Select an incident">Pick one from the list to see its timeline.</EmptyState>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
