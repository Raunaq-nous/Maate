"""Turn an uploaded file into page images (and, for digital PDFs, their own text)."""
import io
import logging

logger = logging.getLogger(__name__)

MAX_PDF_PAGES = 20
# A page with less embedded text than this is treated as a scan and sent to OCR
MIN_PAGE_TEXT = 40


class ImagePreprocessor:
    """Preprocess images for optimal OCR accuracy."""

    def pages(self, content: bytes, content_type: str | None) -> list[str | bytes]:
        """
        One entry per page: `str` when the PDF already carries its text,
        `bytes` (a PNG) when the page has to be read by OCR.
        """
        logger.info(f"Preprocessing document ({content_type}, {len(content)} bytes)")
        if content_type == "application/pdf" or content[:5] == b"%PDF-":
            return self._process_pdf(content)
        return [self._process_image(content)]

    def _process_pdf(self, content: bytes) -> list[str | bytes]:
        import pdfplumber

        pages: list[str | bytes] = []
        with pdfplumber.open(io.BytesIO(content)) as pdf:
            if len(pdf.pages) > MAX_PDF_PAGES:
                # Never read half a report and present it as the whole
                raise ValueError(f"PDF has {len(pdf.pages)} pages, the limit is {MAX_PDF_PAGES}")
            for page in pdf.pages:
                text = page.extract_text() or ""
                if len(text.strip()) >= MIN_PAGE_TEXT:
                    pages.append(text)
                else:
                    buf = io.BytesIO()
                    page.to_image(resolution=300).original.save(buf, format="PNG")
                    pages.append(self._process_image(buf.getvalue()))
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
