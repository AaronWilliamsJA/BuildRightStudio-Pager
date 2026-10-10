import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft, CheckCircle2, CircleDot, Flame, MapPin, MessageSquare, PlayCircle, Siren, Undo2, UserPlus, Users,
} from "lucide-react";
import { useStore } from "../../contexts/AppStore";
import { useToast } from "../../contexts/ToastContext";
import { Avatar, Button, Modal, Select, Spinner, Textarea } from "../../components/ui/primitives";
import { cn } from "../../lib/utils";
import { displayName, formatStamp, INCIDENT_STATUS_META, PRIORITY_META, relativeTime } from "../../lib/format";
import { api } from "../../lib/api";
import { UserPicker } from "../UserPicker";
import { useUI } from "../UIContext";

function describeEvent(event, users) {
  const d = event.data || {};
  switch (event.kind) {
    case "created":
      return "opened this incident";
    case "status":
      return `changed status to ${INCIDENT_STATUS_META[d.to]?.label || d.to}`;
    case "priority":
      return `set priority to ${PRIORITY_META[d.to]?.label || d.to}`;
    case "assigned":
      return d.assignee_ids?.length
        ? `assigned ${d.assignee_ids.map((id) => displayName(users[id])).join(", ")}`
        : "cleared assignees";
    case "paged":
      return event.user_id ? "paged responders" : "re-paged responders (no acknowledgement yet)";
    case "edited":
      return "edited the title";
    default:
      return event.kind;
  }
}

const EVENT_ICON = { created: Flame, status: CircleDot, priority: Flame, assigned: UserPlus, paged: Siren, edited: CircleDot };

export function IncidentDetail({ id, onBack }) {
  const { state, loadIncident, dispatch } = useStore();
  const { openPageComposer } = useUI();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [comment, setComment] = useState("");
  const [posting, setPosting] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [assignees, setAssignees] = useState([]);
  const endRef = useRef(null);
  const incident = state.incidents[id];
  const events = state.incidentEvents[id];

  useEffect(() => {
    setLoading(true);
    loadIncident(id)
      .catch((err) => toast({ type: "destructive", title: "Couldn't load incident", description: err.message }))
      .finally(() => setLoading(false));
  }, [id, loadIncident, toast]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [events?.length]);

  const patch = async (body) => {
    try {
      const updated = await api.patch(`/incidents/${id}`, body);
      dispatch({ type: "incident", incident: updated });
    } catch (err) {
      toast({ type: "destructive", title: "Update failed", description: err.message });
    }
  };

  const postComment = async () => {
    if (!comment.trim()) return;
    setPosting(true);
    try {
      const event = await api.post(`/incidents/${id}/comments`, { body: comment.trim() });
      dispatch({ type: "incidentEvent", event });
      setComment("");
    } catch (err) {
      toast({ type: "destructive", title: "Comment failed", description: err.message });
    } finally {
      setPosting(false);
    }
  };

  if (!incident) {
    return <div className="flex flex-1 items-center justify-center">{loading ? <Spinner /> : <p className="text-sm text-zinc-500">Incident not found.</p>}</div>;
  }

  const priority = PRIORITY_META[incident.priority];
  const status = INCIDENT_STATUS_META[incident.status];
  const nextActions = {
    open: [{ to: "acknowledged", label: "Acknowledge", icon: CheckCircle2, variant: "success" }, { to: "in_progress", label: "Start work", icon: PlayCircle, variant: "subtle" }],
    acknowledged: [{ to: "in_progress", label: "Start work", icon: PlayCircle, variant: "primary" }, { to: "resolved", label: "Resolve", icon: CheckCircle2, variant: "success" }],
    in_progress: [{ to: "resolved", label: "Resolve", icon: CheckCircle2, variant: "success" }],
    resolved: [{ to: "open", label: "Reopen", icon: Undo2, variant: "subtle" }],
  }[incident.status];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        <div className="mx-auto max-w-3xl px-4 py-5 sm:px-6">
          <button type="button" onClick={onBack} className="mb-4 inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-white lg:hidden">
            <ArrowLeft className="h-4 w-4" /> All incidents
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-zinc-500">#{incident.id}</span>
            <span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-semibold", priority.cls)}>{priority.label}</span>
            <span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-semibold", status.cls)}>{status.label}</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-white">{incident.title}</h1>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
            <span>Opened by {displayName(state.users[incident.created_by])} · {relativeTime(incident.created_at)}</span>
            {incident.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{incident.location}</span>}
          </div>
          {incident.description && <p className="mt-4 whitespace-pre-wrap rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 text-sm leading-relaxed text-zinc-200">{incident.description}</p>}

          <div className="mt-4 flex flex-wrap gap-2">
            {nextActions.map((a) => (
              <Button key={a.to} size="sm" variant={a.variant} icon={a.icon} onClick={() => patch({ status: a.to })}>{a.label}</Button>
            ))}
            <Button size="sm" variant="danger" icon={Siren} onClick={() => openPageComposer({ targetIds: incident.assignee_ids, incidentId: incident.id, message: `[${priority.label}] ${incident.title}` })}>
              Page
            </Button>
            <div className="ml-auto w-36">
              <Select value={incident.priority} onChange={(e) => patch({ priority: e.target.value })} aria-label="Priority" className="h-8 text-xs">
                {Object.entries(PRIORITY_META).map(([k, m]) => <option key={k} value={k}>{m.label} priority</option>)}
              </Select>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-white"><Users className="h-4 w-4 text-zinc-400" /> Assignees</span>
              <Button size="sm" variant="ghost" icon={UserPlus} onClick={() => { setAssignees(incident.assignee_ids); setAssigning(true); }}>Edit</Button>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {incident.assignee_ids.length === 0 && <span className="text-sm text-zinc-500">Nobody assigned yet.</span>}
              {incident.assignee_ids.map((uid) => (
                <span key={uid} className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.05] py-1 pl-1 pr-3 text-sm text-zinc-200">
                  <Avatar user={state.users[uid]} size={22} /> {displayName(state.users[uid])}
                </span>
              ))}
            </div>
          </div>

          <h2 className="mt-7 text-xs font-bold uppercase tracking-[0.1em] text-zinc-500">Timeline</h2>
          <ol className="relative mt-3 space-y-4 border-l border-white/10 pl-5">
            {(events || []).map((e) => {
              const user = state.users[e.user_id];
              const Icon = EVENT_ICON[e.kind] || MessageSquare;
              return (
                <li key={e.id} className="relative">
                  <span className="absolute -left-[31px] top-0.5 flex h-5 w-5 items-center justify-center rounded-full border border-white/10 bg-[#141418]">
                    {e.kind === "comment" ? <Avatar user={user} size={18} showStatus={false} /> : <Icon className="h-3 w-3 text-zinc-400" />}
                  </span>
                  {e.kind === "comment" ? (
                    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5">
                      <div className="text-xs text-zinc-400"><span className="font-semibold text-zinc-200">{displayName(user)}</span> · {formatStamp(e.created_at)}</div>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm text-zinc-100">{e.body}</p>
                    </div>
                  ) : (
                    <p className="text-sm text-zinc-400">
                      <span className="font-semibold text-zinc-200">{e.user_id ? displayName(user) : "System"}</span> {describeEvent(e, state.users)}
                      <span className="ml-2 text-xs text-zinc-600">{relativeTime(e.created_at)}</span>
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
          <div ref={endRef} />
        </div>
      </div>
      <div className="shrink-0 border-t border-white/5 px-4 py-3 pb-[max(env(safe-area-inset-bottom),12px)] sm:px-6">
        <div className="mx-auto flex max-w-3xl items-end gap-2">
          <Textarea
            rows={1}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                postComment();
              }
            }}
            placeholder="Add an update…"
            aria-label="Add an update"
          />
          <Button loading={posting} onClick={postComment}>Post</Button>
        </div>
      </div>

      <Modal
        open={assigning}
        onClose={() => setAssigning(false)}
        title="Assign responders"
        footer={<>
          <Button variant="ghost" onClick={() => setAssigning(false)}>Cancel</Button>
          <Button onClick={async () => { await patch({ assignee_ids: assignees }); setAssigning(false); }}>Save</Button>
        </>}
      >
        <UserPicker selected={assignees} onChange={setAssignees} excludeMe={false} />
      </Modal>
    </div>
  );
}
