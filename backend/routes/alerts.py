"""Pages (alerts), incidents, voice tokens and push subscriptions."""
from typing import List, Optional

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, Field

from backend.core import config
from backend.core.deps import Principal, current_user, http_error
from backend.core.hub import hub
from backend.core.net import client_ip, user_agent
from backend.core.ratelimit import BROADCAST_LIMITER, EMERGENCY_LIMITER
from backend.core.security import decode_scoped_token
from backend.services import audit, channels as channels_svc, incidents as incidents_svc, notify
from backend.services import pages as pages_svc, push as push_svc, voice as voice_svc
from backend.services import users as users_svc
from backend.services.incidents import IncidentError
from backend.services.pages import PageError

router = APIRouter()


# ------------------------------------------------------------------ models
class PageCreate(BaseModel):
    kind: str = Field("emergency", max_length=20)
    message: str = Field(..., max_length=1000)
    target_ids: List[str] = Field(default_factory=list, max_length=200)
    incident_id: Optional[int] = None


class AckTokenRequest(BaseModel):
    token: str = Field(..., max_length=4096)


class IncidentCreate(BaseModel):
    title: str = Field(..., max_length=200)
    description: Optional[str] = Field(None, max_length=8000)
    priority: str = Field("medium", max_length=20)
    location: Optional[str] = Field(None, max_length=400)
    assignee_ids: List[str] = Field(default_factory=list, max_length=100)
    page: Optional[bool] = None


class IncidentUpdate(BaseModel):
    title: Optional[str] = Field(None, max_length=200)
    description: Optional[str] = Field(None, max_length=8000)
    priority: Optional[str] = Field(None, max_length=20)
    status: Optional[str] = Field(None, max_length=20)
    location: Optional[str] = Field(None, max_length=400)
    assignee_ids: Optional[List[str]] = Field(None, max_length=100)


class CommentCreate(BaseModel):
    body: str = Field(..., max_length=4000)


class PushSubscription(BaseModel):
    endpoint: str = Field(..., max_length=2000)
    keys: dict


# ------------------------------------------------------------------ pages
def _sender_name(page: dict) -> str:
    sender = users_svc.get(page["sender_id"]) if page.get("sender_id") else None
    return (sender.get("display_name") or sender["username"]) if sender else "System"


def dispatch_page(page: dict, sender: dict, ip: Optional[str]):
    """Broadcast a new page in realtime and fan out to push/webhooks."""
    data = pages_svc.serialize(page, [])
    hub.emit_threadsafe("PAGE_CREATE", data)
    recipients = pages_svc.recipients(page)
    audit.log(sender, "Page Sent", ip, f"{page['kind']} page to "
              f"{'everyone' if not page['target_ids'] else ', '.join(r['username'] for r in recipients)}: "
              f"{page['message'][:120]}")
    hub.spawn_threadsafe(notify.deliver_page, page, sender.get("display_name") or sender["username"], recipients)
    return data


@router.get("/pages")
def list_pages(open_only: bool = False, limit: int = Query(50, ge=1, le=200), user: Principal = Depends(current_user)):
    return {"pages": pages_svc.list_recent(limit, open_only)}


@router.post("/pages")
def create_page(body: PageCreate, request: Request, user: Principal = Depends(current_user)):
    limiter = BROADCAST_LIMITER if body.kind == "broadcast" else EMERGENCY_LIMITER
    if limiter.hit(user.id):
        raise http_error(429, "You've sent a lot of pages. Please wait a moment.", "rate_limited")
    try:
        pages_svc.check_cooldown(user, body.kind)
        if body.incident_id is not None and not incidents_svc.get(body.incident_id):
            raise PageError("Incident not found.", 404)
        page = pages_svc.create(user, body.kind, body.message, body.target_ids, body.incident_id)
    except PageError as exc:
        raise http_error(exc.status, exc.message, "page_error")
    if page.get("incident_id"):
        event = incidents_svc.record_page(page["incident_id"], user.id, str(page["id"]))
        hub.emit_threadsafe("INCIDENT_EVENT", incidents_svc.serialize_event(event))
    return dispatch_page(page, user, client_ip(request))


def _ack(page_id: str, user: dict, ip: Optional[str]) -> dict:
    try:
        page, newly, incident_id = pages_svc.acknowledge(page_id, user)
    except PageError as exc:
        raise http_error(exc.status, exc.message, "page_error")
    data = pages_svc.serialize(page)
    if newly:
        hub.emit_threadsafe("PAGE_UPDATE", data)
        audit.log(user, "Page Acknowledged", ip, f"Acknowledged page {data['id'][:8]}: {page['message'][:80]}")
    if incident_id:
        incident, events = incidents_svc.acknowledge_from_page(incident_id, user)
        if events:
            hub.emit_threadsafe("INCIDENT_UPDATE", incidents_svc.serialize(incident))
            for event in events:
                hub.emit_threadsafe("INCIDENT_EVENT", incidents_svc.serialize_event(event))
    return data


@router.post("/pages/{page_id}/ack")
def acknowledge_page(page_id: str, request: Request, user: Principal = Depends(current_user)):
    return _ack(page_id, user, client_ip(request))


@router.post("/pages/ack-token")
def acknowledge_with_token(body: AckTokenRequest, request: Request):
    """Used by the service worker's "Acknowledge" notification button (no session available there)."""
    claims = decode_scoped_token(body.token, "page_ack")
    if not claims:
        raise http_error(401, "This acknowledge link expired. Open the app to respond.", "invalid_token")
    user = users_svc.get(claims.get("sub"))
    if not user or user.get("is_banned"):
        raise http_error(403, "Account unavailable.", "forbidden")
    return _ack(claims.get("pid"), user, client_ip(request))


@router.post("/pages/{page_id}/resolve")
def resolve_page(page_id: str, request: Request, user: Principal = Depends(current_user)):
    try:
        page = pages_svc.resolve(page_id, user)
    except PageError as exc:
        raise http_error(exc.status, exc.message, "page_error")
    data = pages_svc.serialize(page)
    hub.emit_threadsafe("PAGE_UPDATE", data)
    audit.log(user, "Page Resolved", client_ip(request), f"Resolved page {data['id'][:8]}")
    return data


# ------------------------------------------------------------------ incidents
@router.get("/incidents")
def list_incidents(status: Optional[str] = None, limit: int = Query(100, ge=1, le=200),
                   user: Principal = Depends(current_user)):
    return {"incidents": incidents_svc.list_incidents(status, limit)}


@router.post("/incidents")
def create_incident(body: IncidentCreate, request: Request, user: Principal = Depends(current_user)):
    try:
        incident, events = incidents_svc.create(user, body.title, body.description, body.priority, body.location,
                                                body.assignee_ids)
    except IncidentError as exc:
        raise http_error(exc.status, exc.message, "incident_error")
    data = incidents_svc.serialize(incident)
    hub.emit_threadsafe("INCIDENT_CREATE", data)
    ip = client_ip(request)
    audit.log(user, "Incident Created", ip, f"#{incident['id']} [{incident['priority']}] {incident['title']}")

    should_page = body.page if body.page is not None else incident["priority"] in ("critical", "high")
    if should_page:
        try:
            page = pages_svc.create(user, "incident", notify.summary_for_incident(incident, None),
                                    data["assignee_ids"], incident["id"])
            event = incidents_svc.record_page(incident["id"], user.id, str(page["id"]))
            events.append(event)
            dispatch_page(page, user, ip)
        except PageError as exc:
            data["page_error"] = exc.message
    for event in events:
        hub.emit_threadsafe("INCIDENT_EVENT", incidents_svc.serialize_event(event))
    return data


@router.get("/incidents/{incident_id}")
def get_incident(incident_id: int, user: Principal = Depends(current_user)):
    incident = incidents_svc.get(incident_id)
    if not incident:
        raise http_error(404, "Incident not found.", "not_found")
    return {**incidents_svc.serialize(incident), "events": incidents_svc.events(incident["id"])}


@router.patch("/incidents/{incident_id}")
def update_incident(incident_id: int, body: IncidentUpdate, request: Request, user: Principal = Depends(current_user)):
    incident = incidents_svc.get(incident_id)
    if not incident:
        raise http_error(404, "Incident not found.", "not_found")
    try:
        updated, events = incidents_svc.update(incident, user, status=body.status, priority=body.priority,
                                               title=body.title, description=body.description,
                                               location=body.location, assignee_ids=body.assignee_ids)
    except IncidentError as exc:
        raise http_error(exc.status, exc.message, "incident_error")
    data = incidents_svc.serialize(updated)
    hub.emit_threadsafe("INCIDENT_UPDATE", data)
    for event in events:
        hub.emit_threadsafe("INCIDENT_EVENT", incidents_svc.serialize_event(event))
    if body.status and body.status != incident["status"]:
        audit.log(user, "Incident Updated", client_ip(request),
                  f"#{incident['id']} {incident['status']} -> {body.status}")
    return data


@router.post("/incidents/{incident_id}/comments")
def comment_incident(incident_id: int, body: CommentCreate, user: Principal = Depends(current_user)):
    incident = incidents_svc.get(incident_id)
    if not incident:
        raise http_error(404, "Incident not found.", "not_found")
    try:
        event = incidents_svc.comment(incident, user, body.body)
    except IncidentError as exc:
        raise http_error(exc.status, exc.message, "incident_error")
    data = incidents_svc.serialize_event(event)
    hub.emit_threadsafe("INCIDENT_EVENT", data)
    return data


# ------------------------------------------------------------------ voice
@router.post("/voice/{channel_id}/token")
def voice_token(channel_id: str, user: Principal = Depends(current_user)):
    if not config.VOICE_ENABLED:
        raise http_error(503, "Voice isn't configured yet. Add the LiveKit keys on the server.", "voice_disabled")
    channel = channels_svc.get(channel_id)
    if not channel or channel["kind"] != "voice":
        raise http_error(404, "Voice channel not found.", "not_found")
    return voice_svc.mint_token(user, channel)


# ------------------------------------------------------------------ push
@router.get("/push/public-key")
def push_public_key():
    return {"enabled": config.PUSH_ENABLED, "public_key": config.VAPID_PUBLIC_KEY if config.PUSH_ENABLED else None}


@router.post("/push/subscribe")
def push_subscribe(body: PushSubscription, request: Request, user: Principal = Depends(current_user)):
    if not config.PUSH_ENABLED:
        raise http_error(503, "Push notifications aren't configured on the server.", "push_disabled")
    p256dh, auth = body.keys.get("p256dh"), body.keys.get("auth")
    if not body.endpoint.startswith("https://") or not p256dh or not auth:
        raise http_error(400, "Invalid push subscription.", "invalid_subscription")
    push_svc.save_subscription(user.id, body.endpoint, str(p256dh)[:200], str(auth)[:100], user_agent(request))
    return {"ok": True}


@router.post("/push/unsubscribe")
def push_unsubscribe(body: PushSubscription, user: Principal = Depends(current_user)):
    push_svc.delete_subscription(user.id, body.endpoint)
    return {"ok": True}


@router.post("/push/test")
def push_test(user: Principal = Depends(current_user)):
    if not config.PUSH_ENABLED:
        raise http_error(503, "Push notifications aren't configured on the server.", "push_disabled")
    delivered = notify.deliver_test(user.id)
    return {"delivered": delivered}
