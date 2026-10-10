import React, { useEffect, useState } from "react";
import { Hash, Volume2 } from "lucide-react";
import { useToast } from "../../contexts/ToastContext";
import { Button, Field, Input, Modal } from "../../components/ui/primitives";
import { api } from "../../lib/api";

export function CreateChannelModal({ kind, onClose }) {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (kind) {
      setName("");
      setTopic("");
    }
  }, [kind]);

  const submit = async () => {
    setSaving(true);
    try {
      await api.post("/admin/channels", { name, kind, topic: topic || null });
      toast({ type: "success", title: "Channel created" });
      onClose();
    } catch (err) {
      toast({ type: "destructive", title: "Couldn't create channel", description: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(kind)}
      onClose={onClose}
      title={kind === "voice" ? "Create voice channel" : "Create text channel"}
      size="sm"
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button loading={saving} disabled={!name.trim()} onClick={submit}>Create</Button>
      </>}
    >
      <div className="space-y-4">
        <Field label="Name">
          <div className="relative">
            {kind === "voice"
              ? <Volume2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              : <Hash className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />}
            <Input className="pl-9" value={name} maxLength={32} onChange={(e) => setName(e.target.value)}
              placeholder={kind === "voice" ? "Squad comms" : "night-shift"}
              onKeyDown={(e) => e.key === "Enter" && name.trim() && submit()} />
          </div>
        </Field>
        {kind === "text" && (
          <Field label="Topic (optional)">
            <Input value={topic} maxLength={200} onChange={(e) => setTopic(e.target.value)} placeholder="What's this channel for?" />
          </Field>
        )}
      </div>
    </Modal>
  );
}
