#!/usr/bin/env python3
"""
merge_to_pdf.py — Merge PDFs, PPT/PPTX files, and images into one large PDF.

Usage:
  python merge_to_pdf.py file1.pdf slide.pptx photo.jpg ... -o output.pdf

Supported inputs:
  - PDF  (.pdf)
  - PowerPoint  (.ppt, .pptx)
  - Images  (.jpg, .jpeg, .png, .bmp, .gif, .webp, .tiff)
"""

import sys
import os
import argparse
import subprocess
import tempfile
import shutil
from pathlib import Path

from pypdf import PdfWriter, PdfReader
from PIL import Image
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas as rl_canvas


# ─── helpers ──────────────────────────────────────────────────────────────────

def image_to_pdf(image_path: Path, out_pdf: Path):
    """Convert a single image file to a single-page PDF (A4, image centred/fitted)."""
    img = Image.open(image_path).convert("RGB")
    iw, ih = img.size
    aw, ah = A4  # points

    # Scale image to fit A4 with 20 pt margin
    margin = 20
    max_w = aw - 2 * margin
    max_h = ah - 2 * margin
    scale = min(max_w / iw, max_h / ih, 1.0)
    dw, dh = iw * scale, ih * scale
    x = (aw - dw) / 2
    y = (ah - dh) / 2

    c = rl_canvas.Canvas(str(out_pdf), pagesize=A4)
    c.drawInlineImage(img, x, y, width=dw, height=dh)
    c.save()
    print(f"  ✓ image → {out_pdf.name}")


def ppt_to_pdf(ppt_path: Path, out_pdf: Path):
    """Convert PPT/PPTX to PDF using LibreOffice headless."""
    with tempfile.TemporaryDirectory() as tmp:
        result = subprocess.run(
            [
                "libreoffice", "--headless", "--convert-to", "pdf",
                "--outdir", tmp,
                str(ppt_path),
            ],
            capture_output=True, text=True, timeout=120
        )
        if result.returncode != 0:
            raise RuntimeError(
                f"LibreOffice failed for {ppt_path.name}:\n{result.stderr}"
            )
        # LibreOffice writes <name>.pdf in the outdir
        converted = Path(tmp) / (ppt_path.stem + ".pdf")
        if not converted.exists():
            raise FileNotFoundError(
                f"LibreOffice did not produce {converted}"
            )
        shutil.copy2(converted, out_pdf)
    print(f"  ✓ ppt/pptx → {out_pdf.name}")


def pdf_pass_through(pdf_path: Path, out_pdf: Path):
    """Copy a PDF straight through (used when it needs to end up in tmp dir)."""
    shutil.copy2(pdf_path, out_pdf)
    print(f"  ✓ pdf → {out_pdf.name}")


# ─── main merge ───────────────────────────────────────────────────────────────

IMAGE_EXTS  = {".jpg", ".jpeg", ".png", ".bmp", ".gif", ".webp", ".tiff", ".tif"}
PPT_EXTS    = {".ppt", ".pptx"}
PDF_EXTS    = {".pdf"}


def merge(input_files: list[str], output_pdf: str):
    output_path = Path(output_pdf)
    writer = PdfWriter()
    total_pages = 0

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)

        for idx, filepath in enumerate(input_files):
            src = Path(filepath)
            if not src.exists():
                print(f"  ✗ NOT FOUND — skipping: {src}")
                continue

            ext = src.suffix.lower()
            tmp_pdf = tmp_path / f"part_{idx:04d}.pdf"

            print(f"Processing [{idx+1}/{len(input_files)}]: {src.name}")

            try:
                if ext in PDF_EXTS:
                    pdf_pass_through(src, tmp_pdf)
                elif ext in PPT_EXTS:
                    ppt_to_pdf(src, tmp_pdf)
                elif ext in IMAGE_EXTS:
                    image_to_pdf(src, tmp_pdf)
                else:
                    print(f"  ✗ Unsupported format ({ext}) — skipping")
                    continue

                # Append pages to writer
                reader = PdfReader(str(tmp_pdf))
                for page in reader.pages:
                    writer.add_page(page)
                total_pages += len(reader.pages)

            except Exception as e:
                print(f"  ✗ ERROR processing {src.name}: {e}")

    if total_pages == 0:
        print("\nNo pages were collected — output not written.")
        sys.exit(1)

    with open(output_path, "wb") as f:
        writer.write(f)

    size_kb = output_path.stat().st_size / 1024
    print(f"\n✅  Done! {total_pages} pages → {output_path}  ({size_kb:.1f} KB)")


# ─── CLI ──────────────────────────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(
        description="Merge PDFs, PPT/PPTX, and images into one PDF."
    )
    parser.add_argument(
        "files", nargs="+",
        help="Input files (PDF, PPT, PPTX, JPG, PNG, …)"
    )
    parser.add_argument(
        "-o", "--output", default="merged_output.pdf",
        help="Output PDF path (default: merged_output.pdf)"
    )
    args = parser.parse_args()
    merge(args.files, args.output)


if __name__ == "__main__":
    main()
