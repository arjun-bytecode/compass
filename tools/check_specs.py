#!/usr/bin/env python3
"""Spec traceability check for Compass.

Enforces the workflow in specs/README.md:

  1. Requirement IDs are well formed and unique across every spec.
  2. Every functional requirement is covered by at least one task in specs/tasks.md.
  3. Every functional requirement is cited by at least one source file.
  4. Every acceptance criterion belongs to a requirement area and is referenced.

Standard library only. Exit code 1 on any violation, so it can gate a commit.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SPECS = ROOT / "specs"
TASKS = SPECS / "tasks.md"
SOURCE_DIRS = [ROOT / "app"]
SOURCE_FILES = [ROOT / "server.py", ROOT / "index.html"]

FR_RE = re.compile(r"\bFR-([A-Z]+)-(\d{2})\b")
AC_RE = re.compile(r"\bAC-([A-Z]+)-(\d{2})\b")
AREA_RE = re.compile(r"^\|\s*FR-([A-Z]+)-(\d{2})")

# Areas whose requirements must be traceable. FOUND covers the shell/storage layer.
REQUIRED_AREAS = {
    "FOUND", "ACAD", "GOAL", "READ", "HLTH", "ASST", "REV", "TASKS", "GRADE", "LIB", "WORK",
}


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def spec_files() -> list[Path]:
    return sorted(SPECS.glob("*/spec.md"))


def declared_requirements() -> dict[str, str]:
    """FR id -> spec path (relative). Only rows of a requirement table count."""
    found: dict[str, str] = {}
    duplicates: list[str] = []
    for path in spec_files():
        rel = str(path.relative_to(ROOT))
        for line in read(path).splitlines():
            match = AREA_RE.match(line)
            if not match:
                continue
            fr = f"FR-{match.group(1)}-{match.group(2)}"
            if fr in found:
                duplicates.append(f"{fr} declared twice ({found[fr]} and {rel})")
            found[fr] = rel
    if duplicates:
        fail(duplicates)
    return found


def declared_criteria() -> dict[str, str]:
    found: dict[str, str] = {}
    for path in spec_files():
        rel = str(path.relative_to(ROOT))
        for match in AC_RE.finditer(read(path)):
            ac = match.group(0)
            found.setdefault(ac, rel)
    return found


def source_text() -> str:
    chunks: list[str] = []
    for directory in SOURCE_DIRS:
        if directory.exists():
            for path in directory.rglob("*"):
                if path.suffix in {".js", ".css", ".html"} and path.is_file():
                    chunks.append(read(path))
    for path in SOURCE_FILES:
        if path.exists():
            chunks.append(read(path))
    return "\n".join(chunks)


def fail(messages: list[str]) -> None:
    for message in messages:
        print(f"  FAIL  {message}")
    print(f"\n{len(messages)} spec problem(s).")
    sys.exit(1)


def main() -> None:
    if not TASKS.exists():
        fail([f"missing {TASKS.relative_to(ROOT)}"])

    requirements = declared_requirements()
    criteria = declared_criteria()
    tasks_text = read(TASKS)
    code_text = source_text()

    problems: list[str] = []

    # 1. Area sanity and ID format are implied by the regexes; check areas exist.
    unknown_areas = {
        area for area in re.findall(r"FR-([A-Z]+)-", tasks_text) if area not in REQUIRED_AREAS
    }
    if unknown_areas:
        problems.append(f"unknown requirement area(s) in tasks.md: {', '.join(sorted(unknown_areas))}")

    # 2. Coverage: every requirement has a task.
    untasked = sorted(fr for fr in requirements if fr not in tasks_text)
    if untasked:
        problems.append(f"requirements with no task in specs/tasks.md: {', '.join(untasked)}")

    # 3. Coverage: every requirement is cited in code.
    uncited = sorted(fr for fr in requirements if fr not in code_text)
    if uncited:
        problems.append(f"requirements with no code citation: {', '.join(uncited)}")

    # 4. Every acceptance criterion belongs to a known area and is referenced in tasks.
    for ac, path in criteria.items():
        area = ac.split("-")[1]
        if area not in REQUIRED_AREAS:
            problems.append(f"{ac} in {path} uses unknown area {area}")
        if ac not in tasks_text:
            problems.append(f"{ac} is not referenced by any task")

    if problems:
        fail(problems)

    # Report.
    per_area: dict[str, int] = {}
    for fr in requirements:
        area = fr.split("-")[1]
        per_area[area] = per_area.get(area, 0) + 1

    task_count = len(re.findall(r"^- \[x\] \*\*T-", tasks_text, flags=re.MULTILINE))
    print("Compass spec traceability")
    print("=" * 46)
    for area in sorted(per_area):
        print(f"  {area:<7} {per_area[area]:>3} requirements   traced to task + code")
    print("-" * 46)
    print(f"  {sum(per_area.values()):>3} functional requirements")
    print(f"  {len(criteria):>3} acceptance criteria")
    print(f"  {task_count:>3} completed tasks")
    print("\nOK — every requirement is specified, tasked and cited.")


if __name__ == "__main__":
    main()
