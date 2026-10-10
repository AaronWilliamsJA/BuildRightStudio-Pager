"""End-to-end tests against a real Postgres: migration, auth, chat, alerts, incidents, admin."""
import os
import time
import uuid

import jwt
import pytest

STRONG = "Str0ng!Pass"


def register(client, username, role="Field Responder", admin_code=None):
    body = {"username": username, "email": f"{username}@example.com", "password": STRONG, "role": role}
    if admin_code:
        body["admin_code"] = admin_code
    r = client.post("/auth/register", json=body)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["status"] == "ok"
    return data


def auth(bundle):
    return {"Authorization": f"Bearer {bundle['access_token']}"}


def wait_for(ws, event, predicate=lambda d: True, limit=40):
    for _ in range(limit):
        frame = ws.receive_json()
        if frame.get("t") == event and predicate(frame.get("d")):
            return frame["d"]
    raise AssertionError(f"{event} not received")


def connect(client, bundle):
    ws = client.websocket_connect("/ws")
    session = ws.__enter__()
    session.send_json({"op": "auth", "token": bundle["access_token"], "client": "test"})
    ready = wait_for(session, "READY")
    return ws, session, ready


# ------------------------------------------------------------------ migration
def test_v1_data_is_migrated(client, db):
    users = {r[0]: r for r in db.execute("SELECT username, id, role FROM users").fetchall()}
    assert users["aaron"][1] is not None and users["aaron"][2] == "Supervisor"
    rows = db.execute("SELECT content, sender_id, channel_id, created_at FROM messages WHERE type='channel_msg' ORDER BY id").fetchall()
    assert rows[0][1] == users["aaron"][1] and rows[0][2] is not None
    assert rows[1][1] is None and rows[1][3] is not None  # unknown sender + bad timestamp survive
    dm = db.execute("SELECT sender_id, recipient_id FROM messages WHERE type='dm'").fetchone()
    assert dm == (users["bravo"][1], users["aaron"][1])
    assert db.execute("SELECT count(*) FROM channels WHERE kind='voice'").fetchone()[0] == 2
    assert db.execute("SELECT max(version) FROM schema_migrations").fetchone()[0] == 2


def test_legacy_login_and_refresh_upgrade(client):
    r = client.post("/login", json={"username": "aaron", "password": "Legacy#Pass1"})
    assert r.status_code == 200, r.text
    assert r.json()["user"]["is_admin"] is True
    r = client.post("/auth/refresh", json={"refresh_token": os.environ["LEGACY_REFRESH_TOKEN"]})
    assert r.status_code == 200, r.text
    assert r.json()["refresh_token"] and r.json()["user"]["username"] == "aaron"
    # one-time swap: the legacy token can't be reused
    assert client.post("/auth/refresh", json={"refresh_token": os.environ["LEGACY_REFRESH_TOKEN"]}).status_code == 401


def test_history_and_dms_need_auth(client):
    assert client.get("/users").status_code == 401
    assert client.get("/messages").status_code == 401
    assert client.get("/dms").status_code == 401


# ------------------------------------------------------------------ auth
def test_register_validation(client):
    bad = client.post("/auth/register", json={"username": "x", "email": "a@b.co", "password": STRONG})
    assert bad.status_code == 400
    weak = client.post("/auth/register", json={"username": "weakling", "email": "w@b.co", "password": "password"})
    assert weak.status_code == 400
    register(client, "Charlie")
    dup = client.post("/auth/register", json={"username": "charlie", "email": "c2@example.com", "password": STRONG})
    assert dup.status_code == 409
    admin = client.post("/auth/register", json={"username": "wannabe", "email": "wb@example.com", "password": STRONG,
                                                "role": "Supervisor", "admin_code": "nope"})
    assert admin.status_code == 403
    ok = register(client, "realsup", role="Supervisor", admin_code="letmein-admin")
    assert ok["user"]["role"] == "Supervisor"


def test_login_by_email_and_lockout(client):
    register(client, "delta")
    assert client.post("/auth/login", json={"username": "DELTA@example.com", "password": STRONG}).status_code == 200
    for _ in range(5):
        assert client.post("/auth/login", json={"username": "delta", "password": "Wrong!123"}).status_code == 401
    locked = client.post("/auth/login", json={"username": "delta", "password": STRONG})
    assert locked.status_code == 429


def test_refresh_rotation_and_reuse_detection(client, db):
    bundle = register(client, "echo")
    first = bundle["refresh_token"]
    r = client.post("/auth/refresh", json={"refresh_token": first})
    assert r.status_code == 200
    second = r.json()["refresh_token"]
    assert second and second != first
    # Another tab using the old token right away is tolerated (grace window)...
    grace = client.post("/auth/refresh", json={"refresh_token": first})
    assert grace.status_code == 200 and grace.json()["refresh_token"] is None
    # ...but replaying it later is treated as theft and kills the session.
    db.execute("UPDATE auth_sessions SET rotated_at = now() - interval '5 minutes' WHERE id = %s", (bundle["session_id"],))
    stolen = client.post("/auth/refresh", json={"refresh_token": first})
    assert stolen.status_code == 401 and stolen.json()["detail"]["code"] == "session_revoked"
    assert client.post("/auth/refresh", json={"refresh_token": second}).status_code == 401


def test_logout_revokes_access_token(client):
    bundle = register(client, "foxtrot")
    assert client.get("/users/me", headers=auth(bundle)).status_code == 200
    assert client.post("/auth/logout", headers=auth(bundle)).status_code == 200
    assert client.get("/users/me", headers=auth(bundle)).status_code == 401


def test_access_token_lifetime_is_two_hours(client):
    bundle = register(client, "golf")
    claims = jwt.decode(bundle["access_token"], options={"verify_signature": False})
    assert 7100 <= claims["exp"] - claims["iat"] <= 7200


def test_sessions_list_and_revoke_others(client):
    one = register(client, "hotel")
    two = client.post("/auth/login", json={"username": "hotel", "password": STRONG}).json()
    listing = client.get("/auth/sessions", headers=auth(one)).json()["sessions"]
    assert len(listing) == 2 and sum(s["current"] for s in listing) == 1
    assert client.post("/auth/sessions/revoke-others", headers=auth(one)).json()["revoked"] == 1
    assert client.get("/users/me", headers=auth(two)).status_code == 401


# ------------------------------------------------------------------ profile
def test_rename_keeps_history(client):
    bundle = register(client, "india")
    ws, s, ready = connect(client, bundle)
    general = next(c for c in ready["channels"] if c["kind"] == "text")
    s.send_json({"op": "send_message", "channel_id": general["id"], "content": "before rename", "nonce": "n1"})
    wait_for(s, "MESSAGE_CREATE", lambda d: d.get("nonce") == "n1")
    r = client.patch("/users/me", headers=auth(bundle), json={"username": "india_new", "display_name": "India"})
    assert r.status_code == 200, r.text
    wait_for(s, "USER_UPDATE", lambda d: d["username"] == "india_new")
    history = client.get(f"/channels/{general['id']}/messages", headers=auth(bundle)).json()["messages"]
    assert history[-1]["sender_name"] == "india_new"
    again = client.patch("/users/me", headers=auth(bundle), json={"username": "india_third"})
    assert again.status_code == 400  # cooldown
    taken = client.patch("/users/me", headers=auth(bundle), json={"username": "AARON"})
    assert taken.status_code == 400
    ws.__exit__(None, None, None)


# ------------------------------------------------------------------ realtime
def test_chat_dm_presence_and_voice(client):
    a = register(client, "juliet")
    b = register(client, "kilo")
    ws_a, sa, ready_a = connect(client, a)
    ws_b, sb, ready_b = connect(client, b)
    wait_for(sa, "PRESENCE_UPDATE", lambda d: d["user_id"] == b["user"]["id"] and d["online"])
    assert any(u["id"] == a["user"]["id"] and u["online"] for u in ready_b["users"])

    general = next(c for c in ready_a["channels"] if c["kind"] == "text")
    sa.send_json({"op": "send_message", "channel_id": general["id"], "content": "hi team", "nonce": "x1"})
    got = wait_for(sb, "MESSAGE_CREATE", lambda d: d["content"] == "hi team")
    assert got["sender_id"] == a["user"]["id"]

    sa.send_json({"op": "send_dm", "to": b["user"]["id"], "content": "psst", "nonce": "d1"})
    dm = wait_for(sb, "MESSAGE_CREATE", lambda d: d["kind"] == "dm")
    wait_for(sa, "MESSAGE_CREATE", lambda d: d.get("nonce") == "d1")
    convo = client.get("/dms", headers=auth(b)).json()["conversations"]
    assert convo[0]["peer_id"] == a["user"]["id"] and convo[0]["unread"] == 1
    sb.send_json({"op": "mark_read", "peer_id": a["user"]["id"], "message_id": dm["id"]})
    wait_for(sb, "DM_READ")
    assert client.get("/dms", headers=auth(b)).json()["conversations"][0]["unread"] == 0
    history = client.get(f"/dms/{a['user']['id']}/messages", headers=auth(b)).json()["messages"]
    assert [m["content"] for m in history] == ["psst"]

    sa.send_json({"op": "set_status", "status": "dnd"})
    wait_for(sb, "PRESENCE_UPDATE", lambda d: d.get("status") == "dnd")

    voice = next(c for c in ready_a["channels"] if c["kind"] == "voice")
    sa.send_json({"op": "voice_state", "channel_id": voice["id"], "muted": True})
    vs = wait_for(sb, "VOICE_STATE_UPDATE", lambda d: d["user_id"] == a["user"]["id"])
    assert vs["channel_id"] == voice["id"] and vs["muted"] is True
    ws_a.__exit__(None, None, None)
    left = wait_for(sb, "VOICE_STATE_UPDATE", lambda d: d["user_id"] == a["user"]["id"])
    assert left["channel_id"] is None
    ws_b.__exit__(None, None, None)


def test_gateway_rejects_bad_token(client):
    with client.websocket_connect("/ws") as ws:
        ws.send_json({"op": "auth", "token": "garbage"})
        frame = ws.receive_json()
        assert frame["t"] == "INVALID_SESSION" and frame["d"]["code"] == "invalid_token"


# ------------------------------------------------------------------ pages & escalation
def test_page_ack_and_escalation(client, db):
    from backend.services import scheduler
    sender = register(client, "lima")
    target = register(client, "mike")
    other = register(client, "november")
    ws_t, st, _ = connect(client, target)

    r = client.post("/pages", headers=auth(sender), json={"kind": "emergency", "message": "Need help",
                                                         "target_ids": [target["user"]["id"]]})
    assert r.status_code == 200, r.text
    page = r.json()
    wait_for(st, "PAGE_CREATE", lambda d: d["id"] == page["id"])
    # cooldown
    assert client.post("/pages", headers=auth(sender), json={"kind": "emergency", "message": "again"}).status_code == 429

    # nobody answered -> level 1 re-rings the target
    db.execute("UPDATE pages SET next_escalation_at = now() - interval '1 second' WHERE id = %s", (page["id"],))
    scheduler._escalate_once()
    level1 = db.execute("SELECT escalation_level, status, target_ids FROM pages WHERE id = %s", (page["id"],)).fetchone()
    assert level1[0] == 1 and level1[1] == "active" and len(level1[2]) == 1
    # level 2 widens to everyone
    db.execute("UPDATE pages SET next_escalation_at = now() - interval '1 second' WHERE id = %s", (page["id"],))
    scheduler._escalate_once()
    level2 = db.execute("SELECT escalation_level, target_ids FROM pages WHERE id = %s", (page["id"],)).fetchone()
    assert level2[0] == 2 and level2[1] == []

    acked = client.post(f"/pages/{page['id']}/ack", headers=auth(other)).json()
    assert acked["status"] == "acknowledged" and acked["acks"][0]["user_id"] == other["user"]["id"]
    wait_for(st, "PAGE_UPDATE", lambda d: d["id"] == page["id"] and d["status"] == "acknowledged")
    assert db.execute("SELECT next_escalation_at FROM pages WHERE id = %s", (page["id"],)).fetchone()[0] is None
    ws_t.__exit__(None, None, None)


def test_unanswered_after_max_escalations(client, db):
    from backend.services import scheduler
    sender = register(client, "oscar")
    page = client.post("/pages", headers=auth(sender), json={"kind": "emergency", "message": "anyone?"}).json()
    for _ in range(4):
        db.execute("UPDATE pages SET next_escalation_at = now() - interval '1 second' WHERE id = %s AND status='active'",
                   (page["id"],))
        scheduler._escalate_once()
    assert db.execute("SELECT status FROM pages WHERE id = %s", (page["id"],)).fetchone()[0] == "unanswered"


def test_ack_from_push_token(client):
    from datetime import timedelta
    from backend.core.security import create_scoped_token
    sender = register(client, "papa")
    target = register(client, "quebec")
    page = client.post("/pages", headers=auth(sender), json={"kind": "emergency", "message": "push ack",
                                                            "target_ids": [target["user"]["id"]]}).json()
    token = create_scoped_token("page_ack", {"sub": target["user"]["id"], "pid": page["id"]}, timedelta(hours=1))
    r = client.post("/pages/ack-token", json={"token": token})
    assert r.status_code == 200 and r.json()["status"] == "acknowledged"
    assert client.post("/pages/ack-token", json={"token": "bogus"}).status_code == 401


# ------------------------------------------------------------------ incidents
def test_incident_lifecycle(client):
    reporter = register(client, "romeo")
    responder = register(client, "sierra")
    r = client.post("/incidents", headers=auth(reporter), json={
        "title": "Server room overheating", "priority": "high", "assignee_ids": [responder["user"]["id"]]})
    assert r.status_code == 200, r.text
    incident = r.json()
    pages = client.get("/pages?open_only=true", headers=auth(responder)).json()["pages"]
    page = next(p for p in pages if p["incident_id"] == incident["id"])
    client.post(f"/pages/{page['id']}/ack", headers=auth(responder))
    detail = client.get(f"/incidents/{incident['id']}", headers=auth(reporter)).json()
    assert detail["status"] == "acknowledged"
    assert [e["kind"] for e in detail["events"]][:2] == ["created", "paged"]
    client.post(f"/incidents/{incident['id']}/comments", headers=auth(responder), json={"body": "On my way"})
    done = client.patch(f"/incidents/{incident['id']}", headers=auth(responder), json={"status": "resolved"}).json()
    assert done["status"] == "resolved" and done["resolved_at"]
    kinds = [e["kind"] for e in client.get(f"/incidents/{incident['id']}", headers=auth(reporter)).json()["events"]]
    assert "comment" in kinds and kinds[-1] == "status"


# ------------------------------------------------------------------ admin
def test_admin_controls(client):
    admin = client.post("/auth/login", json={"username": "aaron", "password": "Legacy#Pass1"}).json()
    user = register(client, "tango")
    assert client.get("/admin/overview", headers=auth(user)).status_code == 403
    overview = client.get("/admin/overview", headers=auth(admin)).json()
    assert len(overview["series"]) == 7 and "database_latency_ms" in overview["health"]

    r = client.patch(f"/admin/users/{user['user']['id']}", headers=auth(admin), json={"role": "Radio Operator"})
    assert r.json()["role"] == "Radio Operator"
    assert client.patch(f"/admin/users/{admin['user']['id']}", headers=auth(admin), json={"banned": True}).status_code == 400

    ws, s, _ = connect(client, user)
    client.patch(f"/admin/users/{user['user']['id']}", headers=auth(admin), json={"banned": True})
    frame = wait_for(s, "INVALID_SESSION")
    assert frame["code"] in ("banned", "session_revoked")
    ws.__exit__(None, None, None)
    assert client.get("/users/me", headers=auth(user)).status_code in (401, 403)
    assert client.post("/auth/login", json={"username": "tango", "password": STRONG}).status_code == 403

    logs = client.get("/admin/audit-logs?q=tango", headers=auth(admin)).json()
    assert logs["total"] >= 2
    bad = client.put("/admin/settings", headers=auth(admin), json={"daily_digest_time": "25:99"})
    assert bad.status_code == 400
    good = client.put("/admin/settings", headers=auth(admin), json={"page_ack_timeout_seconds": 90})
    assert good.json()["page_ack_timeout_seconds"] == 90
    client.put("/admin/settings", headers=auth(admin), json={"page_ack_timeout_seconds": 60})

    ch = client.post("/admin/channels", headers=auth(admin), json={"name": "Night Shift", "kind": "text"}).json()
    assert ch["name"] == "night-shift"
    assert client.delete(f"/admin/channels/{ch['id']}", headers=auth(admin)).status_code == 200


def test_voice_token(client, monkeypatch):
    user = register(client, "uniform")
    channels = client.get("/channels", headers=auth(user)).json()["channels"]
    voice = next(c for c in channels if c["kind"] == "voice")
    assert client.post(f"/voice/{voice['id']}/token", headers=auth(user)).status_code == 503
    from backend.core import config
    monkeypatch.setattr(config, "VOICE_ENABLED", True)
    monkeypatch.setattr(config, "LIVEKIT_URL", "wss://example.livekit.cloud")
    monkeypatch.setattr(config, "LIVEKIT_API_KEY", "APIkey")
    monkeypatch.setattr(config, "LIVEKIT_API_SECRET", "secret-secret-secret-secret-secret")
    r = client.post(f"/voice/{voice['id']}/token", headers=auth(user)).json()
    claims = jwt.decode(r["token"], "secret-secret-secret-secret-secret", algorithms=["HS256"])
    assert claims["sub"] == user["user"]["id"] and claims["video"]["room"].endswith(voice["id"])
    assert claims["video"]["roomJoin"] is True and claims["iss"] == "APIkey"


def test_login_rate_limit(client):
    for _ in range(10):
        client.post("/auth/login", json={"username": f"nobody{uuid.uuid4().hex[:4]}", "password": "x"})
    assert client.post("/auth/login", json={"username": "nobody", "password": "x"}).status_code == 429


def test_public_endpoints(client):
    assert client.get("/health").json()["database"] == "connected"
    status = client.get("/api/public-status").json()
    assert status["status"] == "healthy" and "cpu" in status["resources"]
    assert client.get("/config").json()["admin_registration"] is True
    r = client.get("/health")
    assert r.headers["x-content-type-options"] == "nosniff"
