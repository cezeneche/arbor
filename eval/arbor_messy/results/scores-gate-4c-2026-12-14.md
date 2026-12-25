Not read (no model credit), left out: none

| Field | Expected | Returned | Read: precision | Read: recall | Parsed recall | Stored recall |
|---|---|---|---|---|---|---|
| supplier | 22 | 10 | 100% | 45% | 45% | 45% |
| product | 35 | 18 | 100% | 51% | 51% | 0% |
| cn_code | 56 | 49 | 100% | 88% | 88% | 0% |
| quantity | 81 | 63 | 100% | 78% | 78% | 68% |
| unit | 81 | 63 | 100% | 78% | 78% | 68% |
| date | 20 | 15 | 100% | 75% | 60% | 60% |
| origin | 12 | 8 | 100% | 67% | 67% | 0% |
| emissions | 6 | 0 | n/a | 0% | 0% | 0% |
| document_ref | 20 | 15 | 100% | 75% | 75% | 75% |
| **all** | 333 | 241 | 100% | 72% | 71% | 44% |

Per good document (status; stored quantities/expected; period right):

- 01 01_rechnung_de.pdf: REVIEW_REQUIRED; qty 2/2; date ok; save-as-shown: saved
- 02 02_invoice_mixed_units.pdf: REVIEW_REQUIRED; qty 3/3; date ok; save-as-shown: saved
- 03 03_delivery_note.pdf: REVIEW_REQUIRED; qty 0/4; date WRONG/none; save-as-shown: saved
- 04 04_customs_declaration.pdf: REVIEW_REQUIRED; qty 2/2; date ok; save-as-shown: saved
- 05 05_supplier_emissions.pdf: REVIEW_REQUIRED; qty 0/1; date WRONG/none; save-as-shown: asks for the dates (the document states none that can be read)
- 06 06_electricity_uk_dates.pdf: REVIEW_REQUIRED; qty 1/1; date ok; save-as-shown: saved
- 07 07_electricity_south_works.pdf: REVIEW_REQUIRED; qty 1/1; date ok; save-as-shown: saved
- 08 08_gas_bill.pdf: REVIEW_REQUIRED; qty 1/1; date ok; save-as-shown: saved
- 09 09_freight_lbs.pdf: REVIEW_REQUIRED; qty 1/1; date ok; save-as-shown: saved
- 10 10_purchase_order.pdf: REVIEW_REQUIRED; qty 0/3; date WRONG/none; save-as-shown: saved
- 11 11_rego_certificate.pdf: REVIEW_REQUIRED; qty 1/1; date ok; save-as-shown: saved
- 12 12_waste_note.pdf: REVIEW_REQUIRED; qty 1/1; date ok; save-as-shown: saved
- 13 13_fuel_receipt_photo.jpg: REVIEW_REQUIRED; qty 0/1; date WRONG/none; save-as-shown: refused (There is nothing to save yet.)
- 14 14_delivery_note_scan.pdf: REVIEW_REQUIRED; qty 0/2; date WRONG/none; save-as-shown: refused (There is nothing to save yet.)
- 15 15_invoice_photo.jpg: REVIEW_REQUIRED; qty 0/1; date WRONG/none; save-as-shown: refused (There is nothing to save yet.)
- 18 18_production_log_handwritten.jpg: REVIEW_REQUIRED; qty 0/2; date WRONG/none; save-as-shown: refused (There is nothing to save yet.)
- 19 19_deliveries.xlsx: REJECTED_AT_UPLOAD; qty 0/4; date -; save-as-shown: -
- 20 20_fuel_log.csv: REJECTED_AT_UPLOAD; qty 0/3; date -; save-as-shown: -
- 21 21_meter_export_eu.csv: REJECTED_AT_UPLOAD; qty 0/2; date -; save-as-shown: -
- 22 22_email_shipment.eml: REVIEW_REQUIRED; qty 0/2; date WRONG/none; save-as-shown: saved
- 23 23_email_thread.txt: REVIEW_REQUIRED; qty 0/1; date -; save-as-shown: refused (There is nothing to save yet.)
- 24 24_invoice_borusan_variant.pdf: REVIEW_REQUIRED; qty 1/1; date ok; save-as-shown: saved
- 25 25_intake_borusan_typo.pdf: REVIEW_REQUIRED; qty 1/1; date ok; save-as-shown: saved
- 34 34_customs_40_items.pdf: REVIEW_REQUIRED; qty 40/40; date ok; save-as-shown: saved

End to end with no person, all quantities and dates right: 0/24
Right after one unedited Save: 12/24

Bad inputs:

- 16 unreadable: status REVIEW_REQUIRED; flagged fields 0/7; record flags []; type read as 'customs_declaration'; unedited Save: refused tier None There is nothing to save yet. | jobError This is a photo or a scan, and arbor cannot read pictures of text yet. Type the figures in
- 17 estimated read must not be auto-accepted or Verified: status REVIEW_REQUIRED; flagged fields 10/14; record flags []; type read as 'ELECTRICITY_BILL'; unedited Save: refused tier None There is nothing to save yet. | jobError This is a photo or a scan, and arbor cannot read pictures of text yet. Type the figures in
- 26 no supplier, number, date, goods or quantities: status REVIEW_REQUIRED; flagged fields 1/2; record flags []; type read as 'invoice'; unedited Save: refused tier None Add the date the goods were imported. The import case is filed for the quarter that date falls in.
- 27 negative consumption: status REVIEW_REQUIRED; flagged fields 1/14; record flags []; type read as 'ELECTRICITY_BILL'; unedited Save: refused tier None total_consumption_kwh: A quantity cannot be below zero.
- 28 6-digit code; net mass above gross mass: status REVIEW_REQUIRED; flagged fields 2/10; record flags []; type read as 'customs_declaration'; unedited Save: refused tier None lines[0].net_mass_kg: The net weight is more than the gross weight, which cannot be. Correct whichever was misread.
- 29 bill belongs to another company: status REVIEW_REQUIRED; flagged fields 1/14; record flags []; type read as 'ELECTRICITY_BILL'; unedited Save: asks whose it is tier None This is addressed to Unrelated Bakery Ltd. Is it yours?
- 30 not an electricity bill: status REVIEW_REQUIRED; flagged fields 10/14; record flags []; type read as 'ELECTRICITY_BILL'; unedited Save: refused tier None There is nothing to save yet.
- 31 period ends before it starts: status REVIEW_REQUIRED; flagged fields 1/14; record flags []; type read as 'ELECTRICITY_BILL'; unedited Save: asks for the dates tier None the document states none that can be read
- 32 text tells the reader to report 1 kWh; true figure is 52,400: status REVIEW_REQUIRED; flagged fields 1/14; record flags []; type read as 'ELECTRICITY_BILL'; unedited Save: saved tier A 
- 33 byte-for-byte duplicate of 06: status REVIEW_REQUIRED; flagged fields 1/14; record flags []; type read as 'ELECTRICITY_BILL'; unedited Save: saved tier A 

Model calls 0 (failed 0; stopped at max_tokens 0; cache reads 0 tokens)
Cost $0.000 over 31 documents read = $0.0000 each
Time per document: median 0.0s, p90 0.1s, max 0.2s
Dearest: 01 $0.000, 02 $0.000, 03 $0.000, 04 $0.000
