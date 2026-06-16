# JSON Analyzer — Business Rules

This document describes every flagging and highlighting rule applied by the JSON/XML Analyzer when reviewing pharmaceutical documentary-standards JSON output. Rules are evaluated on every **Analyze** run and shown inline alongside the relevant key or value.

---

## Rule 1 — NOT IN ANCESTOR
| | |
|---|---|
| **Color** | Red (`#f87171`) |
| **Badge** | `NOT IN ANCESTOR` |
| **Applies to** | String values |

A string value is flagged when it **cannot be found** in any ancestor object's string values within the same JSON document.

**Match algorithm:**
1. Collect all string values from every ancestor object (walking up the path from the current node to the root).
2. Split both the candidate value and each ancestor string on `;`, `,`, `:`, and `\n` into *phrases* of >4 characters.
3. A match is found if:
   - The candidate is a substring of any ancestor string, **or**
   - Any ancestor string is a substring of the candidate, **or**
   - Any ancestor phrase is contained in the candidate, **or**
   - Any candidate phrase is contained in an ancestor string.

**Suppressed when:**
- Path depth is less than 2 (top-level keys).
- The value is empty or whitespace-only.
- The parent key is a SOP key (Rule 3).
- The parent key is `unit` (Rule 4).

**Purpose:** Detects values that introduce new terminology not already established in the surrounding context — a signal of potentially hallucinated or out-of-scope content.

---

## Rule 2 — MATCHES XML
| | |
|---|---|
| **Color** | Gray (`#64748b`) |
| **Badge** | `MATCHES XML` |
| **Applies to** | String values (when an XML file is loaded) |

A string value is flagged when it appears verbatim (case-insensitive substring match) in the text content extracted from the uploaded XML source file.

**Purpose:** Confirms round-trip fidelity — the value was present in the original source XML document, giving confidence in the extraction.

---

## Rule 3 — SOP Key (Out of Scope)
| | |
|---|---|
| **Color** | Gray (`#64748b`) |
| **Badge** | `SOP KEY — OUT OF SCOPE` |
| **Applies to** | Object keys containing `SOP` (case-insensitive) |

Any key whose name contains the substring `SOP` is suppressed and flagged out of scope. Its value is rendered in muted gray and excluded from ancestor-inheritance checking.

**Purpose:** SOP-linked fields are not part of the documentary-standards schema under review and should be ignored during quality analysis.

---

## Rule 4 — Value Unit
| | |
|---|---|
| **Color** | Gray (`#64748b`) |
| **Badge** | `VALUE UNIT` |
| **Applies to** | Object keys named exactly `unit` with a string value |

The `unit` key and its value are suppressed and flagged. The value is excluded from ancestor-inheritance checking.

**Purpose:** Unit strings (e.g. `"mL"`, `"mg/mL"`, `"%"`) are metadata for an adjacent measurement field and are not subject to the same semantic checks as other strings.

---

## Rule 5 — Duplicate Written Name
| | |
|---|---|
| **Color** | Amber (`#fbbf24`) |
| **Badge** | `DUPLICATE WRITTEN NAME / all instances — lines: X, Y` |
| **Applies to** | `writtenName` string values inside any array of objects |

A `writtenName` value is flagged when it appears **more than once within the same array**. Every duplicate occurrence is flagged, and the badge lists the raw-JSON line numbers of all instances in that array.

**Scope:** Evaluated per array independently. The same `writtenName` appearing in two *different* arrays is **not** flagged. Applies to any array of objects containing a `writtenName` key — not limited to `materialDocument` arrays.

**Purpose:** Duplicate names within a single array indicate a data-quality problem — the same item has been listed twice, potentially with conflicting fields or roles.

---

## Rule 6 — Missing Volume / Dilute-To
| | |
|---|---|
| **Color** | Orange (`#f97316`) |
| **Badge** | `MISSING VOLUME / DILUTE-TO` |
| **Applies to** | `materialDocument` keys inside `phaseDocument` items |

A `materialDocument` array is flagged when **all three** conditions hold:

1. **It belongs to a `phaseDocument` item** — the array is the value of a `materialDocument` key on an object that is an element of a `phaseDocument` array.
2. **The `phaseDocument` item's `instruction` contains a volumetric or concentration quantity**, matched by the pattern:
   ```
   \d+ (μL | µL | uL | mL | L | mg/mL | µg/mL | g/L | mg/L | ng/mL | mol/L | mM | nM | μM | % [w/v] …)
   ```
3. **No item in the `materialDocument` array has a `volume` or `diluteTo` field.**

**Passes (not flagged) when:** At least one item in the array carries a `volume` or `diluteTo` key — even if other items do not.

**Purpose:** If a procedure step specifies volumes or concentrations in its instruction, those quantities must be captured structurally in the material list. A `materialDocument` array missing both `volume` and `diluteTo` when the instruction implies volumetric data is likely an incomplete extraction.

---

## Rule 7 — Linked Local Identifier
| | |
|---|---|
| **Color** | Emerald (`#34d399`) |
| **Badge (reference)** | `LINKED IDENTIFIER / defined at line X · Y refs` |
| **Badge (definition)** | `REFERENCED Y×` |
| **Applies to** | `linkedLocalIdentifier` values (reference badge) and `localIdentifier` values (definition badge) |

**Reference badge** — On every `linkedLocalIdentifier` string value, shows:
- The raw-JSON line number where the matching `localIdentifier` definition first appears in the document.
- The total number of `linkedLocalIdentifier` references to that identifier across the whole document.

**Definition badge** — On every `localIdentifier` string value that is referenced at least once, shows `REFERENCED Y×` so reviewers can immediately see how widely a local identifier is used.

**Index construction:**
- A single pass walks the entire JSON, collecting every `localIdentifier` value → `{ line }` (first occurrence wins) and counting every `linkedLocalIdentifier` value.
- The `pathLineMap` (built by the JSON tokenizer) provides line numbers for definition paths.

**Not shown when:** No `linkedLocalIdentifier` key is present in the document, or `localIdIndex` is null (parse error).

**Purpose:** Local identifiers are cross-references within a monograph. Reviewers need to confirm that every `linkedLocalIdentifier` points to an actual definition and understand how many times each identifier is reused — a high reference count may indicate a shared reagent that warrants extra scrutiny.

---

## Rule 8 — Solid Phase Missing Weight
| | |
|---|---|
| **Color** | Purple (`#c084fc`) |
| **Badge** | `SOLID — MISSING WEIGHT` |
| **Applies to** | `materialPhase` keys inside `materialDocument` array items |

A `materialPhase` key is flagged when **both** conditions hold for its containing `materialDocument` item:

1. `materialPhase` value is `"solid"`.
2. The item has **no `weight` field**.

**Passes (not flagged) when:** The item carries a `weight` key (regardless of its value or structure).

**Purpose:** A solid material must specify a mass. A `materialDocument` item with `materialPhase: "solid"` but no `weight` object is structurally incomplete — the extractor captured the phase but failed to capture the amount, which is required for reproducibility of the procedure.

---

## Rule 9 — Dilution Concentration Ratio
| | |
|---|---|
| **Color** | Sky blue (`#38bdf8`) |
| **Badge** | `CONCENTRATION RATIO / A ÷ B = N× / origName → linkedName` |
| **Applies to** | `dilutionFactor` keys inside `phaseDocument` items |

For every `phaseDocument` item that has a `dilutionFactor` field, the analyzer computes a concentration ratio for each `materialDocument` item in that phase that satisfies all of the following:

1. The item has a `linkedLocalIdentifier` value.
2. The item has a `concentration` field with a numeric value.
3. A `materialDocument` item elsewhere in the document carries a matching `localIdentifier` and also has a numeric `concentration`.

**Computation (shown on the `dilutionFactor` row):**
```
ratio = max(concA, concB) / min(concA, concB)
```

The badge displays the full working:
```
CONCENTRATION RATIO
10 mg/mL ÷ 1 mg/mL = 10×
Standard Solution → Sample Solution
```

where:
- Line 1 labels the badge type.
- Line 2 shows `larger concentration ÷ smaller concentration = ratio×`.
- Line 3 shows `origName → linkedName` (the direction of the comparison).

**Concentration extraction:** Supports both simple `{ value, unit }` objects and ratio-form `{ numerator: { value, unit }, denominator: { value, unit } }` objects. For ratio form, `value = numerator.value / denominator.value`.

**Not shown when:** The `phaseDocument` item lacks `dilutionFactor`, the linked material has no `concentration`, or the original definition item has no `concentration`.

**Purpose:** Allows reviewers to cross-check the declared `dilutionFactor` against the actual concentration values of the materials involved — a mismatch between the stated factor and the computed ratio is a data-quality signal worth investigating.

---

## Rule 10 — No Water in Materials
| | |
|---|---|
| **Color** | Rose (`#fb7185`) |
| **Badge** | `NO WATER IN MATERIALS` |
| **Applies to** | `materialDocument` keys across the entire document |

A `materialDocument` array is flagged when **none** of its items has a `writtenName` equal to `"water"` (case-insensitive exact match).

**Passes (not flagged) when:** At least one item in the array has `writtenName: "water"` (any capitalisation — `"Water"`, `"WATER"`, etc.).

**Scope:** Applied to every `materialDocument` array in the document regardless of its parent structure (`phaseDocument`, `procedureDocument`, etc.).

**Purpose:** Water is typically a required solvent or diluent in most pharmaceutical procedures. Its absence from a material list may indicate an incomplete extraction or a procedure step that genuinely requires no aqueous component — both are worth reviewer attention.

---

## Rule 11 — Instruction Material Mentions
| | |
|---|---|
| **Color** | Lime (`#a3e635`) |
| **Badge** | `MENTIONS N MATERIAL(S) / "name1", "name2", …` |
| **Applies to** | `instruction` string values inside arrays of objects |

An `instruction` value is flagged when it contains (case-insensitive substring match) one or more `writtenName` values found in sibling objects of the **same array**.

**Match algorithm:**
1. For each array, recursively collect every `writtenName` string from anywhere within the array's items (at any nesting depth — including nested `materialDocument` sub-arrays).
2. For each **direct-child object** of that array that has an `instruction` string, check which collected `writtenName` values appear as case-insensitive substrings of the instruction text.
3. If at least one match is found, flag the instruction value with the count and the full list of matched names.

**Scope:** Evaluated per array independently. `writtenName` values from nested sub-arrays (e.g. `materialDocument` items within a `phaseDocument` item) are included in the name pool for the outer array. The same `writtenName` appearing only in a different array is not counted.

**Purpose:** Confirms that the instruction text for a procedure step references the materials listed in that step. A mismatch between what the instruction describes and what is listed in the material array may indicate an incomplete extraction or a copied instruction that refers to reagents not formally captured.

---

## Applying Rules Together

When multiple rules apply to the same value, they are prioritised in this order:

| Priority | Rule | Reason |
|---|---|---|
| 1 | Duplicate Written Name | Path-specific, highest diagnostic value |
| 2 | NOT IN ANCESTOR | Value-level semantic flag |
| 3 | Instruction Material Mentions | Shown on `instruction` values; colors the string lime |
| 4 | Linked Identifier | Informational cross-reference, shown alongside other flags |
| 5 | MATCHES XML | Confirmatory, shown alongside other flags |
| 6 | SOP / Unit suppression | Suppresses other checks |

Key-level flags (**Missing Volume / Dilute-To**, **Solid — Missing Weight**) are applied at the object-key row and do not conflict with value-level flags on their contents.
