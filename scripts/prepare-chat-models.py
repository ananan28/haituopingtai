"""Install vetted Argos 1.9 files beside the frozen CPU worker."""
import hashlib
import sys
import zipfile
from pathlib import Path

source, output = map(Path, sys.argv[1:3])
for name, expected in {
    "zh_en": "62e7af5a3a48b530e47b7b3e5c78c2de79073ecd815750d2bf3ab35b4a67da2d",
    "en_zh": "433e7c4f034d87fbe2353161e05f18646d7999452f801a4e1f0378522b9850ab",
}.items():
    package = source / (name + ".model")
    if hashlib.sha256(package.read_bytes()).hexdigest() != expected:
        raise ValueError("Unexpected model archive " + name)
    prefix = f"translate-{name}-1_9/"
    with zipfile.ZipFile(package) as z:
        for rel in ("metadata.json", "README.md", "sentencepiece.model", "model/config.json",
                    "model/model.bin", "model/shared_vocabulary.json"):
            target = output / name / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(z.read(prefix + rel))
    (output / name / "SOURCE.txt").write_text(
        "Argos Translate 1.9, OPUS-MT, original authors and license in README.md\n"
        f"https://argos-net.com/v1/translate-{name}-1_9.argosmodel\n"
        "https://creativecommons.org/licenses/by/4.0/\n"
        "Translation weights and tokenizer unchanged. Stanza omitted.\n", encoding="utf-8")
    print(name, "ready")
