"""Turn an uploaded file into page images (and, for digital PDFs, their own text)."""
import io
import logging
from dataclasses import dataclass
from typing import Any

from app.pipeline.result_table import read_results

logger = logging.getLogger(__name__)

# A hospital prints a whole stay into one file. Pages with text take a moment, scans take seconds each.
MAX_PDF_PAGES = 200
MAX_SCANNED_PAGES = 20
# A page with less embedded text than this is treated as a scan and sent to OCR
MIN_PAGE_TEXT = 40
# A picture this large is the page itself: a scan with a line of print under it
SCAN_SHARE = 0.4


@dataclass
class PageContent:
    text: str = ""
    # Set when the page has to be read by OCR
    image: bytes | None = None
    # Values from a table with dates above its columns, None when there is no such table
    results: list[dict[str, Any]] | None = None


class ImagePreprocessor:
    """Preprocess images for optimal OCR accuracy."""

    def pages(self, content: bytes, content_type: str | None) -> list[PageContent]:
        """
        One entry per page. A digital PDF carries its own text, a photo or a scan only an image,
        and a scanned note with a printed footer has both.
        """
        logger.info(f"Preprocessing document ({content_type}, {len(content)} bytes)")
        if content_type == "application/pdf" or content[:5] == b"%PDF-":
            return self._process_pdf(content)
        return [PageContent(image=self._process_image(content))]

    def _process_pdf(self, content: bytes) -> list[PageContent]:
        import pdfplumber

        pages: list[PageContent] = []
        scans = 0
        with pdfplumber.open(io.BytesIO(content)) as pdf:
            if len(pdf.pages) > MAX_PDF_PAGES:
                # Never read half a report and present it as the whole
                raise ValueError(f"PDF has {len(pdf.pages)} pages, the limit is {MAX_PDF_PAGES}")
            for page in pdf.pages:
                text = page.extract_text() or ""
                scan = any(
                    i["width"] * i["height"] > SCAN_SHARE * page.width * page.height for i in page.images
                )
                found = PageContent(text)
                if scan or len(text.strip()) < MIN_PAGE_TEXT:
                    scans += 1
                    if scans > MAX_SCANNED_PAGES:
                        raise ValueError(f"PDF has more than {MAX_SCANNED_PAGES} scanned pages")
                    buf = io.BytesIO()
                    page.to_image(resolution=300).original.save(buf, format="PNG")
                    found.image = self._process_image(buf.getvalue())
                else:
                    found.results = read_results(page.extract_words())
                pages.append(found)
                # A long file must not keep every page in memory
                page.close()
        return pages

    def _process_image(self, content: bytes) -> bytes:
        """
        Apply image enhancement pipeline:
        1. Turn phone photos the right way up (EXIF orientation)
        2. Alpha / palette conversion to solid white background
        3. Grayscale conversion
        4. Autocontrast dynamic range normalization
        5. Resolution upscale for low-DPI / small text (preserves decimal points and small punctuation)
        6. Save as 300 DPI PNG
        """
        from PIL import Image, ImageOps

        try:
            image = ImageOps.exif_transpose(Image.open(io.BytesIO(content)))

            if image.mode in ("RGBA", "LA", "P"):
                image = image.convert("RGBA")
                background = Image.new("RGB", image.size, (255, 255, 255))
                background.paste(image, mask=image.split()[-1])
                image = background
            elif image.mode not in ("RGB", "L"):
                image = image.convert("RGB")

            gray = ImageOps.autocontrast(ImageOps.grayscale(image), cutoff=1)

            # Tesseract LSTM requires ~30px character height.
            # Low-res or standard 72/96 DPI images have tiny 1-2px dots that get filtered as speckle noise.
            w, h = gray.size
            scale = 2.5 if w < 1200 else 1.5 if w < 2000 else 1.0
            if scale > 1.0:
                gray = gray.resize((int(w * scale), int(h * scale)), Image.Resampling.LANCZOS)

            buf = io.BytesIO()
            gray.save(buf, format="PNG", dpi=(300, 300))
            return buf.getvalue()
        except Exception as e:
            logger.warning(f"Image preprocessing fallback to raw content: {e}")
            return content
