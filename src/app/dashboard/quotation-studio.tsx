"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownToLine, Bot, Check, ChevronRight, CircleAlert, ClipboardList,
  CloudUpload, FilePlus2, FileText, History, Leaf, LoaderCircle,
  LogOut, Plus, Save, Sparkles, Trash2, Upload, X,
} from "lucide-react";
import { jsPDF } from "jspdf";
import type { Quotation, QuotationItem } from "@/lib/types";
import { DEFAULT_COMPANY } from "@/lib/types";
import { amountInWords, formatINR, grandTotal, itemHasDiscrepancy, lineCalculation, plantSubtotal } from "@/lib/quotation";
import { createClient as createSupabaseClient } from "@/lib/supabase/client";

type Props = { userEmail: string };
type HistoryRow = { id: string; headline: string; project: string; customer_name: string; quotation_date: string; total_amount: number; quotation_data: Quotation; created_at: string };
type View = "home" | "manual" | "ai" | "review" | "history";

const today = () => new Date().toISOString().slice(0, 10);
const emptyItem = (): QuotationItem => ({ id: crypto.randomUUID(), plantName: "", quantity: null, rate: null, amount: null, approved: true });
const blankQuotation = (): Quotation => ({
  headline: "PLANTS FOR SITE SCREEN PLANTATION",
  project: "",
  date: today(),
  customerName: "",
  customerAddress: "",
  items: [emptyItem()],
  transport: 0,
  notes: "",
  company: { ...DEFAULT_COMPANY },
});
const numberValue = (value: string) => value.trim() === "" ? null : Number(value);
const moneyLabel = (value: number) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(value);
const formatQuotationDate = (value: string) => {
  if (!value) return "—";
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat("en-IN", {
    day: "2-digit", month: "long", year: "numeric", timeZone: "UTC",
  }).format(parsed);
};

function QuotationPreview({ quotation }: { quotation: Quotation }) {
  const subtotal = plantSubtotal(quotation.items);
  const total = grandTotal(quotation);
  const heading = quotation.headline.trim() ? `QUOTATION – ${quotation.headline.trim()}` : (quotation.project ? `QUOTATION – ${quotation.project}` : "QUOTATION");
  return (
    <div className="preview-paper" id="quotation-preview">
      <div className="preview-company">{quotation.company.name || DEFAULT_COMPANY.name}</div>
      <div className="preview-contact">{quotation.company.address} | Phone: {quotation.company.phone} | Email: {quotation.company.email}</div>
      <div className="preview-title">{heading.toUpperCase()}</div>
      <div className="preview-meta">
        <span><b>Project:</b> {quotation.project || "—"}{quotation.customerName ? ` · ${quotation.customerName}` : ""}</span>
        <span style={{ textAlign: "right" }}><b>Date:</b> {formatQuotationDate(quotation.date)}</span>
      </div>
      {(quotation.customerName || quotation.customerAddress) && <div style={{ fontSize: "8px", margin: "0 0 9px", color: "#404a43" }}><b>Customer:</b> {quotation.customerName || "—"}{quotation.customerAddress ? ` · ${quotation.customerAddress}` : ""}</div>}
      <table>
        <thead><tr><th style={{ width: "8%" }}>Sr. No.</th><th>Plant Name</th><th style={{ textAlign: "right" }}>Rate (INR)</th><th style={{ textAlign: "right" }}>Qty.</th><th style={{ textAlign: "right" }}>Amount (INR)</th></tr></thead>
        <tbody>
          {quotation.items.map((item, index) => (
            <tr key={item.id}><td>{index + 1}</td><td>{item.plantName || "—"}</td><td style={{ textAlign: "right" }}>{item.rate === null ? "—" : moneyLabel(item.rate)}</td><td style={{ textAlign: "right" }}>{item.quantity === null ? "—" : moneyLabel(item.quantity)}</td><td style={{ textAlign: "right" }}>{item.amount === null ? "Not specified" : moneyLabel(item.amount)}</td></tr>
          ))}
        </tbody>
      </table>
      <div className="preview-totals">
        <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0" }}><b>Plant Subtotal</b><b>INR {moneyLabel(subtotal)}</b></div>
        <div style={{ display: "flex", justifyContent: "space-between", padding: "4px 0" }}><b>Transportation Charges</b><b>INR {moneyLabel(quotation.transport)}</b></div>
        <div style={{ display: "flex", justifyContent: "space-between", padding: "7px 0 2px", borderTop: "1px solid #bccbbf", color: "#214d3b", fontSize: "11px" }}><b>TOTAL COST</b><b>INR {moneyLabel(total)}</b></div>
      </div>
      <p style={{ fontSize: "8px", margin: "7px 0 0" }}>{amountInWords(total)}</p>
      {quotation.notes && <p style={{ fontSize: "8px", marginTop: "9px" }}><b>Note:</b> {quotation.notes}</p>}
      <div className="preview-footer">
        <div><b>For {quotation.company.name}</b><br/><br/><br/>Authorized Signature: __________________</div>
        <div><b>Accepted By (Client)</b><br/><br/><br/>Name &amp; Signature: __________________</div>
      </div>
    </div>
  );
}

function downloadQuotationPdf(quotation: Quotation) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = 210, margin = 16, contentW = pageW - margin * 2;
  const green: [number, number, number] = [33, 77, 59];
  const grey: [number, number, number] = [239, 243, 240];
  let y = 19;

  const addPageFooter = (page: number) => {
    doc.setDrawColor(215, 222, 217);
    doc.line(margin, 284, pageW - margin, 284);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(105, 115, 108);
    doc.text(quotation.company.name || DEFAULT_COMPANY.name, margin, 289);
    doc.text(`Page ${page}`, pageW - margin, 289, { align: "right" });
  };

  const nextPage = () => { addPageFooter(doc.getNumberOfPages()); doc.addPage(); y = 18; };

  doc.setTextColor(...green); doc.setFont("helvetica", "bold"); doc.setFontSize(17);
  doc.text(quotation.company.name || DEFAULT_COMPANY.name, pageW / 2, y, { align: "center" }); y += 6;
  doc.setTextColor(90, 100, 94); doc.setFont("helvetica", "normal"); doc.setFontSize(8);
  doc.text(`${quotation.company.address} | Phone: ${quotation.company.phone} | Email: ${quotation.company.email}`, pageW / 2, y, { align: "center" }); y += 11;

  doc.setTextColor(...green); doc.setFont("helvetica", "bold"); doc.setFontSize(12);
  const title = (quotation.headline ? `QUOTATION – ${quotation.headline}` : `QUOTATION – ${quotation.project}`).toUpperCase();
  const titleLines = doc.splitTextToSize(title, contentW);
  doc.text(titleLines, pageW / 2, y, { align: "center" }); y += titleLines.length * 5 + 5;

  doc.setFillColor(...grey); doc.rect(margin, y, contentW, 9, "F");
  doc.setTextColor(35, 45, 39); doc.setFontSize(8); doc.setFont("helvetica", "bold");
  doc.text("Project:", margin + 3, y + 5.8); doc.setFont("helvetica", "normal");
  doc.text(doc.splitTextToSize(quotation.project + (quotation.customerName ? ` - ${quotation.customerName}` : ""), 92)[0] || "—", margin + 20, y + 5.8);
  doc.setFont("helvetica", "bold"); doc.text("Date:", margin + 124, y + 5.8);
  doc.setFont("helvetica", "normal"); doc.text(formatQuotationDate(quotation.date), margin + 137, y + 5.8);
  y += 14;
  if (quotation.customerName || quotation.customerAddress) {
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(50, 55, 50);
    const customerText = doc.splitTextToSize(`Customer: ${quotation.customerName || "—"}${quotation.customerAddress ? ` | ${quotation.customerAddress}` : ""}`, contentW);
    doc.text(customerText, margin, y);
    y += customerText.length * 4 + 4;
  }

  const col = [16, 30, 120, 145, 163, 194];
  const headerH = 8, rowH = 8;
  const drawHeader = () => {
    doc.setFillColor(...green); doc.rect(margin, y, contentW, headerH, "F");
    doc.setTextColor(255,255,255); doc.setFont("helvetica", "bold"); doc.setFontSize(8);
    doc.text("Sr. No.", col[0] + 2, y + 5.3);
    doc.text("Plant Name", col[1] + 2, y + 5.3);
    doc.text("Rate (INR)", col[3] - 2, y + 5.3, { align: "right" });
    doc.text("Qty.", col[4] - 2, y + 5.3, { align: "right" });
    doc.text("Amount (INR)", col[5] - 2, y + 5.3, { align: "right" });
    y += headerH;
  };
  drawHeader();
  quotation.items.forEach((item, index) => {
    if (y > 260) { nextPage(); drawHeader(); }
    const name = doc.splitTextToSize(item.plantName || "—", 70);
    const height = Math.max(rowH, name.length * 4 + 3);
    if (index % 2 === 1) { doc.setFillColor(243, 246, 244); doc.rect(margin, y, contentW, height, "F"); }
    doc.setDrawColor(220, 226, 222); doc.rect(margin, y, contentW, height);
    [col[0],col[1],col[2],col[3],col[4]].forEach(x => doc.line(x, y, x, y + height));
    doc.setTextColor(40,45,41); doc.setFont("helvetica","normal"); doc.setFontSize(8);
    doc.text(String(index + 1), col[0] + 2, y + 5.2);
    doc.text(name, col[1] + 2, y + 5.2);
    doc.text(item.rate === null ? "—" : moneyLabel(item.rate), col[3] - 2, y + 5.2, { align: "right" });
    doc.text(item.quantity === null ? "—" : moneyLabel(item.quantity), col[4] - 2, y + 5.2, { align: "right" });
    doc.text(item.amount === null ? "Not specified" : moneyLabel(item.amount), col[5] - 2, y + 5.2, { align: "right" });
    y += height;
  });

  if (y > 235) nextPage();
  const subtotal = plantSubtotal(quotation.items), total = grandTotal(quotation);
  y += 4; doc.setFillColor(234, 241, 235); doc.setDrawColor(184, 200, 188);
  doc.rect(margin, y, contentW, 25, "FD");
  doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(35, 45, 39);
  doc.text("Plant Subtotal", margin + 4, y + 6); doc.text(`INR ${moneyLabel(subtotal)}`, pageW - margin - 4, y + 6, { align: "right" });
  doc.text("Transportation Charges", margin + 4, y + 13); doc.text(`INR ${moneyLabel(quotation.transport)}`, pageW - margin - 4, y + 13, { align: "right" });
  doc.setTextColor(...green); doc.setFontSize(10);
  doc.text("TOTAL COST", margin + 4, y + 21); doc.text(`INR ${moneyLabel(total)}`, pageW - margin - 4, y + 21, { align: "right" });
  y += 31;

  doc.setFont("helvetica","normal"); doc.setFontSize(8); doc.setTextColor(50,55,50);
  const words = doc.splitTextToSize(amountInWords(total), contentW);
  doc.text(words, margin, y); y += words.length * 4 + 5;
  if (quotation.notes) {
    const note = doc.splitTextToSize(`Note: ${quotation.notes}`, contentW);
    doc.text(note, margin, y); y += note.length * 4 + 5;
  }
  if (y > 255) nextPage();
  doc.setFont("helvetica","bold"); doc.setTextColor(...green); doc.setFontSize(8);
  doc.text(`For ${quotation.company.name}`, margin + 2, y + 5);
  doc.text("Accepted By (Client)", pageW / 2 + 5, y + 5);
  doc.setFont("helvetica","normal"); doc.setTextColor(40,45,41);
  doc.text("Authorized Signature: ____________________", margin + 2, y + 28);
  doc.text("Name & Signature: ____________________", pageW / 2 + 5, y + 28);
  addPageFooter(doc.getNumberOfPages());

  const safeProject = (quotation.project || "quotation").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  doc.save(`SK-quotation-${safeProject || "download"}.pdf`);
}

export default function QuotationStudio({ userEmail }: Props) {
  const [view, setView] = useState<View>("home");
  const [quotation, setQuotation] = useState<Quotation>(blankQuotation);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourcePreview, setSourcePreview] = useState("");
  const [draggingFile, setDraggingFile] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const subtotal = useMemo(() => plantSubtotal(quotation.items), [quotation.items]);
  const total = useMemo(() => grandTotal(quotation), [quotation]);
  const discrepancies = quotation.items.filter(itemHasDiscrepancy);
  const incompleteItems = quotation.items.filter(item => {
    if (!item.plantName.trim()) return true;
    const allPricingBlank = item.quantity === null && item.rate === null && item.amount === null;
    return !allPricingBlank && (item.quantity === null || item.rate === null || item.amount === null);
  });
  const allRowsReviewed = quotation.items.every(item => item.approved !== false);
  const isReview = view === "review";

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    return () => { if (sourcePreview) URL.revokeObjectURL(sourcePreview); };
  }, [sourcePreview]);

  async function loadHistory() {
    setLoadingHistory(true);
    try {
      const supabase = createSupabaseClient();
      const { data, error: queryError } = await supabase
        .from("quotations")
        .select("id, headline, project, customer_name, quotation_date, total_amount, quotation_data, created_at")
        .order("created_at", { ascending: false })
        .limit(10);
      if (queryError) throw queryError;
      setHistory((data || []) as HistoryRow[]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load history.");
    } finally { setLoadingHistory(false); }
  }

  useEffect(() => { void loadHistory(); }, []);

  function setField<K extends keyof Quotation>(key: K, value: Quotation[K]) {
    setQuotation(current => ({ ...current, [key]: value }));
  }

  function updateItem(id: string, patch: Partial<QuotationItem>, recalculate = false) {
    setQuotation(current => ({
      ...current,
      items: current.items.map(item => {
        if (item.id !== id) return item;
        const next = { ...item, ...patch };
        if (recalculate && (Object.prototype.hasOwnProperty.call(patch, "quantity") || Object.prototype.hasOwnProperty.call(patch, "rate"))) {
          next.amount = lineCalculation(next);
        }
        const hasExplicitApproval = Object.prototype.hasOwnProperty.call(patch, "approved");
        const hasExplicitResolution = Object.prototype.hasOwnProperty.call(patch, "discrepancyAcknowledged");
        const changedValue = Object.keys(patch).some(key => key !== "approved" && key !== "discrepancyAcknowledged");
        if (changedValue && !hasExplicitResolution) next.discrepancyAcknowledged = false;
        if (changedValue && !hasExplicitApproval) next.approved = isReview ? false : true;
        return next;
      }),
    }));
  }

  function newManual() {
    setQuotation(blankQuotation());
    setWarnings([]);
    setError("");
    setSourceFile(null);
    if (sourcePreview) URL.revokeObjectURL(sourcePreview);
    setSourcePreview("");
    setView("manual");
  }

  function chooseFile(file: File | undefined) {
    if (!file) return;

    const extension = file.name.toLowerCase().split(".").pop() ?? "";
    const inferredTypes: Record<string, string> = {
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
      pdf: "application/pdf",
    };
    const supportedTypes = new Set(Object.values(inferredTypes));
    const fileType = supportedTypes.has(file.type) ? file.type : inferredTypes[extension];

    if (!fileType) {
      setError("Unsupported file. Choose a JPG, PNG, WEBP image, or PDF.");
      return;
    }
    if (file.size === 0) {
      setError("This file is empty. Choose another document.");
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError("This document is larger than 12 MB. Compress it or choose a smaller file.");
      return;
    }

    const normalizedFile = file.type === fileType
      ? file
      : new File([file], file.name, { type: fileType, lastModified: file.lastModified });

    setError("");
    setWarnings([]);
    setDraggingFile(false);
    if (sourcePreview) URL.revokeObjectURL(sourcePreview);
    setSourceFile(normalizedFile);
    setSourcePreview(URL.createObjectURL(normalizedFile));
  }

  async function extractDocument() {
    if (!sourceFile) { setError("Choose a handwritten image or PDF first."); return; }
    setBusy(true); setError("");
    try {
      const supabase = createSupabaseClient();
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !session) throw new Error("Your login session has expired. Please sign in again.");
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!supabaseUrl || !publicKey) throw new Error("Supabase is not configured. Add the public project URL and anon key.");
      const body = new FormData(); body.append("file", sourceFile);
      const response = await fetch(`${supabaseUrl}/functions/v1/extract`, {
        method: "POST",
        headers: { apikey: publicKey, Authorization: `Bearer ${session.access_token}` },
        body,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Document extraction failed.");
      const extracted = data.extracted as Partial<Quotation>;
      setQuotation(current => ({
        ...current,
        ...extracted,
        company: { ...current.company },
        items: (extracted.items || []).map(item => ({ ...item, approved: false })),
      }));
      setWarnings(Array.isArray(data.warnings) ? data.warnings : []);
      setView("review");
      setToast("Extraction complete. Review every row before creating the PDF.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not extract this document.");
    } finally { setBusy(false); }
  }

  function acceptCalculatedAmount(id: string) {
    const item = quotation.items.find(row => row.id === id);
    if (!item) return;
    updateItem(id, { amount: lineCalculation(item), approved: true, discrepancyAcknowledged: true });
  }

  function retainWrittenAmount(id: string) {
    const item = quotation.items.find(row => row.id === id);
    if (!item) return;
    updateItem(id, { amount: item.handwrittenAmount ?? item.amount, approved: true, discrepancyAcknowledged: true });
  }

  function acceptAsEnteredAmount(id: string) {
    updateItem(id, { approved: true, discrepancyAcknowledged: true });
  }

  function addItem() {
    const item = emptyItem();
    if (view === "review") item.approved = false;
    setQuotation(current => ({ ...current, items: [...current.items, item] }));
  }

  function removeItem(id: string) {
    setQuotation(current => ({ ...current, items: current.items.filter(item => item.id !== id) }));
  }

  async function saveQuotation() {
    setBusy(true); setError("");
    try {
      const supabase = createSupabaseClient();
      const { data: savedId, error: saveError } = await supabase.rpc("save_quotation_keep_latest_10", {
        p_headline: quotation.headline,
        p_project: quotation.project,
        p_customer_name: quotation.customerName,
        p_quotation_date: quotation.date,
        p_total_amount: total,
        p_quotation_data: quotation,
      });
      if (saveError) throw saveError;
      if (!savedId) throw new Error("The database did not return a quotation ID.");
      await loadHistory();
      setToast("Saved to your latest 10 quotations.");
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save quotation.");
      return false;
    } finally { setBusy(false); }
  }

  function clearSourceDocument() {
    if (sourcePreview) URL.revokeObjectURL(sourcePreview);
    setSourcePreview("");
    setSourceFile(null);
    if (fileInput.current) fileInput.current.value = "";
  }

  async function downloadPdf(saveFirst: boolean) {
    setError("");
    if (!quotation.items.length) { setError("Add at least one plant row before generating the PDF."); return; }
    if (incompleteItems.length) { setError("Complete plant name, quantity, rate, and amount for each row, or remove unused rows."); return; }
    if (discrepancies.length) { setError("Resolve every amount mismatch before generating the quotation."); return; }
    if (isReview && !allRowsReviewed) { setError("Review and confirm every extracted row before generating the quotation."); return; }
    if (saveFirst) {
      const saved = await saveQuotation();
      if (!saved) return;
    }
    downloadQuotationPdf(quotation);
    clearSourceDocument();
    setToast(saveFirst ? "Quotation downloaded and saved." : "Quotation PDF downloaded.");
  }

  async function deleteQuotation(id: string) {
    if (!window.confirm("Delete this quotation permanently?")) return;
    try {
      const supabase = createSupabaseClient();
      const { error: deleteError } = await supabase.from("quotations").delete().eq("id", id);
      if (deleteError) throw deleteError;
      setHistory(current => current.filter(row => row.id !== id));
      setToast("Quotation deleted.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not delete quotation."); }
  }

  function openSaved(row: HistoryRow) {
    setQuotation(row.quotation_data);
    setWarnings([]);
    setView("manual");
  }

  async function signOut() {
    const supabase = createSupabaseClient();
    await supabase.auth.signOut();
    window.location.href = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/login/`;
  }

  const nav = [
    { id: "home" as View, label: "Dashboard", icon: ClipboardList },
    { id: "manual" as View, label: "Create manually", icon: FilePlus2 },
    { id: "ai" as View, label: "AI extraction", icon: Sparkles },
    { id: "history" as View, label: "Quotation history", icon: History },
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand"><div className="brand-mark"><Leaf size={19}/></div><div><strong>SK QUOTATION STUDIO</strong><span>Landscape gardening</span></div></div>
        <div className="nav-label">WORKSPACE</div>
        <nav>
          {nav.map(item => {
            const Icon = item.icon;
            return <button key={item.id} className={view === item.id || (view === "review" && item.id === "ai") ? "nav-button active" : "nav-button"} onClick={() => { setError(""); setView(item.id); if (item.id === "history") void loadHistory(); }}><Icon size={17}/><span>{item.label}</span></button>;
          })}
        </nav>
        <div className="sidebar-spacer"/>
        <div className="settings-note">Your quotations are private to your account. Only the latest 10 saved quotations are retained.</div>
        <div className="sidebar-user"><div className="avatar">{userEmail.slice(0,1).toUpperCase() || "U"}</div><div className="user-meta"><strong>{userEmail}</strong><small>Signed in</small></div><button className="icon-button" title="Sign out" onClick={signOut}><LogOut size={17}/></button></div>
      </aside>

      <main className="main-panel">
        <header className="topbar"><div className="topbar-title">SK Instant Landscape Gardening <ChevronRight size={13} style={{ display: "inline", verticalAlign: "middle" }}/> {view === "review" ? "AI verification" : nav.find(item => item.id === view)?.label || "Quotation editor"}</div><div className="topbar-right"><span className="pill">Personal workspace</span></div></header>
        <div className="content">
          {error && <div className="review-issue app-error" role="alert"><span><CircleAlert size={14} style={{ display:"inline", verticalAlign:"middle", marginRight:6 }}/>{error}</span><button className="icon-button" aria-label="Dismiss message" onClick={()=>setError("")}><X size={15}/></button></div>}
          <div className="mobile-retention-note" role="note">
            <b>Your quotations are private to your account.</b>
            <span>Only the latest 10 saved quotations are retained.</span>
          </div>

          {view === "home" && <>
            <div className="page-heading"><div><div className="kicker">OVERVIEW</div><h1>Good to have you back.</h1><p>Create a polished landscaping quotation using handwriting extraction or manual entry.</p></div><button className="primary-button" onClick={newManual}><Plus size={16}/> New quotation</button></div>
            <div className="stats-grid">
              <div className="stat-card"><div className="stat-label">Saved quotations</div><div className="stat-value">{history.length}<span style={{fontSize:13,color:"#9aa59d",fontWeight:500}}> / 10</span></div><div className="stat-help">Most recent quotations only</div></div>
              <div className="stat-card"><div className="stat-label">Creation methods</div><div className="stat-value">02</div><div className="stat-help">Manual entry and AI extraction</div></div>
              <div className="stat-card"><div className="stat-label">Document format</div><div className="stat-value">PDF</div><div className="stat-help">Based on your standard quotation</div></div>
            </div>
            <div className="section-title"><h2>Start a quotation</h2><span>Choose how you want to begin</span></div>
            <div className="create-grid">
              <section className="panel create-card"><div className="create-icon"><FilePlus2 size={21}/></div><div><h3>Create manually</h3><p>Enter customer and plant details yourself. Amounts and totals are calculated as you type.</p><button className="primary-button" onClick={newManual}>Open quotation builder <ChevronRight size={14}/></button></div></section>
              <section className="panel create-card"><div className="create-icon"><Sparkles size={21}/></div><div><h3>Extract with AI</h3><p>Upload handwritten notes or a scanned PDF. Review extracted values and resolve uncertain fields.</p><button className="secondary-button" onClick={()=>{setView("ai");setError("");}}>Upload document <ChevronRight size={14}/></button></div></section>
            </div>
            <div className="section-title"><h2>Recent quotations</h2><button className="secondary-button" onClick={()=>{setView("history");void loadHistory();}}>View history <ChevronRight size={13}/></button></div>
            {history.length ? <div className="history-list">{history.slice(0,4).map(row=><div className="history-card" key={row.id}><div className="create-icon"><FileText size={18}/></div><div><h3>{row.headline || row.project || "Untitled quotation"}</h3><p>{row.customer_name || row.project || "No customer name"} · {row.quotation_date}</p></div><div className="history-amount">{formatINR(Number(row.total_amount))}</div><button className="icon-button" title="Open" onClick={()=>openSaved(row)}><ChevronRight size={17}/></button></div>)}</div> : <div className="panel empty-state">No saved quotations yet. Create one to get started.</div>}
          </>}

          {view === "ai" && <>
            <div className="page-heading"><div><div className="kicker">AI-ASSISTED ENTRY</div><h1>Upload handwritten notes</h1><p>Let AI read the document. You will verify every extracted value before generating a quotation.</p></div><button className="secondary-button" onClick={newManual}><FilePlus2 size={15}/> Enter manually instead</button></div>
            <section className="panel upload-panel" aria-busy={busy}>
              <div className="panel-head upload-panel-head">
                <div><h2>Source document</h2><p>Upload a clear photo, scan, or PDF of the handwritten plant list.</p></div>
                <span className="pill neutral">Temporary processing</span>
              </div>
              <label
                className={draggingFile ? "upload-box is-dragging" : "upload-box"}
                htmlFor="handwritten-upload"
                data-dragging={draggingFile}
                onDragOver={event => { event.preventDefault(); setDraggingFile(true); }}
                onDragLeave={event => { event.preventDefault(); setDraggingFile(false); }}
                onDrop={event => {
                  event.preventDefault();
                  setDraggingFile(false);
                  chooseFile(event.dataTransfer.files?.[0]);
                  if (fileInput.current) fileInput.current.value = "";
                }}
              >
                <input
                  ref={fileInput}
                  id="handwritten-upload"
                  className="upload-input"
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                  aria-label="Choose a handwritten quotation image or PDF"
                  onChange={event => {
                    chooseFile(event.currentTarget.files?.[0]);
                    event.currentTarget.value = "";
                  }}
                />
                <span className="upload-icon"><CloudUpload size={30}/></span>
                <span className="upload-copy">
                  <strong>{sourceFile ? "Document selected" : "Choose your quotation document"}</strong>
                  <span className="upload-file-name">{sourceFile ? sourceFile.name : "Drag and drop a file here, or browse from your device."}</span>
                  <small id="upload-format-help">JPG, PNG, WEBP or PDF · Maximum 12 MB</small>
                </span>
                <span className="secondary-button upload-pick"><Upload size={14}/> {sourceFile ? "Choose another file" : "Browse files"}</span>
              </label>
              {sourcePreview && sourceFile && (
                <div className="source-preview-card">
                  <div className="source-preview-head">
                    <div className="source-preview-file">
                      <span className="source-preview-label">SOURCE PREVIEW</span>
                      <b title={sourceFile.name}>{sourceFile.name}</b>
                      <small>{sourceFile.type === "application/pdf" ? "PDF document" : "Image document"} · {(sourceFile.size / (1024 * 1024)).toFixed(2)} MB</small>
                    </div>
                    <button className="secondary-button source-remove" type="button" onClick={() => {
                      setSourceFile(null);
                      setSourcePreview("");
                      setWarnings([]);
                      if (fileInput.current) fileInput.current.value = "";
                    }}><Trash2 size={13}/> Remove</button>
                  </div>
                  <div className="source-preview-media">
                    {sourceFile.type === "application/pdf"
                      ? <iframe src={sourcePreview} title="PDF source preview" />
                      : <img src={sourcePreview} alt="Handwritten source preview" />}
                  </div>
                  <p className="source-preview-help">Keep this original visible while reviewing extracted plant names and figures.</p>
                </div>
              )}
              <div className="upload-submit-row">
                <p className="muted upload-privacy-copy">Your document is processed for extraction and is not saved in quotation history.</p>
                <button className="primary-button upload-submit" disabled={!sourceFile || busy} onClick={extractDocument}>
                  {busy ? <LoaderCircle className="spin" size={16}/> : <Sparkles size={15}/>}
                  {busy ? "Extracting details…" : "Extract with AI"}
                </button>
              </div>
            </section>
            <div className="settings-note"><b>Human verification is required.</b> AI may misread handwriting. We will highlight low-confidence rows and amount mismatches, and will not silently correct handwritten figures.</div>
          </>}

          {(view === "manual" || view === "review") && <>
            <div className="page-heading"><div><div className="kicker">{view === "review" ? "REVIEW BEFORE GENERATING" : "QUOTATION BUILDER"}</div><h1>{view === "review" ? "Verify extracted information" : "Build your quotation"}</h1><p>{view === "review" ? "Check the values against the handwritten source. Resolve all issues and approve every row." : "Add customer details and plant items. The preview updates as you make changes."}</p></div><button className="secondary-button" onClick={()=>setView(view === "review" ? "ai" : "home")}><X size={14}/> Exit</button></div>
            {view === "review" && <section className="panel" style={{marginBottom:16}}>
              <div className="panel-head"><div><h2><Bot size={17} style={{display:"inline",verticalAlign:"middle",marginRight:7}}/>AI extraction review</h2><p>{sourceFile?.name || "Uploaded source"} · Please compare the transcription with the original handwriting.</p></div><span className={warnings.length || discrepancies.length ? "pill warn" : "pill"}>{warnings.length + discrepancies.length} issue(s) to check</span></div>
              {sourcePreview && (sourceFile?.type === "application/pdf" ? <iframe className="review-source-preview" src={sourcePreview} title="Original handwritten PDF"/> : <img className="review-source-preview" src={sourcePreview} alt="Original handwritten source"/>)}
              {warnings.map((warning,index)=><div className="review-issue" key={index}><CircleAlert size={14} style={{display:"inline",verticalAlign:"middle",marginRight:6}}/>{warning}</div>)}
              {!warnings.length && !discrepancies.length && <p className="form-success">No extraction warnings returned. Still verify each plant row against the original.</p>}
            </section>}
            <div className="editor-layout">
              <div>
                <section className="panel">
                  <div className="panel-head"><div><h2>Customer & quotation details</h2><p>Headline is optional; use it to customize the title shown on the PDF.</p></div></div>
                  <div className="form-grid">
                    <div className="field"><label>Customer / project headline</label><input value={quotation.headline} onChange={e=>setField("headline",e.target.value)} placeholder="e.g. PLANTS FOR DANDELI SITE SCREEN PLANTATION"/></div>
                    <div className="field"><label>Project name</label><input value={quotation.project} onChange={e=>setField("project",e.target.value)} placeholder="Project or site name"/></div>
                    <div className="field"><label>Customer name</label><input value={quotation.customerName} onChange={e=>setField("customerName",e.target.value)} placeholder="Customer name (optional)"/></div>
                    <div className="field"><label>Quotation date</label><input type="date" value={quotation.date} onChange={e=>setField("date",e.target.value)}/></div>
                    <div className="field" style={{gridColumn:"1 / -1"}}><label>Customer address</label><input value={quotation.customerAddress} onChange={e=>setField("customerAddress",e.target.value)} placeholder="Customer address (optional)"/></div>
                  </div>
                </section>
                <section className="panel">
                  <div className="panel-head"><div><h2>Plant details</h2><p>Enter rate and quantity. Handwritten amounts are kept until you approve a correction.</p></div><span className="pill neutral">{quotation.items.length} rows</span></div>
                  {quotation.items.some(itemHasDiscrepancy) && <div className="review-issue">One or more amounts do not match quantity × rate. Choose how to resolve each mismatch before PDF generation.</div>}
                  <div className="table-wrap">
                    <table className="items-table">
                      <thead><tr><th>Plant name</th><th>Rate (INR)</th><th>Qty.</th><th>Amount (INR)</th><th>Status</th><th></th></tr></thead>
                      <tbody>{quotation.items.map((item,index)=>{
                        const mismatch = itemHasDiscrepancy(item);
                        const calculated = lineCalculation(item);
                        return <Fragment key={item.id}>
                          <tr>
                            <td><input className="plant-input" aria-label={`Plant name row ${index+1}`} value={item.plantName} onChange={e=>updateItem(item.id,{plantName:e.target.value})} placeholder="Plant name"/></td>
                            <td><input aria-label="Rate" type="number" min="0" step="0.01" value={item.rate ?? ""} onChange={e=>updateItem(item.id,{rate:numberValue(e.target.value)},view !== "review")} placeholder="—"/></td>
                            <td><input aria-label="Quantity" type="number" min="0" step="1" value={item.quantity ?? ""} onChange={e=>updateItem(item.id,{quantity:numberValue(e.target.value)},view !== "review")} placeholder="—"/></td>
                            <td><input aria-label="Amount" type="number" min="0" step="0.01" value={item.amount ?? ""} onChange={e=>updateItem(item.id,{amount:numberValue(e.target.value)})} placeholder="—"/></td>
                            <td>{view === "review" ? <span className={mismatch || item.approved === false ? "pill warn" : "pill"}>{mismatch ? "Mismatch" : item.approved === false ? "Review" : "Checked"}</span> : <span className="pill">Ready</span>}</td>
                            <td><button className="icon-button" title="Remove row" onClick={()=>removeItem(item.id)}><Trash2 size={14}/></button></td>
                          </tr>
                          {mismatch && <tr><td colSpan={6}><div className="review-issue">Handwritten amount: <b>{formatINR(item.handwrittenAmount ?? item.amount ?? 0)}</b> · Calculated: <b>{formatINR(calculated ?? 0)}</b>{item.confidence !== null && item.confidence !== undefined ? ` · AI confidence ${Math.round(item.confidence*100)}%` : ""}<div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:8}}><button className="secondary-button" onClick={()=>acceptCalculatedAmount(item.id)}>Use calculated amount</button>{item.handwrittenAmount !== null && item.handwrittenAmount !== undefined && <button className="secondary-button" onClick={()=>retainWrittenAmount(item.id)}>Keep handwritten amount</button>}<button className="secondary-button" onClick={()=>acceptAsEnteredAmount(item.id)}>Accept amount as entered</button></div></div></td></tr>}
                          {view === "review" && !mismatch && calculated !== null && item.amount === null && <tr><td colSpan={6}><div className="review-issue">No amount was confidently extracted for this row. Quantity × rate gives <b>{formatINR(calculated)}</b>. Confirm before using it.<div style={{marginTop:8}}><button className="secondary-button" onClick={()=>acceptCalculatedAmount(item.id)}>Use calculated amount</button></div></div></td></tr>}
                          {view === "review" && !mismatch && <tr><td colSpan={6}><button className={item.approved ? "secondary-button" : "primary-button"} onClick={()=>updateItem(item.id,{approved:!item.approved})}>{item.approved ? <Check size={13}/> : null}{item.approved ? "Reviewed" : "Mark row reviewed"}</button>{item.confidence !== null && item.confidence !== undefined && <span className="muted" style={{fontSize:10,marginLeft:8}}>AI confidence {Math.round(item.confidence*100)}%</span>}</td></tr>}
                        </Fragment>;
                      })}</tbody>
                    </table>
                  </div>
                  <button className="add-row" onClick={addItem}><Plus size={14} style={{display:"inline",verticalAlign:"middle",marginRight:5}}/> Add plant row</button>
                  <div className="totals">
                    <div className="total-line"><span>Plant subtotal</span><b>{formatINR(subtotal)}</b></div>
                    <div className="field" style={{maxWidth:260}}><label>Transportation charges (INR)</label><input type="number" min="0" step="0.01" value={quotation.transport} onChange={e=>setField("transport",Number(e.target.value)||0)}/></div>
                    <div className="total-line grand"><span>Total cost</span><b>{formatINR(total)}</b></div>
                  </div>
                </section>
                <section className="panel">
                  <div className="panel-head"><div><h2>Company details & notes</h2><p>Update these fields if a quotation requires different company details.</p></div></div>
                  <div className="form-grid">
                    <div className="field"><label>Company name</label><input value={quotation.company.name} onChange={e=>setField("company",{...quotation.company,name:e.target.value})}/></div>
                    <div className="field"><label>Phone</label><input value={quotation.company.phone} onChange={e=>setField("company",{...quotation.company,phone:e.target.value})}/></div>
                    <div className="field"><label>Address</label><input value={quotation.company.address} onChange={e=>setField("company",{...quotation.company,address:e.target.value})}/></div>
                    <div className="field"><label>Email</label><input value={quotation.company.email} onChange={e=>setField("company",{...quotation.company,email:e.target.value})}/></div>
                    <div className="field" style={{gridColumn:"1 / -1"}}><label>Quotation note (optional)</label><textarea value={quotation.notes} onChange={e=>setField("notes",e.target.value)} placeholder="Add any additional quotation notes..."/></div>
                  </div>
                </section>
                {view === "review" && <div className="settings-note">{quotation.items.filter(item=>item.approved === false).length} plant row(s) still need review. All values must be checked before creating the PDF.</div>}
                <div style={{display:"flex",gap:9,flexWrap:"wrap",marginTop:15}}>
                  <button className="primary-button" disabled={busy} onClick={()=>downloadPdf(true)}><Save size={15}/> Save & download PDF</button>
                  <button className="secondary-button" disabled={busy} onClick={()=>downloadPdf(false)}><ArrowDownToLine size={15}/> Download only</button>
                  <button className="secondary-button" onClick={()=>setView("home")}>Cancel</button>
                </div>
                <p className="muted" style={{fontSize:10,lineHeight:1.5,marginTop:9}}>Save & download retains this quotation in your latest 10. Download only does not store the quotation.</p>
              </div>
              <div className="preview-column">
                <div className="section-title" style={{marginTop:0}}><h2>Live PDF preview</h2><span>Standard SK format</span></div>
                <QuotationPreview quotation={quotation}/>
              </div>
            </div>
          </>}

          {view === "history" && <>
            <div className="page-heading"><div><div className="kicker">YOUR DOCUMENTS</div><h1>Quotation history</h1><p>Only your 10 most recent saved quotations are kept. Download-only documents are not stored.</p></div><button className="primary-button" onClick={newManual}><Plus size={15}/> New quotation</button></div>
            {loadingHistory ? <div className="panel empty-state"><LoaderCircle className="spin" size={18}/> Loading your quotations...</div> : history.length ? <div className="history-list">{history.map(row=><div className="history-card" key={row.id}><div className="create-icon"><FileText size={18}/></div><div style={{minWidth:0}}><h3>{row.headline || row.project || "Untitled quotation"}</h3><p>{row.customer_name || "No customer name"} · {row.quotation_date} · Saved {new Date(row.created_at).toLocaleDateString("en-IN")}</p></div><div className="history-amount">{formatINR(Number(row.total_amount))}</div><button className="secondary-button" onClick={()=>openSaved(row)}>Open</button><button className="icon-button" title="Delete quotation" onClick={()=>deleteQuotation(row.id)}><Trash2 size={15}/></button></div>)}</div> : <div className="panel empty-state">No quotations saved yet. Use “Save & download PDF” to keep a copy in your recent history.</div>}
            <div className="settings-note" style={{marginTop:18}}>Retention policy: each account keeps the latest 10 quotations. Saving an 11th automatically deletes the oldest one. Uploaded handwritten source files are not retained in quotation history.</div>
          </>}
        </div>
      </main>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
