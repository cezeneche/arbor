Not read (no model credit), left out: 30, 31, 32, 33, 34

| Field | Expected | Returned | Read: precision | Read: recall | Parsed recall | Stored recall |
|---|---|---|---|---|---|---|
| supplier | 22 | 18 | 100% | 82% | 82% | 0% |
| product | 35 | 9 | 100% | 26% | 26% | 0% |
| cn_code | 16 | 6 | 83% | 31% | 31% | 12% |
| quantity | 41 | 13 | 100% | 32% | 29% | 20% |
| unit | 41 | 13 | 100% | 32% | 32% | 20% |
| date | 19 | 13 | 100% | 68% | 5% | 5% |
| origin | 11 | 8 | 100% | 73% | 73% | 9% |
| emissions | 6 | 0 | n/a | 0% | 0% | 0% |
| document_ref | 19 | 18 | 100% | 95% | 95% | 5% |
| **all** | 210 | 98 | 99% | 46% | 40% | 10% |

Per good document (status; stored quantities/expected; period right):

- 01 01_rechnung_de.pdf: REVIEW_REQUIRED; qty 0/2; date WRONG/none; save-as-shown: refused (No numeric fields with values to confirm. At least one numeric field is required.)
- 02 02_invoice_mixed_units.pdf: REVIEW_REQUIRED; qty 0/3; date WRONG/none; save-as-shown: refused (Add the date the goods were imported. The import case is filed for the quarter that date falls in.)
- 03 03_delivery_note.pdf: REVIEW_REQUIRED; qty 0/4; date WRONG/none; save-as-shown: refused (No numeric fields with values to confirm. At least one numeric field is required.)
- 04 04_customs_declaration.pdf: REVIEW_REQUIRED; qty 2/2; date ok; save-as-shown: saved
- 05 05_supplier_emissions.pdf: REVIEW_REQUIRED; qty 0/1; date WRONG/none; save-as-shown: refused (No numeric fields with values to confirm. At least one numeric field is required.)
- 06 06_electricity_uk_dates.pdf: ACCEPTED AUTO; qty 1/1; date WRONG/none; save-as-shown: saved
- 07 07_electricity_south_works.pdf: REVIEW_REQUIRED; qty 1/1; date WRONG/none; save-as-shown: asks about duplicates
- 08 08_gas_bill.pdf: REVIEW_REQUIRED; qty 0/1; date WRONG/none; save-as-shown: refused (calorific_value: Arbor does not recognise this unit, so it could not convert the figure later.)
- 09 09_freight_lbs.pdf: ACCEPTED AUTO; qty 1/1; date WRONG/none; save-as-shown: saved
- 10 10_purchase_order.pdf: REVIEW_REQUIRED; qty 0/3; date WRONG/none; save-as-shown: refused (No numeric fields with values to confirm. At least one numeric field is required.)
- 11 11_rego_certificate.pdf: REVIEW_REQUIRED; qty 0/1; date WRONG/none; save-as-shown: refused (quantity_mwh: Arbor does not recognise this unit, so it could not convert the figure later.)
- 12 12_waste_note.pdf: ACCEPTED AUTO; qty 1/1; date WRONG/none; save-as-shown: saved
- 13 13_fuel_receipt_photo.jpg: REVIEW_REQUIRED; qty 1/1; date WRONG/none; save-as-shown: asks about duplicates
- 14 14_delivery_note_scan.pdf: REVIEW_REQUIRED; qty 0/2; date WRONG/none; save-as-shown: refused (No numeric fields with values to confirm. At least one numeric field is required.)
- 15 15_invoice_photo.jpg: REVIEW_REQUIRED; qty 0/1; date WRONG/none; save-as-shown: refused (No numeric fields with values to confirm. At least one numeric field is required.)
- 18 18_production_log_handwritten.jpg: REVIEW_REQUIRED; qty 0/2; date WRONG/none; save-as-shown: refused (quantity_produced: Arbor does not recognise this unit, so it could not convert the figure later.)
- 19 19_deliveries.xlsx: REJECTED_AT_UPLOAD; qty 0/4; date -; save-as-shown: -
- 20 20_fuel_log.csv: REJECTED_AT_UPLOAD; qty 0/3; date -; save-as-shown: -
- 21 21_meter_export_eu.csv: REJECTED_AT_UPLOAD; qty 0/2; date -; save-as-shown: -
- 22 22_email_shipment.eml: REJECTED_AT_UPLOAD; qty 0/2; date WRONG/none; save-as-shown: -
- 23 23_email_thread.txt: REJECTED_AT_UPLOAD; qty 0/1; date -; save-as-shown: -
- 24 24_invoice_borusan_variant.pdf: REVIEW_REQUIRED; qty 0/1; date WRONG/none; save-as-shown: refused (No numeric fields with values to confirm. At least one numeric field is required.)
- 25 25_intake_borusan_typo.pdf: REVIEW_REQUIRED; qty 1/1; date WRONG/none; save-as-shown: asks about duplicates

End to end with no person, all quantities and dates right: 0/23
Right after one unedited Save: 1/23

Bad inputs:

- 16 unreadable: status REVIEW_REQUIRED; flagged fields 0/0; record flags []; type read as None; unedited Save: refused tier None nothing extracted | jobError Image quality too low for reliable extraction. Upload a clearer version of this document.
- 17 estimated read must not be auto-accepted or Verified: status REVIEW_REQUIRED; flagged fields 1/14; record flags []; type read as 'Electricity bill / invoice'; unedited Save: asks about duplicates tier A 
- 26 no supplier, number, date, goods or quantities: status REVIEW_REQUIRED; flagged fields 5/5; record flags []; type read as None; unedited Save: refused tier None No numeric fields with values to confirm. At least one numeric field is required.
- 27 negative consumption: status REVIEW_REQUIRED; flagged fields 1/14; record flags []; type read as 'Electricity bill / invoice'; unedited Save: asks about duplicates tier A 
- 28 6-digit code; net mass above gross mass: status REVIEW_REQUIRED; flagged fields 6/12; record flags []; type read as None; unedited Save: saved tier B 
- 29 bill belongs to another company: status REVIEW_REQUIRED; flagged fields 2/14; record flags []; type read as 'Electricity bill / invoice'; unedited Save: asks about duplicates tier A 

Model calls 107 (failed 20; stopped at max_tokens 0; cache reads 0 tokens)
Cost $1.270 over 24 documents read = $0.0529 each
Time per document: median 15.1s, p90 19.3s, max 20.2s
Dearest: 09 $0.095, 27 $0.090, 07 $0.089, 06 $0.086
generic route: 14 documents, $0.0782 each, mean 16.5s
CBAM route: 8 documents, $0.0174 each, mean 9.4s
