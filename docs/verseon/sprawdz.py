"""Lokalna kontrola spójności dokumentacji. Wymaga Pythona 3.9+."""
import re
from pathlib import Path

root = Path(__file__).resolve().parent
registry = root / "decyzje/README.md"
index = registry.read_text(encoding="utf-8")
errors = []
ids = set()
docs = sorted(root.rglob("*.md"))
for path in docs:
    if path.parent != registry.parent or path == registry:
        continue
    number = path.name.split("-")[0]
    key = f"ADR-{number}"
    if not re.fullmatch(r"[0-9]{3}", number) or key in ids:
        errors.append(f"{path.name}: błędny lub powtórzony numer")
    ids.add(key)
    if not path.read_text(encoding="utf-8").startswith(f"# {key} "):
        errors.append(f"{path.name}: tytuł nie odpowiada numerowi")
    entries = [line for line in index.splitlines() if f"[{key} " in line]
    if len(entries) != 1 or f"]({path.name})" not in entries[0]:
        errors.append(f"{key}: wymagany jeden wpis w rejestrze z właściwym plikiem")
    elif not re.search(r"\| (Przyjęta|Proponowana|Odrzucona|Zastąpiona) \|", entries[0]):
        errors.append(f"{key}: brak poprawnego statusu")
for path in docs:
    for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        for link in re.findall(r"\]\(([^)]+)\)", line):
            target = link.split("#", 1)[0]
            if not target or "://" in target or target.startswith("mailto:"):
                continue
            dest = (path.parent / target).resolve()
            if not dest.is_relative_to(root) or not dest.is_file():
                errors.append(f"{path.name}:{n}: brak pliku {target}")
        for key in re.findall(r"\bADR-\d+\b", line):
            if key not in ids:
                errors.append(f"{path.name}:{n}: nieznana decyzja {key}")
if errors:
    raise SystemExit("\n".join(errors))
print(f"OK — dokumenty: {len(docs)}, decyzje: {len(ids)}")
