import { useState, useRef } from "react";

const SAMPLE = `{
  "method": "USP HPLC Assay Method",
  "instruction": "USP HPLC Assay Method: System Suitability Test; Theoretical Plate Count; Tailing Factor; Percent Relative Standard Deviation; C18 Reverse Phase Column 250mm x 4.6mm 5 micron particle size; Acetonitrile and Phosphate Buffer pH 3.0 at 1.0 mL per minute; UV Detection at 254 nm; USP Reference Standard 0.5 mg per mL; Mobile Phase; 0.45 micron PVDF Syringe Filter; 10 microliters; 98.0 to 102.0 percent of Label Claim; Report on as-is basis",
  "system_suitability": {
    "test": "System Suitability Test",
    "instruction": "System Suitability Test: Theoretical Plate Count, Tailing Factor, Percent Relative Standard Deviation from six replicate injections of USP Reference Standard 0.5 mg per mL",
    "plate_count": "Theoretical Plate Count",
    "plate_instruction": "Theoretical Plate Count NLT 2000 per System Suitability Test",
    "parameters": {
      "tailing_factor": "Tailing Factor",
      "instruction": "Tailing Factor NMT 2.0; Percent Relative Standard Deviation NMT 2.0 percent; six replicate injections",
      "rsd": "Percent Relative Standard Deviation",
      "rsd_instruction": "Percent Relative Standard Deviation NMT 2.0 percent from six replicate injections of USP Reference Standard"
    }
  },
  "chromatographic_conditions": {
    "column": "C18 Reverse Phase Column",
    "instruction": "C18 Reverse Phase Column 250mm x 4.6mm 5 micron particle size; Acetonitrile and Phosphate Buffer pH 3.0 at 1.0 mL per minute; UV Detection at 254 nm",
    "column_dimensions": "250mm x 4.6mm 5 micron particle size",
    "column_instruction": "C18 Reverse Phase Column 250mm x 4.6mm 5 micron particle size; equilibrate before System Suitability Test",
    "column_serial": "Column Serial Number",
    "mobile_phase": {
      "composition": "Acetonitrile and Phosphate Buffer pH 3.0",
      "instruction": "Acetonitrile and Phosphate Buffer pH 3.0 ratio 30:70 v/v at 1.0 mL per minute through C18 Reverse Phase Column",
      "flow_rate": "1.0 mL per minute",
      "flow_instruction": "1.0 mL per minute; Acetonitrile and Phosphate Buffer pH 3.0; C18 Reverse Phase Column isocratically"
    },
    "detection": "UV Detection at 254 nm",
    "detection_instruction": "UV Detection at 254 nm; stabilize 15 minutes at 1.0 mL per minute"
  },
  "standard_preparation": {
    "reference_standard": "USP Reference Standard",
    "instruction": "USP Reference Standard 0.5 mg per mL in Mobile Phase; filter through 0.45 micron PVDF Syringe Filter; inject 10 microliters",
    "concentration": "0.5 mg per mL",
    "concentration_instruction": "USP Reference Standard 0.5 mg per mL in Mobile Phase as diluent",
    "lot_number": "Lot Number",
    "diluent": "Mobile Phase",
    "diluent_instruction": "Mobile Phase Acetonitrile and Phosphate Buffer pH 3.0 as diluent for USP Reference Standard 0.5 mg per mL"
  },
  "sample_preparation": {
    "procedure": "Weigh and dissolve sample in Mobile Phase",
    "instruction": "Weigh and dissolve sample in Mobile Phase to 0.5 mg per mL; 0.45 micron PVDF Syringe Filter; discard first 1 mL; inject 10 microliters onto C18 Reverse Phase Column",
    "filtration": "0.45 micron PVDF Syringe Filter",
    "filtration_instruction": "0.45 micron PVDF Syringe Filter; Weigh and dissolve sample in Mobile Phase; discard first 1 mL",
    "injection_volume": "10 microliters",
    "injection_instruction": "10 microliters onto C18 Reverse Phase Column at 1.0 mL per minute; UV Detection at 254 nm"
  },
  "acceptance_criteria": {
    "assay_range": "98.0 to 102.0 percent of Label Claim",
    "instruction": "98.0 to 102.0 percent of Label Claim vs USP Reference Standard 0.5 mg per mL; Tailing Factor NMT 2.0; Percent Relative Standard Deviation NMT 2.0 percent; Report on as-is basis",
    "reporting": "Report on as-is basis",
    "reporting_instruction": "Report on as-is basis; 98.0 to 102.0 percent of Label Claim; no moisture correction",
    "analyst_initials": "Analyst Initials Required"
  }
}`;

function tryParse(raw) {
  try { return { data: JSON.parse(raw), error: null }; }
  catch (e) { return { data: null, error: e.message }; }
}

function parseXml(raw) {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(raw, 'text/xml');
    const text = doc.documentElement.textContent || '';
    return { text, error: null };
  } catch (e) {
    return { text: null, error: e.message };
  }
}

function getAncestorStrings(root, path) {
  if (path.length < 2) return [];
  const vals = [];
  for (let depth = 0; depth <= path.length - 2; depth++) {
    let node = root;
    for (let i = 0; i < depth; i++) node = node[path[i]];
    if (node && typeof node === "object" && !Array.isArray(node)) {
      for (const v of Object.values(node)) {
        if (typeof v === "string") vals.push(v);
      }
    }
  }
  return vals;
}

function phrases(str) {
  return str.split(/[;,:\n]+/).map(s => s.trim()).filter(s => s.length > 4);
}

function foundInAncestors(root, path, value) {
  if (typeof value !== "string" || !value.trim()) return true;
  if (path.length < 2) return true;
  const ancestors = getAncestorStrings(root, path);
  const v = value.toLowerCase();
  const vp = phrases(v);
  return ancestors.some(pv => {
    const a = pv.toLowerCase();
    const ap = phrases(a);
    return a.includes(v) || v.includes(a)
      || ap.some(p => v.includes(p))
      || vp.some(p => a.includes(p));
  });
}

function findDuplicateWrittenNameMap(data, pathLineMap) {
  const result = new Map();
  function walk(node, path) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      // Check every array — flag writtenName values that appear more than once among siblings
      const groups = {};
      node.forEach((item, i) => {
        if (item && typeof item === 'object' && !Array.isArray(item) && typeof item.writtenName === 'string') {
          const wPathStr = JSON.stringify([...path, i, 'writtenName']);
          if (!groups[item.writtenName]) groups[item.writtenName] = [];
          groups[item.writtenName].push(wPathStr);
        }
      });
      for (const pathStrs of Object.values(groups)) {
        if (pathStrs.length > 1) {
          const lineNums = pathStrs.map(ps => pathLineMap.get(ps)).filter(n => n != null);
          for (const ps of pathStrs) result.set(ps, lineNums);
        }
      }
      // Recurse into each item regardless
      node.forEach((item, i) => walk(item, [...path, i]));
      return;
    }
    for (const [k, v] of Object.entries(node)) walk(v, [...path, k]);
  }
  walk(data, []);
  return result;
}

function buildPathToLineMap(raw) {
  const map = new Map();
  let pos = 0;
  let line = 1;
  function adv() { if (raw[pos] === '\n') line++; pos++; }
  function skipWs() { while (pos < raw.length && /[ \t\r\n]/.test(raw[pos])) adv(); }
  function readStr() {
    pos++;
    let s = '';
    while (pos < raw.length) {
      if (raw[pos] === '\\') { pos++; s += raw[pos] || ''; pos++; continue; }
      if (raw[pos] === '"') { pos++; break; }
      if (raw[pos] === '\n') line++;
      s += raw[pos++];
    }
    return s;
  }
  function parseVal(path) {
    skipWs();
    if (pos >= raw.length) return;
    const ch = raw[pos];
    if (ch === '{') {
      pos++;
      skipWs();
      while (pos < raw.length && raw[pos] !== '}') {
        skipWs();
        if (raw[pos] !== '"') break;
        const keyLine = line;
        const key = readStr();
        skipWs();
        if (raw[pos] === ':') pos++;
        skipWs();
        const childPath = [...path, key];
        map.set(JSON.stringify(childPath), keyLine);
        parseVal(childPath);
        skipWs();
        if (raw[pos] === ',') pos++;
        skipWs();
      }
      if (raw[pos] === '}') pos++;
    } else if (ch === '[') {
      pos++;
      skipWs();
      let idx = 0;
      while (pos < raw.length && raw[pos] !== ']') {
        skipWs();
        if (raw[pos] === ']') break;
        const childPath = [...path, idx];
        map.set(JSON.stringify(childPath), line);
        parseVal(childPath);
        skipWs();
        if (raw[pos] === ',') pos++;
        skipWs();
        idx++;
      }
      if (raw[pos] === ']') pos++;
    } else if (ch === '"') {
      readStr();
    } else {
      while (pos < raw.length && !/[,\}\]\s]/.test(raw[pos])) pos++;
    }
  }
  try { parseVal([]); } catch (_) {}
  return map;
}

const VOLUMETRIC_RE = /\b\d+(?:[.,]\d+)?\s*(?:μL|µL|uL|mL|L\b|mg\/mL|µg\/mL|μg\/mL|ug\/mL|g\/L|mg\/L|ng\/mL|mol\/L|mM|nM|μM|µM|%(?:\s*[wWvV]\/[wWvV])?)/;

function hasVolumetricInstruction(obj) {
  const instr = typeof obj.instruction === 'string' ? obj.instruction : '';
  return VOLUMETRIC_RE.test(instr);
}

function materialDocHasVolumeOrDiluteTo(arr) {
  return arr.some(item =>
    item && typeof item === 'object' && !Array.isArray(item) &&
    ('volume' in item || 'diluteTo' in item)
  );
}

function findMissingVolumeMaterialDocs(data) {
  const flagged = new Set();
  function walk(node, path) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach((item, i) => walk(item, [...path, i])); return; }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'phaseDocument' && Array.isArray(v)) {
        v.forEach((phaseItem, i) => {
          if (phaseItem && typeof phaseItem === 'object' && !Array.isArray(phaseItem)) {
            if (hasVolumetricInstruction(phaseItem) && Array.isArray(phaseItem.materialDocument)) {
              if (!materialDocHasVolumeOrDiluteTo(phaseItem.materialDocument)) {
                flagged.add(JSON.stringify([...path, k, i, 'materialDocument']));
              }
            }
          }
        });
      }
      walk(v, [...path, k]);
    }
  }
  walk(data, []);
  return flagged;
}

function buildLocalIdentifierIndex(data, pathLineMap) {
  const defMap = new Map();   // value -> { line }
  const refCounts = new Map(); // value -> number of linkedLocalIdentifier references
  function walk(node, path) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach((item, i) => walk(item, [...path, i])); return; }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'localIdentifier' && typeof v === 'string' && !defMap.has(v)) {
        defMap.set(v, { line: pathLineMap.get(JSON.stringify([...path, k])) });
      }
      if (k === 'linkedLocalIdentifier' && typeof v === 'string') {
        refCounts.set(v, (refCounts.get(v) || 0) + 1);
      }
      walk(v, [...path, k]);
    }
  }
  walk(data, []);
  return { defMap, refCounts };
}

function findSolidMissingWeight(data) {
  const flagged = new Set(); // paths to 'materialPhase' keys where value='solid' and no sibling 'weight'
  function walk(node, path) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach((item, i) => walk(item, [...path, i])); return; }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'materialDocument' && Array.isArray(v)) {
        v.forEach((item, i) => {
          if (item && typeof item === 'object' && !Array.isArray(item)) {
            if (item.materialPhase === 'solid' && !('weight' in item)) {
              flagged.add(JSON.stringify([...path, k, i, 'materialPhase']));
            }
          }
        });
      }
      walk(v, [...path, k]);
    }
  }
  walk(data, []);
  return flagged;
}

function extractConcValue(conc) {
  if (conc == null) return null;
  if (typeof conc === 'number') return conc;
  if (typeof conc === 'object') {
    if (typeof conc.value === 'number') return conc.value;
    if (conc.numerator != null && conc.denominator != null) {
      const n = typeof conc.numerator === 'object' ? conc.numerator.value : conc.numerator;
      const d = typeof conc.denominator === 'object' ? (conc.denominator.value ?? 1) : (conc.denominator ?? 1);
      if (typeof n === 'number' && typeof d === 'number' && d !== 0) return n / d;
    }
  }
  return null;
}

function formatConc(conc) {
  if (conc == null) return '?';
  const val = extractConcValue(conc);
  if (val == null) return '?';
  let unit = '';
  if (typeof conc === 'object') {
    unit = conc.unit || '';
    if (!unit && conc.numerator && conc.denominator) {
      const nu = typeof conc.numerator === 'object' ? (conc.numerator.unit || '') : '';
      const du = typeof conc.denominator === 'object' ? (conc.denominator.unit || '') : '';
      if (nu && du) unit = `${nu}/${du}`;
    }
  }
  const rounded = Number.isInteger(val) ? val : parseFloat(val.toPrecision(6));
  return `${rounded}${unit ? ' ' + unit : ''}`;
}

function formatRatio(r) {
  if (Number.isInteger(r)) return String(r);
  return String(parseFloat(r.toPrecision(4)));
}

function buildDilutionConcentrationRatios(data) {
  // Pass 1: index every materialDocument item that has a localIdentifier
  const localIdItems = new Map(); // value -> { concentration, writtenName }
  function collectDefs(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(collectDefs); return; }
    if (typeof node.localIdentifier === 'string' && !localIdItems.has(node.localIdentifier)) {
      localIdItems.set(node.localIdentifier, {
        concentration: node.concentration ?? null,
        writtenName: node.writtenName ?? node.localIdentifier,
      });
    }
    for (const v of Object.values(node)) collectDefs(v);
  }
  collectDefs(data);

  // Pass 2: find phaseDocument items with dilutionFactor and compute concentration ratios
  const result = new Map(); // JSON.stringify(path-to-dilutionFactor key) -> [comparison objects]
  function findPhases(node, path) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach((item, i) => findPhases(item, [...path, i])); return; }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'phaseDocument' && Array.isArray(v)) {
        v.forEach((phase, i) => {
          if (!phase || typeof phase !== 'object' || Array.isArray(phase)) return;
          if (!('dilutionFactor' in phase) || !Array.isArray(phase.materialDocument)) return;
          const dfPathStr = JSON.stringify([...path, k, i, 'dilutionFactor']);
          const comparisons = [];
          phase.materialDocument.forEach(matItem => {
            if (!matItem || typeof matItem !== 'object' || Array.isArray(matItem)) return;
            const lid = matItem.linkedLocalIdentifier;
            if (!lid || matItem.concentration == null) return;
            const origItem = localIdItems.get(lid);
            if (!origItem || origItem.concentration == null) return;
            const linkedVal = extractConcValue(matItem.concentration);
            const origVal   = extractConcValue(origItem.concentration);
            if (linkedVal == null || origVal == null || linkedVal <= 0 || origVal <= 0) return;
            const ratio = Math.max(linkedVal, origVal) / Math.min(linkedVal, origVal);
            comparisons.push({
              linkedId: lid,
              linkedName: matItem.writtenName ?? lid,
              linkedConc: matItem.concentration,
              origName: origItem.writtenName ?? lid,
              origConc: origItem.concentration,
              linkedVal, origVal, ratio,
            });
          });
          if (comparisons.length > 0) result.set(dfPathStr, comparisons);
        });
      }
      findPhases(v, [...path, k]);
    }
  }
  findPhases(data, []);
  return result;
}

function findMaterialDocsMissingWater(data) {
  const flagged = new Set();
  function walk(node, path) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach((item, i) => walk(item, [...path, i])); return; }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'materialDocument' && Array.isArray(v)) {
        const hasWater = v.some(item =>
          item && typeof item === 'object' && !Array.isArray(item) &&
          typeof item.writtenName === 'string' &&
          item.writtenName.toLowerCase() === 'water'
        );
        if (!hasWater) flagged.add(JSON.stringify([...path, k]));
      }
      walk(v, [...path, k]);
    }
  }
  walk(data, []);
  return flagged;
}

function findInstructionMaterialMentions(data) {
  // For every array: collect all writtenName strings that appear anywhere within
  // the array's items (at any depth), then flag every direct-child object whose
  // 'instruction' property contains one or more of those names.
  const result = new Map(); // JSON.stringify(path) -> { matches: string[], count: number }

  function collectNames(node, out) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(v => collectNames(v, out)); return; }
    if (typeof node.writtenName === 'string' && node.writtenName.trim()) out.add(node.writtenName);
    for (const v of Object.values(node)) collectNames(v, out);
  }

  function walk(node, path) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      // Collect every writtenName from any depth within this array's items
      const nameSet = new Set();
      node.forEach(item => collectNames(item, nameSet));
      const names = [...nameSet];

      if (names.length > 0) {
        // Flag instruction values on direct-child objects
        node.forEach((item, i) => {
          if (item && typeof item === 'object' && !Array.isArray(item) &&
              typeof item.instruction === 'string') {
            const lower = item.instruction.toLowerCase();
            const matches = names.filter(wn => lower.includes(wn.toLowerCase()));
            if (matches.length > 0) {
              result.set(JSON.stringify([...path, i, 'instruction']), { matches, count: matches.length });
            }
          }
        });
      }
      node.forEach((item, i) => walk(item, [...path, i]));
      return;
    }
    for (const [k, v] of Object.entries(node)) walk(v, [...path, k]);
  }
  walk(data, []);
  return result;
}

const MONO = "'Fira Code', 'Courier New', monospace";

function renderValue(value, path, root, isLast, suppress = false, xmlText = '', dupMap = new Map(), pathLineMap = new Map(), missingVolumePaths = new Set(), localIdIndex = null, solidMissingWeightPaths = new Set(), dilutionRatioMap = new Map(), missingWaterPaths = new Set(), instructionMentionsMap = new Map()) {
  if (value === null || typeof value !== "object") {
    const isStr = typeof value === "string";
    const isExc = !suppress && isStr && !foundInAncestors(root, path, value);
    const matchesXml = isStr && xmlText && xmlText.toLowerCase().includes(value.toLowerCase());
    const pathStr = JSON.stringify(path);
    const isDupName = isStr && path[path.length - 1] === 'writtenName' && dupMap.has(pathStr);
    const lines = isDupName ? (dupMap.get(pathStr) ?? []) : [];
    const isLinkedId = isStr && path[path.length - 1] === 'linkedLocalIdentifier';
    const isLocalIdDef = isStr && path[path.length - 1] === 'localIdentifier';
    const linkedIdDef = isLinkedId && localIdIndex ? localIdIndex.defMap.get(value) : null;
    const idRefCount = (isLinkedId || isLocalIdDef) && localIdIndex ? (localIdIndex.refCounts.get(value) || 0) : 0;
    const showLinkedBadge = isLinkedId && localIdIndex != null;
    const showDefBadge = isLocalIdDef && idRefCount > 0;
    const instructionMentions = isStr && path[path.length - 1] === 'instruction'
      ? (instructionMentionsMap.get(JSON.stringify(path)) ?? null)
      : null;
    const color = isDupName ? "#fbbf24" : isExc ? "#f87171" : suppress || matchesXml ? "#64748b" : instructionMentions ? "#a3e635" : typeof value === "number" ? "#fb923c" : typeof value === "boolean" ? "#818cf8" : "#e2e8f0";
    return (
      <span>
        <span style={{ color, fontFamily: MONO, fontSize: 13, wordBreak: "break-word", overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>
          {isStr ? '"' + value + '"' : String(value)}
        </span>
        {isDupName && (
          <span style={{ marginLeft: 8, fontSize: 9, color: "#fbbf24", background: "rgba(251,191,36,0.15)", border: "1px solid rgba(251,191,36,0.3)", padding: "2px 7px", borderRadius: 6, fontFamily: "monospace", fontWeight: 700, whiteSpace: "pre-wrap", display: "inline-flex", flexDirection: "column", verticalAlign: "middle", lineHeight: 1.6 }}>
            <span>DUPLICATE WRITTEN NAME</span>
            {lines.length > 0 && <span style={{ fontWeight: 400, opacity: 0.85 }}>all instances — line{lines.length > 1 ? 's' : ''}: {lines.join(', ')}</span>}
          </span>
        )}
        {!isDupName && isExc && (
          <span style={{ marginLeft: 8, fontSize: 9, color: "#f87171", background: "rgba(248,113,113,0.15)", border: "1px solid rgba(248,113,113,0.3)", padding: "1px 6px", borderRadius: 99, fontFamily: "monospace", fontWeight: 700 }}>
            NOT IN ANCESTOR
          </span>
        )}
        {matchesXml && (
          <span style={{ marginLeft: 8, fontSize: 9, color: "#64748b", background: "rgba(100,116,139,0.2)", border: "1px solid rgba(100,116,139,0.3)", padding: "1px 6px", borderRadius: 99, fontFamily: "monospace", fontWeight: 700 }}>
            MATCHES XML
          </span>
        )}
        {showLinkedBadge && (
          <span style={{ marginLeft: 8, fontSize: 9, color: "#34d399", background: "rgba(52,211,153,0.12)", border: "1px solid rgba(52,211,153,0.3)", padding: "2px 7px", borderRadius: 6, fontFamily: "monospace", fontWeight: 700, whiteSpace: "nowrap", display: "inline-flex", flexDirection: "column", verticalAlign: "middle", lineHeight: 1.6 }}>
            <span>LINKED IDENTIFIER</span>
            <span style={{ fontWeight: 400, opacity: 0.85 }}>{linkedIdDef ? `defined at line ${linkedIdDef.line}` : 'definition not found'}{idRefCount > 0 ? ` · ${idRefCount} ref${idRefCount !== 1 ? 's' : ''}` : ''}</span>
          </span>
        )}
        {showDefBadge && (
          <span style={{ marginLeft: 8, fontSize: 9, color: "#34d399", background: "rgba(52,211,153,0.12)", border: "1px solid rgba(52,211,153,0.3)", padding: "1px 6px", borderRadius: 99, fontFamily: "monospace", fontWeight: 700, whiteSpace: "pre-wrap" }}>
            REFERENCED {idRefCount}×
          </span>
        )}
        {instructionMentions && (
          <span style={{ marginLeft: 8, fontSize: 9, color: "#a3e635", background: "rgba(163,230,53,0.1)", border: "1px solid rgba(163,230,53,0.3)", padding: "2px 7px", borderRadius: 6, fontFamily: "monospace", fontWeight: 700, whiteSpace: "pre-wrap", display: "inline-flex", flexDirection: "column", verticalAlign: "middle", lineHeight: 1.6 }}>
            <span>MENTIONS {instructionMentions.count} MATERIAL{instructionMentions.count !== 1 ? 'S' : ''}</span>
            <span style={{ fontWeight: 400, opacity: 0.85 }}>{instructionMentions.matches.map(m => `"${m}"`).join(', ')}</span>
          </span>
        )}
        {!isLast && <span style={{ color: "#475569" }}>,</span>}
      </span>
    );
  }

  if (Array.isArray(value)) {
    if (value.length === 0) return <span style={{ color: "#64748b" }}>{"[]"}{!isLast && <span style={{ color: "#475569" }}>,</span>}</span>;
    return (
      <span>
        <span style={{ color: "#64748b" }}>{"["}</span>
        <div style={{ paddingLeft: 20 }}>
          {value.map((item, i) => {
            const itemLine = pathLineMap.get(JSON.stringify([...path, i]));
            return (
              <div key={i} style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", marginTop: 1 }}>
                <span style={{ color: "#334155", fontFamily: MONO, fontSize: 11, minWidth: 36, textAlign: "right", paddingRight: 10, userSelect: "none", flexShrink: 0 }}>{itemLine ?? ''}</span>
                {renderValue(item, [...path, i], root, i === value.length - 1, false, xmlText, dupMap, pathLineMap, missingVolumePaths, localIdIndex, solidMissingWeightPaths, dilutionRatioMap, missingWaterPaths, instructionMentionsMap)}
              </div>
            );
          })}
        </div>
        <span style={{ color: "#64748b" }}>{"]"}</span>
        {!isLast && <span style={{ color: "#475569" }}>,</span>}
      </span>
    );
  }

  const entries = Object.entries(value);
  if (entries.length === 0) return <span style={{ color: "#64748b" }}>{"{}"}{!isLast && <span style={{ color: "#475569" }}>,</span>}</span>;
  return (
    <span>
      <span style={{ color: "#64748b" }}>{"{"}</span>
      <div style={{ paddingLeft: 20 }}>
        {entries.map(([k, v], i) => {
          const isSOP = k.toUpperCase().includes("SOP");
          const isUnit = k.toLowerCase() === "unit" && typeof v === "string";
          const isLast = i === entries.length - 1;
          const isMissingVol = k === 'materialDocument' && missingVolumePaths.has(JSON.stringify([...path, k]));
          const isMissingWater = k === 'materialDocument' && missingWaterPaths.has(JSON.stringify([...path, k]));
          const isSolidMissingWeight = k === 'materialPhase' && solidMissingWeightPaths.has(JSON.stringify([...path, k]));
          const dilutionRatios = k === 'dilutionFactor' ? (dilutionRatioMap.get(JSON.stringify([...path, k])) ?? null) : null;
          const rowBg = isSOP ? "rgba(100,116,139,0.1)" : isUnit ? "rgba(100,116,139,0.1)" : isMissingVol ? "rgba(249,115,22,0.08)" : isMissingWater ? "rgba(251,113,133,0.07)" : isSolidMissingWeight ? "rgba(192,132,252,0.06)" : dilutionRatios ? "rgba(56,189,248,0.05)" : "transparent";
          const entryLine = pathLineMap.get(JSON.stringify([...path, k]));
          return (
            <div key={k} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", marginTop: 2, background: rowBg, borderRadius: 5, padding: "1px 6px" }}>
              <span style={{ color: "#334155", fontFamily: MONO, fontSize: 11, minWidth: 36, textAlign: "right", paddingRight: 10, userSelect: "none", flexShrink: 0 }}>{entryLine ?? ''}</span>
              <span style={{ color: isSOP || isUnit ? "#64748b" : isMissingVol ? "#f97316" : isMissingWater ? "#fb7185" : isSolidMissingWeight ? "#c084fc" : "#7dd3fc", fontFamily: MONO, fontSize: 13, whiteSpace: "nowrap", marginRight: 6, flexShrink: 0 }}>
                "{k}":&nbsp;
              </span>
              {renderValue(v, [...path, k], root, isLast, isSOP || isUnit, xmlText, dupMap, pathLineMap, missingVolumePaths, localIdIndex, solidMissingWeightPaths, dilutionRatioMap, missingWaterPaths, instructionMentionsMap)}
              {isSOP && (
                <span style={{ marginLeft: 8, fontSize: 9, color: "#64748b", background: "rgba(100,116,139,0.2)", border: "1px solid rgba(100,116,139,0.3)", padding: "1px 6px", borderRadius: 99, fontFamily: "monospace", fontWeight: 700, whiteSpace: "nowrap" }}>
                  SOP KEY — OUT OF SCOPE
                </span>
              )}
              {isUnit && (
                <span style={{ marginLeft: 8, fontSize: 9, color: "#64748b", background: "rgba(100,116,139,0.2)", border: "1px solid rgba(100,116,139,0.3)", padding: "1px 6px", borderRadius: 99, fontFamily: "monospace", fontWeight: 700, whiteSpace: "nowrap" }}>
                  VALUE UNIT
                </span>
              )}
              {isMissingVol && (
                <span style={{ marginLeft: 8, fontSize: 9, color: "#f97316", background: "rgba(249,115,22,0.15)", border: "1px solid rgba(249,115,22,0.35)", padding: "1px 6px", borderRadius: 99, fontFamily: "monospace", fontWeight: 700, whiteSpace: "nowrap" }}>
                  MISSING VOLUME / DILUTE-TO
                </span>
              )}
              {isMissingWater && (
                <span style={{ marginLeft: 8, fontSize: 9, color: "#fb7185", background: "rgba(251,113,133,0.15)", border: "1px solid rgba(251,113,133,0.35)", padding: "1px 6px", borderRadius: 99, fontFamily: "monospace", fontWeight: 700, whiteSpace: "nowrap" }}>
                  NO WATER IN MATERIALS
                </span>
              )}
              {isSolidMissingWeight && (
                <span style={{ marginLeft: 8, fontSize: 9, color: "#c084fc", background: "rgba(192,132,252,0.12)", border: "1px solid rgba(192,132,252,0.3)", padding: "1px 6px", borderRadius: 99, fontFamily: "monospace", fontWeight: 700, whiteSpace: "nowrap" }}>
                  SOLID — MISSING WEIGHT
                </span>
              )}
              {dilutionRatios && dilutionRatios.map((comp, ci) => {
                const [lrg, lrgLabel, sml, smlLabel] = comp.origVal >= comp.linkedVal
                  ? [comp.origConc, comp.origName, comp.linkedConc, comp.linkedName]
                  : [comp.linkedConc, comp.linkedName, comp.origConc, comp.origName];
                return (
                  <span key={ci} style={{ marginLeft: 8, fontSize: 9, color: "#38bdf8", background: "rgba(56,189,248,0.1)", border: "1px solid rgba(56,189,248,0.3)", padding: "2px 7px", borderRadius: 6, fontFamily: "monospace", fontWeight: 700, whiteSpace: "nowrap", display: "inline-flex", flexDirection: "column", verticalAlign: "middle", lineHeight: 1.7 }}>
                    <span>CONCENTRATION RATIO</span>
                    <span style={{ fontWeight: 400, opacity: 0.9 }}>{formatConc(lrg)} ÷ {formatConc(sml)} = {formatRatio(comp.ratio)}×</span>
                    <span style={{ fontWeight: 400, opacity: 0.65 }}>{lrgLabel} → {smlLabel}</span>
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>
      <span style={{ color: "#64748b" }}>{"}"}</span>
      {!isLast && <span style={{ color: "#475569" }}>,</span>}
    </span>
  );
}

function UploadScreen({ onLoadJson, onLoadXml, onSample }) {
  const [dragging, setDragging] = useState(false);
  const [err, setErr] = useState(null);
  const refJson = useRef();
  const refXml = useRef();

  function handle(file, type) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
      if (type === 'json') {
        try { JSON.parse(e.target.result); onLoadJson(e.target.result, file.name); }
        catch { setErr("Could not parse — make sure this is a valid .json file."); }
      } else if (type === 'xml') {
        const { text, error } = parseXml(e.target.result);
        if (error) setErr("Could not parse XML: " + error);
        else onLoadXml(text, file.name);
      }
    };
    reader.readAsText(file);
  }

  return (
    <div style={{ minHeight: "100vh", background: "#020817", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, fontFamily: "sans-serif", color: "#e2e8f0" }}>
      <div style={{ maxWidth: 600, width: "100%", textAlign: "center" }}>
        <div style={{ width: 52, height: 52, borderRadius: 13, background: "linear-gradient(135deg,#0ea5e9,#6366f1)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, margin: "0 auto 18px" }}>{"</>"}</div>
        <h1 style={{ margin: "0 0 8px", fontSize: 22, fontWeight: 700 }}>JSON/XML Analyzer</h1>
        <p style={{ margin: "0 0 32px", color: "#64748b", fontSize: 14, lineHeight: 1.6 }}>
          Upload an XML file to extract content, then a JSON file to highlight values that match the XML content or aren't in ancestors.
        </p>
        <div style={{ display: "flex", gap: 16, marginBottom: 14 }}>
          <div
            onClick={() => refXml.current.click()}
            onDragOver={e => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={e => { e.preventDefault(); setDragging(false); handle(e.dataTransfer.files[0], 'xml'); }}
            style={{ flex: 1, border: "2px dashed " + (dragging ? "#0ea5e9" : "#1e293b"), borderRadius: 14, padding: "32px 16px", cursor: "pointer", background: dragging ? "rgba(14,165,233,0.05)" : "#0f172a", transition: "all 0.2s" }}
          >
            <div style={{ fontSize: 24, marginBottom: 10 }}>📄</div>
            <p style={{ margin: "0 0 4px", fontSize: 15, fontWeight: 600 }}>Upload XML</p>
            <p style={{ margin: 0, color: "#64748b", fontSize: 13 }}>.xml files only</p>
            <input ref={refXml} type="file" accept=".xml,text/xml" onChange={e => handle(e.target.files[0], 'xml')} style={{ display: "none" }} />
          </div>
          <div
            onClick={() => refJson.current.click()}
            onDragOver={e => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={e => { e.preventDefault(); setDragging(false); handle(e.dataTransfer.files[0], 'json'); }}
            style={{ flex: 1, border: "2px dashed " + (dragging ? "#0ea5e9" : "#1e293b"), borderRadius: 14, padding: "32px 16px", cursor: "pointer", background: dragging ? "rgba(14,165,233,0.05)" : "#0f172a", transition: "all 0.2s" }}
          >
            <div style={{ fontSize: 24, marginBottom: 10 }}>📄</div>
            <p style={{ margin: "0 0 4px", fontSize: 15, fontWeight: 600 }}>Upload JSON</p>
            <p style={{ margin: 0, color: "#64748b", fontSize: 13 }}>.json files only</p>
            <input ref={refJson} type="file" accept=".json,application/json" onChange={e => handle(e.target.files[0], 'json')} style={{ display: "none" }} />
          </div>
        </div>
        {err && <div style={{ padding: "9px 14px", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)", borderRadius: 8, color: "#f87171", fontSize: 13, marginBottom: 14 }}>{err}</div>}
        <p style={{ margin: "0 0 20px", color: "#334155", fontSize: 11, fontFamily: "monospace" }}>
          v1.2 — Released March 16, 2026 — Now supports XML file input for content matching — Now supports XML file input for content matching
        </p>
        <button onClick={onSample} style={{ width: "100%", background: "transparent", border: "1px solid #1e293b", color: "#64748b", borderRadius: 8, padding: "10px 20px", fontSize: 13, cursor: "pointer" }}>
          Use sample USP chromatography document
        </button>
      </div>
    </div>
  );
}

function Analyzer({ raw: init, filename, xmlText, onReset }) {
  const { data, error } = tryParse(init);
  const pathLineMap = data ? buildPathToLineMap(init) : new Map();
  const dupMap = data ? findDuplicateWrittenNameMap(data, pathLineMap) : new Map();
  const missingVolumePaths = data ? findMissingVolumeMaterialDocs(data) : new Set();
  const localIdIndex = data ? buildLocalIdentifierIndex(data, pathLineMap) : null;
  const solidMissingWeightPaths = data ? findSolidMissingWeight(data) : new Set();
  const dilutionRatioMap = data ? buildDilutionConcentrationRatios(data) : new Map();
  const missingWaterPaths = data ? findMaterialDocsMissingWater(data) : new Set();
  const instructionMentionsMap = data ? findInstructionMaterialMentions(data) : new Map();

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column", background: "#020817", color: "#e2e8f0", fontFamily: "sans-serif", padding: "20px 24px" }}>
      <style>{"@import url('https://fonts.googleapis.com/css2?family=Fira+Code:wght@400;500&display=swap'); *{box-sizing:border-box} textarea:focus{outline:none} ::-webkit-scrollbar{width:6px} ::-webkit-scrollbar-thumb{background:#1e293b;border-radius:3px}"}</style>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16, flexShrink: 0 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>JSON/XML Analyzer</h1>
          <span style={{ fontSize: 11, color: "#334155", fontFamily: "monospace" }}>{filename}</span>
          <span style={{ fontSize: 11, color: "#1e293b", fontFamily: "monospace", display: "block", marginTop: 1 }}>v1.2 — Released March 16, 2026</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span style={{ fontSize: 11, color: "#a3e635", fontFamily: "monospace" }}>● instruction mentions</span>
          <span style={{ fontSize: 11, color: "#fb7185", fontFamily: "monospace" }}>● no water</span>
          <span style={{ fontSize: 11, color: "#38bdf8", fontFamily: "monospace" }}>● dilution ratio</span>
          <span style={{ fontSize: 11, color: "#c084fc", fontFamily: "monospace" }}>● solid/no weight</span>
          <span style={{ fontSize: 11, color: "#34d399", fontFamily: "monospace" }}>● linked id</span>
          <span style={{ fontSize: 11, color: "#f97316", fontFamily: "monospace" }}>● missing vol/diluteTo</span>
          <span style={{ fontSize: 11, color: "#fbbf24", fontFamily: "monospace" }}>● dup writtenName</span>
          <span style={{ fontSize: 11, color: "#f87171", fontFamily: "monospace" }}>● not in ancestor</span>
          <span style={{ fontSize: 11, color: "#64748b", fontFamily: "monospace" }}>● matches XML</span>
          <span style={{ fontSize: 11, color: "#475569", fontFamily: "monospace" }}>● found</span>
          <button onClick={onReset} style={{ background: "transparent", border: "1px solid #1e293b", color: "#64748b", borderRadius: 7, padding: "5px 12px", fontSize: 12, cursor: "pointer" }}>← New file</button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 16, flex: 1, minHeight: 0 }}>
        <div style={{ display: "flex", flexDirection: "column", background: "#0f172a", border: "1px solid #1e293b", borderRadius: 12, overflow: "hidden", minWidth: 0 }}>
          <div style={{ padding: "9px 14px", borderBottom: "1px solid #1e293b", flexShrink: 0 }}>
            <span style={{ fontSize: 11, color: "#64748b", fontFamily: "monospace", letterSpacing: "0.06em" }}>XML INPUT</span>
          </div>
          <div style={{ flex: 1, overflowY: "auto", overflowX: "hidden", padding: 14 }}>
            {xmlText
              ? <pre style={{ margin: 0, color: "#94a3b8", fontFamily: "'Fira Code', 'Courier New', monospace", fontSize: 12, lineHeight: 1.7, whiteSpace: "pre-wrap", wordBreak: "break-word", overflowWrap: "anywhere" }}>{xmlText}</pre>
              : <div style={{ color: "#334155", fontSize: 13, fontFamily: "monospace", paddingTop: 40, textAlign: "center" }}>No XML file loaded</div>
            }
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", background: "#0f172a", border: "1px solid #1e293b", borderRadius: 12, overflow: "hidden", minWidth: 0 }}>
          <div style={{ padding: "9px 14px", borderBottom: "1px solid #1e293b", flexShrink: 0 }}>
            <span style={{ fontSize: 11, color: "#64748b", fontFamily: "monospace", letterSpacing: "0.06em" }}>ANALYZED OUTPUT</span>
          </div>
          <div style={{ flex: 1, overflowY: "auto", overflowX: "hidden", padding: 14 }}>
            {data
              ? <div style={{ fontFamily: MONO, fontSize: 13, lineHeight: 1.9, wordBreak: "break-word", overflowWrap: "anywhere" }}>{renderValue(data, [], data, true, false, xmlText, dupMap, pathLineMap, missingVolumePaths, localIdIndex, solidMissingWeightPaths, dilutionRatioMap, missingWaterPaths, instructionMentionsMap)}</div>
              : <div style={{ color: "#334155", fontSize: 13, fontFamily: "monospace", paddingTop: 40, textAlign: "center" }}>{error ? `JSON parse error: ${error}` : "No data"}</div>
            }
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [jsonFile, setJsonFile] = useState(null);
  const [xmlText, setXmlText] = useState('');
  if (!jsonFile) {
    return (
      <UploadScreen
        onLoadJson={(text, name) => setJsonFile({ text, name })}
        onLoadXml={(text) => setXmlText(text)}
        onSample={() => setJsonFile({ text: SAMPLE, name: "sample_usp_hplc.json" })}
      />
    );
  }
  return <Analyzer raw={jsonFile.text} filename={jsonFile.name} xmlText={xmlText} onReset={() => { setJsonFile(null); setXmlText(''); }} />;
}
