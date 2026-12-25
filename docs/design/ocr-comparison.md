# Free OCR engines compared (refocus 4D.1)

Measured 14 December 2026. Both engines are free, open source and run on our own machines, so nothing is sent to another company. The only downloads are each engine's open model files.

## What was measured

The free test set's pictures, read as they are, with no clean-up (4D.3 comes later):

| Case | What it is |
|---|---|
| 13 | A fuel receipt, photographed at an angle |
| 14 | A delivery note, scanned (its page image taken out of the PDF) |
| 15 | A Turkish invoice, photographed at an angle |
| 18 | A handwritten production log, photographed |
| 16 | An unreadable photo, which must not be read |

**Digits right** counts each figure, reference and date printed on the page (28 in all) that the engine returned exactly. Real faded photos from the owner (O2) are not yet available, so this result is provisional for faded and handwritten pages.

## Results

| | Tesseract (`tesseract.js` 6, English LSTM) | RapidOCR 1.4.4 (PaddleOCR PP-OCRv4 models on ONNX) |
|---|---|---|
| Fuel receipt photo (13) | 5 of 6 (`2291` read as `229]`) | 6 of 6 |
| Delivery note scan (14) | 7 of 7 | 7 of 7 |
| Invoice photo (15) | 7 of 7 | 7 of 7 |
| Handwritten log (18) | 4 of 8, and **`14,320` read as `14,220`, at 88% confidence** | 6 of 8 (`2611-A` as `26i1-A`) |
| **All digits** | **23 of 28 (82%)**; printed pages 19 of 20 | **26 of 28 (93%)**; printed pages 20 of 20 |
| Unreadable photo (16) | "=" at 25% confidence: refusable | nothing: refusable |
| Words kept apart | Yes | **No**: "GOODSDELIVERYNOTE", "Noteno88340", which the label readers cannot read |
| Time per page | about 0.5 s | about 1.5 s |
| Memory | about 220 MB | about 1.1 GB |
| What it adds to a deploy | about 36 MB (JavaScript and WASM) plus 14 MB English model | about 200 MB (Python, ONNX runtime, OpenCV, numpy) plus models |
| Where it can run | Inside the existing Node extraction job | Only as its own Python service |
| Licence | Apache-2.0 (models: MIT package) | Apache-2.0 |

## Choice

**Tesseract (`tesseract.js`), inside the extraction job, with its English model shipped in the app and never fetched at run time.**

- It reads printed scans and photos as well as RapidOCR (19 of 20 against 20 of 20). It keeps the spaces between words, which arbor's label readers depend on.
- It needs no new service, a fifth of the memory and a third of the time, and fits the current hosting.
- **Its weakness is handwriting** (4 of 8). It can also return a wrong digit with high confidence, here 88%, above the 0.85 review threshold. So no value from a picture can be trusted on confidence alone, and 4D.5's rule is kept without exception: every quantity, unit, date and code read from a picture is shown to a person beside the image before it is saved.
- **RapidOCR stays the alternative.** If the owner's real faded and handwritten photos (O2) show Tesseract is not good enough, RapidOCR runs as its own small service. The step that joins its words back into lines would be built then.
