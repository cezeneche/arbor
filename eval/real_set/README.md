# The real-document set (refocus 1.5 and 1.6)

arbor is measured on real documents, kept **outside this repository**. These
tools turn a folder of documents into a measured starting point. Nothing here
calls paid AI, and no document, answer or result is ever written into the
repository (setup refuses a folder inside it).

## The folder

One folder, for example `~/arbor-real-set`:

| Inside it | What it is | Who writes it |
|---|---|---|
| `documents/` | The documents, as they came: PDFs, photos, spreadsheets, emails, exports | You |
| `consent.md` | Whose documents they are, the written consent, how long they are kept, who may open them | You, once per company |
| `answers-labeller-1.csv` | What each document really says, typed by the first person | You |
| `answers-labeller-2.csv` | The same, typed separately by a second person | The second labeller |
| `register.json`, `inputs/` | Each document's number, kind, fingerprint and half, and a numbered copy | `setup.mjs` |
| `expected/cases.json`, `differences.csv` | The answers in the scorer's shape, and where the two sheets disagree | `answers.mjs` |
| `results/` | What arbor read, its scores and the starting point | `measure.sh` |

## The steps

1. **Put the documents in `documents/`**, then register them, giving your
   company's name as it is printed on your bills:

   ```
   node --no-warnings eval/real_set/setup.mjs ~/arbor-real-set --company "Your Company Ltd"
   ```

   Run it again whenever you add documents. Numbers, halves and answers already
   typed never change. A second copy of the same file is not counted twice, and
   a file arbor cannot read is listed with the reason.

   **Half the documents are held back** (`held_back` is `yes`). Nobody looks at
   what arbor does with them while improving it; they are read only at gates.
   Each new document joins the smaller half; when the halves are level, the
   file's own content decides, so nobody chooses.

2. **Fill in `consent.md`.**

3. **Type the answers** in `answers-labeller-1.csv` (Excel, Numbers or Google
   Sheets; save as CSV). One row per document, or one row per goods line when
   a document lists several:

   | Column | What to type |
   |---|---|
   | `document_kind` | What it is, such as `ELECTRICITY_BILL`, `FUEL_RECEIPT`, `SUPPLIER_INVOICE`, `DELIVERY_NOTE` (any kind in `prisma/schema.prisma`; `OTHER` when none fits) |
   | `good_or_bad` | `good`, or `bad` for a document arbor should refuse or ask about (blank, unreadable, not yours) |
   | `why_bad` | For a bad one, why, in a few words |
   | `supplier` | Who issued it, as printed |
   | `reference` | The invoice, receipt or delivery number |
   | `date` | The document's date, `2026-03-14` or `14/03/2026` |
   | `period_start`, `period_end` | For a bill, the period it covers |
   | `product`, `quantity`, `unit` | Each figure: what it is, the number, and its unit (`kg`, `tonnes`, `lbs`, `kwh`, `mwh`, `litres`, `m3`, `pcs`, `bundles`) |
   | `notes` | Anything else; not scored |

   Leave a cell empty when the document does not show it. Never guess: a value
   nobody can read is left empty.

4. **Check the answers and build the scorer's copy:**

   ```
   node --no-warnings eval/real_set/answers.mjs ~/arbor-real-set
   ```

   It names any problem in plain words ("row 4 (document 02): "31/02/2026" is
   not a date"). Once a second person has filled `answers-labeller-2.csv`, it
   compares the two field by field and lists every disagreement in
   `differences.csv`. The set is ready (1.5) when they agree on at least 98% of
   fields and every difference is settled.

5. **Measure** (1.6). Free; a few minutes:

   ```
   eval/real_set/measure.sh ~/arbor-real-set              # the open half
   eval/real_set/measure.sh ~/arbor-real-set held-back    # only at gates
   ```

   It writes, in `results/`, the starting point: values that reach a usable
   record, documents right after one unedited Save, corrections per document,
   arbor's reading time, documents refused, and values marked unreadable. The
   full scores, per format, are beside it.

## Tried on the invented documents

Before any real document, the tools were run on the 34 invented documents of
`eval/arbor_messy` (22 December 2026): 34 registered, the duplicate named and not
counted, 17 held back and 17 open, two planted disagreements between the
sheets found and nothing else, and every document measured. The run gave 18 of
24 right after one Save, the same as the free set in CI.
