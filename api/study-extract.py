"""Vercel function for POST /api/study-extract.

Served at /api/study-extract. The HTTP handling (request validation, the
multimodal model call and the strict JSON shape) lives in server.py, which is
included in this function's bundle via vercel.json.
"""

import os
import sys

# When Vercel loads this file from a function bundle, server.py sits next to
# the project root; make it importable before importing server.
_HERE = os.path.dirname(os.path.abspath(__file__))
for _root in (_HERE, os.path.dirname(_HERE)):
    if os.path.isfile(os.path.join(_root, "server.py")):
        sys.path.insert(0, _root)
        break

import server


class handler(server.Handler):
    """BaseHTTPRequestHandler subclass required by the Vercel Python runtime."""
