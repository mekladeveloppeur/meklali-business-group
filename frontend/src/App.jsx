import React, { useState, useMemo, useCallback, useRef, useEffect } from "react";
import { flushSync } from "react-dom";
import { api } from "./api.js";
import logoMark from "./assets/logo-mark.png";
import logoFull from "./assets/logo-full.png";
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import * as XLSX from "xlsx";
import {
  LayoutDashboard, Table2, ShoppingCart, PackageSearch, Users, Truck,
  Wallet, FileText, CreditCard, BarChart3, UserCog, Settings, Search,
  Plus, Trash2, Download, Upload, Printer, LogOut, Bell, ChevronUp,
  ChevronDown, AlertTriangle, X, Menu, ChevronLeft, ChevronRight, Lock,
} from "lucide-react";

/* ============================== THEME ============================== */
const C = {
  forest: "#0E3B2C",
  forestDeep: "#0A2B20",
  forestLight: "#1C6B4C",
  forestPale: "#E8F0EB",
  orange: "#E07A2C",
  orangeDeep: "#C4611A",
  orangePale: "#FBE9DB",
  ink: "#16221C",
  sub: "#5B6B62",
  paper: "#F6F7F5",
  white: "#FFFFFF",
  border: "#DFE6E1",
  red: "#B3402F",
  redPale: "#F7E3DF",
  amber: "#C1861B",
  amberPale: "#F7EDD8",
  green: "#2E7D4F",
  greenPale: "#E2F1E7",
};

const FONT_IMPORT_ID = "meklali-fonts";
function ensureFonts() {
  if (typeof document === "undefined") return;
  if (document.getElementById(FONT_IMPORT_ID)) return;
  const link = document.createElement("link");
  link.id = FONT_IMPORT_ID;
  link.rel = "stylesheet";
  link.href =
    "https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700;800&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap";
  document.head.appendChild(link);
}
ensureFonts();

const F_DISPLAY = "'Sora', sans-serif";
const F_BODY = "'Inter', sans-serif";
const F_MONO = "'IBM Plex Mono', monospace";

/* ============================== HELPERS ============================== */
let currency = "USD";
const SYMBOLS = { USD: ["$", ""], EUR: ["", " €"], DJF: ["", " DJF"], ETB: ["", " ETB"] };

function fmtCurrency(n) {
  const v = Number(n) || 0;
  const digits = currency === "DJF" ? 0 : 2;
  const [before, after] = SYMBOLS[currency] || SYMBOLS.USD;
  return (v < 0 ? "-" : "") + before + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }) + after;
}
function fmtNum(n) {
  return (Number(n) || 0).toLocaleString();
}
function fmtDate(d) {
  if (!d) return "";
  const dt = new Date(d + "T00:00:00");
  if (isNaN(dt)) return d;
  return dt.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "2-digit" });
}
function monthKey(d) {
  if (!d) return "";
  return d.slice(0, 7);
}
function monthLabel(mk) {
  const [y, m] = mk.split("-");
  const dt = new Date(Number(y), Number(m) - 1, 1);
  return dt.toLocaleDateString(undefined, { month: "short", year: "2-digit" });
}

function downloadBlob(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function exportCSV(columns, rows, filename) {
  const header = columns.map((c) => '"' + c.label.replace(/"/g, '""') + '"').join(",");
  const lines = rows.map((r) =>
    columns
      .map((c) => {
        let v = r[c.key];
        if (v === undefined || v === null) v = "";
        v = String(v).replace(/"/g, '""');
        if (/^[=@\t]/.test(v)) v = "'" + v; // évite qu'Excel exécute une formule
        return '"' + v + '"';
      })
      .join(",")
  );
  downloadBlob("\ufeff" + [header, ...lines].join("\n"), filename + ".csv", "text/csv;charset=utf-8;");
}

function exportXLSX(columns, rows, filename) {
  const data = rows.map((r) => {
    const o = {};
    columns.forEach((c) => (o[c.label] = r[c.key]));
    return o;
  });
  const ws = XLSX.utils.json_to_sheet(data, { header: columns.map((c) => c.label) });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Data");
  XLSX.writeFile(wb, filename + ".xlsx");
}

function printArea() {
  try {
    window.print();
  } catch (e) {
    alert("Use Ctrl/Cmd+P to save this report as a PDF.");
  }
}

function recalcTxn(r) {
  const quantity = Number(r.quantity) || 0;
  const unitCost = Number(r.unitCost) || 0;
  const freight = Number(r.freight) || 0;
  const taxes = Number(r.taxes) || 0;
  const otherCosts = Number(r.otherCosts) || 0;
  const sellingPrice = Number(r.sellingPrice) || 0;
  const discount = Number(r.discount) || 0;
  const amountPaid = Number(r.amountPaid) || 0;

  const totalCost = quantity * unitCost + freight + taxes + otherCosts;
  const totalSales = quantity * sellingPrice - discount;
  const profit = totalSales - totalCost;
  const marginPct = totalSales !== 0 ? (profit / totalSales) * 100 : 0;
  const basis = r.type === "Purchase" ? totalCost : totalSales;
  const balance = Math.max(0, basis - amountPaid);
  const paymentStatus = balance <= 0.009 ? "Paid" : amountPaid > 0 ? "Partial" : "Unpaid";

  return {
    ...r, quantity, unitCost, freight, taxes, otherCosts, sellingPrice, discount, amountPaid,
    totalCost, totalSales, profit, marginPct, balance, paymentStatus,
  };
}

/* ============================== SMALL UI PARTS ============================== */
const LOGO_GREEN = "#235437"; // vert du logo officiel

function Logo({ compact }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <img src={logoMark} alt={compact ? "Meklali Business Group" : ""} style={{ height: compact ? 40 : 44, display: "block" }} />
      {!compact && (
        <div style={{ lineHeight: 1.05 }}>
          <div style={{ fontFamily: F_DISPLAY, fontWeight: 800, fontSize: 16, color: C.white, letterSpacing: 0.2 }}>
            MEKLALI
          </div>
          <div style={{ fontFamily: F_BODY, fontWeight: 600, fontSize: 9.5, color: C.orange, letterSpacing: 2 }}>
            BUSINESS GROUP
          </div>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ value }) {
  const map = {
    Paid: { bg: C.greenPale, fg: C.green },
    Partial: { bg: C.amberPale, fg: C.amber },
    Unpaid: { bg: C.redPale, fg: C.red },
    Low: { bg: C.redPale, fg: C.red },
    OK: { bg: C.greenPale, fg: C.green },
    Sale: { bg: C.forestPale, fg: C.forestLight },
    Purchase: { bg: C.orangePale, fg: C.orangeDeep },
  };
  const s = map[value] || { bg: C.paper, fg: C.sub };
  return (
    <span
      style={{
        background: s.bg, color: s.fg, fontFamily: F_BODY, fontWeight: 700,
        fontSize: 11, padding: "3px 9px", borderRadius: 999, whiteSpace: "nowrap",
      }}
    >
      {value}
    </span>
  );
}

function StatCard({ label, value, sub, accent }) {
  return (
    <div
      style={{
        background: C.white, border: `1px solid ${C.border}`, borderRadius: 12,
        padding: "16px 18px", minWidth: 0,
      }}
    >
      <div style={{ fontFamily: F_BODY, fontSize: 11.5, fontWeight: 600, color: C.sub, textTransform: "uppercase", letterSpacing: 0.6 }}>
        {label}
      </div>
      <div style={{ fontFamily: F_MONO, fontSize: 22, fontWeight: 600, color: accent || C.ink, marginTop: 6 }}>
        {value}
      </div>
      {sub && <div style={{ fontFamily: F_BODY, fontSize: 11.5, color: C.sub, marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

function Toolbar({ children }) {
  return <div className="no-print" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>{children}</div>;
}

function ToolBtn({ icon: Icon, label, onClick, tone = "default", disabled }) {
  const tones = {
    default: { bg: C.white, fg: C.ink, border: C.border },
    primary: { bg: C.forest, fg: C.white, border: C.forest },
    accent: { bg: C.orange, fg: C.white, border: C.orange },
    danger: { bg: C.white, fg: C.red, border: C.redPale },
  };
  const t = tones[tone];
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        display: "flex", alignItems: "center", gap: 6, fontFamily: F_BODY, fontWeight: 600, fontSize: 12.5,
        background: t.bg, color: t.fg, border: `1px solid ${t.border}`, borderRadius: 8, padding: "7px 12px",
        cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.45 : 1,
      }}
    >
      {Icon && <Icon size={14} />} {label}
    </button>
  );
}

/* ============================== SPREADSHEET TABLE ============================== */
function SpreadsheetTable({
  columns, data, onChangeCell, onAddRow, onDeleteRows, onImport, exportName,
  typeFilter, canEdit = true, pageSize = 20,
}) {
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState(null);
  const [sortDir, setSortDir] = useState("asc");
  const [filterType, setFilterType] = useState("All");
  const [wantedPage, setPage] = useState(0);
  const [printing, setPrinting] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const fileRef = useRef(null);

  const filtered = useMemo(() => {
    let rows = data;
    if (typeFilter && filterType !== "All") rows = rows.filter((r) => r.type === filterType);
    if (search.trim()) {
      const s = search.toLowerCase();
      rows = rows.filter((r) => columns.some((c) => String(r[c.key] ?? "").toLowerCase().includes(s)));
    }
    if (sortKey) {
      rows = [...rows].sort((a, b) => {
        const av = a[sortKey], bv = b[sortKey];
        const an = Number(av), bn = Number(bv);
        let cmp;
        if (!isNaN(an) && !isNaN(bn) && av !== "" && bv !== "") cmp = an - bn;
        else cmp = String(av ?? "").localeCompare(String(bv ?? ""));
        return sortDir === "asc" ? cmp : -cmp;
      });
    }
    return rows;
  }, [data, search, sortKey, sortDir, filterType, typeFilter, columns]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(wantedPage, totalPages - 1);
  const pageRows = printing ? filtered : filtered.slice(page * pageSize, page * pageSize + pageSize);

  function printAll() {
    flushSync(() => setPrinting(true));
    printArea();
    setPrinting(false);
  }
  async function addRow() {
    if (!(await onAddRow())) return;
    // La nouvelle ligne est à la fin : on l'affiche.
    setSearch(""); setFilterType("All"); setSortKey(null); setPage(Infinity);
  }
  async function deleteRows() {
    if (!window.confirm(`Delete ${selected.size} row(s)? This cannot be undone.`)) return;
    if (await onDeleteRows([...selected])) setSelected(new Set());
  }
  // Entrée et flèches haut/bas : cellule suivante ou précédente, comme dans Excel.
  function moveInGrid(e) {
    if (e.target.tagName !== "INPUT" || e.target.type === "checkbox" || e.target.type === "date") return;
    const step = e.key === "Enter" || e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const cell = e.target.closest("td");
    const row = step === 1 ? cell.parentElement.nextElementSibling : cell.parentElement.previousElementSibling;
    const next = row?.children[cell.cellIndex]?.querySelector("input");
    if (next) { next.focus(); next.select(); } else e.target.blur();
  }

  function toggleSort(key) {
    if (sortKey === key) setSortDir(sortDir === "asc" ? "desc" : "asc");
    else { setSortKey(key); setSortDir("asc"); }
  }
  function toggleSelect(id) {
    setSelected((prev) => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }
  function handleImport(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (file) onImport(file, columns);
  }

  return (
    <div>
      <Toolbar>
        <div style={{ position: "relative" }}>
          <Search size={14} style={{ position: "absolute", left: 9, top: 9, color: C.sub }} />
          <input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(0); }}
            placeholder="Search records…"
            style={{ fontFamily: F_BODY, fontSize: 12.5, padding: "7px 10px 7px 28px", border: `1px solid ${C.border}`, borderRadius: 8, width: 190 }}
          />
        </div>
        {typeFilter && (
          <select
            value={filterType}
            onChange={(e) => { setFilterType(e.target.value); setPage(0); }}
            style={{ fontFamily: F_BODY, fontSize: 12.5, padding: "7px 10px", border: `1px solid ${C.border}`, borderRadius: 8 }}
          >
            <option>All</option>
            <option>Sale</option>
            <option>Purchase</option>
          </select>
        )}
        <div style={{ flex: 1 }} />
        {canEdit && (
          <>
            {onAddRow && <ToolBtn icon={Plus} label="Add row" tone="primary" onClick={addRow} />}
            <ToolBtn icon={Trash2} label={`Delete (${selected.size})`} tone="danger" disabled={!selected.size}
              onClick={deleteRows} />
            {onImport && <input ref={fileRef} type="file" accept=".xlsx,.csv" onChange={handleImport} style={{ display: "none" }} />}
            {onImport && <ToolBtn icon={Upload} label="Import Excel" onClick={() => fileRef.current.click()} />}
          </>
        )}
        <ToolBtn icon={Download} label="CSV" onClick={() => exportCSV(columns, filtered, exportName)} />
        <ToolBtn icon={Download} label="Excel" onClick={() => exportXLSX(columns, filtered, exportName)} />
        <ToolBtn icon={Printer} label="PDF" onClick={printAll} />
      </Toolbar>

      <div className="print-area" style={{ border: `1px solid ${C.border}`, borderRadius: 10, overflow: "auto", background: C.white }}>
        <table onKeyDown={moveInGrid} style={{ borderCollapse: "collapse", width: "100%", fontFamily: F_MONO, fontSize: 12.5 }}>
          <thead>
            <tr style={{ background: C.forest }}>
              {canEdit && <th className="no-print" style={{ padding: "9px 8px", width: 30 }} />}
              {columns.map((c) => (
                <th
                  key={c.key}
                  onClick={() => toggleSort(c.key)}
                  style={{
                    padding: "9px 10px", textAlign: c.type === "number" || c.type === "currency" || c.type === "percent" ? "right" : "left",
                    color: C.white, fontFamily: F_BODY, fontWeight: 700, fontSize: 11, textTransform: "uppercase",
                    letterSpacing: 0.4, cursor: "pointer", userSelect: "none", whiteSpace: "nowrap",
                    minWidth: c.width || 90, resize: "horizontal", overflow: "hidden",
                  }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                    {c.label}
                    {sortKey === c.key && (sortDir === "asc" ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 && (
              <tr><td colSpan={columns.length + 1} style={{ padding: 22, textAlign: "center", color: C.sub, fontFamily: F_BODY }}>No records match.</td></tr>
            )}
            {pageRows.map((row, i) => (
              <tr key={row.id} style={{ background: i % 2 ? C.paper : C.white, borderTop: `1px solid ${C.border}` }}>
                {canEdit && (
                  <td className="no-print" style={{ padding: "4px 8px", textAlign: "center" }}>
                    <input type="checkbox" aria-label="Select row" checked={selected.has(row.id)} onChange={() => toggleSelect(row.id)} />
                  </td>
                )}
                {columns.map((c) => (
                  <td key={c.key} style={{ padding: "2px 6px", textAlign: c.type === "number" || c.type === "currency" || c.type === "percent" ? "right" : "left" }}>
                    <TableCell col={c} row={row} onChange={onChangeCell} editable={canEdit && c.editable} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="no-print" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 10, fontFamily: F_BODY, fontSize: 12, color: C.sub }}>
        <span>{filtered.length} record{filtered.length !== 1 ? "s" : ""}</span>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button aria-label="Previous page" onClick={() => setPage(page - 1)} disabled={page === 0} style={{ background: "none", border: "none", cursor: page === 0 ? "default" : "pointer", opacity: page === 0 ? 0.3 : 1 }}><ChevronLeft size={16} /></button>
          <span>Page {page + 1} of {totalPages}</span>
          <button aria-label="Next page" onClick={() => setPage(page + 1)} disabled={page >= totalPages - 1} style={{ background: "none", border: "none", cursor: page >= totalPages - 1 ? "default" : "pointer", opacity: page >= totalPages - 1 ? 0.3 : 1 }}><ChevronRight size={16} /></button>
        </div>
      </div>
    </div>
  );
}

function TableCell({ col, row, onChange, editable }) {
  const value = row[col.key];
  const inputStyle = {
    width: "100%", border: "1px solid transparent", background: "transparent", fontFamily: F_MONO,
    fontSize: 12.5, padding: "6px 4px", borderRadius: 5, color: C.ink,
  };
  if (col.computed) {
    if (col.type === "currency") {
      const isProfit = col.key === "profit";
      return <span style={{ fontWeight: 700, color: isProfit ? (value < 0 ? C.red : C.forestLight) : C.ink }}>{fmtCurrency(value)}</span>;
    }
    if (col.type === "percent") return <span style={{ fontWeight: 700, color: value < 0 ? C.red : C.forestLight }}>{(Number(value) || 0).toFixed(2)}%</span>;
    if (col.type === "status") return <StatusBadge value={value} />;
    if (col.type === "date") return <span>{fmtDate(value)}</span>;
    return <span>{value}</span>;
  }
  if (!editable) {
    if (col.type === "date") return <span>{fmtDate(value)}</span>;
    if (col.type === "currency") return <span>{fmtCurrency(value)}</span>;
    if (col.type === "status") return <StatusBadge value={value} />;
    return <span>{value}</span>;
  }
  if (col.type === "select") {
    return (
      <select value={value} onChange={(e) => onChange(row.id, col.key, e.target.value)} style={{ ...inputStyle, cursor: "pointer" }}>
        {col.options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    );
  }
  // La cellule s'enregistre quand on la quitte ; en cas de refus, l'ancienne valeur revient.
  const numeric = col.type === "number" || col.type === "currency";
  const initial = value ?? "";
  async function commit(e) {
    const input = e.target;
    input.style.border = "1px solid transparent";
    if (input.value === String(initial)) return;
    if (!(await onChange(row.id, col.key, input.value))) input.value = initial;
  }
  return (
    <input
      key={String(initial)}
      type={numeric ? "number" : col.type === "date" ? "date" : "text"}
      step={numeric ? "any" : undefined}
      min={numeric ? 0 : undefined}
      list={LISTS[col.key]}
      defaultValue={initial}
      aria-label={col.label}
      onFocus={(e) => (e.target.style.border = `1px solid ${C.orange}`)}
      onBlur={commit}
      style={inputStyle}
    />
  );
}

// Suggestions proposées pendant la saisie d'une transaction.
const LISTS = { client: "list-clients", supplier: "list-suppliers", product: "list-products" };

/* ============================== COLUMN SETS ============================== */
const TXN_COLUMNS = [
  { key: "date", label: "Date", type: "date", editable: true, width: 100 },
  { key: "txnNo", label: "Transaction No.", type: "text", editable: true, width: 120 },
  { key: "type", label: "Type", type: "select", options: ["Sale", "Purchase"], editable: true, width: 115 },
  { key: "client", label: "Client", type: "text", editable: true, width: 215 },
  { key: "supplier", label: "Supplier", type: "text", editable: true, width: 215 },
  { key: "product", label: "Product", type: "text", editable: true, width: 225 },
  { key: "quantity", label: "Quantity", type: "number", editable: true, width: 90 },
  { key: "unit", label: "Unit", type: "text", editable: true, width: 70 },
  { key: "unitCost", label: "Unit Cost", type: "currency", editable: true, width: 90 },
  { key: "freight", label: "Freight", type: "currency", editable: true, width: 90 },
  { key: "taxes", label: "Taxes", type: "currency", editable: true, width: 90 },
  { key: "otherCosts", label: "Other Costs", type: "currency", editable: true, width: 100 },
  { key: "totalCost", label: "Total Cost", type: "currency", computed: true, width: 105 },
  { key: "sellingPrice", label: "Selling Price", type: "currency", editable: true, width: 100 },
  { key: "totalSales", label: "Total Sales", type: "currency", computed: true, width: 105 },
  { key: "profit", label: "Profit", type: "currency", computed: true, width: 100 },
  { key: "marginPct", label: "Margin %", type: "percent", computed: true, width: 90 },
];

const SALES_COLUMNS = [
  { key: "txnNo", label: "Sales Number", type: "text", editable: true, width: 120 },
  { key: "date", label: "Date", type: "date", editable: true, width: 100 },
  { key: "client", label: "Client", type: "text", editable: true, width: 215 },
  { key: "product", label: "Product", type: "text", editable: true, width: 225 },
  { key: "quantity", label: "Quantity", type: "number", editable: true, width: 90 },
  { key: "sellingPrice", label: "Unit Price", type: "currency", editable: true, width: 95 },
  { key: "discount", label: "Discount", type: "currency", editable: true, width: 90 },
  { key: "taxes", label: "Tax", type: "currency", editable: true, width: 85 },
  { key: "totalSales", label: "Total Sales", type: "currency", computed: true, width: 105 },
  { key: "amountPaid", label: "Amount Paid", type: "currency", editable: true, width: 105 },
  { key: "balance", label: "Balance", type: "currency", computed: true, width: 95 },
  { key: "paymentStatus", label: "Payment Status", type: "status", computed: true, width: 110 },
];

const PURCHASE_COLUMNS = [
  { key: "txnNo", label: "Purchase Number", type: "text", editable: true, width: 130 },
  { key: "date", label: "Date", type: "date", editable: true, width: 100 },
  { key: "supplier", label: "Supplier", type: "text", editable: true, width: 215 },
  { key: "product", label: "Product", type: "text", editable: true, width: 225 },
  { key: "quantity", label: "Quantity", type: "number", editable: true, width: 90 },
  { key: "unitCost", label: "Unit Cost", type: "currency", editable: true, width: 95 },
  { key: "freight", label: "Freight", type: "currency", editable: true, width: 90 },
  { key: "taxes", label: "Taxes", type: "currency", editable: true, width: 85 },
  { key: "otherCosts", label: "Other Costs", type: "currency", editable: true, width: 100 },
  { key: "totalCost", label: "Total Purchase Cost", type: "currency", computed: true, width: 140 },
  { key: "amountPaid", label: "Amount Paid", type: "currency", editable: true, width: 105 },
  { key: "balance", label: "Balance", type: "currency", computed: true, width: 95 },
  { key: "paymentStatus", label: "Payment Status", type: "status", computed: true, width: 110 },
];

const PRODUCT_COLUMNS_BASE = [
  { key: "name", label: "Product", type: "text", editable: true, width: 180 },
  { key: "code", label: "Product Code", type: "text", editable: true, width: 120 },
  { key: "category", label: "Category", type: "text", editable: true, width: 140 },
  { key: "quantity", label: "Quantity", type: "number", editable: true, width: 90 },
  { key: "unit", label: "Unit", type: "text", editable: true, width: 70 },
  { key: "purchasePrice", label: "Purchase Price", type: "currency", editable: true, width: 110 },
  { key: "sellingPrice", label: "Selling Price", type: "currency", editable: true, width: 100 },
  { key: "stockValue", label: "Stock Value", type: "currency", computed: true, width: 110 },
  { key: "minStock", label: "Minimum Stock", type: "number", editable: true, width: 110 },
  { key: "stockStatus", label: "Stock Status", type: "status", computed: true, width: 100 },
];

const CLIENT_COLUMNS = [
  { key: "name", label: "Client Name", type: "text", editable: true, width: 160 },
  { key: "company", label: "Company", type: "text", editable: true, width: 170 },
  { key: "phone", label: "Phone", type: "text", editable: true, width: 130 },
  { key: "email", label: "Email", type: "text", editable: true, width: 190 },
  { key: "address", label: "Address", type: "text", editable: true, width: 170 },
  { key: "totalPurchases", label: "Total Purchases", type: "currency", computed: true, width: 120 },
  { key: "totalPayments", label: "Total Payments", type: "currency", computed: true, width: 120 },
  { key: "outstandingBalance", label: "Outstanding Balance", type: "currency", computed: true, width: 140 },
];

const SUPPLIER_COLUMNS = [
  { key: "name", label: "Supplier Name", type: "text", editable: true, width: 160 },
  { key: "company", label: "Company", type: "text", editable: true, width: 170 },
  { key: "contact", label: "Contact", type: "text", editable: true, width: 150 },
  { key: "phone", label: "Phone", type: "text", editable: true, width: 130 },
  { key: "email", label: "Email", type: "text", editable: true, width: 190 },
  { key: "products", label: "Products", type: "text", editable: true, width: 170 },
  { key: "purchaseHistory", label: "Purchase History", type: "currency", computed: true, width: 130 },
  { key: "outstandingBalance", label: "Outstanding Balance", type: "currency", computed: true, width: 140 },
];

const USER_COLUMNS = [
  { key: "name", label: "Name", type: "text", editable: true, width: 160 },
  { key: "username", label: "Username", type: "text", editable: true, width: 140 },
  { key: "email", label: "Email", type: "text", editable: true, width: 220 },
  { key: "role", label: "Role", type: "select", options: ["Admin", "Manager", "Accountant", "Staff"], editable: true, width: 120 },
  { key: "status", label: "Status", type: "select", options: ["Active", "Suspended"], editable: true, width: 110 },
];

/* ============================== NAV ============================== */
const NAV = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "transactions", label: "Transactions", icon: Table2 },
  { key: "sales", label: "Sales", icon: ShoppingCart },
  { key: "purchases", label: "Purchases", icon: PackageSearch },
  { key: "products", label: "Products & Stock", icon: PackageSearch },
  { key: "clients", label: "Clients", icon: Users },
  { key: "suppliers", label: "Suppliers", icon: Truck },
  { key: "finance", label: "Finance", icon: Wallet },
  { key: "invoices", label: "Invoices", icon: FileText },
  { key: "payments", label: "Payments", icon: CreditCard },
  { key: "reports", label: "Reports", icon: BarChart3 },
  { key: "users", label: "Users & Roles", icon: UserCog, adminOnly: true },
  { key: "settings", label: "Settings", icon: Settings },
];

/* ============================== LOGIN ============================== */
function Login({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("login/", { username, password });
      onLogin();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return (
    <div style={{ minHeight: "100vh", background: `linear-gradient(160deg, ${C.forestDeep}, ${C.forest})`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: F_BODY, padding: 20 }}>
      <div style={{ width: 380, background: C.white, borderRadius: 16, padding: "34px 32px", boxShadow: "0 30px 60px rgba(0,0,0,0.35)" }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 6 }}>
          <div style={{ background: LOGO_GREEN, padding: "22px 0", borderRadius: 12, width: "100%", textAlign: "center" }}><img src={logoFull} alt="Meklali Business Group" style={{ width: 170 }} /></div>
        </div>
        <div style={{ textAlign: "center", marginTop: 16, fontFamily: F_BODY, fontSize: 12.5, color: C.sub, fontWeight: 600, letterSpacing: 0.3 }}>
          Business Management System
        </div>
        <form onSubmit={submit} style={{ marginTop: 24, display: "flex", flexDirection: "column", gap: 12 }}>
          <label style={{ fontSize: 12, fontWeight: 700, color: C.ink }}>Username
            <input required autoFocus autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} style={{ display: "block", width: "100%", marginTop: 5, padding: "10px 12px", border: `1px solid ${C.border}`, borderRadius: 8, fontFamily: F_BODY, fontSize: 13.5 }} />
          </label>
          <label style={{ fontSize: 12, fontWeight: 700, color: C.ink }}>Password
            <input required type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} style={{ display: "block", width: "100%", marginTop: 5, padding: "10px 12px", border: `1px solid ${C.border}`, borderRadius: 8, fontFamily: F_BODY, fontSize: 13.5 }} />
          </label>
          {error && <div role="alert" style={{ background: C.redPale, color: C.red, fontSize: 12.5, padding: "9px 12px", borderRadius: 8 }}>{error}</div>}
          <button type="submit" disabled={busy} style={{ marginTop: 10, background: C.orange, color: C.white, fontFamily: F_BODY, fontWeight: 700, fontSize: 13.5, border: "none", borderRadius: 9, padding: "11px 0", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
            <Lock size={14} /> {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}

/* ============================== APP ============================== */
const EMPTY = [];

export default function App() {
  const [status, setStatus] = useState("loading"); // loading | login | ready | error
  const [db, setDb] = useState(null);
  const [page, setPage] = useState("dashboard");
  const [notifOpen, setNotifOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [invoiceView, setInvoiceView] = useState(null);
  const [message, setMessage] = useState(null); // { text, error }

  const fail = useCallback((err) => {
    if (err.status === 401) { setDb(null); setStatus("login"); }
    else setMessage({ text: err.message, error: true });
  }, []);

  const reload = useCallback(async () => {
    try {
      const data = await api("data/");
      currency = data.company.currency;
      setDb(data);
      setStatus("ready");
    } catch (err) {
      if (err.status === 401) { setDb(null); setStatus("login"); }
      else setStatus((s) => (s === "ready" ? s : "error"));
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  // Récupère les changements des collègues quand on revient sur l'onglet.
  useEffect(() => {
    if (status !== "ready") return undefined;
    const refresh = () => {
      const typing = document.activeElement?.tagName === "INPUT";
      if (document.visibilityState === "visible" && !typing) reload();
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [status, reload]);

  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(null), message.error ? 9000 : 4000);
    return () => clearTimeout(timer);
  }, [message]);

  // Envoie une action au serveur puis recharge les données. Renvoie true si c'est enregistré.
  const run = useCallback(async (path, payload = {}, done) => {
    try {
      const result = await api(path, payload);
      await reload();
      if (done) setMessage({ text: typeof done === "function" ? done(result) : done });
      return true;
    } catch (err) {
      fail(err);
      return false;
    }
  }, [reload, fail]);

  const actions = useMemo(() => {
    const table = (name, defaults = {}) => ({
      onChangeCell: async (id, key, value) => {
        try {
          const { row } = await api(`${name}/${id}/`, { [key]: value });
          setDb((prev) => ({ ...prev, [name]: prev[name].map((r) => (r.id === id ? row : r)) }));
          if (key === "name") reload(); // les transactions liées sont renommées aussi
          return true;
        } catch (err) { fail(err); return false; }
      },
      onAddRow: () => run(`${name}/`, defaults),
      onDeleteRows: (ids) => run(`${name}/delete/`, { ids }),
      onImport: (file, columns) => {
        const form = new FormData();
        form.append("file", file);
        form.append("columns", JSON.stringify(columns.map(({ key, label }) => ({ key, label }))));
        if (defaults.type) form.append("type", defaults.type);
        return run(`${name}/import/`, form, (r) => `Import done: ${r.created} added, ${r.updated} updated.`);
      },
    });
    return {
      transactions: table("transactions"), sales: table("transactions", { type: "Sale" }),
      purchases: table("transactions", { type: "Purchase" }), products: table("products"),
      clients: table("clients"), suppliers: table("suppliers"),
      users: { onChangeCell: (id, key, value) => run(`users/${id}/`, { [key]: value }), onDeleteRows: (ids) => run("users/delete/", { ids }) },
    };
  }, [run, reload, fail]);

  const role = db?.user.role;
  const userName = db?.user.name;
  const isAdmin = role === "Admin";
  const canEditData = role !== "Staff";
  const clients = db?.clients ?? EMPTY, suppliers = db?.suppliers ?? EMPTY, products = db?.products ?? EMPTY, users = db?.users ?? EMPTY;
  const transactions = useMemo(() => (db?.transactions ?? EMPTY).map(recalcTxn), [db?.transactions]);
  const activities = useMemo(() => (db?.activities ?? EMPTY).map((a) =>
    `${new Date(a.at).toLocaleString("en-US", { hour: "2-digit", minute: "2-digit", month: "short", day: "2-digit" })} — ${a.message}`), [db?.activities]);

  const productsComputed = useMemo(
    () => products.map((p) => ({ ...p, stockValue: p.quantity * p.purchasePrice, stockStatus: p.quantity <= p.minStock ? "Low" : "OK" })),
    [products]
  );
  const clientsComputed = useMemo(() => clients.map((c) => {
    const rows = transactions.filter((t) => t.type === "Sale" && t.client === c.name);
    const sum = (key) => rows.reduce((s, r) => s + r[key], 0);
    return { ...c, totalPurchases: sum("totalSales"), totalPayments: sum("amountPaid"), outstandingBalance: sum("balance") };
  }), [clients, transactions]);
  const suppliersComputed = useMemo(() => suppliers.map((p) => {
    const rows = transactions.filter((t) => t.type === "Purchase" && t.supplier === p.name);
    const sum = (key) => rows.reduce((s, r) => s + r[key], 0);
    return { ...p, purchaseHistory: sum("totalCost"), outstandingBalance: sum("balance") };
  }), [suppliers, transactions]);

  /* ---- dashboard aggregates ---- */
  const agg = useMemo(() => {
    const sales = transactions.filter((t) => t.type === "Sale");
    const purchases = transactions.filter((t) => t.type === "Purchase");
    const totalSales = sales.reduce((s, r) => s + r.totalSales, 0);
    const totalPurchases = purchases.reduce((s, r) => s + r.totalCost, 0);
    // Coût des ventes seulement : les achats vont dans le stock et sont
    // affichés à part, sinon la même marchandise serait comptée deux fois.
    const totalCosts = sales.reduce((s, r) => s + r.totalCost, 0);
    const grossProfit = totalSales - totalCosts;
    const profitMargin = totalSales ? (grossProfit / totalSales) * 100 : 0;
    const outstanding = transactions.reduce((s, r) => s + r.balance, 0);
    const stockValue = productsComputed.reduce((s, p) => s + p.stockValue, 0);

    const byMonth = {};
    sales.forEach((t) => {
      const mk = monthKey(t.date);
      if (!byMonth[mk]) byMonth[mk] = { month: mk, revenue: 0, cost: 0 };
      byMonth[mk].revenue += t.totalSales;
      byMonth[mk].cost += t.totalCost;
    });
    const monthly = Object.values(byMonth).sort((a, b) => a.month.localeCompare(b.month)).map((m) => ({ ...m, label: monthLabel(m.month), profit: m.revenue - m.cost }));
    const lastMonth = monthly[monthly.length - 1] || { revenue: 0, cost: 0, profit: 0 };

    const byClient = {};
    sales.forEach((t) => { byClient[t.client] = (byClient[t.client] || 0) + t.totalSales; });
    const salesByClient = Object.entries(byClient).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 6);

    const byProduct = {};
    sales.forEach((t) => { byProduct[t.product] = (byProduct[t.product] || 0) + t.totalSales; });
    const salesByProduct = Object.entries(byProduct).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 6);

    return { totalSales, totalPurchases, totalCosts, grossProfit, profitMargin, outstanding, stockValue, monthly, lastMonth, salesByClient, salesByProduct };
  }, [transactions, productsComputed]);

  const lowStock = productsComputed.filter((p) => p.stockStatus === "Low");
  const overdue = transactions.filter((t) => t.paymentStatus !== "Paid");

  if (status === "login") return <Login onLogin={reload} />;
  if (status !== "ready") {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", fontFamily: F_BODY, color: C.sub }}>
        {status === "loading" ? "Loading…" : <ToolBtn label="Could not load the data. Try again" onClick={reload} />}
      </div>
    );
  }

  const visibleNav = NAV.filter((n) => !n.adminOnly || isAdmin || role === "Manager");

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: C.paper, fontFamily: F_BODY, color: C.ink }}>
      <style>{`
        @media print { .no-print { display: none !important; } .print-area { border: none !important; } body { background: white; } .invoice { position: static !important; background: none !important; } }
        * { box-sizing: border-box; }
        table input:focus, table select:focus { outline: none; }
        .burger { display: none; }
        input[type=number] { -moz-appearance: textfield; }
        ::-webkit-scrollbar { height: 8px; width: 8px; }
        ::-webkit-scrollbar-thumb { background: ${C.border}; border-radius: 4px; }
        @media (max-width: 1100px) { .g4 { grid-template-columns: repeat(2, 1fr) !important; } .g3, .g2 { grid-template-columns: 1fr !important; } }
        @media (max-width: 800px) {
          .burger { display: block; }
          .sidebar { position: fixed; inset: 0 auto 0 0; z-index: 40; overflow-y: auto; transform: translateX(-100%); transition: transform .2s; }
          .sidebar.open { transform: none; box-shadow: 0 0 0 100vmax rgba(10,20,15,.5); }
          .content { padding: 14px !important; }
          .g4 { gap: 10px !important; }
        }
        @media (max-width: 480px) { .g4 { grid-template-columns: 1fr !important; } }
      `}</style>

      {/* SIDEBAR */}
      <aside className={"no-print sidebar" + (menuOpen ? " open" : "")} onClick={(e) => { if (e.target.closest("nav button")) setMenuOpen(false); }} style={{ width: 224, background: C.forestDeep, flexShrink: 0, display: "flex", flexDirection: "column", padding: "18px 12px" }}>
        <div style={{ padding: "4px 8px 18px" }}><Logo /></div>
        <nav style={{ display: "flex", flexDirection: "column", gap: 2, overflowY: "auto" }}>
          {visibleNav.map((n) => {
            const Icon = n.icon;
            const active = page === n.key;
            return (
              <button key={n.key} onClick={() => setPage(n.key)}
                style={{
                  display: "flex", alignItems: "center", gap: 10, padding: "9px 12px", borderRadius: 8,
                  border: "none", cursor: "pointer", textAlign: "left", fontFamily: F_BODY, fontSize: 13,
                  fontWeight: active ? 700 : 500, color: active ? C.forestDeep : "rgba(255,255,255,0.82)",
                  background: active ? C.orange : "transparent",
                }}>
                <Icon size={16} /> {n.label}
              </button>
            );
          })}
        </nav>
        <div style={{ flex: 1 }} />
        <div style={{ borderTop: "1px solid rgba(255,255,255,0.12)", paddingTop: 12, marginTop: 12 }}>
          <div style={{ color: "rgba(255,255,255,0.55)", fontSize: 10.5, padding: "0 8px" }}>Signed in as</div>
          <div style={{ color: C.white, fontSize: 13, fontWeight: 700, padding: "2px 8px" }}>{userName}</div>
          <div style={{ padding: "0 8px", marginBottom: 8 }}><span style={{ color: "rgba(255,255,255,0.6)", fontSize: 11 }}>{role}</span></div>
          <button onClick={async () => { try { await api("logout/", {}); } catch (err) { return fail(err); } setDb(null); setPage("dashboard"); setStatus("login"); }} style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", padding: "8px 8px", background: "transparent", border: "none", color: "rgba(255,255,255,0.8)", fontSize: 12.5, cursor: "pointer" }}>
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </aside>

      {/* MAIN */}
      <main className={invoiceView ? "no-print" : ""} onClick={() => menuOpen && setMenuOpen(false)} style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <header className="no-print" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 26px", borderBottom: `1px solid ${C.border}`, background: C.white }}>
          <button className="burger" aria-label="Menu" onClick={(e) => { e.stopPropagation(); setMenuOpen(true); }} style={{ background: "none", border: "none", cursor: "pointer", color: C.forest, padding: "4px 12px 4px 0" }}><Menu size={22} /></button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontFamily: F_DISPLAY, fontWeight: 700, fontSize: 18, color: C.forest }}>{NAV.find((n) => n.key === page)?.label}</div>
            <div style={{ fontSize: 11.5, color: C.sub }}>{db.company.name} · Business Management System</div>
          </div>
          <div style={{ position: "relative", display: "flex", alignItems: "center", gap: 14 }}>
            <button aria-label="Notifications" onClick={() => setNotifOpen((o) => !o)} style={{ position: "relative", background: "none", border: "none", cursor: "pointer", color: C.forest }}>
              <Bell size={19} />
              {(lowStock.length + overdue.length) > 0 && <span style={{ position: "absolute", top: -3, right: -3, background: C.orange, color: C.white, fontSize: 9.5, fontWeight: 700, borderRadius: 9, padding: "1px 5px" }}>{lowStock.length + overdue.length}</span>}
            </button>
            {notifOpen && (
              <div style={{ position: "absolute", right: 0, top: 30, width: 280, background: C.white, border: `1px solid ${C.border}`, borderRadius: 10, boxShadow: "0 12px 30px rgba(0,0,0,0.12)", padding: 12, zIndex: 20 }}>
                <div style={{ fontWeight: 700, fontSize: 12.5, marginBottom: 8 }}>Notifications</div>
                {lowStock.map((p) => (
                  <div key={p.id} style={{ display: "flex", gap: 8, fontSize: 12, padding: "6px 0", borderTop: `1px solid ${C.border}` }}>
                    <AlertTriangle size={14} color={C.red} /> Low stock: {p.name} ({p.quantity} {p.unit})
                  </div>
                ))}
                {overdue.slice(0, 4).map((t) => (
                  <div key={t.id} style={{ display: "flex", gap: 8, fontSize: 12, padding: "6px 0", borderTop: `1px solid ${C.border}` }}>
                    <AlertTriangle size={14} color={C.amber} /> {t.txnNo}: {t.paymentStatus} balance {fmtCurrency(t.balance)}
                  </div>
                ))}
                {lowStock.length + overdue.length === 0 && <div style={{ fontSize: 12, color: C.sub }}>All caught up.</div>}
              </div>
            )}
          </div>
        </header>

        <div style={{ padding: 26, flex: 1, overflow: "auto" }} className="content">
          {page === "dashboard" && <Dashboard company={db.company} userName={userName} agg={agg} activities={activities} lowStock={lowStock} />}
          {page === "transactions" && (
            <SpreadsheetTable columns={TXN_COLUMNS} data={transactions} {...actions.transactions} exportName="meklali_transactions" typeFilter canEdit={canEditData} />
          )}
          {page === "sales" && (
            <SpreadsheetTable columns={SALES_COLUMNS} data={transactions.filter((t) => t.type === "Sale")} {...actions.sales} exportName="meklali_sales" canEdit={canEditData} />
          )}
          {page === "purchases" && (
            <SpreadsheetTable columns={PURCHASE_COLUMNS} data={transactions.filter((t) => t.type === "Purchase")} {...actions.purchases} exportName="meklali_purchases" canEdit={canEditData} />
          )}
          {page === "products" && (
            <SpreadsheetTable columns={PRODUCT_COLUMNS_BASE} data={productsComputed} {...actions.products} exportName="meklali_products" canEdit={canEditData} />
          )}
          {page === "clients" && (
            <SpreadsheetTable columns={CLIENT_COLUMNS} data={clientsComputed} {...actions.clients} exportName="meklali_clients" canEdit={canEditData} />
          )}
          {page === "suppliers" && (
            <SpreadsheetTable columns={SUPPLIER_COLUMNS} data={suppliersComputed} {...actions.suppliers} exportName="meklali_suppliers" canEdit={canEditData} />
          )}
          {page === "finance" && <FinancePage agg={agg} transactions={transactions} />}
          {page === "invoices" && <InvoicesPage sales={transactions.filter((t) => t.type === "Sale")} onView={setInvoiceView} />}
          {page === "payments" && (
            <SpreadsheetTable
              columns={[
                { key: "txnNo", label: "Reference", type: "text", editable: false, width: 110 },
                { key: "date", label: "Date", type: "date", editable: false, width: 100 },
                { key: "type", label: "Type", type: "status", computed: true, width: 90 },
                { key: "party", label: "Party", type: "text", editable: false, width: 170 },
                { key: "amountPaid", label: "Amount Paid", type: "currency", editable: true, width: 110 },
                { key: "balance", label: "Balance", type: "currency", computed: true, width: 100 },
                { key: "paymentStatus", label: "Status", type: "status", computed: true, width: 100 },
              ]}
              data={transactions.map((t) => ({ ...t, party: t.type === "Sale" ? t.client : t.supplier }))}
              exportName="meklali_payments" canEdit={false}
            />
          )}
          {page === "reports" && <ReportsPage transactions={transactions} products={productsComputed} clients={clientsComputed} suppliers={suppliersComputed} agg={agg} />}
          {page === "users" && (
<UsersPage users={users} actions={actions.users} run={run} isAdmin={isAdmin} />
          )}
          {page === "settings" && <SettingsPage key={JSON.stringify(db.company)} role={role} user={db.user} company={db.company} run={run} isEmpty={!(transactions.length + products.length + clients.length + suppliers.length)} />}
        </div>
      </main>

      {message && (
        <div className="no-print" role="status" onClick={() => setMessage(null)} style={{ position: "fixed", bottom: 20, left: "50%", transform: "translateX(-50%)", zIndex: 60, maxWidth: "90vw", background: message.error ? C.red : C.forest, color: C.white, fontSize: 13, fontWeight: 600, padding: "11px 18px", borderRadius: 10, boxShadow: "0 12px 30px rgba(0,0,0,.25)", cursor: "pointer" }}>{message.text}</div>
      )}
      {[["list-clients", clients], ["list-suppliers", suppliers], ["list-products", products]].map(([id, rows]) => (
        <datalist key={id} id={id}>{[...new Set(rows.map((r) => r.name))].map((n) => <option key={n} value={n} />)}</datalist>
      ))}
      {invoiceView && <InvoiceModal company={db.company} txn={invoiceView} onClose={() => setInvoiceView(null)} />}
    </div>
  );
}

/* ============================== DASHBOARD ============================== */
function Dashboard({ company, userName, agg, activities, lowStock }) {
  const PIE_COLORS = [C.forest, C.orange, C.forestLight, C.amber, C.green, C.red];
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 18, background: LOGO_GREEN, borderRadius: 12, padding: "14px 22px", marginBottom: 14 }}>
        <img src={logoMark} alt="" style={{ height: 58 }} />
        <div>
          <div style={{ fontFamily: F_DISPLAY, fontWeight: 700, fontSize: 19, color: C.white }}>{company.name}</div>
          <div style={{ fontSize: 12.5, color: "rgba(255,255,255,0.8)", marginTop: 2 }}>Welcome, {userName}</div>
        </div>
      </div>
      <div className="g4" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14 }}>
        <StatCard label="Total Sales" value={fmtCurrency(agg.totalSales)} accent={C.forest} />
        <StatCard label="Total Purchases" value={fmtCurrency(agg.totalPurchases)} accent={C.orangeDeep} />
        <StatCard label="Total Revenue" value={fmtCurrency(agg.totalSales)} accent={C.forest} />
        <StatCard label="Total Costs" value={fmtCurrency(agg.totalCosts)} accent={C.red} />
        <StatCard label="Gross Profit" value={fmtCurrency(agg.grossProfit)} accent={agg.grossProfit >= 0 ? C.forestLight : C.red} />
        <StatCard label="Profit Margin" value={agg.profitMargin.toFixed(2) + "%"} accent={C.forestLight} />
        <StatCard label="Outstanding Payments" value={fmtCurrency(agg.outstanding)} accent={C.amber} />
        <StatCard label="Stock Value" value={fmtCurrency(agg.stockValue)} accent={C.forest} />
      </div>

      <div className="g3" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14, marginTop: 14 }}>
        <StatCard label="Monthly Sales" value={fmtCurrency(agg.lastMonth.revenue)} sub="Most recent month on record" accent={C.forest} />
        <StatCard label="Monthly Costs" value={fmtCurrency(agg.lastMonth.cost)} sub="Most recent month on record" accent={C.red} />
        <StatCard label="Monthly Profit" value={fmtCurrency(agg.lastMonth.profit)} sub="Most recent month on record" accent={C.forestLight} />
      </div>

      <div className="g2" style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 14, marginTop: 20 }}>
        <ChartCard title="Revenue vs Cost">
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={agg.monthly}>
              <CartesianGrid stroke={C.border} vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fontFamily: F_BODY }} />
              <YAxis tick={{ fontSize: 11, fontFamily: F_BODY }} />
              <Tooltip formatter={(v) => fmtCurrency(v)} contentStyle={{ fontFamily: F_BODY, fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12, fontFamily: F_BODY }} />
              <Bar dataKey="revenue" name="Revenue" fill={C.forest} radius={[4, 4, 0, 0]} />
              <Bar dataKey="cost" name="Cost" fill={C.orange} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Monthly Profit">
          <ResponsiveContainer width="100%" height={230}>
            <LineChart data={agg.monthly}>
              <CartesianGrid stroke={C.border} vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fontFamily: F_BODY }} />
              <YAxis tick={{ fontSize: 11, fontFamily: F_BODY }} />
              <Tooltip formatter={(v) => fmtCurrency(v)} contentStyle={{ fontFamily: F_BODY, fontSize: 12 }} />
              <Line type="monotone" dataKey="profit" name="Profit" stroke={C.forestLight} strokeWidth={2.5} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="g3" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14, marginTop: 14 }}>
        <ChartCard title="Sales by Client">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={agg.salesByClient} layout="vertical" margin={{ left: 10 }}>
              <CartesianGrid stroke={C.border} horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 10.5, fontFamily: F_BODY }} />
              <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 10, fontFamily: F_BODY }} />
              <Tooltip formatter={(v) => fmtCurrency(v)} contentStyle={{ fontFamily: F_BODY, fontSize: 12 }} />
              <Bar dataKey="value" fill={C.forest} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Sales by Product">
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie data={agg.salesByProduct} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={78} label={{ fontSize: 9.5, fontFamily: F_BODY }}>
                {agg.salesByProduct.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
              </Pie>
              <Tooltip formatter={(v) => fmtCurrency(v)} contentStyle={{ fontFamily: F_BODY, fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Recent Activities">
          <div style={{ maxHeight: 220, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
            {activities.slice(0, 10).map((a, i) => (
              <div key={i} style={{ fontSize: 11.5, color: C.ink, borderLeft: `2px solid ${C.orange}`, paddingLeft: 8 }}>{a}</div>
            ))}
          </div>
        </ChartCard>
      </div>

      {lowStock.length > 0 && (
        <div style={{ marginTop: 14, background: C.redPale, border: `1px solid ${C.red}22`, borderRadius: 10, padding: "12px 16px", display: "flex", gap: 10, alignItems: "flex-start" }}>
          <AlertTriangle size={17} color={C.red} style={{ marginTop: 1 }} />
          <div style={{ fontSize: 12.5 }}>
            <b>Low stock alert:</b> {lowStock.map((p) => p.name).join(", ")} {lowStock.length === 1 ? "is" : "are"} at or below minimum stock level.
          </div>
        </div>
      )}
    </div>
  );
}

function ChartCard({ title, children }) {
  return (
    <div style={{ background: C.white, border: `1px solid ${C.border}`, borderRadius: 12, padding: 16 }}>
      <div style={{ fontFamily: F_DISPLAY, fontWeight: 700, fontSize: 13.5, color: C.forest, marginBottom: 8 }}>{title}</div>
      {children}
    </div>
  );
}

/* ============================== FINANCE ============================== */
function FinancePage({ agg, transactions }) {
  const receivable = transactions.filter((t) => t.type === "Sale").reduce((s, t) => s + t.balance, 0);
  const payable = transactions.filter((t) => t.type === "Purchase").reduce((s, t) => s + t.balance, 0);
  const cashFlow = transactions.reduce((s, t) => s + (t.type === "Sale" ? t.amountPaid : -t.amountPaid), 0);
  const rows = [
    ["Revenue", agg.totalSales], ["Expenses / Total Costs", agg.totalCosts], ["Gross Profit", agg.grossProfit],
    ["Net Profit", agg.grossProfit], ["Profit Margin", agg.profitMargin.toFixed(2) + "%"],
    ["Cash Flow (net collected)", cashFlow], ["Accounts Receivable", receivable], ["Accounts Payable", payable],
  ];
  return (
    <div>
      <div className="g4" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginBottom: 20 }}>
        <StatCard label="Accounts Receivable" value={fmtCurrency(receivable)} accent={C.forest} />
        <StatCard label="Accounts Payable" value={fmtCurrency(payable)} accent={C.orangeDeep} />
        <StatCard label="Net Cash Flow" value={fmtCurrency(cashFlow)} accent={cashFlow >= 0 ? C.forestLight : C.red} />
        <StatCard label="Net Profit" value={fmtCurrency(agg.grossProfit)} accent={agg.grossProfit >= 0 ? C.forestLight : C.red} />
      </div>
      <ChartCard title="Financial Summary">
        <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: F_MONO, fontSize: 13 }}>
          <tbody>
            {rows.map(([label, val]) => (
              <tr key={label} style={{ borderTop: `1px solid ${C.border}` }}>
                <td style={{ padding: "10px 6px", fontFamily: F_BODY, color: C.sub }}>{label}</td>
                <td style={{ padding: "10px 6px", textAlign: "right", fontWeight: 700 }}>{typeof val === "number" ? fmtCurrency(val) : val}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ChartCard>
      <div className="g2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginTop: 14 }}>
        <ChartCard title="Monthly Sales">
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={agg.monthly}>
              <CartesianGrid stroke={C.border} vertical={false} /><XAxis dataKey="label" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v) => fmtCurrency(v)} /><Bar dataKey="revenue" name="Sales" fill={C.forest} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Monthly Costs">
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={agg.monthly}>
              <CartesianGrid stroke={C.border} vertical={false} /><XAxis dataKey="label" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v) => fmtCurrency(v)} /><Bar dataKey="cost" name="Costs" fill={C.orange} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </div>
  );
}

/* ============================== INVOICES ============================== */
function InvoicesPage({ sales, onView }) {
  return (
    <div>
      <Toolbar>
        <ToolBtn icon={Download} label="Export list CSV" onClick={() => exportCSV(
          [{ key: "invNo", label: "Invoice No." }, { key: "date", label: "Date" }, { key: "client", label: "Client" }, { key: "totalSales", label: "Total" }, { key: "amountPaid", label: "Paid" }, { key: "balance", label: "Balance" }, { key: "paymentStatus", label: "Status" }],
          sales.map((s) => ({ ...s, invNo: "INV-" + s.txnNo })), "meklali_invoices"
        )} />
      </Toolbar>
      <div className="print-area g3" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14 }}>
        {sales.map((s) => (
          <div key={s.id} style={{ background: C.white, border: `1px solid ${C.border}`, borderRadius: 12, padding: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ fontFamily: F_DISPLAY, fontWeight: 700, fontSize: 14, color: C.forest }}>INV-{s.txnNo}</div>
                <div style={{ fontSize: 11.5, color: C.sub }}>{fmtDate(s.date)}</div>
              </div>
              <StatusBadge value={s.paymentStatus} />
            </div>
            <div style={{ fontSize: 13, fontWeight: 600, marginTop: 10 }}>{s.client}</div>
            <div style={{ fontSize: 12, color: C.sub }}>{s.product} · {fmtNum(s.quantity)} units</div>
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, fontFamily: F_MONO, fontSize: 13, fontWeight: 700 }}>
              <span>{fmtCurrency(s.totalSales)}</span>
              <span style={{ color: s.balance > 0 ? C.red : C.forestLight }}>{s.balance > 0 ? "Due " + fmtCurrency(s.balance) : "Settled"}</span>
            </div>
            <button onClick={() => onView(s)} className="no-print" style={{ marginTop: 12, width: "100%", background: C.forest, color: C.white, border: "none", borderRadius: 8, padding: "8px 0", fontFamily: F_BODY, fontWeight: 600, fontSize: 12.5, cursor: "pointer" }}>View / Print invoice</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function InvoiceModal({ company, txn, onClose }) {
  return (
    <div className="invoice" style={{ position: "fixed", inset: 0, background: "rgba(10,20,15,0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50 }}>
      <div style={{ background: C.white, width: 460, maxWidth: "94vw", borderRadius: 14, padding: 28, maxHeight: "90vh", overflowY: "auto" }}>
        <div className="no-print" style={{ display: "flex", justifyContent: "flex-end" }}>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer" }}><X size={18} /></button>
        </div>
        <div className="print-area">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 18 }}>
            <div style={{ background: C.forest, padding: "8px 10px", borderRadius: 8 }}><Logo compact /></div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontFamily: F_DISPLAY, fontWeight: 800, fontSize: 15 }}>INVOICE</div>
              <div style={{ fontSize: 11.5, color: C.sub }}>INV-{txn.txnNo}</div>
              <div style={{ fontSize: 11.5, color: C.sub }}>{fmtDate(txn.date)}</div>
            </div>
          </div>
          <div style={{ fontSize: 11, color: C.sub, textTransform: "uppercase", fontWeight: 700 }}>Bill to</div>
          <div style={{ fontSize: 14, fontWeight: 700, marginTop: 2 }}>{txn.client}</div>

          <table style={{ width: "100%", marginTop: 18, borderCollapse: "collapse", fontSize: 12.5 }}>
            <thead>
              <tr style={{ borderBottom: `2px solid ${C.forest}` }}>
                <th style={{ textAlign: "left", padding: "6px 4px" }}>Product</th>
                <th style={{ textAlign: "right", padding: "6px 4px" }}>Qty</th>
                <th style={{ textAlign: "right", padding: "6px 4px" }}>Unit Price</th>
                <th style={{ textAlign: "right", padding: "6px 4px" }}>Total</th>
              </tr>
            </thead>
            <tbody>
              <tr><td style={{ padding: "8px 4px" }}>{txn.product}{txn.unit && ` (${txn.unit})`}</td><td style={{ textAlign: "right" }}>{fmtNum(txn.quantity)}</td><td style={{ textAlign: "right" }}>{fmtCurrency(txn.sellingPrice)}</td><td style={{ textAlign: "right" }}>{fmtCurrency(txn.quantity * txn.sellingPrice)}</td></tr>
            </tbody>
          </table>
          <div style={{ marginTop: 12, borderTop: `1px solid ${C.border}`, paddingTop: 10, fontSize: 12.5 }}>
            <Row label="Discount" value={fmtCurrency(txn.discount)} />
            <Row label="Tax" value={fmtCurrency(txn.taxes)} />
            <Row label="Total" value={fmtCurrency(txn.totalSales)} bold />
            <Row label="Amount Paid" value={fmtCurrency(txn.amountPaid)} />
            <Row label="Remaining Balance" value={fmtCurrency(txn.balance)} bold color={txn.balance > 0 ? C.red : C.forestLight} />
          </div>
          <div style={{ marginTop: 14 }}><StatusBadge value={txn.paymentStatus} /></div>
          <div style={{ marginTop: 18, fontSize: 10.5, color: C.sub, textAlign: "center" }}>{[company.name, company.address, company.phone, company.email].filter(Boolean).join(" · ")}</div>
        </div>
        <button onClick={printArea} className="no-print" style={{ marginTop: 16, width: "100%", background: C.orange, color: C.white, border: "none", borderRadius: 8, padding: "9px 0", fontFamily: F_BODY, fontWeight: 700, cursor: "pointer" }}>Print / Save as PDF</button>
      </div>
    </div>
  );
}
function Row({ label, value, bold, color }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", padding: "3px 0", fontWeight: bold ? 700 : 400, color: color || C.ink }}>
      <span style={{ color: bold ? (color || C.ink) : C.sub }}>{label}</span><span>{value}</span>
    </div>
  );
}

/* ============================== REPORTS ============================== */
function ReportsPage({ transactions, products, clients, suppliers, agg }) {
  const [tab, setTab] = useState("Sales");
  const tabs = ["Sales", "Purchases", "Expenses", "Profit & Loss", "Stock", "Clients", "Suppliers", "Payments", "Transactions", "Financial Performance"];

  const cols = {
    Sales: SALES_COLUMNS, Purchases: PURCHASE_COLUMNS, Transactions: TXN_COLUMNS,
    Stock: PRODUCT_COLUMNS_BASE, Clients: CLIENT_COLUMNS, Suppliers: SUPPLIER_COLUMNS,
    Expenses: [
      { key: "date", label: "Date", type: "date", computed: true, width: 100 },
      { key: "txnNo", label: "Reference", type: "text", computed: true, width: 110 },
      { key: "type", label: "Type", type: "status", computed: true, width: 90 },
      { key: "freight", label: "Freight", type: "currency", computed: true, width: 90 },
      { key: "taxes", label: "Taxes", type: "currency", computed: true, width: 90 },
      { key: "otherCosts", label: "Other Costs", type: "currency", computed: true, width: 100 },
      { key: "totalCost", label: "Total Cost", type: "currency", computed: true, width: 105 },
    ],
    Payments: [
      { key: "txnNo", label: "Reference", type: "text", computed: true, width: 110 },
      { key: "date", label: "Date", type: "date", computed: true, width: 100 },
      { key: "party", label: "Party", type: "text", computed: true, width: 160 },
      { key: "amountPaid", label: "Amount Paid", type: "currency", computed: true, width: 105 },
      { key: "balance", label: "Balance", type: "currency", computed: true, width: 100 },
      { key: "paymentStatus", label: "Status", type: "status", computed: true, width: 100 },
    ],
  };
  const data = {
    Sales: transactions.filter((t) => t.type === "Sale"),
    Purchases: transactions.filter((t) => t.type === "Purchase"),
    Transactions: transactions,
    Stock: products,
    Clients: clients,
    Suppliers: suppliers,
    Expenses: transactions,
    Payments: transactions.map((t) => ({ ...t, party: t.type === "Sale" ? t.client : t.supplier })),
  };

  if (tab === "Profit & Loss" || tab === "Financial Performance") {
    const rows = tab === "Profit & Loss"
      ? [["Total Revenue", agg.totalSales], ["Total Costs", agg.totalCosts], ["Gross Profit", agg.grossProfit], ["Profit Margin", agg.profitMargin.toFixed(2) + "%"]]
      : [["Total Sales", agg.totalSales], ["Total Purchases", agg.totalPurchases], ["Gross Profit", agg.grossProfit], ["Outstanding Payments", agg.outstanding], ["Stock Value", agg.stockValue]];
    return (
      <div>
        <ReportTabs tab={tab} setTab={setTab} tabs={tabs} />
        <ChartCard title={tab}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: F_MONO, fontSize: 13 }}>
            <tbody>{rows.map(([label, val]) => (
              <tr key={label} style={{ borderTop: `1px solid ${C.border}` }}>
                <td style={{ padding: "10px 6px", fontFamily: F_BODY, color: C.sub }}>{label}</td>
                <td style={{ padding: "10px 6px", textAlign: "right", fontWeight: 700 }}>{typeof val === "number" ? fmtCurrency(val) : val}</td>
              </tr>
            ))}</tbody>
          </table>
        </ChartCard>
      </div>
    );
  }

  return (
    <div>
      <ReportTabs tab={tab} setTab={setTab} tabs={tabs} />
      <SpreadsheetTable columns={cols[tab]} data={data[tab]} key={tab} exportName={"meklali_report_" + tab.toLowerCase().replace(/[^a-z]/g, "_")} canEdit={false} />
    </div>
  );
}
function ReportTabs({ tab, setTab, tabs }) {
  return (
    <div className="no-print" style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16 }}>
      {tabs.map((t) => (
        <button key={t} onClick={() => setTab(t)} style={{
          fontFamily: F_BODY, fontSize: 12, fontWeight: 600, padding: "7px 12px", borderRadius: 999,
          border: `1px solid ${tab === t ? C.forest : C.border}`, background: tab === t ? C.forest : C.white,
          color: tab === t ? C.white : C.ink, cursor: "pointer",
        }}>{t}</button>
      ))}
    </div>
  );
}

/* ============================== USERS ============================== */
const fieldStyle = { display: "block", width: "100%", marginTop: 4, padding: "9px 10px", border: `1px solid ${C.border}`, borderRadius: 8, fontFamily: F_BODY, fontSize: 13, background: C.white, color: C.ink };

function Field({ label, children, ...props }) {
  return (
    <label style={{ fontSize: 11.5, fontWeight: 700, color: C.sub }}>{label}
      {children ? <select {...props} style={fieldStyle}>{children}</select> : <input {...props} style={fieldStyle} />}
    </label>
  );
}

function FormCard({ title, button, onSubmit, children }) {
  async function submit(e) {
    e.preventDefault();
    const form = e.target;
    if (await onSubmit(Object.fromEntries(new FormData(form)))) form.reset();
  }
  return (
    <ChartCard title={title}>
      <form onSubmit={submit}>
        <div className="g2" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>{children}</div>
        <ToolBtn label={button} tone="primary" />
      </form>
    </ChartCard>
  );
}

function UsersPage({ users, actions, run, isAdmin }) {
  return (
    <div>
      {isAdmin && (
        <div className="g2 no-print" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 20 }}>
          <FormCard title="New user" button="Create account" onSubmit={(data) => run("users/", data, "Account created.")}>
            <Field label="Name" name="name" required />
            <Field label="Username" name="username" required autoComplete="off" />
            <Field label="Email" name="email" type="email" />
            <Field label="Role" name="role" defaultValue="Staff">{["Admin", "Manager", "Accountant", "Staff"].map((x) => <option key={x}>{x}</option>)}</Field>
            <Field label="Password" name="password" type="password" required autoComplete="new-password" />
          </FormCard>
          <FormCard title="Reset a password" button="Change password" onSubmit={({ id, password }) => run(`users/${id}/password/`, { password }, "Password changed.")}>
            <Field label="User" name="id" required>{users.map((u) => <option key={u.id} value={u.id}>{u.username}</option>)}</Field>
            <Field label="New password" name="password" type="password" required autoComplete="new-password" />
          </FormCard>
        </div>
      )}
      <SpreadsheetTable columns={USER_COLUMNS} data={users} {...actions} exportName="meklali_users" canEdit={isAdmin} />
      <div className="no-print" style={{ marginTop: 14, fontSize: 12, color: C.sub, lineHeight: 1.7 }}>
        <b>Admin</b>: everything. <b>Manager</b>: edits all data, sees users. <b>Accountant</b>: edits all data. <b>Staff</b>: read only.
      </div>
    </div>
  );
}

/* ============================== SETTINGS ============================== */
function SettingsPage({ role, user, company, run, isEmpty }) {
  const isAdmin = role === "Admin";
  return (
    <div style={{ maxWidth: 640, display: "grid", gap: 14 }}>
      {isAdmin && (
        <FormCard title="Company Profile" button="Save" onSubmit={(data) => run("settings/", data, "Settings saved.")}>
          <Field label="Company Name" name="name" defaultValue={company.name} required />
          <Field label="Base Currency" name="currency" defaultValue={company.currency}>
            <option value="USD">US dollar ($)</option><option value="DJF">Djibouti franc (DJF)</option>
            <option value="ETB">Ethiopian birr (ETB)</option><option value="EUR">Euro (€)</option>
          </Field>
          <Field label="Phone (on invoices)" name="phone" defaultValue={company.phone} />
          <Field label="Email (on invoices)" name="email" type="email" defaultValue={company.email} />
          <Field label="Address (on invoices)" name="address" defaultValue={company.address} />
        </FormCard>
      )}
      <FormCard title="My password" button="Change password" onSubmit={(data) => run(`users/${user.id}/password/`, data, "Password changed.")}>
        <Field label="Current password" name="current" type="password" required autoComplete="current-password" />
        <Field label="New password" name="password" type="password" required autoComplete="new-password" />
      </FormCard>
      {isAdmin && isEmpty && (
        <ChartCard title="Demo data">
          <p style={{ fontSize: 12.5, color: C.sub, marginTop: 0 }}>Fill the system with fictional data to try it or present it.</p>
          <ToolBtn label="Load demo data" tone="accent" onClick={() => run("demo/", {}, "Demo data loaded.")} />
        </ChartCard>
      )}
      {isAdmin && !isEmpty && (
        <ChartCard title="Delete all data">
          <p style={{ fontSize: 12.5, color: C.sub, marginTop: 0 }}>Permanently deletes every transaction, product, client and supplier. User accounts are kept.</p>
          <ToolBtn icon={Trash2} label="Delete all data" tone="danger" onClick={() => {
            const confirm = window.prompt("This cannot be undone. Type DELETE to confirm.");
            if (confirm !== null) run("clear/", { confirm }, "All data deleted.");
          }} />
        </ChartCard>
      )}
    </div>
  );
}
