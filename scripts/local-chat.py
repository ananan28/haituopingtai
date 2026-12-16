"""Private JSON-lines worker. No socket, transcript files or telemetry."""
import json
import re
import sys
from pathlib import Path
import ctranslate2
import sentencepiece as sp

ROOT = Path(sys.executable if getattr(sys, "frozen", False) else __file__).resolve().parent
if not getattr(sys, "frozen", False) and len(sys.argv) == 3 and sys.argv[1] == "--models":
    ROOT = Path(sys.argv[2]).resolve()
models = {}
han = re.compile(r"[\u3400-\u9fff]")
latin = re.compile("[a-zA-Z]")


def translate(text, target):
    if target not in ("en", "zh-CN") or not 0 < len(text) <= 4000:
        raise ValueError()
    direction = "en_zh" if target == "zh-CN" else "zh_en"
    need = latin if target == "zh-CN" else han
    if not need.search(text):
        return text
    if direction not in models:
        folder = ROOT / direction
        tokenizer = sp.SentencePieceProcessor(model_file=str(folder / "sentencepiece.model"))
        model = ctranslate2.Translator(str(folder / "model"), device="cpu", compute_type="int8", intra_threads=2)
        models[direction] = tokenizer, model
    tokenizer, model = models[direction]
    parts = re.split(r"(\r?\n+|https?://[^\s]+)", text)
    jobs = {}
    for i in range(0, len(parts), 2):
        piece = parts[i]
        if need.search(piece):
            tokens = tokenizer.encode(piece, out_type=str)
            if len(tokens) > 480:
                raise ValueError()
            jobs[i] = tokens
    if jobs:
        results = model.translate_batch(list(jobs.values()), beam_size=3, max_batch_size=4,
                                        max_input_length=512, max_decoding_length=512)
        for i, result in zip(jobs, results):
            output = result.hypotheses[0]
            if not output or len(output) >= 512:
                raise ValueError()
            original = parts[i]
            prefix, suffix = original[:len(original)-len(original.lstrip())], original[len(original.rstrip()):]
            parts[i] = prefix + "".join(output).replace("▁", " ").strip() + suffix
    return "".join(parts)


if __name__ == "__main__":
    for line in sys.stdin.buffer:
        try:
            request = json.loads(line)
            answer = translate(request["text"], request["target"])
            print(json.dumps({"text": answer}), flush=True)
        except Exception:
            print('{"error":true}', flush=True)
