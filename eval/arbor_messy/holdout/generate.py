"""Documents the label rules were not written against: other layouts, other words.
Made once, scored once; the rules are not adjusted to them. Same author as the
rules, so this is a weaker check than real customers' documents.
    nucleos/.venv/bin/python eval/arbor_messy/holdout/generate.py"""
import json
from pathlib import Path
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
H = Path(__file__).parent
W, T = A4[0], 800
def doc(name, rows):
    c = canvas.Canvas(str(H / name), pagesize=A4)
    for x, y, size, text in rows: c.setFont("Helvetica", size); c.drawString(x, T - y, text)
    c.save()
def table(x, y, widths, rows, size=9, step=16):
    return [(x + sum(widths[:i]), y + r * step, size, t) for r, row in enumerate(rows) for i, t in enumerate(row)]

# Labels stacked over values, in boxes across the page.
doc("a_electricity_boxes.pdf", [(40, 0, 18, "Pennard Energy Limited"), (40, 30, 10, "Business electricity statement")]
  + table(40, 60, [140, 140, 140], [["Account name", "Statement number", "Statement date"], ["Tarrant Forgings Ltd", "PE-4471-2026", "6 May 2026"]])
  + table(40, 110, [140, 140, 140], [["Supply number", "Statement period", "Type of read"], ["22 0031 8847 120", "1 Apr 2026 - 30 Apr 2026", "Actual"]])
  + table(40, 160, [140, 140, 140], [["Supply address"], ["Tarrant Works, Poole BH15 3TN"]])
  + table(40, 220, [200, 100, 100], [["Description", "Units (kWh)", "Amount"], ["Day units", "21,906", "£5,914.62"], ["Night units", "8,114", "£1,379.38"], ["Total consumption", "30,020", "£7,294.00"]]))
# A letter in sentences.
doc("b_gas_letter.pdf", [(40, 20 * i, 10, t) for i, t in enumerate([
  "Wessex Gas Networks plc", "Bill for Tarrant Forgings Ltd at Tarrant Works, Poole", "Bill number: WG/26/90177", "Date of bill: 08.05.2026",
  "Meter point reference number 7711203394", "This bill covers 01.04.2026 to 30.04.2026.",
  "Opening reading 88,120, closing reading 91,044, both actual. You used 2,924 m3.", "Your gas usage was 32,667.4 kWh at a calorific value of 39.6 MJ/m3.", "Amount due: £2,286.71"])])
# Right-hand label column, values far away.
doc("c_freight_columns.pdf", [(40, 0, 14, "ROUTEMASTER HAULAGE LTD"), (40, 24, 11, "FREIGHT INVOICE")]
  + table(40, 60, [170, 250], [["Invoice No.", "RH-55102"], ["Tax point", "14/05/2026"], ["Consignor", "Tarrant Forgings Ltd"], ["Deliver to", "Lindhurst Cranes BV"], ["Collected", "12/05/2026"], ["Service", "Full load by road"], ["Gross weight", "18.4 tonnes"], ["Distance", "612 km"]], 10))
# Weighbridge-style waste ticket.
doc("d_waste_ticket.pdf", [(40, 18 * i, 10, t) for i, t in enumerate([
  "SOLENT RECLAIM LIMITED", "Controlled waste transfer note", "Note no: SR 220417", "Transferor: Tarrant Forgings Ltd", "Site: Tarrant Works",
  "Description of waste: mixed ferrous scrap", "Classification: Non-hazardous", "Net weight 4,260 kg", "Waste carrier licence: CBDU441905", "Disposal route: Recycling", "Period covered: May 2026"])])
# Goods-in sheet.
doc("e_goods_in.pdf", [(40, 0, 13, "Goods received note")] + table(40, 30, [120, 160, 110, 120], [["GRN no", "GRN-3381", "Date received", "19/05/2026"], ["Supplier", "Hartmann Stahl GmbH", "PO number", "TF-PO-2207"], ["Delivery note", "HS-90213", "Received by", "Tarrant Forgings Ltd"]])
  + table(40, 110, [220, 80, 80], [["Material", "Qty", "UoM"], ["Forging billet 42CrMo4 dia 120", "7.85", "tonnes"]]))
# Diesel delivery.
doc("f_fuel_delivery.pdf", [(40, 0, 14, "Dorset Fuels Ltd"), (40, 24, 10, "Delivery ticket no. DF-71120")] + table(40, 50, [150, 200], [["Customer", "Tarrant Forgings Ltd"], ["Delivery date", "21 May 2026"], ["Product", "Gas oil (red diesel)"], ["Quantity delivered", "2,500 litres"], ["Purpose", "Furnace heating"], ["Tank", "T2"]], 10))
json.dump([
  {"file": "a_electricity_boxes.pdf", "type": "ELECTRICITY_BILL", "want": {"account_holder_name": "Tarrant Forgings Ltd", "invoice_number": "PE-4471-2026", "invoice_date": "6 May 2026", "meter_reference": "22 0031 8847 120", "period_start": "1 Apr 2026", "period_end": "30 Apr 2026", "read_type": "ACTUAL", "site_address": "Tarrant Works, Poole BH15 3TN", "total_consumption_kwh": "30,020", "supplier_name": "Pennard Energy Limited"}},
  {"file": "b_gas_letter.pdf", "type": "GAS_BILL", "want": {"account_holder_name": "Tarrant Forgings Ltd", "invoice_number": "WG/26/90177", "invoice_date": "08.05.2026", "meter_reference": "7711203394", "period_start": "01.04.2026", "period_end": "30.04.2026", "read_type": "ACTUAL", "total_consumption_kwh": "32,667.4", "total_consumption_m3": "2,924", "calorific_value": "39.6", "supplier_name": "Wessex Gas Networks plc"}},
  {"file": "c_freight_columns.pdf", "type": "FREIGHT_INVOICE", "want": {"carrier_name": "ROUTEMASTER HAULAGE LTD", "shipper_name": "Tarrant Forgings Ltd", "consignee_name": "Lindhurst Cranes BV", "mode_of_transport": "ROAD", "shipment_weight": "18.4", "weight_unit": "tonnes", "shipment_date": "12/05/2026", "invoice_number": "RH-55102", "invoice_date": "14/05/2026", "distance_km": "612"}},
  {"file": "d_waste_ticket.pdf", "type": "WASTE_RECORD", "want": {"entity_name": "Tarrant Forgings Ltd", "site_name": "Tarrant Works", "waste_type": "mixed ferrous scrap", "waste_classification": "NON_HAZARDOUS", "quantity": "4,260", "unit": "kg", "disposal_method": "RECYCLING", "contractor_name": "SOLENT RECLAIM LIMITED", "contractor_licence": "CBDU441905", "record_reference": "SR 220417", "period_start": "1 May 2026", "period_end": "31 May 2026"}},
  {"file": "e_goods_in.pdf", "type": "MATERIAL_INTAKE", "want": {"receiving_entity": "Tarrant Forgings Ltd", "supplier_name": "Hartmann Stahl GmbH", "material_type": "Forging billet 42CrMo4 dia 120", "quantity": "7.85", "unit": "tonnes", "delivery_date": "19/05/2026", "delivery_note_reference": "HS-90213", "purchase_order_reference": "TF-PO-2207"}},
  {"file": "f_fuel_delivery.pdf", "type": "FUEL_RECEIPT", "want": {"purchaser_name": "Tarrant Forgings Ltd", "fuel_type": "DIESEL", "quantity": "2,500", "unit": "litres", "purchase_date": "21 May 2026", "supplier_name": "Dorset Fuels Ltd", "receipt_or_invoice_number": "DF-71120", "use_type": "STATIONARY_COMBUSTION", "site_or_vehicle_reference": "T2"}}], open(H / "expected.json", "w"), indent=1)
