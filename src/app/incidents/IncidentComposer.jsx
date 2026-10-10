import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ClipboardList } from "lucide-react";
import { useStore } from "../../contexts/AppStore";
import { useToast } from "../../contexts/ToastContext";
import { Button, Field, Input, Modal, Switch, Textarea } from "../../components/ui/primitives";
import { cn } from "../../lib/utils";
import { PRIORITY_META } from "../../lib/format";
import { api } from "../../lib/api";
import { UserPicker } from "../UserPicker";
import { useUI } from "../UIContext";

export function IncidentComposer() {
  const { incidentComposer, closeIncidentComposer } = useUI();
  const { dispatch } = useStore();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ title: "", description: "", priority: "high", location: "", assignee_ids: [], page: true });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (incidentComposer) setForm({ title: "", description: "", priority: "high", location: "", assignee_ids: [], page: true });
  }, [incidentComposer]);

  useEffect(() => {
    setForm((f) => ({ ...f, page: ["critical", "high"].includes(f.priority) }));
  }, [form.priority]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e?.target ? e.target.value : e }));

  const submit = async () => {
    if (form.title.trim().length < 3) {
      toast({ type: "warning", title: "Add a title", description: "At least 3 characters." });
      return;
    }
    setSaving(true);
    try {
      const incident = await api.post("/incidents", form);
      dispatch({ type: "incident", incident });
      if (incident.page_error) toast({ type: "warning", title: "Incident created, page not sent", description: incident.page_error });
      else toast({ type: "success", title: `Incident #${incident.id} opened`, description: form.page ? "Assignees are being paged." : undefined });
      closeIncidentComposer();
      navigate(`/app/incidents/${incident.id}`);
    } catch (err) {
      toast({ type: "destructive", title: "Couldn't create incident", description: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={incidentComposer}
      onClose={closeIncidentComposer}
      title="Open an incident"
      description="Track an issue from report to resolution with a shared timeline."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={closeIncidentComposer}>Cancel</Button>
          <Button icon={ClipboardList} loading={saving} onClick={submit}>Create incident</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" className="sm:col-span-2">
          <Input value={form.title} onChange={set("title")} maxLength={140} placeholder="e.g. Game server unreachable" />
        </Field>
        <Field label="Priority" className="sm:col-span-2">
          <div className="grid grid-cols-4 gap-2">
            {Object.entries(PRIORITY_META).map(([key, meta]) => (
              <button
                key={key}
                type="button"
                onClick={() => setForm((f) => ({ ...f, priority: key }))}
                className={cn("flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-semibold transition",
                  form.priority === key ? meta.cls : "border-white/10 text-zinc-400 hover:bg-white/[0.04]")}
              >
                <span className={cn("h-2 w-2 rounded-full", meta.dot)} /> {meta.label}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Details" className="sm:col-span-2">
          <Textarea rows={4} value={form.description} onChange={set("description")} maxLength={4000} placeholder="What happened? What's the impact?" />
        </Field>
        <Field label="Location (optional)">
          <Input value={form.location} onChange={set("location")} maxLength={200} placeholder="Server, room, map grid…" />
        </Field>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/20 px-3 py-2 sm:mt-6">
          <div>
            <div className="text-sm font-semibold text-white">Page assignees now</div>
            <div className="text-xs text-zinc-500">Everyone, if nobody is assigned</div>
          </div>
          <Switch checked={form.page} onChange={(v) => setForm((f) => ({ ...f, page: v }))} label="Page assignees now" />
        </div>
        <Field label={`Assignees (${form.assignee_ids.length})`} className="sm:col-span-2">
          <UserPicker selected={form.assignee_ids} onChange={(ids) => setForm((f) => ({ ...f, assignee_ids: ids }))} excludeMe={false} maxHeight={200} />
        </Field>
      </div>
    </Modal>
  );
}
