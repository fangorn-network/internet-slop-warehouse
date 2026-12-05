"""Bake local Greywater materials from the supplied ZIP. Requires Pillow, NumPy and FFmpeg."""
import io
from pathlib import Path
import subprocess
import sys
import tempfile
from zipfile import ZipFile

import numpy as np
from PIL import Image, ImageEnhance, ImageOps

OUTPUT = Path(__file__).resolve().parent / "capture"


def media(archive, name):
    member = next(entry for entry in archive.namelist() if Path(entry).name == name)
    return archive.read(member)


def frame(archive, name, seconds, width=900):
    with tempfile.TemporaryDirectory() as folder:
        source = Path(folder) / name
        source.write_bytes(media(archive, name))
        pixels = subprocess.check_output([
            "ffmpeg", "-v", "error", "-ss", str(seconds), "-threads", "2", "-i", str(source),
            "-frames:v", "1", "-vf", f"scale={width}:-2", "-threads", "1",
            "-c:v", "png", "-f", "image2pipe", "pipe:1",
        ])
    return Image.open(io.BytesIO(pixels)).convert("RGB")


def tile(image, corners, name, saturation, brightness):
    # Flatten the selected patch before mirroring it into a seamless UV tile.
    patch = image.transform((256, 256), Image.Transform.QUAD, corners, Image.Resampling.BICUBIC)
    patch = ImageEnhance.Color(patch).enhance(saturation)
    patch = ImageEnhance.Brightness(patch).enhance(brightness)
    mirrored = Image.new("RGB", (512, 512))
    mirrored.paste(patch, (0, 0))
    mirrored.paste(ImageOps.mirror(patch), (256, 0))
    mirrored.paste(ImageOps.flip(patch), (0, 256))
    mirrored.paste(ImageOps.flip(ImageOps.mirror(patch)), (256, 256))
    mirrored.save(OUTPUT / f"{name}.webp", quality=89)


def neighborhood_materials(archive):
    walk = frame(archive, "20261204_155027.mp4", 11, 720)
    tile(walk, (153, 979, 59, 1207, 632, 1200, 463, 974), "sidewalk", 0.23, 0.9)
    tile(walk, (460, 710, 449, 937, 704, 1005, 711, 722), "leaf-litter", 0.41, 0.75)
    first = frame(archive, "20261204_155129.mp4", 2, 720)
    tile(first, (295, 526, 296, 605, 345, 597, 345, 518), "siding", 0.28, 0.88)
    porch = frame(archive, "20261204_155245.mp4", 9, 720)
    tile(porch, (377, 884, 343, 915, 480, 986, 500, 951), "porch-boards", 0.46, 0.82)
    pane = first.transform((190, 250), Image.Transform.QUAD,
                           (494, 533, 497, 580, 538, 582, 535, 526), Image.Resampling.BICUBIC)
    ImageEnhance.Color(pane).enhance(0.33).save(OUTPUT / "window-glass.webp", quality=90)
    fence = frame(archive, "20261204_154402.mp4", 2, 720)
    tile(fence, (450, 281, 450, 448, 674, 519, 674, 222), "trail-fence", 0.46, 1.08)
    rail = frame(archive, "20261204_154601.mp4", 5, 720)
    tile(rail, (122, 999, 108, 1199, 470, 1188, 426, 988), "wet-walk", 0.37, 0.96)
    tile(rail, (356, 587, 351, 633, 696, 832, 695, 724), "bridge-parapet", 0.57, 0.94)
    road = frame(archive, "20261204_154601.mp4", 47, 720)
    tile(road, (152, 724, 120, 785, 279, 759, 291, 702), "wet-road", 0.33, 0.88)


def ambience(archive):
    # Shape a neutral bed from the quietest portions of the river recording.
    # Only the long-term spectrum is carried over, so speech and distinct events are absent.
    rate = 22050
    name = "20261204_154546.mp4"
    with tempfile.TemporaryDirectory() as folder:
        source = Path(folder) / name
        source.write_bytes(media(archive, name))
        raw = subprocess.check_output([
            "ffmpeg", "-v", "error", "-i", str(source), "-vn",
            "-ac", "1", "-ar", str(rate), "-f", "f32le", "pipe:1",
        ])
    samples = np.frombuffer(raw, dtype="<f4")
    span = 4096
    blocks = samples[:len(samples) // span * span].reshape(-1, span)
    quiet = blocks[np.argsort(np.mean(blocks ** 2, axis=1))[:max(3, len(blocks) // 3)]]
    spectrum = np.sqrt(np.median(np.abs(np.fft.rfft(quiet * np.hanning(span))) ** 2, axis=0))
    spectrum = np.convolve(spectrum, np.ones(13) / 13, mode="same")
    length = rate * 24
    frequencies = np.fft.rfftfreq(length, 1 / rate)
    shape = np.interp(frequencies, np.fft.rfftfreq(span, 1 / rate), spectrum)
    shape *= (frequencies / (frequencies + 175)) ** 2 / (1 + (frequencies / 4200) ** 4)
    rng = np.random.default_rng(1204)
    bed = np.fft.irfft(shape * np.exp(2j * np.pi * rng.random(len(shape))), n=length)
    bed *= 0.028 / max(1e-8, np.sqrt(np.mean(bed ** 2)))
    stereo = np.column_stack((bed, bed * 0.73 + np.roll(bed, 23) * 0.27)).astype("<f4")
    subprocess.run([
        "ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(rate), "-ac", "2",
        "-i", "pipe:0", "-map_metadata", "-1", "-c:a", "libvorbis", "-q:a", "3",
        str(OUTPUT / "river-bed.ogg"),
    ], input=stereo.tobytes(), check=True)


def prepare(source):
    OUTPUT.mkdir(exist_ok=True)
    if not (OUTPUT / "scans.json").exists():
        (OUTPUT / "scans.json").write_text("[]\n")
    with ZipFile(source) as archive:
        path = frame(archive, "20261204_154001.mp4", 1.5)
        tile(path, (23, 1188, 6, 1564, 368, 1559, 325, 1188), "asphalt", 0.45, 0.81)
        tile(path, (558, 931, 638, 1320, 899, 1345, 813, 930), "bank", 0.22, 0.74)
        bridge = Image.open(io.BytesIO(media(archive, "20261204_154256.jpg"))).convert("RGB")
        tile(bridge, (948, 650, 947, 782, 2610, 794, 2632, 655), "concrete", 0.48, 1.55)
        river = Image.open(io.BytesIO(media(archive, "20261204_154528.jpg"))).convert("RGB")
        river = river.crop((1430, 576, 3900, 1230)).resize((1440, 381), Image.Resampling.LANCZOS)
        river = ImageEnhance.Color(river).enhance(0.25)
        river.save(OUTPUT / "far-bank.webp", quality=90)
        ambience(archive)
        neighborhood_materials(archive)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python3 prepare-capture.py <capture.zip>")
    prepare(sys.argv[1])
