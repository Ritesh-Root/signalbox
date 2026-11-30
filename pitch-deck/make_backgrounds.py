"""Render each official template page with its placeholder content removed.
Only text and vector line-art (placeholder headings, dashed boxes) are stripped;
every image layer of the theme (background, banners, white boxes) is kept as-is."""
import sys, pymupdf as fitz
pdf, out = sys.argv[1], sys.argv[2]
doc = fitz.open(pdf)
W = 2560  # px width of each background
for i, page in enumerate(doc):
    page.add_redact_annot(page.rect, fill=False)
    page.apply_redactions(images=fitz.PDF_REDACT_IMAGE_NONE,
                          graphics=fitz.PDF_REDACT_LINE_ART_REMOVE_IF_TOUCHED,
                          text=fitz.PDF_REDACT_TEXT_REMOVE)
    zoom = W / page.rect.width
    pix = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom))
    pix.save(f"{out}/bg{i+1:02d}.jpg", jpg_quality=92)
    def run(coords):
        best, cur, start, bs = 0, 0, 0, 0
        for k, (x, y) in enumerate(coords):
            if min(pix.pixel(x, y)) >= 245:
                if cur == 0: start = k
                cur += 1
                if cur > best: best, bs = cur, start
            else:
                cur = 0
        return bs, bs + best
    my = int(pix.height * 0.62); mx = int(pix.width * 0.30)
    x0, x1 = run([(x, my) for x in range(pix.width)])
    y0, y1 = run([(mx, y) for y in range(pix.height)])
    s = 13.333 / pix.width
    print(f"page {i+1}: white box x {x0*s:.2f}-{x1*s:.2f} in, y {y0*s:.2f}-{y1*s:.2f} in")
