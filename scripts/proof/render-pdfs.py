"""Render every page for visual QA; keep intermediates in the ignored build directory."""
import sys
from pathlib import Path
import pymupdf

source, prefix = sys.argv[1:]
doc = pymupdf.open(source)
for index, page in enumerate(doc):
    page.get_pixmap(matrix=pymupdf.Matrix(1.5, 1.5), alpha=False).save(f"{prefix}-{index + 1}.png")
Path(f"{prefix}.txt").write_text("\n".join(page.get_text() for page in doc))
print(f"Rendered {len(doc)} pages from {Path(source).name}.")
