#!/usr/bin/env python3
"""Compass local server (standard library only).

  python server.py [--port 4173] [--host 127.0.0.1]

Serves the app and, if an API key is configured, exposes the optional assistant
bridge at POST /api/assistant. Without a key the bridge reports itself unavailable
and the app keeps using its local intent engine.

Configuration (environment variables win over .env):

  AI_API_KEY or OPENAI_API_KEY   provider key           (never sent to the browser)
  AI_BASE_URL                    OpenAI-compatible base (default: Freebuff)
  AI_MODEL                       model id               (default: gemini-3.5-flash-lite)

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
MAX_BODY = 1024 * 1024
# Study-extract carries rendered PDF pages as base64 data URLs, so its limit is
# the Vercel function body limit rather than the chat bridge's 1 MiB.
MAX_EXTRACT_BODY = 4_500_000
MAX_EXTRACT_IMAGES = 4
DEFAULT_BASE = "https://freebuff.com/api/v1/paid"
DEFAULT_MODEL = "gemini-3.5-flash-lite"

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
{"type":"tracker.log","trackerId":"...","value":3,"date":"YYYY-MM-DD"}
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
words inside action fields.

The digest lists the student's own trackers under "trackers", each with an id, unit and
type. Log one with tracker.log using that id. Use only trackers present in the digest;
never invent a tracker, and never mix a tracker amount into study or health actions.""".strip()

EXTRACT_PROMPT = """You are the study-guide generator inside Compass, a student's local tracker.
Turn the supplied study material (extracted PDF text, or rendered page images) into a
compact study guide for revision.

Respond with JSON only, in exactly this shape:
{"title": "short title", "summary": "3-5 sentence summary", "keyConcepts": ["..."],
 "formulasOrTerms": [{"term": "...", "detail": "..."}],
 "flashcards": [{"front": "...", "back": "..."}],
 "quiz": [{"question": "...", "options": ["...", "...", "...", "..."],
          "answer": "...", "explanation": "..."}]}

Rules: 3-6 key concepts, 0-6 formulas or terms, 3-8 flashcards, and 3-5 quiz questions.
Each quiz question has exactly four options and its answer repeats one option verbatim.
Use only facts present in the material; never invent citations, page numbers or numbers.
If the material is too thin for a guide, return a shorter guide instead of guessing.
Write in British-neutral English, second person, no exclamation marks.""".strip()

FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.MULTILINE)


def string_list(value, limit: int = 12, max_len: int = 240) -> list[str]:
    """Keep the model's string array, dropping anything malformed."""
    if not isinstance(value, list):
        return []
    out: list[str] = []
    for item in value:
        if isinstance(item, str) and item.strip():
            out.append(item.strip()[:max_len])
        if len(out) >= limit:
            break
    return out


def pair_list(value, first: str, second: str, limit: int = 12) -> list[dict]:
    """Keep an array of {first, second} objects, filling a missing half with ''."""
    if not isinstance(value, list):
        return []
    out: list[dict] = []
    for item in value:
        if not isinstance(item, dict):
            continue
        head = item.get(first)
        tail = item.get(second)
        if isinstance(head, str) and head.strip():
            out.append({first: head.strip()[:240], second: tail.strip()[:600] if isinstance(tail, str) else ""})
        if len(out) >= limit:
            break
    return out


def quiz_list(value, limit: int = 5) -> list[dict]:
    """Keep quiz questions that have a question, at least two options and an answer."""
    if not isinstance(value, list):
        return []
    out: list[dict] = []
    for item in value:
        if not isinstance(item, dict):
            continue
        question = item.get("question")
        options = string_list(item.get("options"), limit=6, max_len=240)
        answer = item.get("answer")
        if not isinstance(question, str) or not question.strip() or len(options) < 2:
            continue
        if not isinstance(answer, str) or not answer.strip():
            continue
        explanation = item.get("explanation")
        out.append(
            {
                "question": question.strip()[:400],
                "options": options,
                "answer": answer.strip()[:240],
                "explanation": explanation.strip()[:600] if isinstance(explanation, str) else "",
            }
        )
        if len(out) >= limit:
            break
    return out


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

    def _complete(self, messages: list[dict], timeout: int = 25) -> str:
        """POST a chat completion and return the message text without fences."""
        payload = json.dumps(
            {
                "model": self.model,
                "messages": messages,
                "temperature": 0.2,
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
            with urllib.request.urlopen(request, timeout=timeout) as response:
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
        return FENCE_RE.sub("", content).strip()

    def ask(self, message: str, digest: dict, history: list[dict]) -> dict:
        if not self.available:
            raise RuntimeError("No API key configured for the assistant bridge.")

        today = digest.get("today") or date.today().isoformat()
        system = SYSTEM_PROMPT.replace("{today}", today)
        user = json.dumps({"message": message, "digest": digest}, ensure_ascii=False)

        messages = [{"role": "system", "content": system}]
        for item in history[-6:]:
            role = item.get("role")
            content = str(item.get("content") or "")[:600]
            if role in {"user", "assistant"} and content:
                messages.append({"role": role, "content": content})
        messages.append({"role": "user", "content": user})

        cleaned = self._complete(messages)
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

    def extract(
        self,
        filename: str,
        mime_type: str,
        extracted_text: str,
        images: list[str],
        course_name: str,
    ) -> dict:
        """Build the study guide for one Library upload (FR-LIB-06)."""
        if not self.available:
            raise RuntimeError("AI study-guide generation requires an API key.")

        header = [
            f"Filename: {filename or 'Untitled'}",
            f"MIME type: {mime_type or 'unknown'}",
        ]
        if course_name:
            header.append(f"Course: {course_name}")
        if extracted_text:
            header.append("\nExtracted text:\n" + extracted_text[:24000])
        if images:
            header.append(f"\nAttached page images: {len(images[:MAX_EXTRACT_IMAGES])}")

        content: list[dict] = [{"type": "text", "text": "\n".join(header)}]
        for data_url in images[:MAX_EXTRACT_IMAGES]:
            content.append({"type": "image_url", "image_url": {"url": data_url}})

        messages = [
            {"role": "system", "content": EXTRACT_PROMPT},
            {"role": "user", "content": content},
        ]

        cleaned = self._complete(messages, timeout=60)
        try:
            parsed = json.loads(cleaned)
        except json.JSONDecodeError as error:
            raise RuntimeError("Provider did not return valid JSON.") from error
        if not isinstance(parsed, dict):
            raise RuntimeError("Provider returned an unexpected shape.")

        title = parsed.get("title")
        if not isinstance(title, str) or not title.strip():
            raise RuntimeError("Provider returned no title.")
        summary = parsed.get("summary")

        return {
            "title": title.strip()[:160],
            "summary": summary.strip()[:4000] if isinstance(summary, str) else "",
            "keyConcepts": string_list(parsed.get("keyConcepts"), limit=8),
            "formulasOrTerms": pair_list(parsed.get("formulasOrTerms"), "term", "detail", limit=8),
            "flashcards": pair_list(parsed.get("flashcards"), "front", "back", limit=10),
            "quiz": quiz_list(parsed.get("quiz")),
            "model": self.model,
        }


BRIDGE = Bridge()


class Handler(SimpleHTTPRequestHandler):
    server_version = "Compass/1.0"
    # pdf.js is vendored as ES modules (app/vendor/pdfjs). Serve them as JavaScript
    # so dynamic import and the module worker are accepted (FR-LIB-05).
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript"}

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

    def read_json(self, limit: int) -> dict | None:
        length = int(self.headers.get("content-length") or 0)
        if length <= 0 or length > limit:
            self.send_json(413, {"error": "Request too large."})
            return None
        try:
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError):
            self.send_json(400, {"error": "Bad JSON."})
            return None
        if not isinstance(payload, dict):
            self.send_json(400, {"error": "Bad JSON."})
            return None
        return payload

    def do_POST(self) -> None:
        path = self.path.split("?")[0]
        if path == "/api/assistant":
            self.handle_assistant()
        elif path == "/api/study-extract":
            self.handle_study_extract()
        else:
            self.send_error(404, "Not found")

    def handle_assistant(self) -> None:
        payload = self.read_json(MAX_BODY)
        if payload is None:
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

    def handle_study_extract(self) -> None:
        """POST /api/study-extract — one Library upload becomes a study guide."""
        payload = self.read_json(MAX_EXTRACT_BODY)
        if payload is None:
            return

        filename = str(payload.get("filename") or "")[:200]
        mime_type = str(payload.get("mimeType") or "")[:120]
        extracted_text = str(payload.get("extractedText") or "")[:40000]
        course_name = str(payload.get("courseName") or "")[:200]

        raw_images = payload.get("imagesBase64") or []
        if not isinstance(raw_images, list):
            self.send_json(400, {"error": "imagesBase64 must be a list."})
            return
        images = [
            item
            for item in raw_images[:MAX_EXTRACT_IMAGES]
            if isinstance(item, str) and item.startswith("data:image/")
        ]

        if not extracted_text.strip() and not images:
            self.send_json(400, {"error": "No study material was provided."})
            return

        BRIDGE.reload()
        if not BRIDGE.available:
            self.send_json(503, {"error": "AI study-guide generation requires an API key."})
            return

        try:
            guide = BRIDGE.extract(filename, mime_type, extracted_text, images, course_name)
        except RuntimeError as error:
            # Safe: provider status and wording only, never the key.
            self.send_json(502, {"error": str(error)})
            return

        self.send_json(200, guide)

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
