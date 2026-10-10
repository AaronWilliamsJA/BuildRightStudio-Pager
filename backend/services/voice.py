"""LiveKit access tokens for voice channels.

LiveKit tokens are HS256 JWTs signed with the API secret; minting them with
PyJWT avoids pulling in the full LiveKit server SDK.
"""
import json
import time

import jwt

from backend.core import config

TOKEN_TTL_SECONDS = 6 * 60 * 60


def room_name(channel_id) -> str:
    return f"brs-voice-{channel_id}"


def mint_token(user: dict, channel: dict) -> dict:
    now = int(time.time())
    claims = {
        "iss": config.LIVEKIT_API_KEY,
        "sub": str(user["id"]),
        "name": user.get("display_name") or user["username"],
        "nbf": now - 10,
        "exp": now + TOKEN_TTL_SECONDS,
        "metadata": json.dumps({"username": user["username"], "role": user.get("role")}),
        "video": {
            "room": room_name(channel["id"]),
            "roomJoin": True,
            "canPublish": True,
            "canSubscribe": True,
            "canPublishData": True,
        },
    }
    token = jwt.encode(claims, config.LIVEKIT_API_SECRET, algorithm="HS256")
    return {"url": config.LIVEKIT_URL, "token": token, "room": claims["video"]["room"],
            "expires_at": now + TOKEN_TTL_SECONDS}
