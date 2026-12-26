from __future__ import annotations

import asyncio
import re
from collections import OrderedDict
from typing import Any

PERSONA_VOICE_PROFILES: dict[str, dict[str, str]] = {
    "friendly_hr": {
        "voice": "en-IN-NeerjaNeural",
        "fallback_voice": "en-US-AriaNeural",
        "rate": "+2%",
        "pitch": "+2Hz",
        "label": "Maya · Warm Neural",
    },
    "strict_recruiter": {
        "voice": "en-IN-PrabhatNeural",
        "fallback_voice": "en-US-GuyNeural",
        "rate": "+7%",
        "pitch": "-3Hz",
        "label": "Vikram · Direct Neural",
    },
    "senior_executive": {
        "voice": "en-GB-RyanNeural",
        "fallback_voice": "en-US-ChristopherNeural",
        "rate": "-4%",
        "pitch": "-4Hz",
        "label": "Arthur · Executive Neural",
    },
    "startup_founder": {
        "voice": "en-US-AndrewNeural",
        "fallback_voice": "en-US-DavisNeural",
        "rate": "+9%",
        "pitch": "+2Hz",
        "label": "Arjun · Energetic Neural",
    },
}

MAX_TEXT_LENGTH = 2000
MAX_CACHE_ITEMS = 64
SYNTH_TIMEOUT_SEC = 10.0

_audio_cache: OrderedDict[tuple[str, str, int], tuple[bytes, str]] = OrderedDict()


def _parse_signed_int(val: str, default: int = 0) -> int:
    m = re.match(r"^\s*([+-]?\d+)", str(val or ""))
    return int(m.group(1)) if m else default


def _apply_anger_prosody(base_rate: str, base_pitch: str, anger_level: int) -> tuple[str, str, str]:
    """Escalate voice speed, edge, and volume progressively for warning levels 1..3."""
    lvl = max(0, min(3, int(anger_level or 0)))
    rate_boost = (0, 8, 18, 26)[lvl]
    pitch_shift = (0, -5, -12, -18)[lvl]
    vol_boost = (0, 18, 35, 50)[lvl]

    rate_val = max(-50, min(60, _parse_signed_int(base_rate) + rate_boost))
    pitch_val = max(-40, min(40, _parse_signed_int(base_pitch) + pitch_shift))
    return f"{rate_val:+d}%", f"{pitch_val:+d}Hz", f"{vol_boost:+d}%"


def resolve_voice_profile(persona_id: str | None) -> dict[str, str]:
    if persona_id in PERSONA_VOICE_PROFILES:
        return PERSONA_VOICE_PROFILES[persona_id]
    if persona_id == "supportive":
        return PERSONA_VOICE_PROFILES["friendly_hr"]
    if persona_id == "strict":
        return PERSONA_VOICE_PROFILES["strict_recruiter"]
    return PERSONA_VOICE_PROFILES["friendly_hr"]


def sanitize_for_speech(text: str) -> str:
    """Strip markdown artifacts so TTS reads smoothly like a human speaker."""
    cleaned = text.strip()
    cleaned = re.sub(r"```[\s\S]*?```", " ", cleaned)
    cleaned = re.sub(r"`([^`]+)`", r"\1", cleaned)
    cleaned = re.sub(r"\*\*([^*]+)\*\*", r"\1", cleaned)
    cleaned = re.sub(r"\*([^*]+)\*", r"\1", cleaned)
    cleaned = re.sub(r"#+\s*", "", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if len(cleaned) > MAX_TEXT_LENGTH:
        cleaned = cleaned[:MAX_TEXT_LENGTH]
    return cleaned


def list_persona_voices() -> dict[str, Any]:
    available = False
    try:
        import edge_tts  # noqa: F401

        available = True
    except ImportError:
        available = False
    return {
        "engine": "edge-tts",
        "available": available,
        "voices": PERSONA_VOICE_PROFILES,
    }


async def _run_edge_tts(text: str, voice: str, rate: str, pitch: str, volume: str = "+0%") -> bytes:
    import edge_tts

    communicate = edge_tts.Communicate(
        text=text, voice=voice, rate=rate, pitch=pitch, volume=volume
    )
    chunks: list[bytes] = []
    async for chunk in communicate.stream():
        if chunk.get("type") == "audio" and chunk.get("data"):
            chunks.append(chunk["data"])
    audio = b"".join(chunks)
    if not audio:
        raise RuntimeError("edge-tts returned empty audio stream")
    return audio


async def synthesize_speech(
    text: str,
    persona_id: str | None = None,
    anger_level: int = 0,
) -> tuple[bytes, str]:
    """Synthesize MP3 audio bytes using Microsoft Edge Neural voices via edge-tts.

    Supports anger_level (0=calm, 1=stern, 2=angry, 3=furious) via prosody shifts.
    """
    cleaned = sanitize_for_speech(text)
    if not cleaned:
        raise ValueError("Text to synthesize cannot be empty")

    lvl = max(0, min(3, int(anger_level or 0)))
    profile = resolve_voice_profile(persona_id)
    rate, pitch, volume = _apply_anger_prosody(profile["rate"], profile["pitch"], lvl)
    cache_key = (profile["voice"], cleaned, lvl)
    if cache_key in _audio_cache:
        _audio_cache.move_to_end(cache_key)
        return _audio_cache[cache_key]

    try:
        import edge_tts  # noqa: F401
    except ImportError as exc:
        raise RuntimeError("edge-tts package is not installed") from exc

    last_error: Exception | None = None
    for candidate_voice in (profile["voice"], profile["fallback_voice"]):
        try:
            audio = await asyncio.wait_for(
                _run_edge_tts(
                    cleaned,
                    voice=candidate_voice,
                    rate=rate,
                    pitch=pitch,
                    volume=volume,
                ),
                timeout=SYNTH_TIMEOUT_SEC,
            )
            _audio_cache[cache_key] = (audio, candidate_voice)
            if len(_audio_cache) > MAX_CACHE_ITEMS:
                _audio_cache.popitem(last=False)
            return audio, candidate_voice
        except Exception as exc:
            last_error = exc

    raise RuntimeError(f"Neural TTS synthesis failed: {last_error}") from last_error
