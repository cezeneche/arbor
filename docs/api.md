# arbor API (v1)

This is for developers connecting their own systems to arbor. arbor holds verified data from difficult sources: figures, the typed facts around them (suppliers, references, dates, products), where each value was read, and the trust label of each. The API gives you everything the export screens give, by API key. arbor does no calculations: you take the data and do your own calculations in your own tools.

## Keys and scopes

Create a key in Settings → API keys. Send it on every request:

```
Authorization: Bearer <your key>
```

| Scope | What the key can do |
|---|---|
| `READ` | Read its own organisation's figures, facts and events. If another organisation has granted yours access, also read that organisation's data, as far as the grant goes. |
| `READ_WRITE` | Everything `READ` can, and add figures and register documents. |

A key never reads another organisation's data without a grant, and never reads beyond the grant (see [Grants](#grants)). A missing, unknown or revoked key gets `401`. A `READ` key that tries to write gets `403`. The limit is 100 requests a minute per organisation; past it you get `429`.

## What every value carries

- **Figures** (`records`): `domain`, `fieldName`, `value` and `unit` (in arbor's canonical unit; energy is in MJ), `originalValue` and `originalUnit` (as printed), and `periodStart` and `periodEnd`. Each also has:
  - `trustTier` (`A`, `B` or `C`) and `trustLabel` (`Verified`, `Declared` or `Estimated`);
  - `confidenceScore` and `extractionMethod`;
  - `sourceText`: the text the value was read from;
  - `documentId` and `eventId`;
  - `auditHash`: its entry in the organisation's tamper-evident audit chain.
- **Facts** (`facts`): `name`, `value` (as written; a date is ISO 8601, money a decimal string with `currency`), `valueType`, `trustTier`, `trustLabel`, `sourceText`, `documentId`, `eventId` and `auditHash`.
- **Events** (`events`): what a document or a line of a document is of. They carry `kind`, `identity`, `lineIndex` (null for the document as a whole), the period and `auditHash`.

The trust label always travels with the value. It cannot be switched off.

**Which facts come back.** A fact comes back only when the figures it describes come back:
- a fact named on a line (a product's description) comes back with that line's figures;
- a fact of the document as a whole (its supplier, its number) comes back with any of that document's figures.

## Your own data

### `GET /api/v1/records`

Your organisation's current figures, with the facts and events that go with them.

| Parameter | Meaning |
|---|---|
| `domain` | `ENERGY`, `MATERIALS`, `PRODUCTION`, `LOGISTICS`, `EMISSIONS`, `AGRICULTURE`, `WASTE_AND_WATER` or `COMPLIANCE` |
| `tier` | `A`, `B` or `C` |
| `periodStart`, `periodEnd` | ISO dates: figures whose period lies inside them |
| `supplier`, `product`, `site` | the id of one of your suppliers, products or sites |
| `reference` | any reference printed on the document (an invoice or order number) |
| `format` | `json` (default), `csv` or `xml` |
| `what=facts` | the facts alone, as a spreadsheet |

```json
{
  "records": [{ "id": "…", "fieldName": "total_consumption_kwh", "value": 173700, "unit": "mj",
                "originalValue": 48250, "originalUnit": "kWh", "trustTier": "A", "trustLabel": "Verified",
                "sourceText": "Total electricity used: 48,250 kWh", "documentId": "…", "eventId": "…" }],
  "count": 1,
  "facts": [{ "name": "supplier_name", "value": "Severn Valley Energy", "trustLabel": "Verified" }],
  "events": [{ "kind": "METER_PERIOD", "identity": "…", "lineIndex": null }]
}
```

### `POST /api/v1/records` (`READ_WRITE`)

Add up to 500 figures that you entered yourself. They are saved as Declared, and each goes into the audit chain. The body is an array of `{ domain, fieldName, value, unit, periodStart, periodEnd }`.

### `POST /api/v1/ingest` (`READ_WRITE`)

Figures pushed from an ERP or accounting system. The body is `{ records: [...], idempotencyKey? }`, with up to 500 records, each optionally with a `sourceSystem`. They are saved as Declared, with the extraction method `SYSTEM_INTEGRATION`. Send the same `idempotencyKey` again to resume a batch safely after a failure.

### `POST /api/v1/documents` (`READ_WRITE`)

Register a file you have already put in arbor's storage under your organisation's folder. The body is `{ documentType, blobUrl, fileName, reportingPeriodEnd? }`. `blobUrl` is the file's path: your organisation's id, a slash, and a plain file name (letters, digits, dots, dashes and underscores). Any other path, including one that climbs out of your folder, is refused with `403`. arbor reads the file and keeps it for a person to check.

## Data other organisations have granted you

### `GET /api/v1/supply-chain`

The suppliers that have granted your organisation access, with a summary of the data they hold.

### `GET /api/v1/supply-chain/{supplierId}/records`

A supplier's figures, with the facts and events that go with them, as far as the grant reaches.

| Parameter | Meaning |
|---|---|
| `domain`, `trustTier`, `periodStart`, `periodEnd` | narrow the figures |
| `page`, `pageSize` | pages of up to 500 |

Every figure returned is written to the supplier's access log, so the supplier can see what was read and when.

### `GET /api/v1/supply-chain/gaps`

The supplier and domain pairs that have no figures for a period, or only Estimated ones.

### `POST /api/v1/records/{recordId}/dispute`

Confirm or dispute a figure a supplier shared with you. The body is `{ decision: 'confirm' | 'dispute', suggestedValue?, note? }`. The supplier is told about it.

## Grants

A grant from a supplier names a domain, a period and, optionally, a list of fields. Through the API:
- a figure comes back only when a grant covers its domain, its period and, where the grant lists fields, its field;
- a fact comes back only with the figures it describes;
- where the grant lists fields, a fact comes back only if its name is on that list.

No path through the API shows more than the grant allows.

## Webhooks

Settings → Webhooks sends signed events to your URL. Each delivery carries an `x-arbor-signature: sha256=<HMAC-SHA256 of the body under your secret>` header. A delivery your endpoint refuses is retried three times. If every retry fails, the subscription shows the failure in settings. The events are:

- `document.read`
- `document.needs_review`
- `document.saved`
- `document.failed`
- `record.certified`
- `record.superseded`
- `access.granted`
- `access.revoked`

Document events carry ids, the document kind, counts and the trust tier. They never carry the values read.
