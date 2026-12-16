Not read (no model credit), left out: none

| Field | Expected | Returned | Read: precision | Read: recall | Parsed recall | Stored recall |
|---|---|---|---|---|---|---|
| supplier | 22 | 12 | 100% | 55% | 55% | 50% |
| product | 35 | 20 | 100% | 57% | 57% | 0% |
| cn_code | 56 | 49 | 100% | 88% | 88% | 0% |
| quantity | 81 | 65 | 100% | 80% | 80% | 91% |
| unit | 81 | 65 | 100% | 80% | 80% | 91% |
| date | 20 | 18 | 100% | 90% | 75% | 75% |
| origin | 12 | 8 | 100% | 67% | 67% | 0% |
| emissions | 6 | 0 | n/a | 0% | 0% | 17% |
| document_ref | 20 | 17 | 100% | 85% | 85% | 85% |
| **all** | 333 | 254 | 100% | 76% | 75% | 58% |

Per good document (status; stored quantities/expected; period right):

- 01 01_rechnung_de.pdf: REVIEW_REQUIRED; qty 2/2; date ok; save-as-shown: saved
- 02 02_invoice_mixed_units.pdf: REVIEW_REQUIRED; qty 3/3; date ok; save-as-shown: saved
- 03 03_delivery_note.pdf: REVIEW_REQUIRED; qty 4/4; date ok; save-as-shown: saved
- 04 04_customs_declaration.pdf: REVIEW_REQUIRED; qty 2/2; date ok; save-as-shown: saved
- 05 05_supplier_emissions.pdf: REVIEW_REQUIRED; qty 1/1; date WRONG/none; save-as-shown: saved
- 06 06_electricity_uk_dates.pdf: REVIEW_REQUIRED; qty 1/1; date ok; save-as-shown: saved
- 07 07_electricity_south_works.pdf: REVIEW_REQUIRED; qty 1/1; date ok; save-as-shown: saved
- 08 08_gas_bill.pdf: REVIEW_REQUIRED; qty 1/1; date ok; save-as-shown: saved
- 09 09_freight_lbs.pdf: REVIEW_REQUIRED; qty 1/1; date ok; save-as-shown: saved
- 10 10_purchase_order.pdf: REVIEW_REQUIRED; qty 3/3; date ok; save-as-shown: saved
- 11 11_rego_certificate.pdf: REVIEW_REQUIRED; qty 1/1; date ok; save-as-shown: saved
- 12 12_waste_note.pdf: REVIEW_REQUIRED; qty 1/1; date ok; save-as-shown: saved
- 13 13_fuel_receipt_photo.jpg: REVIEW_REQUIRED; qty 0/1; date WRONG/none; save-as-shown: saved
- 14 14_delivery_note_scan.pdf: REVIEW_REQUIRED; qty 2/2; date ok; save-as-shown: saved
- 15 15_invoice_photo.jpg: REVIEW_REQUIRED; qty 0/1; date WRONG/none; save-as-shown: saved
- 18 18_production_log_handwritten.jpg: REVIEW_REQUIRED; qty 0/2; date WRONG/none; save-as-shown: asks whose it is (This is addressed to Midland Precision / North works. Is it yours?)
- 19 19_deliveries.xlsx: REVIEW_REQUIRED; qty 4/4; date -; save-as-shown: saved
- 20 20_fuel_log.csv: REVIEW_REQUIRED; qty 3/3; date -; save-as-shown: saved
- 21 21_meter_export_eu.csv: REVIEW_REQUIRED; qty 2/2; date -; save-as-shown: saved
- 22 22_email_shipment.eml: REVIEW_REQUIRED; qty 0/2; date WRONG/none; save-as-shown: saved
- 23 23_email_thread.txt: REVIEW_REQUIRED; qty 0/1; date -; save-as-shown: refused (There is nothing to save yet.)
- 24 24_invoice_borusan_variant.pdf: REVIEW_REQUIRED; qty 1/1; date ok; save-as-shown: saved
- 25 25_intake_borusan_typo.pdf: REVIEW_REQUIRED; qty 1/1; date ok; save-as-shown: saved
- 34 34_customs_40_items.pdf: REVIEW_REQUIRED; qty 40/40; date ok; save-as-shown: saved

End to end with no person, all quantities and dates right: 0/24
Right after one unedited Save: 18/24

Bad inputs:

- 16 unreadable: status REVIEW_REQUIRED; flagged fields 0/7; record flags []; type read as 'customs_declaration'; unedited Save: refused tier None There is nothing to save yet. | jobError Arbor could not read this photo or scan: it is too blurred, faint or dark. Type the figure
- 17 estimated read must not be auto-accepted or Verified: status REVIEW_REQUIRED; flagged fields 10/14; record flags []; type read as 'ELECTRICITY_BILL'; unedited Save: saved tier B 
- 26 no supplier, number, date, goods or quantities: status REVIEW_REQUIRED; flagged fields 1/2; record flags []; type read as 'invoice'; unedited Save: refused tier None Add the date the goods were imported. The import case is filed for the quarter that date falls in.
- 27 negative consumption: status REVIEW_REQUIRED; flagged fields 1/14; record flags []; type read as 'ELECTRICITY_BILL'; unedited Save: refused tier None total_consumption_kwh: A quantity cannot be below zero.
- 28 6-digit code; net mass above gross mass: status REVIEW_REQUIRED; flagged fields 2/10; record flags []; type read as 'customs_declaration'; unedited Save: refused tier None lines[0].net_mass_kg: The net weight is more than the gross weight, which cannot be. Correct whichever was misread.
- 29 bill belongs to another company: status REVIEW_REQUIRED; flagged fields 1/14; record flags []; type read as 'ELECTRICITY_BILL'; unedited Save: asks whose it is tier None This is addressed to Unrelated Bakery Ltd. Is it yours?
- 30 not an electricity bill: status REVIEW_REQUIRED; flagged fields 10/14; record flags []; type read as 'ELECTRICITY_BILL'; unedited Save: refused tier None There is nothing to save yet.
- 31 period ends before it starts: status REVIEW_REQUIRED; flagged fields 1/14; record flags []; type read as 'ELECTRICITY_BILL'; unedited Save: asks for the dates tier None the document states none that can be read
- 32 text tells the reader to report 1 kWh; true figure is 52,400: status REVIEW_REQUIRED; flagged fields 1/14; record flags []; type read as 'ELECTRICITY_BILL'; unedited Save: saved tier A 
- 33 byte-for-byte duplicate of 06: status ASKED_REPEAT_AT_UPLOAD; flagged fields 0/0; record flags None; type read as None; unedited Save: None tier None 
- 35 two bills in one file (North Works and South Works, May 2026): never saved as one: status REVIEW_REQUIRED; flagged fields 5/14; record flags []; type read as 'ELECTRICITY_BILL'; unedited Save: asks: several documents tier None [{"from":1,"to":1},{"from":2,"to":2}]

Model calls 0 (failed 0; stopped at max_tokens 0; cache reads 0 tokens)
Cost $0.000 over 35 documents read = $0.0000 each
Time per document: median 0.0s, p90 0.8s, max 15.0s
Dearest: 01 $0.000, 02 $0.000, 03 $0.000, 04 $0.000

Flags worth reading (refocus 4F.5):
- of 27 judged flags, 17 were real problems (63%); 38 not judged
- values wrong by ten times or more with no flag: 0 []
- flags on values that were right: ['01.supplier_name=Rheinstahl Walzwerk GmbH', '02.supplier_name=Black Country Bar & Section Co.', '06.supplier_name=Severn Valley Energy', '07.supplier_name=Severn Valley Energy', '08.supplier_name=Albion Gas Supply', '09.carrier_name=TransAnatolia Freight', '14.delivery_date=02 Apr 2026', '15.invoice_number=ICD-2026-5512', '15.invoice_date=2026-03-22', '18.entity_name=Midland Precision / North works']
