import streamlit as st
import tempfile
import shutil
import subprocess
import os
from pathlib import Path
from io import BytesIO

from pypdf import PdfWriter, PdfReader
from PIL import Image
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas as rl_canvas

# ── page config ──────────────────────────────────────────────────────────────
st.set_page_config(
    page_title="Notes Merger",
    page_icon="📚",
    layout="centered"
)

# ── custom CSS ────────────────────────────────────────────────────────────────
st.markdown("""
<style>
    .main { max-width: 760px; }
    .stProgress > div > div { background-color: #185FA5; }
    div[data-testid="stFileUploader"] { border: 2px dashed #B4B2A9; border-radius: 12px; padding: 8px; }
    .file-row { background: #f9f9f7; border: 1px solid #E5E3DC; border-radius: 8px; padding: 10px 14px; margin: 5px 0; font-size: 14px; }
    .badge { display: inline-block; padding: 2px 9px; border-radius: 99px; font-size: 11px; font-weight: 600; margin-right: 6px; }
    .badge-pdf  { background:#FCEBEB; color:#A32D2D; }
    .badge-ppt  { background:#FAEEDA; color:#854F0B; }
    .badge-img  { background:#E1F5EE; color:#0F6E56; }
</style>
""", unsafe_allow_html=True)


# ── helpers ───────────────────────────────────────────────────────────────────

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".gif", ".webp", ".tiff", ".tif"}
PPT_EXTS   = {".ppt", ".pptx"}
PDF_EXTS   = {".pdf"}

def get_badge(ext: str) -> str:
    if ext in PDF_EXTS:
        return '<span class="badge badge-pdf">PDF</span>'
    if ext in PPT_EXTS:
        return '<span class="badge badge-ppt">PPT</span>'
    return '<span class="badge badge-img">IMG</span>'

def image_to_pdf_bytes(file_bytes: bytes, ext: str) -> bytes:
    """Convert image bytes → single-page A4 PDF bytes."""
    img = Image.open(BytesIO(file_bytes)).convert("RGB")
    iw, ih = img.size
    aw, ah = A4
    margin = 20
    scale = min((aw - 2*margin) / iw, (ah - 2*margin) / ih, 1.0)
    dw, dh = iw * scale, ih * scale
    x, y = (aw - dw) / 2, (ah - dh) / 2

    buf = BytesIO()
    c = rl_canvas.Canvas(buf, pagesize=A4)
    c.drawInlineImage(img, x, y, width=dw, height=dh)
    c.save()
    return buf.getvalue()

def ppt_to_pdf_bytes(file_bytes: bytes, filename: str) -> bytes:
    """Convert PPT/PPTX bytes → PDF bytes via LibreOffice."""
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / filename
        src.write_bytes(file_bytes)
        result = subprocess.run(
            ["libreoffice", "--headless", "--convert-to", "pdf", "--outdir", tmp, str(src)],
            capture_output=True, text=True, timeout=120
        )
        if result.returncode != 0:
            raise RuntimeError(f"LibreOffice failed: {result.stderr[:200]}")
        out = Path(tmp) / (src.stem + ".pdf")
        if not out.exists():
            raise FileNotFoundError("LibreOffice did not produce a PDF.")
        return out.read_bytes()

def merge_files(uploaded_files) -> bytes:
    """Merge all uploaded files into one PDF, return bytes."""
    writer = PdfWriter()
    total = len(uploaded_files)

    progress = st.progress(0, text="Starting merge…")
    status   = st.empty()

    for i, uf in enumerate(uploaded_files):
        name = uf.name
        ext  = Path(name).suffix.lower()
        file_bytes = uf.read()

        status.markdown(f"**Processing {i+1}/{total}:** `{name}`")
        progress.progress((i) / total, text=f"Processing {i+1} of {total}…")

        try:
            if ext in PDF_EXTS:
                reader = PdfReader(BytesIO(file_bytes))
                for page in reader.pages:
                    writer.add_page(page)

            elif ext in PPT_EXTS:
                pdf_bytes = ppt_to_pdf_bytes(file_bytes, name)
                reader = PdfReader(BytesIO(pdf_bytes))
                for page in reader.pages:
                    writer.add_page(page)

            elif ext in IMAGE_EXTS:
                pdf_bytes = image_to_pdf_bytes(file_bytes, ext)
                reader = PdfReader(BytesIO(pdf_bytes))
                for page in reader.pages:
                    writer.add_page(page)

            else:
                st.warning(f"Skipped unsupported file: {name}")

        except Exception as e:
            st.error(f"Error processing `{name}`: {e}")

    progress.progress(1.0, text="Finalizing PDF…")
    status.empty()

    out_buf = BytesIO()
    writer.write(out_buf)
    progress.empty()
    return out_buf.getvalue()


# ── UI ────────────────────────────────────────────────────────────────────────

st.title("📚 Notes Merger")
st.caption("Upload any mix of PDFs, PPTs, and images → get one merged PDF")

st.divider()

uploaded = st.file_uploader(
    "Drop your files here",
    type=["pdf", "ppt", "pptx", "jpg", "jpeg", "png", "bmp", "gif", "webp", "tiff", "tif"],
    accept_multiple_files=True,
    help="You can upload as many files as you want — 20, 30, 50+, no problem"
)

if uploaded:
    st.markdown(f"**{len(uploaded)} file(s) uploaded**")

    # Show file list with badges
    for uf in uploaded:
        ext = Path(uf.name).suffix.lower()
        size_kb = round(uf.size / 1024, 1)
        badge = get_badge(ext)
        st.markdown(
            f'<div class="file-row">{badge} {uf.name} <span style="color:#B4B2A9;font-size:12px;float:right">{size_kb} KB</span></div>',
            unsafe_allow_html=True
        )

    st.divider()

    col1, col2 = st.columns([2, 1])
    with col1:
        output_name = st.text_input("Output filename", value="merged_notes.pdf")
    with col2:
        st.write("")
        st.write("")
        merge_clicked = st.button("🗂️ Merge to PDF", type="primary", use_container_width=True)

    if merge_clicked:
        if not output_name.endswith(".pdf"):
            output_name += ".pdf"

        with st.spinner("Merging…"):
            try:
                merged_bytes = merge_files(uploaded)
                st.success(f"Done! {len(uploaded)} files merged successfully.")
                st.download_button(
                    label="⬇️ Download merged PDF",
                    data=merged_bytes,
                    file_name=output_name,
                    mime="application/pdf",
                    use_container_width=True
                )
            except Exception as e:
                st.error(f"Merge failed: {e}")

else:
    st.info("Upload your notes files above to get started. No limit on number of files!")

st.divider()
st.caption("Supports: PDF · PPT · PPTX · JPG · PNG · WEBP · BMP · GIF · TIFF")
