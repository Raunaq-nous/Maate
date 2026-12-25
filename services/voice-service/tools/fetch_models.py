"""Download the open models the voice service runs on, and turn the voice changer into ONNX.

Run once, at build time:  python tools/fetch_models.py <openvoice checkout> <output folder>
Every file is pinned to a revision and checked, so a build cannot pick up a changed model.
"""
import hashlib
import json
import sys
import time
import urllib.error
import urllib.request
import warnings
from pathlib import Path

import numpy as np
import torch

HF = "https://huggingface.co/{repo}/resolve/{rev}/{path}"
KOKORO = ("onnx-community/Kokoro-82M-v1.0-ONNX", "1939ad2a8e416c0acfeecc08a694d14ef25f2231")
OPENVOICE = ("myshell-ai/OpenVoiceV2", "f36e7edfe1684461a8343844af60babc2efbb727")
WHISPER = ("Systran/faster-whisper-small", "536b0662742c02347bc0e980a01041f333bce120")
VOICES = ("hf_alpha", "hm_omega")
FILES = {
    "onnx/model_quantized.onnx": "fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478",
    "voices/hf_alpha.bin": "040be6a4425411cc01fda5fd06693c76bfa78572632852bc8cda9c99232ffb56",
    "voices/hm_omega.bin": "b02d9222d9ed00ce26b302173a862c2c93f96cc40b5c422b8d14910b9ff34137",
    "converter/config.json": "9dfff60350b8c63f2c664efd92a61b2516efb22671466960f0e5dfebd881fa47",
    "converter/checkpoint.pth": "9652c27e92b6b2a91632590ac9962ef7ae2b712e5c5b7f4c34ec55ee2b37ab9e",
    "config.json": "b55496ac7940a7ae47d2c01eab40edfd8701feec1229d9cce3b40014383fb828",
    "model.bin": "3e305921506d8872816023e4c273e75d2419fb89b24da97b4fe7bce14170d671",
    "tokenizer.json": "fb7b63191e9bb045082c79fd742a3106a12c99513ab30df4a0d47fa6cb6fd0ab",
    "vocabulary.txt": "34ce3fe1c5041027b3f8d42912270993f986dbc4bb34cf27f951e34a1e453913",
}


def download(url: str, to: Path) -> None:
    for attempt in range(4):
        try:
            urllib.request.urlretrieve(url, to)
            return
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == 3:
                raise
            time.sleep(min(int(e.headers.get("Retry-After") or 60), 300))


def fetch(repo: str, rev: str, path: str, to: Path) -> Path:
    if not to.exists():
        to.parent.mkdir(parents=True, exist_ok=True)
        part = to.with_suffix(to.suffix + ".part")
        download(HF.format(repo=repo, rev=rev, path=path), part)
        part.rename(to)
    with to.open("rb") as f:
        found = hashlib.file_digest(f, "sha256").hexdigest()
    if found != FILES[path]:
        to.unlink()
        raise SystemExit(f"{path} is not the file we checked: {found}")
    return to


def export_changer(openvoice: Path, raw: Path, out: Path) -> None:
    """Two small graphs: sound → voiceprint, and (sound, from, to) → sound"""
    sys.path.insert(0, str(openvoice))
    from openvoice.models import SynthesizerTrn

    config = json.loads((raw / "config.json").read_text())
    bins = config["data"]["filter_length"] // 2 + 1
    net = SynthesizerTrn(0, bins, n_speakers=0, **config["model"]).eval().requires_grad_(False)
    weights = torch.load(raw / "checkpoint.pth", map_location="cpu", weights_only=True)["model"]
    net.load_state_dict(weights, strict=True)

    class Voiceprint(torch.nn.Module):
        def forward(self, spec):
            return net.ref_enc(spec.transpose(1, 2)).unsqueeze(-1)

    class Change(torch.nn.Module):
        def forward(self, spec, source, target):
            length = torch.ones_like(spec[:, 0]).sum(1).long()
            return net.voice_conversion(spec, length, sid_src=source, sid_tgt=target, tau=0.3)[0][:, 0]

    spec, print_ = torch.rand(1, bins, 200), torch.rand(1, 256, 1)
    frames = {2: "frames"}
    torch.onnx.export(Voiceprint(), (spec,), str(out / "voiceprint.onnx"), opset_version=17, dynamo=False,
                      input_names=["spec"], output_names=["print"], dynamic_axes={"spec": frames})
    torch.onnx.export(Change(), (spec, print_, print_), str(out / "change.onnx"), opset_version=17, dynamo=False,
                      input_names=["spec", "source", "target"], output_names=["audio"],
                      dynamic_axes={"spec": frames, "audio": {1: "samples"}})


def main(openvoice: Path, out: Path) -> None:
    warnings.filterwarnings("ignore")
    raw = out / "raw"
    out.mkdir(parents=True, exist_ok=True)
    fetch(*KOKORO, "onnx/model_quantized.onnx", out / "kokoro.onnx")
    np.savez(out / "voices.npz", **{
        v: np.fromfile(fetch(*KOKORO, f"voices/{v}.bin", raw / f"{v}.bin"), np.float32).reshape(-1, 1, 256)
        for v in VOICES
    })
    for name in ("config.json", "checkpoint.pth"):
        fetch(*OPENVOICE, f"converter/{name}", raw / name)
    for name in ("config.json", "model.bin", "tokenizer.json", "vocabulary.txt"):
        fetch(*WHISPER, name, out / "whisper" / name)
    export_changer(openvoice, raw, out)
    for file in raw.iterdir():
        file.unlink()
    raw.rmdir()


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
