#!/usr/bin/env python3
"""Compass local server (standard library only).

  python server.py [--port 4173] [--host 127.0.0.1]

Serves the app and, if an API key is configured, exposes the optional assistant
bridge at POST /api/assistant. Without a key the bridge reports itself unavailable
and the app keeps using its local intent engine.

Configuration (environment variables win over .env):

  AI_API_KEY or OPENAI_API_KEY   provider key           (never sent to the browser)
  AI_BASE_URL                    OpenAI-compatible base (default: Freebuff)
  AI_MODEL                       model id               (default: gpt-4o-mini)

The server binds loopback by default. It is a single-user local tool: do not expose
it to a network without putting authentication in front of it.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import date
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MAX_BODY = 256 * 1024
DEFAULT_BASE = "https://freebuff.com/api/v1/paid"
DEFAULT_MODEL = "gpt-4o-mini"

ACTION_REFERENCE = """
Available actions (emit only these; ids must come from the digest):
{"type":"study.log","courseId":"...","minutes":45,"date":"YYYY-MM-DD"}
{"type":"assignment.create","courseId":"... or null","title":"...","kind":"homework|essay|exam|quiz|project|reading","due":"YYYY-MM-DD","dueTime":"HH:MM or empty"}
{"type":"assignment.complete","id":"..."}
{"type":"book.log","bookId":"...","pages":30,"minutes":25,"date":"YYYY-MM-DD"}
{"type":"book.create","title":"...","author":"...","pagesTotal":300}
{"type":"book.update","id":"...","status":"to-read|reading|finished"}
{"type":"health.log","kind":"workout|sport|meal|sleep|weigh-in","title":"Gym","minutes":45,"intensity":"easy|moderate|hard","quality":"good|ok|poor","value":null,"unit":"","date":"YYYY-MM-DD"}
{"type":"goal.create","title":"...","horizon":"short|long","domain":"academic|career|health|personal|finance|social","targetDate":"YYYY-MM-DD or empty","milestones":["..."]}
{"type":"goal.progress","id":"...","progress":60}
{"type":"goal.milestone.toggle","goalId":"...","milestoneId":"..."}
{"type":"project.create","title":"...","nextAction":"...","targetDate":"YYYY-MM-DD or empty"}
{"type":"project.log","id":"...","minutes":90,"date":"YYYY-MM-DD"}
""".strip()

SYSTEM_PROMPT = f"""You are the assistant inside Compass, a student's local tracker.
Today is {{today}}.

Turn the student's sentence into at most 4 tracker actions plus a short reply.
Reply in second person, under 45 words, no exclamation marks, and only state facts
present in the digest. Never invent ids, numbers, courses or dates.

{ACTION_REFERENCE}

Respond with JSON only:
{{"reply": "what you did, in one or two sentences", "actions": [ ... ]}}

If the message cannot be mapped to an action, return an empty actions array and reply
with one clarifying question. If a course does not match the digest, use courseId null
and say the item was filed under Unfiled. Dates are YYYY-MM-DD; never use relative
words inside action fields.""".strip()

FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.MULTILINE)


def load_env() -> dict[str, str]:
    """Read .env into a dict without mutating os.environ or logging values."""
    values: dict[str, str] = {}
    env_path = ROOT / ".env"
    if env_path.exists():
        for line in env_path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, value = line.partition("=")
            values[key.strip()] = value.strip().strip("'\"")
    for key in ("AI_API_KEY", "OPENAI_API_KEY", "AI_BASE_URL", "AI_MODEL"):
        if os.environ.get(key):
            values[key] = os.environ[key]
    return values


class Bridge:
    def __init__(self) -> None:
        self.reload()

    def reload(self) -> None:
        env = load_env()
        self.key = env.get("AI_API_KEY") or env.get("OPENAI_API_KEY") or ""
        self.base = (env.get("AI_BASE_URL") or DEFAULT_BASE).rstrip("/")
        self.model = env.get("AI_MODEL") or DEFAULT_MODEL

    @property
    def available(self) -> bool:
        return bool(self.key)

    def status(self) -> dict:
        return {
            "available": self.available,
            "model": self.model if self.available else "",
            "base": self.base if self.available else "",
        }

    def ask(self, message: str, digest: dict, history: list[dict]) -> dict:
        if not self.available:
            raise RuntimeError("No API key configured for the assistant bridge.")

        today = digest.get("today") or date.today().isoformat()
        system = SYSTEM_PROMPT.format(today=today)
        user = json.dumps({"message": message, "digest": digest}, ensure_ascii=False)

        messages = [{"role": "system", "content": system}]
        for item in history[-6:]:
            role = item.get("role")
            content = str(item.get("content") or "")[:600]
            if role in {"user", "assistant"} and content:
                messages.append({"role": role, "content": content})
        messages.append({"role": "user", "content": user})

        payload = json.dumps(
            {
                "model": self.model,
                "messages": messages,
                "temperature": 0.2,
                "max_tokens": 700,
                "response_format": {"type": "json_object"},
            }
        ).encode("utf-8")

        request = urllib.request.Request(
            f"{self.base}/chat/completions",
            data=payload,
            headers={
                "content-type": "application/json",
                "authorization": f"Bearer {self.key}",
                "accept": "application/json",
            },
            method="POST",
        )

        try:
            with urllib.request.urlopen(request, timeout=25) as response:
                body = json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as error:
            detail = error.read().decode("utf-8", "replace")[:200]
            raise RuntimeError(f"Provider returned {error.code}: {detail}") from error
        except urllib.error.URLError as error:
            raise RuntimeError(f"Could not reach the provider: {error.reason}") from error
        except TimeoutError as error:
            raise RuntimeError("Provider timed out.") from error

        content = (body.get("choices") or [{}])[0].get("message", {}).get("content", "")
        if not content:
            raise RuntimeError("Provider returned an empty message.")

        cleaned = FENCE_RE.sub("", content).strip()
        try:
            parsed = json.loads(cleaned)
        except json.JSONDecodeError as error:
            raise RuntimeError("Provider did not return valid JSON.") from error

        if not isinstance(parsed, dict):
            raise RuntimeError("Provider returned an unexpected shape.")

        reply = parsed.get("reply")
        actions = parsed.get("actions")
        if not isinstance(reply, str) or not reply.strip():
            raise RuntimeError("Provider returned no reply text.")
        if not isinstance(actions, list):
            actions = []

        safe_actions = [item for item in actions if isinstance(item, dict) and isinstance(item.get("type"), str)]
        return {"reply": reply.strip()[:4000], "actions": safe_actions[:8], "model": self.model}


BRIDGE = Bridge()


class Handler(SimpleHTTPRequestHandler):
    server_version = "Compass/1.0"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self) -> None:
        # Development server: always revalidate modules so an edit is never masked
        # by a stale cached file. API responses set their own no-store header.
        if not self.path.startswith("/api/"):
            self.send_header("cache-control", "no-cache")
        super().end_headers()

    # ------------------------------------------------------------- utilities
    def send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("content-type", "application/json; charset=utf-8")
        self.send_header("content-length", str(len(body)))
        self.send_header("cache-control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def blocked(self) -> bool:
        path = urllib.parse.unquote(urllib.parse.urlparse(self.path).path)
        parts = [part for part in path.split("/") if part]
        if any(part.startswith(".") for part in parts):
            return True
        return path.endswith((".pyc", "server.py"))

    # ---------------------------------------------------------------- routing
    def do_GET(self) -> None:
        if self.path.split("?")[0] == "/api/ai-status":
            self.send_json(200, BRIDGE.status())
            return
        if self.blocked():
            self.send_error(404, "Not found")
            return
        super().do_GET()

    def do_POST(self) -> None:
        if self.path.split("?")[0] != "/api/assistant":
            self.send_error(404, "Not found")
            return

        length = int(self.headers.get("content-length") or 0)
        if length <= 0 or length > MAX_BODY:
            self.send_json(413, {"error": "Request too large."})
            return

        try:
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError):
            self.send_json(400, {"error": "Bad JSON."})
            return

        message = str(payload.get("message") or "").strip()[:2000]
        digest = payload.get("digest")
        history = payload.get("history") or []
        if not message or not isinstance(digest, dict) or not isinstance(history, list):
            self.send_json(400, {"error": "Message and digest are required."})
            return

        BRIDGE.reload()
        if not BRIDGE.available:
            self.send_json(503, {"error": "No assistant key configured. Using the local engine."})
            return

        try:
            answer = BRIDGE.ask(message, digest, history)
        except RuntimeError as error:
            # The message is safe: it contains provider status, not credentials.
            self.send_json(502, {"error": str(error)})
            return

        self.send_json(200, answer)

    def log_message(self, fmt: str, *args) -> None:
        sys.stderr.write(f"{self.address_string()} — {fmt % args}\n")


def main() -> None:
    parser = argparse.ArgumentParser(description="Compass local server")
    parser.add_argument("--port", type=int, default=4173)
    parser.add_argument("--host", default="127.0.0.1")
    args = parser.parse_args()

    server = ThreadingHTTPServer((args.host, args.port), Handler)
    state = "on" if BRIDGE.available else "off (local engine)"
    print(f"Compass running at http://{args.host}:{args.port}")
    print(f"Assistant bridge: {state} · model: {BRIDGE.model if BRIDGE.available else '—'}")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
