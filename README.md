---
title: PDF PPT Image Merger
emoji: 📚
colorFrom: blue
colorTo: indigo
sdk: docker
app_file: app.py
pinned: true
---
# 📚 Notes Merger

> Merge PDFs, PowerPoint files, and images into one clean PDF — with a simple drag-and-drop web UI powered by Streamlit.

---

## 📌 Table of Contents

- [What is this?](#what-is-this)
- [Features](#features)
- [Supported File Types](#supported-file-types)
- [Project Structure](#project-structure)
- [Requirements](#requirements)
- [Installation](#installation)
- [How to Run](#how-to-run)
- [How to Use](#how-to-use)
- [How It Works (Technical)](#how-it-works-technical)
- [Common Errors & Fixes](#common-errors--fixes)
- [Screenshots](#screenshots)
- [Future Ideas](#future-ideas)
- [Author](#author)

---

## What is this?

**Notes Merger** is a local web app that lets you upload any number of notes files — PDFs, PPT/PPTX slides, and screenshot images — and merges them all into **one single PDF file** that you can download instantly.

Built for students who have subject notes scattered across different file types with long, random filenames. Instead of manually renaming or organizing them, just upload everything and hit merge.

---

## Features

- ✅ Upload 20, 30, 50+ files at once — no limit
- ✅ Supports PDF, PPT, PPTX, JPG, PNG, WEBP, BMP, GIF, TIFF
- ✅ Drag and drop or click to browse
- ✅ Shows all uploaded files with type badges (PDF / PPT / IMG)
- ✅ Live progress bar during merge
- ✅ Custom output filename
- ✅ One-click download of the merged PDF
- ✅ Runs 100% locally — no internet needed, no data uploaded anywhere
- ✅ Images are auto-fitted to A4 page size with margins

---

## Supported File Types

| Type | Extensions | How it's handled |
|------|-----------|-----------------|
| PDF | `.pdf` | Merged directly, pages preserved |
| PowerPoint | `.ppt`, `.pptx` | Converted to PDF via LibreOffice, then merged |
| Images | `.jpg`, `.jpeg`, `.png`, `.bmp`, `.gif`, `.webp`, `.tiff`, `.tif` | Fitted to A4 page via ReportLab, then merged |

---

## Project Structure

```
notes-merger/
│
├── notes_merger_app.py      # Main Streamlit app (run this)
├── merge_to_pdf.py          # CLI version (terminal use)
├── README.md                # This file
└── requirements.txt         # Python dependencies
```

---

## Requirements

### Software

| Requirement | Version | Purpose |
|------------|---------|---------|
| Python | 3.10 or higher | Run the app |
| LibreOffice | Any recent version | Convert PPT/PPTX to PDF |

### Python Libraries

```
streamlit
pypdf
pillow
python-pptx
reportlab
```

---

## Installation

### Step 1 — Install Python

Download from [python.org/downloads](https://python.org/downloads)

> ⚠️ **Important:** During installation on Windows, tick the checkbox **"Add Python to PATH"** before clicking Install.

Verify:
```bash
python --version
# Should show: Python 3.10.x or higher
```

---

### Step 2 — Install LibreOffice

Download from [libreoffice.org](https://www.libreoffice.org/download/download-libreoffice/)

Install it normally. No extra configuration needed.

> LibreOffice is only used for PPT/PPTX conversion. If you only have PDFs and images, you can skip this step.

---

### Step 3 — Install Python Libraries

Open Command Prompt (Windows) or Terminal (Mac/Linux) and run:

```bash
pip install streamlit pypdf pillow python-pptx reportlab
```

Wait for everything to finish installing. This is a one-time step.

---

### Step 4 — Download the App

Download `notes_merger_app.py` and place it in any folder, for example:

```
C:\Users\YourName\NotesMerger\notes_merger_app.py
```

---

## How to Run

### Open Command Prompt in your folder

**Windows:** Go to your `NotesMerger` folder in File Explorer → click the address bar at the top → type `cmd` → press Enter.

**Mac/Linux:** Open Terminal and `cd` into your folder:
```bash
cd ~/NotesMerger
```

### Run the app

```bash
streamlit run notes_merger_app.py
```

Your browser will open automatically at:
```
http://localhost:8501
```

> If the browser doesn't open automatically, copy that URL and paste it in your browser manually.

### Stop the app

Press `Ctrl + C` in the terminal window.

---

## How to Use

**1. Open the app** in your browser (it opens automatically after running the command above)

**2. Upload your files**
- Click the upload box or drag and drop files into it
- Select all your files at once — hold `Ctrl` and click to select multiple, or press `Ctrl + A` to select all files in a folder
- No limit on number of files

**3. Review the file list**
- Every uploaded file appears with a colored badge showing its type (PDF, PPT, IMG)
- File size is shown on the right

**4. Set output filename** *(optional)*
- Default is `merged_notes.pdf`
- Change it to anything you like, e.g. `CS_Chapter3_Complete.pdf`

**5. Click "Merge to PDF"**
- A progress bar shows each file being processed in real time
- Processing time depends on file sizes — PPT files take a few seconds each

**6. Download**
- Once done, a green download button appears
- Click it to save the merged PDF to your Downloads folder

---

## How It Works (Technical)

### PDF files
Opened with `pypdf.PdfReader`. Each page is added directly to the output `PdfWriter` — no quality loss, no re-rendering.

### PPT / PPTX files
Saved temporarily to disk, then converted to PDF using LibreOffice in headless (no GUI) mode:
```bash
libreoffice --headless --convert-to pdf --outdir /tmp input.pptx
```
The resulting PDF is then merged like a normal PDF.

### Image files
Opened with Pillow, scaled to fit A4 (595 × 842 points) with a 20pt margin while preserving aspect ratio. Rendered onto a new PDF page using ReportLab's canvas, then merged.

### Merge process
All converted PDFs are fed into a single `pypdf.PdfWriter` which writes the final output to a `BytesIO` buffer. Streamlit serves this buffer as a downloadable file — nothing is permanently saved on disk.

---

## Common Errors & Fixes

### `streamlit: command not found`
Python's Scripts folder is not in PATH.

Fix on Windows:
```bash
python -m streamlit run notes_merger_app.py
```

---

### `LibreOffice failed` when uploading PPT
LibreOffice is not installed or not found in PATH.

Fix: Install LibreOffice from [libreoffice.org](https://www.libreoffice.org). On Windows, it's usually found automatically. On Linux:
```bash
sudo apt install libreoffice
```

---

### `PIL: cannot identify image file`
The image file is corrupted or has a wrong extension.

Fix: Open the image in any viewer to confirm it works, then re-upload.

---

### Upload is very slow for large files
Streamlit has a default upload limit of 200MB per file. For larger files, add this config:

Create a file at `.streamlit/config.toml` in the same folder as the app:
```toml
[server]
maxUploadSize = 1000
```
This sets the limit to 1000MB (1GB).

---

### Merged PDF is missing some files
Check the terminal window — any files that failed to process will show a warning or error message with the filename and reason.

---

## Future Ideas

- [ ] Drag to reorder files before merging
- [ ] Mistral AI integration — auto-detect subject/topic from each file
- [ ] Page number injection into the merged PDF
- [ ] Split a PDF into individual pages
- [ ] Password-protect the output PDF
- [ ] Dark mode UI

---

## CLI Version (Optional)

If you prefer the terminal, `merge_to_pdf.py` works without Streamlit:

```bash
python merge_to_pdf.py file1.pdf slide.pptx photo.png -o output.pdf
```

List files in the order you want them merged. The `-o` flag sets the output filename.

---

## Author

**Maaz Ali**
CS Student · Android Developer · AI Engineering

- GitHub: [@maazzalii](https://github.com/maazzalii)
- Apps on Google Play: Prayer Times/Azan/Adhkar · GPA & CGPA Calculator

---

## License

This project is open source and free to use for personal and academic purposes.
