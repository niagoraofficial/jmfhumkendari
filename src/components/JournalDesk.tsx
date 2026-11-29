import { loaJournal, loaSignatory } from "@/lib/loa-signatory";
import { TeamManagement } from "./TeamManagement";
import { getPersonnel } from "@/lib/team-management.functions";
import { reviewDocumentDate } from "@/lib/review-document-date";
import { InvoiceExportLetter, InvoiceIndexFooter } from "./InvoiceExportLetter";
import { invoiceCanExportPaid, invoiceDocumentItems, invoiceDocumentSetting, invoiceItemsWithSignatory } from "@/lib/invoice-document";
import { activePdfReference, DocumentReferencePreview, templatePdfReference } from "./DocumentReferencePreview";
import { LoaExportLetter, loaUsesReferenceBrand } from "./LoaExportLetter";
import { PeerReviewExportForm } from "./PeerReviewExportForm";
import { DocumentQrExport } from "./DocumentQrExport";
import { approveReviewForExport, saveReviewDocumentDetails } from "@/lib/document-signing.functions";
import {
  normalizeReviewRecommendation,
  reviewRecommendationLabels,
  reviewRecommendationValues,
  type ReviewRecommendation,
} from "@/lib/review-recommendation";
import { invoiceSigner, reviewCanBeVerified, reviewSignatureLabels, reviewSignatureRole, type ReviewSignatureRole } from "@/lib/document-signature";
import { activeReviewRubric, readReviewItems } from "@/lib/review-rubric";
import { ReviewRatingTable } from "./ReviewRatingTable";
import {
  invoiceTotal,
  ManualTemplateItemFields,
  readManualTemplateItems,
} from "./ManualTemplateItems";
import { ArticleAuthorFields, authorDrafts, type AuthorDraft } from "./ArticleAuthorFields";
import {
  defaultTemplateTypes,
  ManualTemplateDocument,
  manualTemplateFields,
  templateLayout,
} from "./ManualTemplateDocument";
import { TemplateDocumentPreview } from "./TemplateDocumentPreview";
import { JournalLetterhead } from "./JournalLetterhead";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { reviewPrompt } from "@/lib/review-prompt";
import { ProviderModelFields } from "./ProviderModelFields";
import { draftFromProvider, saveProvider, deleteProvider } from "@/lib/ai-provider.functions";
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { LucideIcon } from "lucide-react";
import {
  Activity,
  Archive,
  ArrowUpRight,
  Award,
  BookOpen,
  Check,
  ChevronDown,
  ClipboardList,
  Cpu,
  CreditCard,
  Database,
  Download,
  Eye,
  FileCheck2,
  FileText,
  FolderArchive,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Pencil,
  Plus,
  QrCode,
  Receipt,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { Json, TablesInsert } from "@/integrations/supabase/types";
import {
  calculateInvoicePayment,
  DEFAULT_SETTINGS,
  formatIdr,
  getFirstAuthor,
  getCorrespondingAuthor,
  readArticleAuthors,
  signatoryFromReviewer,
  type Article,
  type Invoice,
  type JournalWorkspaceData,
} from "@/lib/journal-domain";
import { cn } from "@/lib/utils";
import { createZipBlob, type ZipFileEntry } from "@/lib/backup-archive";

type PageKey =
  | "dashboard"
  | "articles"
  | "ai-review"
  | "loa"
  | "invoices"
  | "payments"
  | "archive"
  | "journals"
  | "templates"
  | "reviewers"
  | "team"
  | "signatures"
  | "ai-settings"
  | "prompts"
  | "ai-usage"
  | "settings"
  | "backup"
  | "activity-logs"
  | "recycle-bin";

type DisplayRow = { id?: string; [key: string]: unknown };
type PersonnelOption = { id: string; fullName: string; role: string; title?: string | null | undefined; source?: string };
type FieldKind = "text" | "email" | "number" | "date" | "textarea" | "select";
type FieldOption = { value: string; label: string };
type FormField = {
  key: string;
  label: string;
  kind?: FieldKind;
  required?: boolean;
  placeholder?: string;
  options?: FieldOption[];
};
type Column = { key: string; label: string };
type Notice = { kind: "success" | "error"; text: string };

const NAV_GROUPS: { title: string; items: { id: PageKey; label: string; icon: LucideIcon }[] }[] = [
  {
    title: "RUANG REDAKSI",
    items: [
      { id: "dashboard", label: "Ringkasan", icon: LayoutDashboard },
      { id: "articles", label: "Naskah artikel", icon: FileText },
      { id: "ai-review", label: "Review sejawat", icon: Cpu },
      { id: "loa", label: "Surat penerimaan", icon: Award },
    ],
  },
  {
    title: "KEUANGAN & ARSIP",
    items: [
      { id: "invoices", label: "Invoice APC", icon: Receipt },
      { id: "payments", label: "Pembayaran", icon: CreditCard },
      { id: "archive", label: "Arsip dokumen", icon: FolderArchive },
    ],
  },
  {
    title: "PENGELOLAAN JURNAL",
    items: [
      { id: "journals", label: "Jurnal", icon: BookOpen },
      { id: "templates", label: "Template", icon: ClipboardList },
      { id: "signatures", label: "Tanda tangan QR", icon: QrCode },
      { id: "team", label: "Manajemen peran", icon: Users },
    ],
  },
  {
    title: "SISTEM",
    items: [
      { id: "ai-settings", label: "Pengaturan AI", icon: SlidersHorizontal },
      { id: "prompts", label: "Prompt", icon: Sparkles },
      { id: "ai-usage", label: "Pemakaian AI", icon: Activity },
      { id: "settings", label: "Pengaturan umum", icon: Settings2 },
      { id: "backup", label: "Cadangan data", icon: Database },
      { id: "activity-logs", label: "Riwayat aktivitas", icon: ShieldCheck },
      { id: "recycle-bin", label: "Tempat sampah", icon: Trash2 },
    ],
  },
];

const PAGE_META: Record<PageKey, { title: string; description: string; columns: Column[]; canCreate?: boolean; canEdit?: boolean; canDelete?: boolean }> = {
  dashboard: { title: "Ringkasan", description: "Ikhtisar alur editorial, surat penerimaan, dan pembayaran.", columns: [] },
  articles: {
    title: "Manajemen artikel",
    description: "Naskah, penulis, metadata, dan versi berkas dalam satu daftar.",
    columns: [
      { key: "id", label: "ID naskah" },
      { key: "title", label: "Judul artikel" },
      { key: "author", label: "Penulis utama" },
      { key: "submission_date", label: "Tanggal masuk" },
      { key: "status", label: "Status" },
    ],
    canCreate: true,
    canEdit: true,
    canDelete: true,
  },
  "ai-review": { title: "Review sejawat", description: "Siapkan draf review dan lihat riwayat penilaian.", columns: [] },
  loa: {
    title: "Letter of Acceptance",
    description: "Terbitkan LoA dengan tautan verifikasi dokumen publik.",
    columns: [
      { key: "loa_number", label: "Nomor LoA" },
      { key: "article_id", label: "ID artikel" },
      { key: "title", label: "Judul artikel" },
      { key: "authors_text", label: "Penulis" },
      { key: "date", label: "Tanggal terbit" },
      { key: "status", label: "Status" },
    ],
    canCreate: true,
    canEdit: true,
    canDelete: true,
  },
  invoices: {
    title: "Invoice APC",
    description: "Kelola tagihan pemrosesan artikel dan status pelunasan.",
    columns: [
      { key: "invoice_number", label: "Nomor invoice" },
      { key: "article_id", label: "ID artikel" },
      { key: "bill_to", label: "Ditagihkan kepada" },
      { key: "total_amount", label: "Total APC" },
      { key: "remaining_amount", label: "Sisa tagihan" },
      { key: "status", label: "Status" },
    ],
    canCreate: true,
    canEdit: true,
    canDelete: true,
  },
  payments: {
    title: "Pembayaran & kuitansi",
    description: "Catat pembayaran dan perbarui saldo invoice secara bersamaan.",
    columns: [
      { key: "id", label: "ID pembayaran" },
      { key: "invoice_id", label: "Invoice" },
      { key: "sender_name", label: "Pengirim" },
      { key: "date", label: "Tanggal" },
      { key: "amount", label: "Nominal" },
      { key: "status", label: "Status" },
    ],
    canCreate: true,
  },
  archive: {
    title: "Arsip dokumen",
    description: "Berkas naskah dan dokumen terkait yang tersimpan di ruang jurnal.",
    columns: [
      { key: "id", label: "ID artikel" },
      { key: "title", label: "Judul" },
      { key: "author", label: "Penulis" },
      { key: "file_count", label: "Versi berkas" },
      { key: "status", label: "Status" },
    ],
  },
  journals: {
    title: "Manajemen jurnal",
    description: "Profil penerbit, identitas jurnal, dan nilai APC bawaan.",
    columns: [
      { key: "code", label: "Kode" },
      { key: "name", label: "Nama jurnal" },
      { key: "publisher", label: "Penerbit" },
      { key: "email", label: "Email" },
      { key: "default_apc", label: "APC bawaan" },
    ],
    canCreate: true,
    canEdit: true,
    canDelete: true,
  },
  templates: {
    title: "Template dokumen",
    description: "Kelola template review, LoA, invoice, dan sertifikat.",
    columns: [
      { key: "name", label: "Nama template" },
      { key: "type", label: "Jenis" },
      { key: "template_source", label: "Sumber" },
      { key: "version", label: "Versi" },
      { key: "active", label: "Aktif" },
    ],
    canCreate: true,
    canEdit: true,
    canDelete: true,
  },
  reviewers: {
    title: "Manajemen reviewer",
    description: "Daftar mitra bestari, afiliasi, dan bidang keahlian.",
    columns: [
      { key: "name", label: "Nama reviewer" },
      { key: "title", label: "Jabatan" },
      { key: "affiliation", label: "Afiliasi" },
      { key: "expertise", label: "Keahlian" },
      { key: "email", label: "Email" },
    ],
    canCreate: true,
    canEdit: true,
    canDelete: true,
  },
  team: { title: "Manajemen peran & penandatangan", description: "Kelola peran Reviewer, Journal Manager, dan Keuangan serta penandatangan QR per jurnal.", columns: [] },
  signatures: {
    title: "Penandatangan & QR",
    description: "Kelola penandatangan Reviewer, Journal Manager, dan Keuangan. QR dokumen dibuat saat dokumen terkait diterbitkan.",
    columns: [
      { key: "name", label: "Nama penandatangan" },
      { key: "role", label: "Peran" },
      { key: "affiliation", label: "Afiliasi" },
      { key: "qr_mode", label: "Mode verifikasi" },
      { key: "active", label: "Status" },
    ],
    canCreate: true,
    canEdit: true,
    canDelete: true,
  },
  "ai-settings": {
    title: "Konfigurasi AI",
    description: "Simpan alamat layanan dan model yang digunakan oleh workspace.",
    columns: [
      { key: "name", label: "Penyedia" },
      { key: "base_url", label: "Alamat layanan" },
      { key: "selected_model", label: "Model" },
      { key: "status", label: "Status" },
    ],
    canCreate: true,
    canEdit: true,
    canDelete: true,
  },
  prompts: { title: "Prompt review", description: "Instruksi yang digunakan ketika menghasilkan review.", columns: [] },
  "ai-usage": {
    title: "Pemakaian AI",
    description: "Jumlah token yang dilaporkan penyedia untuk permintaan AI.",
    columns: [
      { key: "created_at", label: "Waktu" },
      { key: "model_name", label: "Model" },
      { key: "feature_used", label: "Fitur" },
      { key: "total_tokens", label: "Token" },

    ],
  },
  settings: {
    title: "Pengaturan umum",
    description: "Zona waktu, mata uang, identitas, dan pola penomoran dokumen.",
    columns: [
      { key: "key", label: "Bagian" },
      { key: "value", label: "Nilai" },
      { key: "updated_at", label: "Diperbarui" },
    ],
    canCreate: true,
    canEdit: true,
  },
  backup: { title: "Cadangan & pemulihan", description: "Unduh data workspace atau pulihkan berkas cadangan JSON.", columns: [] },
  "activity-logs": {
    title: "Riwayat aktivitas",
    description: "Perubahan yang tercatat selama pengelolaan jurnal.",
    columns: [
      { key: "timestamp", label: "Waktu" },
      { key: "action", label: "Aktivitas" },
      { key: "user_name", label: "Pengguna" },
    ],
  },
  "recycle-bin": {
    title: "Tempat sampah",
    description: "Item yang dipindahkan ke tempat sampah akan muncul di sini.",
    columns: [
      { key: "entity_type", label: "Jenis data" },
      { key: "entity_id", label: "ID data" },
      { key: "deleted_at", label: "Dihapus pada" },
    ],
  },
};

function valueAsText(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "Ya" : "Tidak";
  if (Array.isArray(value)) return `${value.length} item`;
  if (value && typeof value === "object") return "Data tersimpan";
  return "—";
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function getRowId(row: DisplayRow): string {
  const id = row["id"] ?? row["key"];
  return typeof id === "string" ? id : "";
}

function settingsFromData(data: JournalWorkspaceData): typeof DEFAULT_SETTINGS {
  const settingsRow = data.settings.find((setting) => setting.key === "general");
  const value = settingsRow?.value;
  if (!isObject(value)) return DEFAULT_SETTINGS;
  return {
    appName: typeof value["appName"] === "string" ? value["appName"] : DEFAULT_SETTINGS.appName,
    appSubtitle: typeof value["appSubtitle"] === "string" ? value["appSubtitle"] : DEFAULT_SETTINGS.appSubtitle,
    timezone: typeof value["timezone"] === "string" ? value["timezone"] : DEFAULT_SETTINGS.timezone,
    currency: typeof value["currency"] === "string" ? value["currency"] : DEFAULT_SETTINGS.currency,
    numberingFormatLoa: typeof value["numberingFormatLoa"] === "string" ? value["numberingFormatLoa"] : DEFAULT_SETTINGS.numberingFormatLoa,
    numberingFormatInv: typeof value["numberingFormatInv"] === "string" ? value["numberingFormatInv"] : DEFAULT_SETTINGS.numberingFormatInv,
    numberingFormatArt: typeof value["numberingFormatArt"] === "string" ? value["numberingFormatArt"] : DEFAULT_SETTINGS.numberingFormatArt,
  };
}

function rowsForPage(page: PageKey, data: JournalWorkspaceData): DisplayRow[] {
  switch (page) {
    case "articles":
      return data.articles.map((article) => ({
        ...article,
        author: getFirstAuthor(article.authors).name || "—",
      }));
    case "loa":
      return data.loaDocuments as unknown as DisplayRow[];
    case "invoices":
      return data.invoices as unknown as DisplayRow[];
    case "payments":
      return data.payments as unknown as DisplayRow[];
    case "archive":
      return data.articles.map((article) => ({
        ...article,
        author: getFirstAuthor(article.authors).name || "—",
        file_count: Array.isArray(article.versions) ? article.versions.length : 0,
      }));
    case "journals":
      return data.journals as unknown as DisplayRow[];
    case "templates":
      return [
        ...data.templates.map((template) => ({
          ...template,
          template_source: isObject(template.fields) && isObject(template.fields["manualDocument"])
            ? "Manual"
            : template.filename || (template.file_url ? "Unggahan" : "Tata letak bawaan"),
        })),
        ...defaultTemplateTypes.filter((type) => !data.templates.some((template) =>
          template.type === type && template.active &&
          (template.file_url || (isObject(template.fields) && isObject(template.fields["manualDocument"]))),
        )).map((type) => ({
          id: `builtin-${type}`, type, name: templateLayout(type).name,
          version: "1.0", active: true, template_source: "Bawaan", builtin: true,
        })),
      ];
    case "reviewers":
      return data.reviewers as unknown as DisplayRow[];
    case "signatures":
      return data.signatories.map((signatory) => {
        const reviewer = data.reviewers.find((item) => item.id === signatory.reviewer_id);
        return {
          ...signatory,
          name: reviewer?.name ?? signatory.name,
          role: reviewer ? "Reviewer" : signatory.role,
          affiliation: reviewer?.affiliation ?? signatory.affiliation,
        } as unknown as DisplayRow;
      });
    case "ai-settings":
      return data.aiProviders as unknown as DisplayRow[];
    case "ai-usage":
      return data.aiUsageLogs as unknown as DisplayRow[];
    case "settings":
      return data.settings as unknown as DisplayRow[];
    case "activity-logs":
      return data.auditLogs as unknown as DisplayRow[];
    case "recycle-bin":
      return data.recycleBin as unknown as DisplayRow[];
    case "ai-review":
      return data.reviews as unknown as DisplayRow[];
    default:
      return [];
  }
}

function fieldsForPage(page: PageKey, data: JournalWorkspaceData, personnel: PersonnelOption[] = [], selectedSignerType = "reviewer"): FormField[] {
  const articleOptions = data.articles.map((article) => ({ value: article.id, label: `${article.id} · ${article.title}` }));
  const invoiceOptions = data.invoices.map((invoice) => ({ value: invoice.id, label: `${invoice.invoice_number} · ${invoice.bill_to ?? "Penulis"}` }));
  const reviewerOptions = data.reviewers.map((reviewer) => ({ value: reviewer.id, label: `${reviewer.name}${reviewer.affiliation ? ` · ${reviewer.affiliation}` : ""}` }));
  switch (page) {
    case "articles":
      return [
        { key: "title", label: "Judul artikel", required: true, placeholder: "Judul lengkap naskah" },
        { key: "abstract", label: "Abstrak", kind: "textarea", placeholder: "Ringkasan penelitian" },
        { key: "journal_id", label: "Jurnal tujuan", kind: "select", options: data.journals.map((journal) => ({ value: journal.id, label: `${journal.code} · ${journal.name}` })) },
        { key: "status", label: "Status naskah", kind: "select", options: ["Submitted", "Under Review", "Revision", "Accepted", "Published", "Rejected"].map((value) => ({ value, label: value })) },
      ];
    case "journals":
      return [
        { key: "name", label: "Nama jurnal", required: true },
        { key: "code", label: "Kode singkat", required: true, placeholder: "JHK" },
        { key: "publisher", label: "Penerbit / institusi" },
        { key: "email", label: "Email kontak", kind: "email" },
        { key: "e_issn", label: "E-ISSN" },
        { key: "p_issn", label: "P-ISSN" },
        { key: "default_apc", label: "APC bawaan (IDR)", kind: "number", required: true },
        { key: "manager_name", label: "Journal Manager", kind: "select", required: true, options: personnel.filter((person) => person.role === "editor").map((person) => ({ value: person.fullName, label: person.fullName })) },
        { key: "address", label: "Alamat kop jurnal", kind: "textarea" },
        { key: "website", label: "Situs jurnal" },
        { key: "phone", label: "Telepon / WhatsApp redaksi" },
        { key: "finance_name", label: "Nama penanggung jawab keuangan" },
        { key: "bank_info", label: "Rekening pembayaran jurnal", kind: "textarea", placeholder: "Nama bank, pemilik rekening, dan nomor rekening" },
      ];
    case "reviewers":
      return [
        { key: "name", label: "Nama lengkap", required: true },
        { key: "email", label: "Email", kind: "email", required: true },
        { key: "title", label: "Jabatan akademik" },
        { key: "affiliation", label: "Afiliasi" },
        { key: "expertise", label: "Bidang keahlian" },
      ];
    case "templates":
      return [
        { key: "name", label: "Nama template", required: true },
        { key: "type", label: "Jenis template", kind: "select", required: true, options: ["review", "loa", "invoice", "certificate"].map((value) => ({ value, label: value.toUpperCase() })) },
        { key: "version", label: "Versi", placeholder: "1.0" },
        { key: "journal_id", label: "Jurnal (opsional)", kind: "select", options: data.journals.map((journal) => ({ value: journal.id, label: `${journal.code} · ${journal.name}` })) },
        { key: "active", label: "Status template", kind: "select", required: true, options: [
          { value: "active", label: "Aktif" },
          { value: "inactive", label: "Nonaktif" },
        ] },
      ];
    case "loa":
      return [
        { key: "article_id", label: "Artikel tujuan", kind: "select", required: true, options: articleOptions },
        { key: "loa_number", label: "Nomor LoA", placeholder: "Kosongkan untuk nomor otomatis" },
        { key: "date", label: "Tanggal penerbitan LoA", kind: "date", required: true },
        { key: "volume", label: "Volume", placeholder: "Contoh: 5" },
        { key: "issue", label: "Nomor terbitan", placeholder: "Contoh: 2" },
        { key: "doi", label: "DOI artikel (opsional)", placeholder: "https://doi.org/..." },
      ];
    case "invoices":
      return [
        { key: "article_id", label: "Artikel", kind: "select", options: articleOptions },
        { key: "invoice_number", label: "Nomor invoice", placeholder: "Kosongkan untuk nomor otomatis" },
        { key: "total_amount", label: "Nominal APC (IDR)", kind: "number", required: true },
        { key: "invoice_city", label: "Kota penerbitan invoice" },
        { key: "bank_info", label: "Rekening pembayaran invoice", kind: "textarea", placeholder: "Kosongkan untuk menggunakan rekening jurnal" },
        { key: "invoice_indexes", label: "Pengindeks jurnal (opsional)", placeholder: "Pisahkan nama dengan koma" },
      ];
    case "payments":
      return [
        { key: "invoice_id", label: "Invoice", kind: "select", required: true, options: invoiceOptions },
        { key: "amount", label: "Nominal pembayaran (IDR)", kind: "number", required: true },
        { key: "method", label: "Metode", placeholder: "Transfer bank" },
        { key: "sender_name", label: "Nama pengirim", required: true },
        { key: "ref_number", label: "Nomor referensi" },
        { key: "notes", label: "Catatan", kind: "textarea" },
      ];
    case "signatures": {
      const signerType = selectedSignerType;
      const allowedRole = signerType === "manager" ? "editor" : signerType === "finance" ? "finance" : "reviewer";
      const signerOptions = personnel
        .filter((person) => person.role === allowedRole)
        .map((person) => ({ value: person.id, label: person.fullName + (person.title ? " · " + person.title : "") }));
      return [
        { key: "signer_type", label: "Peran penandatangan", kind: "select", required: true, options: [
          { value: "reviewer", label: "Reviewer" },
          { value: "manager", label: "Journal Manager" },
          { value: "finance", label: "Keuangan" },
        ] },
        { key: "signer_personnel_id", label: "Nama penandatangan (dari Manajemen Peran)", kind: "select", required: true, options: signerOptions },
        { key: "journal_id", label: "Jurnal", kind: "select", options: data.journals.map((journal) => ({ value: journal.id, label: journal.code + " · " + journal.name })) },
      ];
    }
    case "ai-settings":
      return [
        { key: "name", label: "Nama penyedia", required: true },
        { key: "base_url", label: "Alamat layanan", required: true, placeholder: "Alamat layanan AI" },
        { key: "status", label: "Status", kind: "select", options: ["Active", "Inactive"].map((value) => ({ value, label: value })) },
      ];
    case "settings":
      return [
        { key: "appName", label: "Nama aplikasi", required: true },
        { key: "appSubtitle", label: "Keterangan aplikasi" },
        { key: "timezone", label: "Zona waktu", required: true },
        { key: "currency", label: "Mata uang", required: true },
        { key: "numberingFormatLoa", label: "Format nomor LoA" },
        { key: "numberingFormatInv", label: "Format nomor invoice" },
        { key: "numberingFormatArt", label: "Format ID artikel" },
      ];
    default:
      return [];
  }
}

function initialValues(page: PageKey, data: JournalWorkspaceData, row?: DisplayRow, personnel: PersonnelOption[] = []): Record<string, string> {
  const settings = settingsFromData(data);
  const values: Record<string, string> = {};
  for (const field of fieldsForPage(page, data, personnel)) {
    const raw = row?.[field.key];
    values[field.key] = raw === null || raw === undefined ? "" : valueAsText(raw);
  }

  if (page === "articles") {
    values["status"] ||= "Submitted";
  }
  if (page === "journals") values["default_apc"] ||= "1500000";
  if (page === "templates") {
    values["type"] ||= "review";
    values["version"] ||= "1.0";
    values["active"] = row?.["active"] === false ? "inactive" : "active";
    const stored = isObject(row?.["fields"]) ? row["fields"]["manualDocument"] : undefined;
    values["template_mode"] = isObject(stored) || !row?.["file_url"] ? "manual" : "upload";
    if (isObject(stored)) {
      for (const field of manualTemplateFields(values["type"])) {
        const value = stored[field.key];
        if (typeof value === "string") values[`template_${field.key}`] = value;
      }
    }
  }
  if (page === "loa") {
    values["article_id"] ||= row?.["article_id"] ? String(row["article_id"]) : data.articles[0]?.id ?? "none";
    const article = data.articles.find((item) => item.id === values["article_id"]);
    const journal = data.journals.find((item) => item.id === article?.journal_id);
    const metadata = article?.extracted_metadata;
    values["date"] ||= typeof row?.["date"] === "string" ? row["date"] : new Date().toISOString().slice(0, 10);
    values["volume"] ||= valueAsText(row?.["volume"]) !== "—" ? valueAsText(row?.["volume"]) : article?.volume ?? journal?.volume ?? "";
    values["issue"] ||= valueAsText(row?.["issue"]) !== "—" ? valueAsText(row?.["issue"]) : article?.issue ?? journal?.issue ?? "";
    values["doi"] ||= isObject(metadata) && typeof metadata["doi"] === "string" ? metadata["doi"] : "";
  }
  if (page === "invoices") {
    values["article_id"] ||= data.articles[0]?.id ?? "none";
    values["total_amount"] ||= String(data.journals[0]?.default_apc ?? 1500000);
    values["invoice_signer"] = invoiceSigner(row?.["items"]) ?? "";
    for (const key of ["invoice_city", "invoice_signer_role", "invoice_indexes"] as const)
      values[key] = invoiceDocumentSetting(row?.["items"], key);
  }
  if (page === "payments") {
    values["invoice_id"] ||= data.invoices[0]?.id ?? "none";
    const invoice = data.invoices.find((item) => item.id === values["invoice_id"]);
    values["amount"] ||= String(invoice?.remaining_amount ?? 0);
  }
  if (page === "signatures") {
    const role = typeof row?.["role"] === "string" ? row["role"] : "";
    const signerType = role === "Journal Manager" ? "manager" : role === "Keuangan" ? "finance" : "reviewer";
    const managementRole = signerType === "manager" ? "editor" : signerType === "finance" ? "finance" : "reviewer";
    const person = personnel.find((item) => item.role === managementRole && item.fullName === row?.["name"]);
    values["signer_type"] = signerType;
    values["signer_personnel_id"] = person?.id ?? "";
    const linkedJournal = signerType === "manager"
      ? data.journals.find((journal) => journal.manager_name === row?.["name"])
      : signerType === "finance" ? data.journals.find((journal) => journal.finance_name === row?.["name"]) : undefined;
    values["journal_id"] = linkedJournal?.id ?? data.journals[0]?.id ?? "";
    values["qr_mode"] = "dynamic";
  }
  if (page === "ai-settings") {
    values["base_url"] ||= "";
    values["selected_model"] = typeof row?.["selected_model"] === "string" ? row["selected_model"] : "";
    values["status"] ||= "Active";
  }
  if (page === "settings") {
    for (const key of Object.keys(settings)) values[key] ||= settings[key as keyof typeof settings];
  }
  return values;
}

function fieldsHaveFile(page: PageKey): boolean {
  return page === "articles" || page === "templates" || page === "journals";
}

function formatCell(key: string, value: unknown): React.ReactNode {
  if (key === "total_amount" || key === "remaining_amount" || key === "default_apc" || key === "amount" || key === "estimated_cost_idr") {
    return formatIdr(typeof value === "number" ? value : Number(value ?? 0));
  }
  if (key === "status") {
    const status = valueAsText(value);
    const tone = ["Paid", "Approved", "Published", "Verified", "Active"].includes(status)
      ? "border-success/30 bg-success/10 text-success"
      : ["Rejected", "Revoked", "Cancelled"].includes(status)
        ? "border-destructive/30 bg-destructive/10 text-destructive"
        : "border-warning/40 bg-warning/15 text-warning-foreground";
    return <Badge variant="outline" className={cn("whitespace-nowrap", tone)}>{status}</Badge>;
  }
  if (key === "active") return value === true ? "Aktif" : "Nonaktif";
  if (key === "created_at" || key === "updated_at" || key === "timestamp" || key === "deleted_at") {
    const date = typeof value === "string" ? new Date(value) : null;
    return date && !Number.isNaN(date.getTime()) ? date.toLocaleString("id-ID") : "—";
  }
  return valueAsText(value);
}

function rowLabel(page: PageKey, row: DisplayRow): string {
  if (page === "articles" || page === "archive") return valueAsText(row["title"]);
  if (page === "loa") return valueAsText(row["loa_number"]);
  if (page === "invoices") return valueAsText(row["invoice_number"]);
  if (page === "journals") return valueAsText(row["name"]);
  if (page === "templates") return valueAsText(row["name"]);
  if (page === "reviewers" || page === "signatures") return valueAsText(row["name"]);
  return getRowId(row);
}

function idFor(prefix: string): string {
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${Date.now().toString().slice(-6)}`;
}

function safeFileName(name: string): string {
  return name.replace(/[^A-Za-z0-9._-]/g, "_").slice(-120) || "document";
}

function isJsonRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function JournalDesk({ data }: { data: JournalWorkspaceData }) {
  const [activePage, setActivePage] = useState<PageKey>("dashboard");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<DisplayRow | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [authors, setAuthors] = useState<AuthorDraft[]>([]);
  const [templateItems, setTemplateItems] = useState(() => readManualTemplateItems("review"));
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DisplayRow | null>(null);
  const [previewRow, setPreviewRow] = useState<DisplayRow | null>(null);
  const [reviewPreviewError, setReviewPreviewError] = useState("");
  const [reviewPreviewDate, setReviewPreviewDate] = useState("");
  const [articleDetail, setArticleDetail] = useState<DisplayRow | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [reviewArticleId, setReviewArticleId] = useState(data.articles[0]?.id ?? "");
  const [reviewerRole, setReviewerRole] = useState<ReviewSignatureRole>("reviewer_1");
  const [reviewerName, setReviewerName] = useState(data.reviewers[0]?.name ?? "");
  const [apiKey, setApiKey] = useState("");
  const [providerId,setProviderId] = useState(data.aiProviders.find(p=>p.status==="Active")?.id ?? "");
  const [reviewDate, setReviewDate] = useState("");
  const [reviewDepth, setReviewDepth] = useState("deep");
  const [reviewLanguage, setReviewLanguage] = useState("id");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: personnel = [] } = useQuery({
    queryKey: ["team-personnel"],
    queryFn: () => getPersonnel(),
  });

  const pageMeta = PAGE_META[activePage];
  const currentRows = useMemo(() => rowsForPage(activePage, data), [activePage, data]);
  const filteredRows = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term) return currentRows;
    return currentRows.filter((row) =>
      Object.values(row).some((value) => valueAsText(value).toLocaleLowerCase().includes(term)),
    );
  }, [currentRows, search]);

  const showNotice = (kind: Notice["kind"], text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => setNotice(null), 4200);
  };

  const refreshWorkspace = async () => {
    await queryClient.invalidateQueries({ queryKey: ["journal-workspace"] });
  };

  const writeAudit = async (action: string) => {
    const { data: userData } = await supabase.auth.getUser();
    const { error } = await supabase.from("audit_logs").insert({
      action,
      user_id: userData.user?.id ?? null,
      user_name: userData.user?.email ?? "Journal team member",
    });
    if (error) console.error("Activity record could not be saved.", error);
  };

  const openNew = (page: PageKey = activePage) => {
    setActivePage(page);
    setEditingRow(null);
    setFormValues(initialValues(page, data, undefined, personnel));
    if (page === "articles") setAuthors(authorDrafts(undefined));
    if (page === "templates") setTemplateItems(readManualTemplateItems("review"));
    setSelectedFile(null);
    setFormOpen(true);
  };

  const openEdit = (row: DisplayRow) => {
    setEditingRow(row["builtin"] ? null : row);
    setFormValues(initialValues(activePage, data, row, personnel));
    if (activePage === "articles") setAuthors(authorDrafts(row["authors"]));
    if (activePage === "templates") {
      const stored = isObject(row["fields"]) ? row["fields"]["manualDocument"] : undefined;
      setTemplateItems(readManualTemplateItems(row["type"], isObject(stored) ? stored : {}));
    }
    setSelectedFile(null);
    setFormOpen(true);
  };

  const closeForm = (open: boolean) => {
    setFormOpen(open);
    if (!open) {
      setApiKey("");
      setEditingRow(null);
      setSelectedFile(null);
    }
  };

  const uploadFile = async (bucket: "manuscripts" | "templates" | "journal-logos", id: string, file: File) => {
    const path = `${id}/${Date.now()}-${safeFileName(file.name)}`;
    const options = file.type ? { upsert: false, contentType: file.type } : { upsert: false };
    const { error } = await supabase.storage.from(bucket).upload(path, file, options);
    if (error) {
      console.error("Storage upload failed (" + bucket + "/" + path + "):", error);
      const message = error.message || "Periksa izin penyimpanan dan ukuran berkas.";
      if (message.toLowerCase().includes("bucket") || message.toLowerCase().includes("not found")) {
        throw new Error('Bucket penyimpanan "' + bucket + '" tidak ditemukan. Pastikan bucket tersebut tersedia di penyimpanan aplikasi.');
      }
      throw new Error("Berkas gagal diunggah: " + message);
    }
    return path;
  };

  const openPrivateFile = async (bucket: "manuscripts" | "templates", path: string) => {
    const previewWindow = window.open("about:blank", "_blank");
    if (!previewWindow) {
      showNotice("error", "Izinkan tab baru untuk membuka berkas privat.");
      return;
    }
    previewWindow.opener = null;
    try {
      const { data: signedFile, error } = await supabase.storage.from(bucket).createSignedUrl(path, 120);
      if (error || !signedFile?.signedUrl) throw new Error("Tautan berkas tidak dapat dibuat.");
      previewWindow.location.replace(signedFile.signedUrl);
    } catch (error) {
      previewWindow.close();
      showNotice("error", error instanceof Error ? error.message : "Berkas privat tidak dapat dibuka.");
    }
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    const value = (key: string) => formValues[key]?.trim() ?? "";
    const rowId = editingRow ? getRowId(editingRow) : "";
    try {
      if (activePage === "articles") {
        if (!authors.length || authors.some((author) => !author.name.trim()))
          throw new Error("Isi nama lengkap setiap penulis.");
        if (authors.filter((author) => author.corresponding).length !== 1 ||
          !authors.find((author) => author.corresponding)?.email.trim())
          throw new Error("Pilih satu penulis korespondensi dan isi emailnya.");
        const id = rowId || idFor("ART");
        let versions: Json = (editingRow?.["versions"] as Json | undefined) ?? [];
        if (selectedFile) {
          const storagePath = await uploadFile("manuscripts", id, selectedFile);
          const existingVersions = Array.isArray(versions) ? versions : [];
          versions = [
            ...existingVersions,
            {
              filename: selectedFile.name,
              storagePath,
              uploadedAt: new Date().toISOString(),
              sizeKb: Math.round(selectedFile.size / 1024),
            },
          ];
        }
        const savedAuthors: Json = authors.map((author, index) => ({
          ...author.source,
          name: author.name.trim(),
          email: author.email.trim(),
          affiliation: author.affiliation.trim(),
          order: index + 1,
          corresponding: author.corresponding,
        }));
        const payload = {
          title: value("title"),
          authors: savedAuthors,
          abstract: value("abstract") || null,
          journal_id: value("journal_id") && value("journal_id") !== "none" ? value("journal_id") : null,
          status: value("status") || "Submitted",
          submission_date: typeof editingRow?.["submission_date"] === "string" ? editingRow["submission_date"] : new Date().toISOString().slice(0, 10),
          versions,
        };
        if (editingRow) {
          const { error } = await supabase.from("articles").update(payload).eq("id", id);
          if (error) throw new Error("Artikel tidak dapat diperbarui.");
        } else {
          const { error } = await supabase.from("articles").insert({ id, ...payload });
          if (error) throw new Error("Artikel tidak dapat disimpan.");
        }
      } else if (activePage === "journals") {
        const journalId = rowId || crypto.randomUUID();
        if (selectedFile && (!["image/png", "image/jpeg", "image/webp"].includes(selectedFile.type) || selectedFile.size > 5 * 1024 * 1024)) {
          throw new Error("Logo harus berupa PNG, JPG, atau WebP dengan ukuran maksimal 5 MB.");
        }
        const payload = {
          name: value("name"),
          code: value("code").toUpperCase(),
          short_name: value("code").toUpperCase(),
          publisher: value("publisher") || null,
          email: value("email") || null,
          e_issn: value("e_issn") || null,
          p_issn: value("p_issn") || null,
          default_apc: Number(value("default_apc") || 0),
          manager_name: value("manager_name") || null,
          address: value("address") || null,
          website: value("website") || null,
          phone: value("phone") || null,
          finance_name: value("finance_name") || null,
          bank_info: value("bank_info") || null,
        };
        if (editingRow) {
          const { error } = await supabase.from("journals").update(payload).eq("id", journalId);
          if (error) throw new Error("Jurnal tidak dapat diperbarui. Periksa kode jurnal.");
        } else {
          const { error } = await supabase.from("journals").insert({ id: journalId, ...payload });
          if (error) throw new Error("Jurnal tidak dapat disimpan. Periksa kode jurnal.");
        }
        if (selectedFile) {
          const storagePath = await uploadFile("journal-logos", journalId, selectedFile);
          const { error } = await supabase.from("system_settings").upsert({
            key: `journal_logo:${journalId}`,
            value: { storagePath, filename: selectedFile.name, updatedAt: new Date().toISOString() },
          });
          if (error) {
            const { error: cleanupError } = await supabase.storage.from("journal-logos").remove([storagePath]);
            if (cleanupError) console.error("Unreferenced journal logo could not be removed.", cleanupError);
            throw new Error("Logo jurnal sudah diunggah, tetapi referensinya tidak dapat disimpan.");
          }
        }
      } else if (activePage === "reviewers") {
        const payload = {
          name: value("name"),
          email: value("email"),
          title: value("title") || null,
          affiliation: value("affiliation") || null,
          expertise: value("expertise") || null,
          active: true,
        };
        const result = editingRow
          ? await supabase.from("reviewers").update(payload).eq("id", rowId)
          : await supabase.from("reviewers").insert(payload);
        if (result.error) throw new Error("Data reviewer tidak dapat disimpan.");
      } else if (activePage === "templates") {
        const id = rowId || crypto.randomUUID();
        let filePath = typeof editingRow?.["file_url"] === "string" ? editingRow["file_url"] : null;
        const manual = value("template_mode") === "manual";
        const newFile = selectedFile;
        if (manual && newFile && !/\.pdf$/i.test(newFile.name)) {
          throw new Error("Berkas acuan untuk template manual harus berformat PDF.");
        }
        if (!manual && !newFile && !filePath) throw new Error("Pilih berkas template untuk diunggah.");
        const previousFields = editingRow?.["fields"];
        const fields = isJsonRecord(previousFields) ? { ...previousFields } as Record<string, Json> : {};
        if (manual) {
          const type = value("type");
          const previousDocument = fields["manualDocument"];
          const document: Record<string, Json> = Object.fromEntries(manualTemplateFields(type).map(
            ({ key }) => [key, value(`template_${key}`)],
          ));
          if (type === "review" || type === "loa") {
            document["questions"] = templateItems.questions.map((question) => question.trim()).filter(Boolean);
          }
          if (type === "invoice") {
            const items = templateItems.invoiceItems;
            if (!items.length || items.some((item) => !item.description.trim()))
              throw new Error("Isi sekurang-kurangnya satu uraian biaya invoice.");
            if (items.some(({ quantity, unitPrice }) => !Number.isSafeInteger(Number(quantity)) ||
              Number(quantity) < 1 || !Number.isSafeInteger(Number(unitPrice)) || Number(unitPrice) < 0) ||
              !Number.isSafeInteger(invoiceTotal(items)))
              throw new Error("Periksa jumlah dan harga satuan. Gunakan bilangan bulat yang valid.");
            document["invoiceItems"] = items.map((item) => ({ ...item, description: item.description.trim() }));
            if (items.every((item) => item.unitPrice === "") && isObject(previousDocument) &&
              typeof previousDocument["detail2"] === "string") document["detail2"] = previousDocument["detail2"];
          }
          fields["manualDocument"] = document;
        } else {
          delete fields["manualDocument"];
        }
        if (newFile) filePath = await uploadFile("templates", id, newFile);
        const payload = {
          fields,
          name: value("name"),
          type: value("type") || "review",
          version: value("version") || "1.0",
          filename: newFile?.name ?? (typeof editingRow?.["filename"] === "string" ? editingRow["filename"] : null),
          file_url: filePath,
          journal_id: value("journal_id") || null,
          active: value("active") === "active",
        };
        const result = editingRow
          ? await supabase.from("templates").update(payload).eq("id", id)
          : await supabase.from("templates").insert({ id, ...payload });
        if (result.error) throw new Error("Template tidak dapat disimpan.");
      } else if (activePage === "loa") {
        const article = data.articles.find((item) => item.id === value("article_id"));
        const journal = loaJournal(data.journals, article?.journal_id);
        const sameArticle = editingRow && (editingRow["article_id"] ?? null) === (article?.id ?? null);
        const issued = sameArticle ? editingRow : undefined;
        const signature = loaSignatory(journal, issued);
        if (!issued && !journal) throw new Error("Pilih artikel yang terhubung ke jurnal untuk menentukan Journal Manager.");
        if (!signature) throw new Error("Isi nama Journal Manager pada pengaturan jurnal sebelum menerbitkan LoA.");
        const id = rowId || idFor("LOA");
        const sequence = String(data.loaDocuments.length + 1).padStart(3, "0");
        const currentYear = new Date().getFullYear();
        const payload = {
          article_id: article?.id ?? null,
          ...signature,
          title: article?.title ?? "",
          authors_text: article ? readArticleAuthors(article.authors).map((author) => author.name).filter(Boolean).join(", ") : "",
          journal_name: typeof issued?.["journal_name"] === "string" ? issued["journal_name"] : journal?.name ?? null,
          volume: value("volume").trim() || article?.volume || journal?.volume || null,
          issue: value("issue").trim() || article?.issue || journal?.issue || null,
          year: article?.year ?? String(currentYear),
          date: value("date") || new Date().toISOString().slice(0, 10),
          loa_number: value("loa_number") || `${sequence}/LOA/${journal?.code ?? "JRN"}/${currentYear}`,
          verification_token: typeof editingRow?.["verification_token"] === "string" ? editingRow["verification_token"] : crypto.randomUUID(),
          status: typeof editingRow?.["status"] === "string" ? editingRow["status"] : "Approved",
        };
        const result = editingRow
          ? await supabase.from("loa_documents").update(payload).eq("id", id)
          : await supabase.from("loa_documents").insert({ id, ...payload });
        if (result.error) throw new Error("Surat LoA tidak dapat disimpan.");
        const doi = value("doi").trim();
        if (article && doi) {
          const previousMetadata = isObject(article.extracted_metadata) ? article.extracted_metadata : {};
          const { error: metadataError } = await supabase.from("articles").update({
            extracted_metadata: { ...previousMetadata, doi },
          }).eq("id", article.id);
          if (metadataError) throw new Error("LoA tersimpan, tetapi DOI gagal diperbarui pada metadata artikel.");
        }
      } else if (activePage === "invoices") {
        const article = data.articles.find((item) => item.id === value("article_id"));
        const journal = data.journals.find((item) => item.id === article?.journal_id) ?? data.journals[0];
        if (!editingRow && !journal?.finance_name?.trim()) {
          throw new Error("Tetapkan akun dengan peran Keuangan pada Manajemen Peran sebelum menerbitkan invoice.");
        }
        const amount = Number(value("total_amount"));
        if (!Number.isFinite(amount) || amount <= 0) throw new Error("Nominal APC harus lebih dari nol.");
        const id = rowId || idFor("INV");
        const currentYear = new Date().getFullYear();
        const seq = String(data.invoices.length + 1).padStart(4, "0");
        const dueDate = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
        const paidAmount = editingRow && typeof editingRow["paid_amount"] === "number" ? editingRow["paid_amount"] : 0;
        const remainingAmount = Math.max(0, amount - paidAmount);
        const previousTax = typeof editingRow?.["tax"] === "number" ? editingRow["tax"] : 0;
        const previousDiscount = typeof editingRow?.["discount"] === "number" ? editingRow["discount"] : 0;
        const subtotal = editingRow?.["total_amount"] === amount && typeof editingRow["subtotal"] === "number"
          ? editingRow["subtotal"] : amount - previousTax + previousDiscount;
        if (subtotal < 0) throw new Error("Nominal tagihan tidak dapat lebih kecil dari pajak setelah potongan.");
        const payload = {
          article_id: article?.id ?? null,
          invoice_number: value("invoice_number") || `INV/${currentYear}/${seq}`,
          bill_to: article ? getCorrespondingAuthor(article.authors).name : "",
          email: article ? getCorrespondingAuthor(article.authors).email : null,
          title: article?.title ?? "",
          journal_name: journal?.name ?? "Journal",
          issue_date: typeof editingRow?.["issue_date"] === "string" ? editingRow["issue_date"] : new Date().toISOString().slice(0, 10),
          due_date: typeof editingRow?.["due_date"] === "string" ? editingRow["due_date"] : dueDate,
          currency: "IDR",
          bank_info: value("bank_info") || journal?.bank_info || null,
          items: invoiceItemsWithSignatory(editingRow?.["items"], subtotal,
            editingRow?.["total_amount"] === amount ? subtotal : undefined, {
            invoice_signer: journal?.finance_name || (editingRow ? invoiceSigner(editingRow["items"]) : undefined) || "Tim keuangan",
            invoice_city: value("invoice_city"),
            invoice_signer_role: "Keuangan",
            invoice_indexes: value("invoice_indexes"),
          }),
          subtotal,
          total_amount: amount,
          paid_amount: paidAmount,
          remaining_amount: remainingAmount,
          status: editingRow?.["status"] === "Cancelled" ? "Cancelled" :
            remainingAmount === 0 ? "Paid" : paidAmount > 0 ? "Partially Paid" : "Unpaid",
        };
        const result = editingRow
          ? await supabase.from("invoices").update(payload).eq("id", id)
          : await supabase.from("invoices").insert({ id, ...payload });
        if (result.error) throw new Error("Invoice tidak dapat disimpan.");
      } else if (activePage === "payments") {
        const amount = Number(value("amount"));
        if (!Number.isFinite(amount) || amount <= 0) throw new Error("Nominal pembayaran harus lebih dari nol.");
        const { error } = await supabase.rpc("record_payment", {
          _invoice_id: value("invoice_id"),
          _amount: amount,
          ...(value("method") ? { _method: value("method") } : {}),
          ...(value("sender_name") ? { _sender_name: value("sender_name") } : {}),
          ...(value("ref_number") ? { _ref_number: value("ref_number") } : {}),
          ...(value("notes") ? { _notes: value("notes") } : {}),
        });
        if (error) throw new Error("Pembayaran tidak dapat dicatat. Periksa invoice dan nominalnya.");
      } else if (activePage === "signatures") {
        const signerType = value("signer_type");
        const managementRole = signerType === "manager" ? "editor" : signerType === "finance" ? "finance" : "reviewer";
        const person = personnel.find((item) => item.id === value("signer_personnel_id") && item.role === managementRole);
        if (!person) throw new Error("Pilih nama penandatangan yang sudah terdaftar pada Manajemen Peran.");
        let payload: TablesInsert<"signatories">;
        if (signerType === "reviewer") {
          const reviewer = data.reviewers.find((item) => item.id === person.id);
          payload = reviewer
            ? signatoryFromReviewer(reviewer)
            : { reviewer_id: null, name: person.fullName, role: person.title || "Reviewer", affiliation: null, qr_mode: "dynamic", active: true };
        } else {
          const journal = data.journals.find((item) => item.id === value("journal_id"));
          if (!journal) throw new Error("Pilih jurnal untuk penandatangan.");
          const roleLabel = signerType === "manager" ? "Journal Manager" : "Keuangan";
          const journalUpdate = signerType === "manager"
            ? await supabase.from("journals").update({ manager_name: person.fullName }).eq("id", journal.id)
            : await supabase.from("journals").update({ finance_name: person.fullName }).eq("id", journal.id);
          if (journalUpdate.error) throw new Error("Nama penandatangan jurnal tidak dapat diperbarui.");
          payload = { reviewer_id: null, name: person.fullName, role: roleLabel, affiliation: journal.publisher, qr_mode: "dynamic", active: true };
        }
        const result = editingRow
          ? await supabase.from("signatories").update(payload).eq("id", rowId)
          : await supabase.from("signatories").insert(payload);
        if (result.error) throw new Error("Data penandatangan tidak dapat disimpan.");
      } else if (activePage === "ai-settings") {
        await saveProvider({ data: {
          ...(rowId ? {id:rowId} : {}), name:value("name"), base:value("base_url"), key:apiKey,
          model:value("selected_model"),status:value("status")==="Active"?"Active":"Inactive"
        }});
        setApiKey("");
      } else if (activePage === "settings") {
        const valueObject = {
          appName: value("appName"),
          appSubtitle: value("appSubtitle"),
          timezone: value("timezone"),
          currency: value("currency"),
          numberingFormatLoa: value("numberingFormatLoa"),
          numberingFormatInv: value("numberingFormatInv"),
          numberingFormatArt: value("numberingFormatArt"),
        };
        const { error } = await supabase.from("system_settings").upsert({
          key: "general",
          value: valueObject,
          updated_at: new Date().toISOString(),
        });
        if (error) throw new Error("Pengaturan tidak dapat disimpan.");
      }

      await writeAudit(`${editingRow ? "Memperbarui" : "Menambahkan"} ${pageMeta.title.toLocaleLowerCase()}`);
      await refreshWorkspace();
      closeForm(false);
      showNotice("success", `${pageMeta.title} berhasil disimpan.`);
    } catch (error) {
      console.error("Journal record could not be saved.", error);
      showNotice("error", error instanceof Error ? error.message : "Data tidak dapat disimpan. Coba lagi.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const id = getRowId(deleteTarget);
    setBusy(true);
    try {
      let error: { message: string } | null = null;
      switch (activePage) {
        case "articles":
        case "archive":
          ({ error } = await supabase.from("articles").delete().eq("id", id));
          break;
        case "loa":
          ({ error } = await supabase.from("loa_documents").delete().eq("id", id));
          break;
        case "invoices":
          ({ error } = await supabase.from("invoices").delete().eq("id", id));
          break;
        case "journals":
          ({ error } = await supabase.from("journals").delete().eq("id", id));
          break;
        case "templates":
          ({ error } = await supabase.from("templates").delete().eq("id", id));
          break;
        case "reviewers":
          ({ error } = await supabase.from("reviewers").delete().eq("id", id));
          break;
        case "signatures":
          ({ error } = await supabase.from("signatories").delete().eq("id", id));
          break;
        case "ai-settings":
          await deleteProvider({data:{id}});
          break;
        default:
          break;
      }
      if (error) throw new Error("Data tidak dapat dihapus.");
      await writeAudit(`Menghapus ${pageMeta.title.toLocaleLowerCase()}: ${rowLabel(activePage, deleteTarget)}`);
      await refreshWorkspace();
      setDeleteTarget(null);
      showNotice("success", "Data berhasil dihapus.");
    } catch (error) {
      console.error("Journal record could not be deleted.", error);
      showNotice("error", error instanceof Error ? error.message : "Data tidak dapat dihapus.");
    } finally {
      setBusy(false);
    }
  };

  const createReviewDraft = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const article = data.articles.find((item) => item.id === reviewArticleId);
    if (!article) {
      showNotice("error", "Tambahkan artikel terlebih dahulu untuk menyiapkan draf review.");
      return;
    }
    setBusy(true);
    try {
      const { itemCount, usageNotice } = await draftFromProvider({
        data: {
          articleId: article.id,
          providerId,
          depth: reviewDepth as "light" | "moderate" | "deep",
          language: reviewLanguage as "id" | "en",
          reviewerRole,
          reviewerName,
          ...(reviewDate ? { reviewDate } : {}),
        },
      });
      await writeAudit(`Menyiapkan draf review untuk ${article.id}`);
      await refreshWorkspace();
      showNotice("success", [`Draf tersimpan. ${itemCount} pertanyaan sudah diberi nilai dan keterangan.`, usageNotice].filter(Boolean).join(" "));
    } catch (error) {
      console.error("Review draft could not be saved.", error);
      showNotice("error", error instanceof Error ? error.message : "Draf review tidak dapat disimpan.");
    } finally {
      setBusy(false);
    }
  };

  const approveReview = async (id: string) => {
    setBusy(true);
    setReviewPreviewError("");
    try {
      const approved = await approveReviewForExport({ data: { id } });
      setPreviewRow((row) => row && getRowId(row) === id ? { ...row, ...approved } : row);
      await refreshWorkspace();
      showNotice("success", "Review disahkan dan dapat diekspor dengan QR.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Review tidak dapat disahkan.";
      setReviewPreviewError(message);
      showNotice("error", message);
    } finally {
      setBusy(false);
    }
  };

  const saveReviewDetails = async (id: string, details: { recommendation?: ReviewRecommendation; reviewDate?: string }) => {
    setBusy(true);
    setReviewPreviewError("");
    try {
      const saved = await saveReviewDocumentDetails({ data: { id, ...details } });
      setPreviewRow((row) => row && getRowId(row) === id ? { ...row, ...saved } : row);
      await refreshWorkspace();
    } catch (error) {
      setReviewPreviewError(error instanceof Error ? error.message : "Perubahan dokumen tidak dapat disimpan.");
    } finally {
      setBusy(false);
    }
  };

  const downloadBackup = async () => {
    setBusy(true);
    try {
      const tables = [
        "journals", "articles", "reviewers", "templates", "reviews", "loa_documents",
        "invoices", "payments", "signatories", "ai_providers", "ai_usage_logs",
        "system_settings", "audit_logs", "recycle_bin",
      ] as const;
      const exportedData: Record<string, unknown> = {};
      const tableCounts: Record<string, number> = {};
      const pageSize = 1000;

      // PostgREST normally limits responses to 1,000 rows. Page every table so
      // older records are not silently omitted from the backup.
      for (const table of tables) {
        const allRows: unknown[] = [];
        let offset = 0;
        const sortColumn = table === "system_settings"
          ? "key"
          : table === "audit_logs"
            ? "timestamp"
            : table === "recycle_bin"
              ? "deleted_at"
              : "id";
        while (true) {
          const { data: rows, error } = await supabase
            .from(table)
            .select("*")
            .order(sortColumn, { ascending: true })
            .range(offset, offset + pageSize - 1);
          if (error) throw new Error(`Tabel ${table} gagal dicadangkan: ${error.message}`);
          const page = rows ?? [];
          allRows.push(...page);
          if (page.length < pageSize) break;
          offset += pageSize;
        }
        exportedData[table] = allRows;
        tableCounts[table] = allRows.length;
      }

      // Keep account mapping information, but never export passwords or tokens.
      const { data: authResult } = await supabase.auth.getUser();
      const currentUser = authResult.user;
      if (currentUser) {
        exportedData["backup_account"] = {
          id: currentUser.id,
          email: currentUser.email ?? null,
          created_at: currentUser.created_at ?? null,
        };
        const { data: profile } = await supabase.from("profiles").select("*").eq("user_id", currentUser.id).maybeSingle();
        if (profile) exportedData["current_profile"] = profile;
        const { data: roles } = await supabase.from("user_roles").select("*").eq("user_id", currentUser.id);
        if (roles) exportedData["current_user_roles"] = roles;
      }

      const exportedAt = new Date().toISOString();
      const databaseBackup = {
        format: "legal-advice-jm-backup",
        version: 2,
        exportedAt,
        scope: "authenticated-user-readable-records",
        tableCounts,
        data: exportedData,
        notes: [
          "Only records readable by the signed-in account under current database policies are included.",
          "Authentication passwords, refresh tokens, and service secrets are never exported.",
          "Storage files are provided separately in the companion ZIP archive.",
        ],
      };
      const databaseText = JSON.stringify(databaseBackup, null, 2);
      const databaseUrl = URL.createObjectURL(new Blob([databaseText], { type: "application/json" }));
      const databaseLink = document.createElement("a");
      databaseLink.href = databaseUrl;
      databaseLink.download = `jurnaldesk-database-${exportedAt.slice(0, 10)}.json`;
      document.body.appendChild(databaseLink);
      databaseLink.click();
      databaseLink.remove();
      window.setTimeout(() => URL.revokeObjectURL(databaseUrl), 1500);

      // Download original files from every bucket used by this application.
      const bucketNames = ["journal-logos", "manuscripts", "templates", "signatures", "watermarks", "backups"] as const;
      const archiveFiles: ZipFileEntry[] = [];
      const storageManifest: { bucket: string; path: string; size_bytes: number; content_type: string | null }[] = [];
      const listFolder = async (bucket: typeof bucketNames[number], prefix = ""): Promise<void> => {
        let offset = 0;
        while (true) {
          const { data: objects, error } = await supabase.storage.from(bucket).list(prefix, {
            limit: 100,
            offset,
            sortBy: { column: "name", order: "asc" },
          });
          if (error) throw new Error(`Daftar berkas bucket ${bucket} gagal dibaca: ${error.message}`);
          const entries = objects ?? [];
          for (const entry of entries) {
            const objectPath = prefix ? `${prefix}/${entry.name}` : entry.name;
            if (entry.id == null && !entry.metadata) {
              await listFolder(bucket, objectPath);
              continue;
            }
            const { data: blob, error: downloadError } = await supabase.storage.from(bucket).download(objectPath);
            if (downloadError) throw new Error(`Berkas ${bucket}/${objectPath} gagal diunduh: ${downloadError.message}`);
            const bytes = new Uint8Array(await blob.arrayBuffer());
            archiveFiles.push({ path: `storage/${bucket}/${objectPath}`, data: bytes });
            storageManifest.push({
              bucket,
              path: objectPath,
              size_bytes: bytes.byteLength,
              content_type: blob.type || null,
            });
          }
          if (entries.length < 100) break;
          offset += 100;
        }
      };

      for (const bucket of bucketNames) await listFolder(bucket);
      const manifest = {
        format: "legal-advice-jm-storage-backup",
        version: 1,
        exportedAt,
        bucketNames,
        objectCount: storageManifest.length,
        objects: storageManifest,
      };
      archiveFiles.unshift({
        path: "storage-manifest.json",
        data: new TextEncoder().encode(JSON.stringify(manifest, null, 2)),
      });
      const storageBlob = createZipBlob(archiveFiles);
      const storageUrl = URL.createObjectURL(storageBlob);
      const storageLink = document.createElement("a");
      storageLink.href = storageUrl;
      storageLink.download = `jurnaldesk-storage-${exportedAt.slice(0, 10)}.zip`;
      document.body.appendChild(storageLink);
      storageLink.click();
      storageLink.remove();
      window.setTimeout(() => URL.revokeObjectURL(storageUrl), 3000);

      showNotice("success", `Backup selesai: ${Object.values(tableCounts).reduce((sum, count) => sum + count, 0)} baris data dan ${storageManifest.length} file Storage. Simpan kedua berkas di tempat aman.`);
    } catch (error) {
      console.error("Backup could not be created.", error);
      showNotice("error", error instanceof Error ? error.message : "Backup tidak lengkap. Periksa izin akses dan coba lagi.");
    } finally {
      setBusy(false);
    }
  };

  const restoreBackup = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!isJsonRecord(parsed) || parsed["format"] !== "legal-advice-jm-backup" || !isJsonRecord(parsed["data"])) {
        throw new Error("Format berkas cadangan tidak sesuai.");
      }
      const backupData = parsed["data"];
      const order = [
        "journals", "articles", "reviewers", "templates", "reviews", "loa_documents",
        "invoices", "payments", "signatories", "ai_providers", "ai_usage_logs",
        "system_settings", "audit_logs", "recycle_bin",
      ] as const;
      for (const table of order) {
        const entries = backupData[table];
        if (!Array.isArray(entries) || entries.length === 0) continue;
        const rows = entries.filter(isJsonRecord);
        let error: { message: string } | null = null;
        switch (table) {
          case "journals": ({ error } = await supabase.from("journals").upsert(rows as TablesInsert<"journals">[])); break;
          case "articles": ({ error } = await supabase.from("articles").upsert(rows as TablesInsert<"articles">[])); break;
          case "reviewers": ({ error } = await supabase.from("reviewers").upsert(rows as TablesInsert<"reviewers">[])); break;
          case "templates": ({ error } = await supabase.from("templates").upsert(rows as TablesInsert<"templates">[])); break;
          case "reviews": ({ error } = await supabase.from("reviews").upsert(rows as TablesInsert<"reviews">[])); break;
          case "loa_documents": ({ error } = await supabase.from("loa_documents").upsert(rows as TablesInsert<"loa_documents">[])); break;
          case "invoices": ({ error } = await supabase.from("invoices").upsert(rows as TablesInsert<"invoices">[])); break;
          case "payments": ({ error } = await supabase.from("payments").upsert(rows as TablesInsert<"payments">[])); break;
          case "signatories": ({ error } = await supabase.from("signatories").upsert(rows as TablesInsert<"signatories">[])); break;
          case "ai_providers": ({ error } = await supabase.from("ai_providers").upsert(rows as TablesInsert<"ai_providers">[])); break;
          case "ai_usage_logs": ({ error } = await supabase.from("ai_usage_logs").upsert(rows as TablesInsert<"ai_usage_logs">[])); break;
          case "system_settings": ({ error } = await supabase.from("system_settings").upsert(rows as TablesInsert<"system_settings">[])); break;
          case "audit_logs": ({ error } = await supabase.from("audit_logs").upsert(rows as TablesInsert<"audit_logs">[])); break;
          case "recycle_bin": ({ error } = await supabase.from("recycle_bin").upsert(rows as TablesInsert<"recycle_bin">[])); break;
        }
        if (error) throw new Error(`Data ${table} tidak dapat dipulihkan.`);
      }
      await refreshWorkspace();
      showNotice("success", "Pemulihan cadangan selesai.");
    } catch (error) {
      console.error("Backup could not be restored.", error);
      showNotice("error", error instanceof Error ? error.message : "Berkas cadangan tidak dapat dipulihkan.");
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    const { error } = await supabase.auth.signOut();
    if (error) {
      showNotice("error", "Sesi tidak dapat ditutup. Coba lagi.");
      return;
    }
    await navigate({ to: "/", replace: true });
  };

  const reviewExportArticle = activePage === "ai-review"
    ? data.articles.find((article) => article.id === previewRow?.["article_id"])
    : undefined;
  const reviewExportJournal = data.journals.find((journal) => journal.id === reviewExportArticle?.journal_id);
  const loaFormArticle = activePage === "loa"
    ? data.articles.find((article) => article.id === formValues["article_id"])
    : undefined;
  const loaFormJournal = activePage === "loa" ? loaJournal(data.journals, loaFormArticle?.journal_id) : undefined;
  const loaFormSignature = activePage === "loa"
    ? loaSignatory(loaFormJournal, editingRow && (editingRow["article_id"] ?? null) === (loaFormArticle?.id ?? null)
      ? editingRow : undefined)
    : undefined;
  const loaExportArticle = activePage === "loa"
    ? data.articles.find((article) => article.id === previewRow?.["article_id"])
    : undefined;
  const templateReference = previewRow && activePage === "templates"
    ? templatePdfReference(previewRow["file_url"], previewRow["filename"])
    : undefined;
  const templateJournal = previewRow && activePage === "templates"
    ? data.journals.find((journal) => journal.id === previewRow["journal_id"]) ?? data.journals[0]
    : undefined;
  const activeArticle = articleDetail
    ? data.articles.find((article) => article.id === getRowId(articleDetail))
    : undefined;
  const currentPaymentInvoice: Invoice | undefined = data.invoices.find((invoice) => invoice.id === formValues["invoice_id"]);
  const previewPayment = currentPaymentInvoice && Number(formValues["amount"]) > 0
    ? calculateInvoicePayment(currentPaymentInvoice.total_amount, currentPaymentInvoice.paid_amount, Number(formValues["amount"]))
    : null;
  const currentAuthors = readArticleAuthors(activeArticle?.authors);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {mobileNavOpen && (
        <Button
          type="button"
          aria-label="Tutup menu"
          variant="ghost"
          className="fixed inset-0 z-30 block h-full w-full rounded-none bg-foreground/30 p-0 hover:bg-foreground/30 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        ><span className="sr-only">Tutup menu</span></Button>
      )}
      <aside className={cn(
        "fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-sidebar-border editorial-sidebar text-sidebar-foreground transition-transform duration-200 lg:translate-x-0",
        mobileNavOpen ? "translate-x-0" : "-translate-x-full",
      )}>
        <div className="flex h-20 items-center gap-3 border-b border-sidebar-border px-5">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
            <BookOpen className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">Legal Advice JM</p>
            <p className="mt-0.5 truncate text-xs text-sidebar-foreground/70">JurnalDesk AI</p>
          </div>
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Tutup menu" onClick={() => setMobileNavOpen(false)}>
            <X />
          </Button>
        </div>
        <nav className="sidebar-scrollbar flex-1 space-y-5 overflow-y-auto px-3 py-5">
          {NAV_GROUPS.map((group) => (
            <section key={group.title}>
              <p className="mb-2 px-3 text-[10px] font-semibold tracking-widest text-sidebar-foreground/55">{group.title}</p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const selected = activePage === item.id;
                  return (
                    <Button
                      key={item.id}
                      variant="ghost"
                      className={cn(
                        "h-10 w-full justify-start rounded-md px-3 text-xs font-medium text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                        selected && "bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary hover:text-sidebar-primary-foreground",
                      )}
                      onClick={() => { setActivePage(item.id); setSearch(""); setMobileNavOpen(false); }}
                    >
                      <Icon className="size-4" />
                      <span className="truncate">{item.label}</span>
                      {item.id === "articles" && data.articles.length > 0 && (
                        <span className="ml-auto text-[10px] opacity-70">{data.articles.length}</span>
                      )}
                    </Button>
                  );
                })}
              </div>
            </section>
          ))}
        </nav>
        <div className="border-t border-sidebar-border px-5 py-4">
          <div className="flex items-center gap-2 text-xs text-sidebar-foreground/75">
            <span className="size-2 rounded-full bg-success" />
            <span>Workspace terlindungi</span>
          </div>
          <p className="mt-2 text-[10px] text-sidebar-foreground/80">Akses data memerlukan akun yang terverifikasi.</p>
        </div>
      </aside>

      <div className="min-h-screen lg:pl-72">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur md:px-7">
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Buka menu" onClick={() => setMobileNavOpen(true)}>
            <Menu />
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-semibold md:text-base">{pageMeta.title}</h1>
            <p className="hidden text-xs text-muted-foreground sm:block">Legal Advice JM · JurnalDesk AI</p>
          </div>
          <div className="hidden w-64 items-center gap-2 rounded-md border bg-card px-3 md:flex">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Cari pada daftar"
              placeholder="Cari pada daftar ini"
              className="h-9 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            />
          </div>
          <div className="flex items-center gap-2 border-l pl-3">
            <div className="hidden max-w-36 text-right sm:block">
              <p className="truncate text-xs font-semibold">Editorial workspace</p>
              <p className="text-[10px] text-muted-foreground">Akun terverifikasi</p>
            </div>
            <Button variant="outline" size="sm" onClick={signOut} title="Keluar dari sesi">
              <LogOut className="size-4" />
              <span className="hidden sm:inline">Keluar</span>
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] px-4 py-6 md:px-7 md:py-8">
          {notice && (
            <div className={cn(
              "mb-5 flex items-center justify-between gap-3 rounded-md border px-4 py-3 text-sm",
              notice.kind === "success" ? "border-success/30 bg-success/10 text-success" : "border-destructive/30 bg-destructive/10 text-destructive",
            )} role="status">
              <span>{notice.text}</span>
              <Button variant="ghost" size="icon" aria-label="Tutup pemberitahuan" onClick={() => setNotice(null)}><X /></Button>
            </div>
          )}
          {activePage === "team" ? (
            <TeamManagement journals={data.journals} reviewerCount={data.reviewers.length} onManageReviewers={() => setActivePage("reviewers")} />
          ) : activePage === "dashboard" ? (
            <Dashboard data={data} onCreate={() => openNew("articles")} onNavigate={setActivePage} />
          ) : activePage === "ai-review" ? (
            <ReviewWorkspace
              data={data}
              articleId={reviewArticleId}
              setArticleId={setReviewArticleId}
              reviewerName={reviewerName}
              setReviewerName={setReviewerName}
              reviewerRole={reviewerRole}
              setReviewerRole={setReviewerRole}
              reviewDate={reviewDate}
              setReviewDate={setReviewDate}
              onPreview={(row) => {
                setReviewPreviewError("");
                setReviewPreviewDate(reviewDocumentDate(row["items"], row["created_at"]));
                setPreviewRow(row);
              }}
              onApprove={approveReview}
              depth={reviewDepth}
              setDepth={setReviewDepth}
              language={reviewLanguage}
              setLanguage={setReviewLanguage}
              busy={busy}
              providerId={providerId} setProviderId={setProviderId}
              onSubmit={createReviewDraft}
            />
          ) : activePage === "backup" ? (
            <BackupWorkspace
              busy={busy}
              onDownload={downloadBackup}
              onRestore={restoreBackup}
            />
          ) : activePage === "prompts" ? (
            <PromptWorkspace language={reviewLanguage} depth={reviewDepth} />
          ) : (
            <section>
              <div className="mb-5 flex flex-col gap-4 pb-5 sm:flex-row sm:items-end sm:justify-between">
                <div className="max-w-2xl">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-primary">Legal Advice JM</p>
                  <h2 className="text-2xl font-bold">{pageMeta.title}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">{pageMeta.description}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {activePage === "reviewers" && <Button variant="outline" onClick={() => setActivePage("team")}><Users className="mr-2 size-4" />Kembali ke Manajemen Peran</Button>}
                  <div className="flex w-full items-center gap-2 rounded-md border bg-card px-3 md:hidden">
                    <Search className="size-4 shrink-0 text-muted-foreground" />
                    <Input value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Cari pada daftar" placeholder="Cari pada daftar ini" className="h-9 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0" />
                  </div>
                  {pageMeta.canCreate && (
                    <Button onClick={() => openNew()} disabled={activePage === "payments" && data.invoices.length === 0}>
                      <Plus />
                      {activePage === "payments" ? "Catat pembayaran" : activePage === "articles" ? "Tambah artikel" : `Tambah ${pageMeta.title.toLocaleLowerCase()}`}
                    </Button>
                  )}
                </div>
              </div>

          {activePage === "payments" && data.invoices.length === 0 && (
                <p className="mb-4 text-sm text-muted-foreground">Buat invoice terlebih dahulu sebelum mencatat pembayaran.</p>
              )}
          {activePage === "signatures" && data.reviewers.length === 0 && (
            <p className="mb-4 text-sm text-muted-foreground">Belum ada reviewer. Anda tetap dapat menambahkan penandatangan Journal Manager atau Keuangan.</p>
          )}

              {activePage === "articles" && filteredRows.length > 0 && (
                <div className="mb-3 flex items-center gap-2 text-xs text-muted-foreground"><FileText className="size-4" />{filteredRows.length} naskah</div>
              )}
              <DataTable
                columns={pageMeta.columns}
                rows={filteredRows}
                search={search}
                page={activePage}
                canEdit={pageMeta.canEdit === true}
                canDelete={pageMeta.canDelete === true}
                onEdit={openEdit}
                onDelete={setDeleteTarget}
                onPreview={setPreviewRow}
                onArticleDetail={setArticleDetail}
                {...(pageMeta.canCreate ? { onCreate: () => openNew() } : {})}
              />
            </section>
          )}
        </main>
      </div>

      <Dialog open={formOpen} onOpenChange={closeForm}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingRow ? `Ubah ${pageMeta.title.toLocaleLowerCase()}` : `Tambah ${pageMeta.title.toLocaleLowerCase()}`}</DialogTitle>
            <DialogDescription>Isi data yang diperlukan untuk workspace jurnal.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            {(activePage === "ai-settings" || activePage === "templates" || activePage === "articles" || activePage === "loa") && notice?.kind==="error" && <p role="alert" className="text-sm text-destructive">{notice.text}</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              {fieldsForPage(activePage, data, personnel, formValues["signer_type"] ?? "reviewer")
                .filter((field) => activePage !== "signatures" || field.key === "signer_type" ||
                  field.key === "signer_personnel_id" ||
                  (field.key === "journal_id" && formValues["signer_type"] !== "reviewer"))
                .map((field) => (
                <div key={field.key} className={field.kind === "textarea" ? "sm:col-span-2" : ""}>
                  <Label htmlFor={`field-${field.key}`} className="mb-1.5 block text-xs font-semibold">{field.label}</Label>
                  {field.kind === "textarea" ? (
                    <Textarea
                      id={`field-${field.key}`}
                      value={formValues[field.key] ?? ""}
                      onChange={(event) => setFormValues((current) => ({ ...current, [field.key]: event.target.value }))}
                      placeholder={field.placeholder}
                      required={field.required ?? false}
                      rows={4}
                    />
                  ) : field.kind === "select" ? (
                    <Select value={formValues[field.key] || "none"} onValueChange={(selected) => {
                      if (activePage === "templates" && field.key === "type" && selected !== formValues["type"])
                        setTemplateItems(readManualTemplateItems(selected));
                      setFormValues((current) => {
                        const next = { ...current, [field.key]: selected === "none" ? "" : selected };
                        return next;
                      });
                    }}>
                      <SelectTrigger id={`field-${field.key}`}><SelectValue placeholder="Pilih salah satu" /></SelectTrigger>
                      <SelectContent>
                        {!field.required && <SelectItem value="none">Tidak ditentukan</SelectItem>}
                        {(field.options ?? []).map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
                        {(field.options ?? []).length === 0 && <SelectItem value="none">Belum tersedia</SelectItem>}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      id={`field-${field.key}`}
                      type={field.kind ?? "text"}
                      value={formValues[field.key] ?? ""}
                      onChange={(event) => {
                        const value = event.target.value;
                        setFormValues(current => ({ ...current, [field.key]: value, ...(field.key === "base_url" ? {selected_model:""} : {}) }));
                      }}
                      placeholder={field.placeholder}
                      required={field.required ?? false}
                      min={field.kind === "number" ? 0 : undefined}
                    />
                  )}
                </div>
              ))}
              {activePage==="ai-settings" && <ProviderModelFields id={editingRow?getRowId(editingRow):undefined}
                base={formValues["base_url"]??""} apiKey={apiKey} model={formValues["selected_model"]??""}
                onKey={setApiKey}
                onBase={base=>setFormValues(current=>({...current,base_url:base,selected_model:""}))}
                onModel={model=>setFormValues(current=>({...current,selected_model:model}))} />}
            </div>
            {activePage === "articles" && <ArticleAuthorFields authors={authors} onChange={setAuthors} />}
            {activePage === "loa" && (
              loaFormSignature
                ? <DetailValue label={loaFormSignature.signatory_role || "Penandatangan LoA"} value={loaFormSignature.signatory_name} />
                : <p className="text-sm text-muted-foreground">{loaFormJournal
                    ? "Isi nama Journal Manager di pengaturan jurnal untuk menerbitkan LoA."
                    : "Pilih artikel yang terhubung ke jurnal untuk menentukan Journal Manager."}</p>
            )}
            {activePage === "templates" && (
              <div className="space-y-4">
                <div>
                  <Label htmlFor="template-mode">Cara membuat template</Label>
                  <Select value={formValues["template_mode"] || "manual"} onValueChange={(mode) => setFormValues(
                    (current) => ({ ...current, template_mode: mode }),
                  )}>
                    <SelectTrigger id="template-mode"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="manual">Isi manual</SelectItem>
                      <SelectItem value="upload">Unggah berkas</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {formValues["template_mode"] === "manual" && (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {manualTemplateFields(formValues["type"]).map(({ key, label, placeholder }) => {
                        const id = `template_${key}`;
                        const props = {
                          id,
                          placeholder,
                          value: formValues[id] ?? "",
                          onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                            setFormValues((current) => ({ ...current, [id]: event.target.value })),
                        };
                        return <div key={id} className={key === "body" ? "sm:col-span-2" : undefined}>
                          <Label htmlFor={id} className="mb-1.5 block">{label}</Label>
                          {key === "body" ? <Textarea {...props} rows={4} /> : <Input {...props} />}
                        </div>;
                      })}
                    </div>
                    <ManualTemplateItemFields type={formValues["type"]} items={templateItems} onChange={setTemplateItems} />
                    {selectedFile && /\.pdf$/i.test(selectedFile.name) && (
                      <details>
                        <summary className="mb-3 cursor-pointer text-sm font-medium">Pratinjau PDF acuan asli</summary>
                        <TemplateDocumentPreview key={`${selectedFile.name}-${selectedFile.lastModified}`}
                          path="" filename={selectedFile.name} file={selectedFile}
                          {...(data.journals[0] ? { journal: data.journals[0] } : {})}
                          settings={data.settings} />
                      </details>
                    )}
                    <details>
                      <summary className="mb-3 cursor-pointer text-sm font-medium">Pratinjau isian template</summary>
                      <ManualTemplateDocument
                        type={formValues["type"]}
                        {...(data.journals[0] ? { journal: data.journals[0] } : {})}
                        settings={data.settings}
                        journalName={data.journals[0]?.name}
                        values={{
                          ...Object.fromEntries(manualTemplateFields(formValues["type"]).map(
                            ({ key }) => [key, formValues[`template_${key}`]],
                          )),
                          ...templateItems,
                        }}
                      />
                    </details>
                  </>
                )}
              </div>
            )}
            {fieldsHaveFile(activePage) && (
              <div>
                <Label htmlFor="journal-upload" className="mb-1.5 block text-xs font-semibold">{activePage === "articles" ? "Berkas naskah"
                  : activePage === "journals" ? "Logo kop jurnal (opsional)"
                  : formValues["template_mode"] === "manual" ? "PDF acuan asli (opsional)" : "Berkas template"}</Label>
                <Input
                  id="journal-upload"
                  type="file"
                  accept={activePage === "journals" ? "image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" : activePage === "articles" ? ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" : formValues["template_mode"] === "manual" ? ".pdf,application/pdf" : ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"}
                  onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
                />
                {activePage === "journals" && <p className="mt-1 text-xs text-muted-foreground">Unggah logo PNG, JPG, atau WebP maksimal 5 MB. Setiap jurnal memiliki logo kop masing-masing.</p>}
                {activePage !== "journals" && <p className="mt-1 text-xs text-muted-foreground">Berkas disimpan secara privat dan hanya dapat diakses akun yang masuk.</p>}
              </div>
            )}
            {activePage === "templates" && typeof editingRow?.["file_url"] === "string" && (
              <Button type="button" variant="outline" onClick={() => {
                const path = editingRow?.["file_url"];
                if (typeof path === "string") void openPrivateFile("templates", path);
              }}>
                <Eye /> Buka template tersimpan
              </Button>
            )}
            {activePage === "payments" && previewPayment && (
              <div className="rounded-md border bg-muted/50 p-3 text-sm">
                <p className="font-semibold">Setelah pembayaran ini</p>
                <p className="mt-1 text-muted-foreground">Dibayar {formatIdr(previewPayment.paidAmount)} · Sisa {formatIdr(previewPayment.remainingAmount)} · {previewPayment.status}</p>
              </div>
            )}
            {activePage === "payments" && !currentPaymentInvoice && (
              <p className="rounded-md border border-warning/40 bg-warning/10 p-3 text-sm text-warning-foreground">Pilih invoice yang tersedia untuk mencatat pembayaran.</p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => closeForm(false)}>Batal</Button>
              <Button type="submit" disabled={busy || (activePage === "payments" && !currentPaymentInvoice)}>
                {busy ? "Menyimpan…" : editingRow ? "Simpan perubahan" : "Simpan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus data ini?</AlertDialogTitle>
            <AlertDialogDescription>Data “{deleteTarget ? rowLabel(activePage, deleteTarget) : ""}” akan dihapus dari workspace.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={(event) => { event.preventDefault(); void handleDelete(); }} disabled={busy} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {busy ? "Menghapus…" : "Hapus"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={Boolean(articleDetail)} onOpenChange={(open) => { if (!open) setArticleDetail(null); }}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{activeArticle?.title ?? "Rincian artikel"}</DialogTitle>
            <DialogDescription>{activeArticle?.id} · {activeArticle?.status}</DialogDescription>
          </DialogHeader>
          {activeArticle && (
            <div className="space-y-5">
              <DetailValue label="Tanggal masuk" value={activeArticle.submission_date} />
              <section>
                <h3 className="text-sm font-semibold">Penulis</h3>
                {currentAuthors.length ? (
                  <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm">
                    {currentAuthors.map((author, index) => (
                      <li key={index}>
                        <span className="font-medium">{author.name || "—"}</span>
                        {author.corresponding && <span className="ml-2 text-xs text-primary">Penulis korespondensi</span>}
                        {(author.email || author.affiliation) && (
                          <p className="text-muted-foreground">{[author.email, author.affiliation].filter(Boolean).join(" · ")}</p>
                        )}
                      </li>
                    ))}
                  </ol>
                ) : <p className="text-sm text-muted-foreground">Belum ada penulis.</p>}
              </section>
              <section className="border-t pt-4">
                <h3 className="text-sm font-semibold">Abstrak</h3>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{activeArticle.abstract || "Belum ada abstrak."}</p>
              </section>
              <section className="border-t pt-4">
                <h3 className="text-sm font-semibold">Versi berkas</h3>
                {Array.isArray(activeArticle.versions) && activeArticle.versions.length > 0 ? (
                  <ul className="mt-2 space-y-2">
                    {activeArticle.versions.map((version, index) => {
                      if (!isObject(version)) return null;
                      const storagePath = version["storagePath"];
                      return (
                        <li key={`${activeArticle.id}-${index}`} className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
                          <span>{valueAsText(version["filename"])}</span>
                          <span className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground">{valueAsText(version["sizeKb"])} KB</span>
                            {typeof storagePath === "string" && <Button type="button" size="sm" variant="outline" onClick={() => void openPrivateFile("manuscripts", storagePath)}><Eye /> Buka berkas</Button>}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : <p className="mt-2 text-sm text-muted-foreground">Belum ada berkas naskah.</p>}
              </section>

            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(previewRow)} onOpenChange={(open) => { if (!open) setPreviewRow(null); }}>
        <DialogContent className="document-preview-dialog max-h-[92vh] overflow-y-auto sm:max-w-5xl">
          <DialogHeader className="no-print">
            <DialogTitle>{activePage === "templates" ? "Pratinjau template" : activePage === "loa" ? "Pratinjau Letter of Acceptance" : activePage === "ai-review" ? "Pratinjau laporan review" : "Pratinjau invoice APC"}</DialogTitle>
            <DialogDescription>{valueAsText(previewRow?.[activePage === "templates" ? "name" : activePage === "loa" ? "loa_number" : activePage === "ai-review" ? "id" : "invoice_number"])}</DialogDescription>
          </DialogHeader>
          {previewRow && (activePage === "templates" ? (
            !previewRow["file_url"] || (isObject(previewRow["fields"]) && isObject(previewRow["fields"]["manualDocument"])) ? (
              <DocumentReferencePreview key={getRowId(previewRow)} reference={templateReference} documentLabel="Isian template">
              <ManualTemplateDocument
                type={previewRow["type"]}
                {...(templateJournal ? { journal: templateJournal } : {})}
                settings={data.settings}
                journalName={templateJournal?.name}
                values={isObject(previewRow["fields"]) && isObject(previewRow["fields"]["manualDocument"])
                  ? previewRow["fields"]["manualDocument"] : {}}
                exportName={valueAsText(previewRow["name"])}
              />
              </DocumentReferencePreview>
            ) : <TemplateDocumentPreview
              key={String(previewRow["id"])}
              path={typeof previewRow["file_url"] === "string" ? previewRow["file_url"] : ""}
              filename={String(previewRow["filename"] || previewRow["file_url"] || "template").split("/").pop() ?? "template"}
              {...(templateJournal ? { journal: templateJournal } : {})}
              settings={data.settings}
            />
          ) : activePage === "ai-review" ? (
            <DocumentReferencePreview key={getRowId(previewRow)} defaultView="document"
              reference={activePdfReference(data.templates, "review", reviewExportArticle?.journal_id ?? null)}>
            {["Draft", "Pending Approval"].includes(valueAsText(previewRow["status"])) && (
              <div className="no-print flex flex-wrap items-end gap-3 rounded-md border p-3">
                <div className="min-w-52 flex-1">
                  <Label htmlFor="review-recommendation" className="mb-1.5 block">Rekomendasi review</Label>
                  <Select
                    value={normalizeReviewRecommendation(previewRow["final_recommendation"]) ?? "none"}
                    disabled={busy}
                    onValueChange={(value) => {
                      const recommendation = normalizeReviewRecommendation(value);
                      if (recommendation && recommendation !== "revise")
                        void saveReviewDetails(getRowId(previewRow), { recommendation });
                    }}
                  >
                    <SelectTrigger id="review-recommendation"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none" disabled>Pilih rekomendasi</SelectItem>
                      {normalizeReviewRecommendation(previewRow["final_recommendation"]) === "revise" &&
                        <SelectItem value="revise" disabled>Revisi (tanpa tingkat)</SelectItem>}
                      {reviewRecommendationValues.map((option) => (
                        <SelectItem key={option} value={option}>{reviewRecommendationLabels[option]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="review-preview-date" className="mb-1.5 block">Tanggal review</Label>
                  <div className="flex flex-wrap gap-2">
                    <Input
                      id="review-preview-date"
                      type="date"
                      className="w-auto"
                      disabled={busy}
                      value={reviewPreviewDate}
                      onChange={(event) => setReviewPreviewDate(
                        event.target.value || reviewDocumentDate(previewRow["items"], previewRow["created_at"]),
                      )}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy || !reviewPreviewDate ||
                        reviewPreviewDate === reviewDocumentDate(previewRow["items"], previewRow["created_at"])}
                      onClick={() => void saveReviewDetails(getRowId(previewRow), { reviewDate: reviewPreviewDate })}
                    >
                      Simpan tanggal
                    </Button>
                  </div>
                </div>
                {typeof previewRow["reviewer_name"] === "string" && previewRow["reviewer_name"] && (
                  <Button type="button" variant="outline" disabled={busy ||
                    reviewPreviewDate !== reviewDocumentDate(previewRow["items"], previewRow["created_at"])}
                    onClick={() => void approveReview(getRowId(previewRow))}>
                    <QrCode /> Sahkan dan tampilkan QR
                  </Button>
                )}
              </div>
            )}
            {reviewPreviewError && <p role="alert" className="no-print text-sm text-destructive">{reviewPreviewError}</p>}
            <DocumentQrExport
              key={getRowId(previewRow)}
              kind="review"
              {...(reviewExportJournal ? { journal: reviewExportJournal } : {})}
              settings={data.settings}
              exportDisabled={busy || (["Draft", "Pending Approval"].includes(valueAsText(previewRow["status"])) &&
                reviewPreviewDate !== reviewDocumentDate(previewRow["items"], previewRow["created_at"]))}
              id={getRowId(previewRow)}
              filename={getRowId(previewRow)}
              signingRole={reviewSignatureLabels[reviewSignatureRole(previewRow["reviewer_type"])]}
              signer={reviewSignatureLabels[reviewSignatureRole(previewRow["reviewer_type"])]}
              draft={!reviewCanBeVerified(previewRow["status"]) || !previewRow["reviewer_name"]}
            >
              <PeerReviewExportForm
                title={reviewExportArticle?.title || valueAsText(previewRow["article_id"])}
                date={reviewDocumentDate(previewRow["items"], previewRow["created_at"]) || "—"}
                eIssn={reviewExportJournal?.e_issn ?? ""}
                items={previewRow["items"]}
                comments={typeof previewRow["general_comments"] === "string" ? previewRow["general_comments"] : ""}
                recommendation={typeof previewRow["final_recommendation"] === "string" ? previewRow["final_recommendation"] : ""}
              />
            </DocumentQrExport>
            </DocumentReferencePreview>
          ) : activePage === "loa" ? (
            <DocumentReferencePreview
              key={getRowId(previewRow)}
              reference={activePdfReference(data.templates, "loa", loaExportArticle?.journal_id ?? null)}
              defaultView="document"
            >
              <LoaDocumentPreview
                row={previewRow}
                article={loaExportArticle}
                {...(() => {
                  const journalRecord = data.journals.find((item) => item.id === loaExportArticle?.journal_id);
                  return journalRecord ? { journalRecord } : {};
                })()}
                settings={data.settings}
              />
            </DocumentReferencePreview>
          ) : <InvoiceDocumentPreview key={getRowId(previewRow)} row={previewRow} data={data} />)}

        </DialogContent>
      </Dialog>
    </div>
  );
}

function DetailValue({ label, value }: { label: string; value: string }) {
  return <div><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 break-words text-sm font-medium">{value}</p></div>;
}

function DataTable({
  columns,
  rows,
  search,
  page,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
  onPreview,
  onArticleDetail,
  onCreate,
}: {
  columns: Column[];
  rows: DisplayRow[];
  search: string;
  page: PageKey;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: (row: DisplayRow) => void;
  onDelete: (row: DisplayRow) => void;
  onPreview: (row: DisplayRow) => void;
  onArticleDetail: (row: DisplayRow) => void;
  onCreate?: () => void;
}) {
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  useEffect(() => { setCurrentPage(1); }, [page, search, pageSize, rows.length]);
  const totalRows = rows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const visibleRows = rows.slice(startIndex, startIndex + pageSize);
  const rangeStart = totalRows === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + pageSize, totalRows);
  const canViewArticle = page === "articles" || page === "archive";
  const canPreviewDocument = page === "loa" || page === "invoices" || page === "templates";
  const hasActions = canEdit || canDelete || canViewArticle || canPreviewDocument;
  if (rows.length === 0) {
    return (
      <div className="flex min-h-64 flex-col items-center justify-center border-y px-5 py-12 text-center">
        <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-secondary text-secondary-foreground"><Archive className="size-5" /></div>
        <h3 className="text-sm font-semibold">{search ? "Tidak ada hasil pencarian" : "Belum ada data"}</h3>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          {search ? "Coba kata kunci lain." : "Tambahkan data pertama untuk memulai workspace ini. Arsip lama belum dimasukkan karena belum ada berkas data dari sumber."}
        </p>
        {!search && onCreate && <Button className="mt-4" onClick={onCreate}><Plus /> Tambah data</Button>}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-md border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-left text-sm">
          <thead className="border-b bg-muted/70 text-xs text-muted-foreground">
            <tr>
              {columns.map((column) => <th key={column.key} className="px-4 py-3 font-semibold">{column.label}</th>)}
              {hasActions && <th className="w-32 px-4 py-3 text-right font-semibold">Aksi</th>}
            </tr>
          </thead>
          <tbody className="divide-y">
            {visibleRows.map((row, index) => {
              const identity = getRowId(row) || `${page}-${startIndex + index}`;
              return (
                <tr key={identity} className="align-middle transition-colors hover:bg-muted/40">
                  {columns.map((column) => (
                    <td key={column.key} className="max-w-[360px] px-4 py-3.5 text-sm">
                      <span className={cn(column.key === "id" || column.key.includes("number") ? "font-mono text-xs font-semibold text-primary" : "text-foreground")}>
                        {formatCell(column.key, row[column.key])}
                      </span>
                    </td>
                  ))}
                  {hasActions && (
                    <td className="px-4 py-2 text-right">
                      <DropdownMenu modal={false}>
                        <DropdownMenuTrigger asChild>
                          <Button type="button" variant="ghost" size="sm">
                            Aksi <ChevronDown />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {canViewArticle && (
                            <DropdownMenuItem onSelect={() => onArticleDetail(row)}>
                              <Eye /> Lihat rincian
                            </DropdownMenuItem>
                          )}
                          {canPreviewDocument && (
                            <DropdownMenuItem onSelect={() => onPreview(row)}>
                              <FileCheck2 /> Pratinjau dokumen
                            </DropdownMenuItem>
                          )}
                          {canEdit && (
                            <DropdownMenuItem onSelect={() => onEdit(row)}>
                              <Pencil /> {row["builtin"] ? "Gunakan template" : "Edit"}
                            </DropdownMenuItem>
                          )}
                          {canDelete && !row["builtin"] && (
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onSelect={() => onDelete(row)}
                            >
                              <Trash2 /> Hapus
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-col gap-3 border-t bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>Menampilkan {rangeStart}–{rangeEnd} dari {totalRows} data</span>
          <label className="flex items-center gap-2">Baris per halaman
            <select aria-label="Jumlah baris per halaman" className="h-8 rounded-md border bg-background px-2 text-foreground" value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}>
              {[10, 25, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
        </div>
        <div className="flex items-center justify-between gap-2 sm:justify-end">
          <span className="text-xs text-muted-foreground">Halaman {safePage} dari {totalPages}</span>
          <div className="flex items-center gap-1">
            <Button type="button" size="sm" variant="outline" disabled={safePage <= 1} onClick={() => setCurrentPage(1)}>Pertama</Button>
            <Button type="button" size="sm" variant="outline" disabled={safePage <= 1} onClick={() => setCurrentPage((value) => Math.max(1, value - 1))}>Sebelumnya</Button>
            <Button type="button" size="sm" variant="outline" disabled={safePage >= totalPages} onClick={() => setCurrentPage((value) => Math.min(totalPages, value + 1))}>Berikutnya</Button>
            <Button type="button" size="sm" variant="outline" disabled={safePage >= totalPages} onClick={() => setCurrentPage(totalPages)}>Terakhir</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Dashboard({
  data,
  onCreate,
  onNavigate,
}: {
  data: JournalWorkspaceData;
  onCreate: () => void;
  onNavigate: (page: PageKey) => void;
}) {
  const underReview = data.articles.filter((article) => article.status === "Under Review").length;
  const accepted = data.articles.filter((article) => article.status === "Accepted" || article.status === "Published").length;
  const paidTotal = data.payments.reduce((total, payment) => total + payment.amount, 0);
  const openInvoices = data.invoices.filter((invoice) => invoice.status !== "Paid" && invoice.status !== "Cancelled").length;
  const stats = [
    { label: "Total naskah", value: data.articles.length, icon: FileText, foot: "Artikel terdaftar", page: "articles" as const },
    { label: "Dalam review", value: underReview, icon: Cpu, foot: "Menunggu keputusan", page: "ai-review" as const },
    { label: "Diterima / terbit", value: accepted, icon: Check, foot: "Tahap publikasi", page: "articles" as const },
    { label: "Invoice terbuka", value: openInvoices, icon: Receipt, foot: "Menunggu pelunasan", page: "invoices" as const },
  ];
  const statuses = ["Submitted", "Under Review", "Revision", "Accepted", "Published", "Rejected"];
  const maxStatus = Math.max(1, ...statuses.map((status) => data.articles.filter((article) => article.status === status).length));
  const settings = settingsFromData(data);

  return (
    <div className="space-y-7">
      <section className="relative overflow-hidden rounded-md editorial-banner px-6 py-7 text-white md:flex md:items-end md:justify-between md:px-8 md:py-9">
        <div className="max-w-2xl">
          <div className="mb-3 inline-flex items-center gap-2 text-xs font-semibold text-white/85"><ShieldCheck className="size-4" /> RUANG KERJA EDITORIAL</div>
          <h2 className="text-2xl font-bold md:text-3xl">{settings.appName}</h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-white/90">{settings.appSubtitle}</p>
        </div>
        <div className="mt-5 flex flex-wrap gap-2 md:mt-0">
          <Button variant="secondary" onClick={onCreate}><Plus /> Artikel baru</Button>
          <Button variant="outline" className="border-white/50 bg-transparent text-white hover:bg-white/10 hover:text-white" onClick={() => onNavigate("ai-review")}><Cpu /> Review</Button>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Button key={stat.label} type="button" variant="outline" onClick={() => onNavigate(stat.page)} className="group flex h-auto w-full flex-col items-stretch whitespace-normal rounded-md border bg-card p-4 text-left shadow-none transition hover:border-primary/40 hover:bg-card">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">{stat.label}</span>
                <span className="flex size-9 items-center justify-center rounded-md bg-secondary text-secondary-foreground"><Icon className="size-4" /></span>
              </div>
              <p className="mt-3 text-2xl font-bold tabular-nums">{stat.value}</p>
              <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">{stat.foot}<ArrowUpRight className="size-3 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" /></p>
            </Button>
          );
        })}
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_0.8fr]">
        <section className="rounded-md border bg-card">
          <div className="flex items-end justify-between gap-3 px-5 py-4">
            <div><h3 className="text-sm font-semibold">Naskah terbaru</h3><p className="mt-1 text-xs text-muted-foreground">Daftar submission pada workspace saat ini</p></div>
            <Button variant="ghost" size="sm" onClick={() => onNavigate("articles")}>Semua naskah <ArrowUpRight /></Button>
          </div>
          {data.articles.length === 0 ? (
            <div className="flex min-h-52 flex-col items-center justify-center px-5 py-10 text-center">
              <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-secondary text-secondary-foreground"><FileText className="size-5" /></div>
              <p className="text-sm font-semibold">Belum ada naskah</p>
              <p className="mt-1 max-w-sm text-xs leading-5 text-muted-foreground">Tambahkan artikel pertama untuk memulai proses review dan penerbitan.</p>
              <Button size="sm" className="mt-4" onClick={onCreate}><Plus /> Tambah artikel</Button>
            </div>
          ) : (
            <div className="divide-y">
              {data.articles.slice(0, 6).map((article) => (
                <div key={article.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{article.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{article.id} · {getFirstAuthor(article.authors).name || "Penulis belum diisi"}</p>
                  </div>
                  <Badge variant="outline" className="whitespace-nowrap">{article.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-md border bg-card">
          <div className="px-5 py-4"><h3 className="text-sm font-semibold">Status editorial</h3><p className="mt-1 text-xs text-muted-foreground">Jumlah naskah per tahap</p></div>
          <div className="space-y-4 px-5 py-5">
            {statuses.map((status) => {
              const count = data.articles.filter((article) => article.status === status).length;
              return (
                <div key={status}>
                  <div className="mb-1.5 flex justify-between gap-2 text-xs"><span className="text-muted-foreground">{status}</span><span className="font-semibold tabular-nums">{count}</span></div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(count / maxStatus) * 100}%` }} /></div>
                </div>
              );
            })}
          </div>
          <div className="mx-5 border-t py-4">
            <div className="flex items-center justify-between text-xs"><span className="text-muted-foreground">Pembayaran diterima</span><span className="font-semibold">{formatIdr(paidTotal)}</span></div>
            <div className="mt-2 flex items-center justify-between text-xs"><span className="text-muted-foreground">Surat penerimaan</span><span className="font-semibold">{data.loaDocuments.length}</span></div>
          </div>
        </section>
      </div>
    </div>
  );
}

function ReviewWorkspace({
  providerId,setProviderId,
  data,
  articleId,
  setArticleId,
  reviewerName,
  setReviewerName,
  reviewerRole,
  setReviewerRole,
  reviewDate,
  setReviewDate,
  onPreview,
  onApprove,
  depth,
  setDepth,
  language,
  setLanguage,
  busy,
  onSubmit,
}: {
  providerId:string; setProviderId:(value:string)=>void;
  data: JournalWorkspaceData;
  articleId: string;
  setArticleId: (value: string) => void;
  reviewerName: string;
  setReviewerName: (value: string) => void;
  reviewerRole: ReviewSignatureRole;
  setReviewerRole: (role: ReviewSignatureRole) => void;
  reviewDate: string;
  setReviewDate: (date: string) => void;
  onPreview: (row: DisplayRow) => void;
  onApprove: (id: string) => Promise<void>;
  depth: string;
  setDepth: (value: string) => void;
  language: string;
  setLanguage: (value: string) => void;
  busy: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const article = data.articles.find((item) => item.id === articleId);
  const rubric = activeReviewRubric(data.templates, article?.journal_id ?? null);
  return (
    <div className="space-y-6">
      <div className="pb-5">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-primary">REVIEW SEJAWAT</p>
        <h2 className="text-2xl font-bold">Draf penilaian artikel</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Judul dan abstrak dikirim ke model pilihan Anda setelah tombol Buat draf review ditekan.</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
        <section className="rounded-md border bg-card p-5">
          <h3 className="text-sm font-semibold">Informasi review</h3>
          <form onSubmit={onSubmit} className="mt-4 space-y-4">
            <Label htmlFor="review-provider">Penyedia dan model</Label>
            <select id="review-provider" required className="w-full rounded-md border bg-background p-2" value={providerId} onChange={e=>setProviderId(e.target.value)}>
              <option value="">Pilih penyedia aktif</option>
              {data.aiProviders.filter(p=>p.status==="Active").map(p=><option key={p.id} value={p.id}>{p.name} · {p.selected_model}</option>)}
            </select>
            <div><Label htmlFor="review-article" className="mb-1.5 block text-xs">Artikel</Label><Select value={articleId || "none"} onValueChange={(value) => setArticleId(value === "none" ? "" : value)}><SelectTrigger id="review-article"><SelectValue placeholder="Pilih artikel" /></SelectTrigger><SelectContent>{data.articles.length === 0 ? <SelectItem value="none">Belum ada artikel</SelectItem> : data.articles.map((article) => <SelectItem key={article.id} value={article.id}>{article.id} · {article.title}</SelectItem>)}</SelectContent></Select></div>
            <details className="rounded-md border p-3 text-sm">
              <summary className="cursor-pointer">Template aktif: {rubric.name} · {rubric.questions.length} pertanyaan</summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5">
                {rubric.questions.map((question, index) => <li key={index}>{question}</li>)}
              </ol>
            </details>
            <div>
              <Label htmlFor="reviewer-role" className="mb-1.5 block text-xs">Posisi reviewer</Label>
              <Select value={reviewerRole} onValueChange={(value) => setReviewerRole(reviewSignatureRole(value))}>
                <SelectTrigger id="reviewer-role"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="reviewer_1">Reviewer 1</SelectItem>
                  <SelectItem value="reviewer_2">Reviewer 2</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label htmlFor="reviewer-name" className="mb-1.5 block text-xs">Reviewer</Label><Select value={reviewerName || "none"} onValueChange={(value) => setReviewerName(value === "none" ? "" : value)}><SelectTrigger id="reviewer-name"><SelectValue placeholder="Pilih reviewer" /></SelectTrigger><SelectContent>{data.reviewers.length === 0 ? <SelectItem value="none">Reviewer belum terdaftar</SelectItem> : data.reviewers.map((reviewer) => <SelectItem key={reviewer.id} value={reviewer.name}>{reviewer.name}</SelectItem>)}</SelectContent></Select></div>
            <div>
              <Label htmlFor="review-date" className="mb-1.5 block text-xs">Tanggal review (opsional)</Label>
              <Input id="review-date" type="date" value={reviewDate} onChange={(event) => setReviewDate(event.target.value)} />
            </div>
            <div><Label htmlFor="review-depth" className="mb-1.5 block text-xs">Kedalaman</Label><Select value={depth} onValueChange={setDepth}><SelectTrigger id="review-depth"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="light">Ringkas</SelectItem><SelectItem value="moderate">Sedang</SelectItem><SelectItem value="deep">Mendalam</SelectItem></SelectContent></Select></div>
            <div><Label htmlFor="review-language" className="mb-1.5 block text-xs">Bahasa</Label><Select value={language} onValueChange={setLanguage}><SelectTrigger id="review-language"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="id">Bahasa Indonesia</SelectItem><SelectItem value="en">English</SelectItem></SelectContent></Select></div>
            {!data.aiProviders.some(p=>p.status==="Active") && <p className="text-sm text-muted-foreground">Aktifkan penyedia di Pengaturan AI untuk memulai.</p>}
            {articleId && !data.articles.find(a=>a.id===articleId)?.abstract?.trim() && <p className="text-sm text-muted-foreground">Isi abstrak artikel sebelum meminta review.</p>}
            {busy && (
              <div role="status" aria-live="polite" className="ai-review-scanning relative isolate overflow-hidden rounded-xl border border-cyan-400/40 bg-slate-950 p-4 text-cyan-50 shadow-[0_0_28px_rgba(34,211,238,0.18)]">
                <div className="ai-review-orbit" aria-hidden="true"><span /><span /><span /></div>
                <div className="relative z-10 flex items-center gap-3">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-full border border-cyan-300/50 bg-cyan-300/10 shadow-[0_0_22px_rgba(34,211,238,0.35)]"><Loader2 className="size-5 animate-spin text-cyan-300" /></div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold tracking-wide">AI sedang menganalisis naskah</p>
                    <p className="mt-1 text-xs text-cyan-100/75">Mengevaluasi abstrak, struktur penilaian, dan rekomendasi reviewer…</p>
                  </div>
                  <Sparkles className="ai-review-sparkle size-5 shrink-0 text-cyan-300" />
                </div>
                <div className="ai-review-progress relative z-10 mt-4 h-1 overflow-hidden rounded-full bg-cyan-100/15"><span /></div>
              </div>
            )}
            <Button type="submit" disabled={busy || !data.aiProviders.some(p => p.status === "Active" && p.id === providerId) || !data.articles.find(a => a.id === articleId)?.abstract?.trim()} className="ai-review-trigger relative w-full overflow-hidden">
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
              {busy ? "AI sedang mereview…" : "Analisis & Review dengan AI"}
            </Button>
          </form>
        </section>
        <section className="rounded-md border bg-card">
          <div className="px-5 py-4"><h3 className="text-sm font-semibold">Riwayat review</h3><p className="mt-1 text-xs text-muted-foreground">{data.reviews.length} catatan tersimpan</p></div>
          {data.reviews.length === 0 ? (
            <div className="flex min-h-48 items-center justify-center px-5 text-center text-sm text-muted-foreground">Belum ada draf review tersimpan.</div>
          ) : (
            <div className="divide-y">
              {data.reviews.slice(0, 10).map((review) => {
                const items = readReviewItems(review.items);
                return (
                  <div key={review.id} className="space-y-3 px-5 py-4">
                    <div className="flex flex-wrap justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium">{reviewSignatureLabels[reviewSignatureRole(review.reviewer_type)]} · {review.reviewer_name || "Belum ditugaskan"}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{review.article_id || "Tanpa artikel"} · {review.depth} · {review.language.toUpperCase()}</p>
                      </div>
                      <Badge variant="outline" className="h-fit">{review.status}</Badge>
                    </div>
                    {items.length > 0 && <ReviewRatingTable rows={items} />}
                    <p className="whitespace-pre-wrap text-sm">{review.general_comments}</p>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={() => onPreview(review)}>
                        <FileCheck2 /> Pratinjau dokumen
                      </Button>
                      {review.reviewer_name && ["Draft", "Pending Approval"].includes(review.status) && (
                        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void onApprove(review.id)}>
                          Sahkan review
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
      <div className="flex items-start gap-3 rounded-md border border-info/25 bg-info/10 p-4 text-sm text-info-foreground"><Sparkles className="mt-0.5 size-4 shrink-0" /><p>Reviewer perlu membaca naskah lengkap sebelum menyetujui hasil penilaian.</p></div>
    </div>
  );
}

function BackupWorkspace({
  busy,
  onDownload,
  onRestore,
}: {
  busy: boolean;
  onDownload: () => void;
  onRestore: (file: File | undefined) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="pb-5"><p className="mb-2 text-xs font-semibold uppercase tracking-wider text-primary">DATA WORKSPACE</p><h2 className="text-2xl font-bold">Cadangkan dan pulihkan data</h2><p className="mt-1 text-sm text-muted-foreground">Backup menghasilkan JSON data tabel dan ZIP dokumen Storage. Hanya data yang diizinkan untuk akun aktif yang ikut dicadangkan; daftar seluruh akun dan kata sandi tidak diekspor.</p></div>
      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-md border bg-card p-5">
          <div className="flex size-10 items-center justify-center rounded-md bg-secondary text-secondary-foreground"><Download className="size-5" /></div>
          <h3 className="mt-4 text-sm font-semibold">Unduh cadangan</h3>
          <p className="mt-1 text-sm text-muted-foreground">Unduh seluruh baris tabel yang dapat diakses akun Anda (dengan pagination) serta file logo, naskah, template, tanda tangan, watermark, dan arsip.</p>
          <Button className="mt-5" onClick={onDownload} disabled={busy}><Download />{busy ? "Menyiapkan…" : "Unduh backup data + file"}</Button>
        </section>
        <section className="rounded-md border bg-card p-5">
          <div className="flex size-10 items-center justify-center rounded-md bg-accent text-accent-foreground"><Upload className="size-5" /></div>
          <h3 className="mt-4 text-sm font-semibold">Pulihkan cadangan</h3>
          <p className="mt-1 text-sm text-muted-foreground">Pulihkan berkas JSON yang sebelumnya dibuat dari workspace ini. Data dengan ID sama akan diperbarui.</p>
          <Label htmlFor="restore-backup" className="sr-only">Pilih berkas cadangan</Label>
          <Input id="restore-backup" type="file" accept="application/json,.json" onChange={(event) => { const file = event.currentTarget.files?.[0]; onRestore(file); event.currentTarget.value = ""; }} className="mt-4" />
          <p className="mt-2 text-xs text-warning-foreground">Pemulihan berjalan bertahap; unduh cadangan sebelum mengganti data.</p>
        </section>
      </div>
    </div>
  );
}

function PromptWorkspace({language,depth}:{language:string;depth:string}) {
  return <section className="space-y-4">
    <h2 className="text-2xl font-bold">Prompt review</h2>
    <p className="text-sm text-muted-foreground">Instruksi untuk bahasa dan kedalaman yang dipilih pada menu Review sejawat.</p>
    <p className="max-w-3xl whitespace-pre-wrap rounded-md border bg-card p-5 text-sm leading-7">{reviewPrompt(language,depth)}</p>
  </section>;
}


function LoaDocumentPreview({ row, article, journalRecord, settings = [] }: {
  row: DisplayRow;
  article: JournalWorkspaceData["articles"][number] | undefined;
  journalRecord?: JournalWorkspaceData["journals"][number];
  settings?: JournalWorkspaceData["settings"];
}) {
  const journal = typeof row["journal_name"] === "string" && row["journal_name"].trim()
    ? row["journal_name"] : "jurnal";
  const authors = readArticleAuthors(article?.authors);
  const affiliations = [...new Set(authors.map((author) => author.affiliation.trim()).filter(Boolean))];
  const issued = typeof row["date"] === "string" ? new Date(`${row["date"].slice(0, 10)}T00:00:00Z`) : undefined;
  const date = issued && Number.isFinite(issued.getTime()) ? new Intl.DateTimeFormat("id-ID", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  }).format(issued) : "";
  const metadata = article?.extracted_metadata;
  const doi = isObject(metadata) && typeof metadata["doi"] === "string" ? metadata["doi"] : "";
  return (
    <DocumentQrExport
      kind="loa"
      id={getRowId(row)}
      filename={valueAsText(row["loa_number"])}
      {...(journalRecord ? { journal: journalRecord } : {})}
      settings={settings}
      signer={valueAsText(row["signatory_name"])}
      signingRole="Journal Manager"
      signatureDate={loaUsesReferenceBrand(journal) ? `Kendari, ${date}`.trim() : date}
      {...(typeof row["verification_token"] === "string" ? { loaToken: row["verification_token"] } : {})}
    >
      <JournalLetterhead {...(journalRecord ? { journal: journalRecord } : {})} settings={settings} />
      <LoaExportLetter
        number={valueAsText(row["loa_number"])}
        journal={journal}
        title={valueAsText(row["title"])}
        addressee={authors[0]?.name || ""}
        authors={authors.map((author) => author.name).filter(Boolean).join("; ")}
        authorDetails={authors.map((author) => ({ name: author.name, affiliation: author.affiliation }))}
        affiliations={affiliations.join("; ")}
        volume={valueAsText(row["volume"]) || valueAsText(article?.volume) || valueAsText(journalRecord?.volume) || ""}
        issue={valueAsText(row["issue"]) || valueAsText(article?.issue) || valueAsText(journalRecord?.issue) || ""}
        doi={doi}
        revoked={row["status"] === "Revoked"}
      />
    </DocumentQrExport>
  );
}

function InvoiceDocumentPreview({ row, data }: { row: DisplayRow; data: JournalWorkspaceData }) {
  const canExportPaid = invoiceCanExportPaid(row["status"], row["remaining_amount"]);
  const [variant, setVariant] = useState<"bill" | "paid">(() => canExportPaid ? "paid" : "bill");
  const paidDocument = variant === "paid" && canExportPaid;
  const article = data.articles.find((item) => item.id === row["article_id"]);
  const journal = data.journals.find((item) => item.id === article?.journal_id) ??
    data.journals.find((item) => item.name === row["journal_name"]);
  const journalName = typeof row["journal_name"] === "string" && row["journal_name"] ? row["journal_name"] : journal?.name ?? "Jurnal";
  const contact = article ? getCorrespondingAuthor(article.authors) : undefined;
  const total = typeof row["total_amount"] === "number" ? row["total_amount"] : null;
  const formatDate = (value: unknown) => {
    if (typeof value !== "string" || !value) return "";
    const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
    return Number.isFinite(date.getTime())
      ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(date)
      : "";
  };
  const edition = [
    article?.volume || journal?.volume ? "Volume " + (article?.volume || journal?.volume) : "",
    article?.issue || journal?.issue ? "Nomor " + (article?.issue || journal?.issue) : "",
    journal?.month, article?.year || journal?.year,
  ].filter(Boolean).join(" ");
  const items = row["items"];
  const city = invoiceDocumentSetting(items, "invoice_city");
  const indexes = [...new Set(invoiceDocumentSetting(items, "invoice_indexes").split(",").map((entry) => entry.trim()).filter(Boolean))];
  const payment = paidDocument ? data.payments
    .filter((entry) => entry.invoice_id === getRowId(row) && entry.status === "Verified")
    .sort((first, second) => second.date.localeCompare(first.date) || second.created_at.localeCompare(first.created_at))[0] : undefined;
  return (
    <>
      <div className="no-print flex flex-wrap gap-2" role="group" aria-label="Jenis invoice">
        <Button type="button" size="sm" variant={paidDocument ? "outline" : "default"}
          aria-pressed={!paidDocument} onClick={() => setVariant("bill")}>Invoice Tagihan</Button>
        <Button type="button" size="sm" variant={paidDocument ? "default" : "outline"}
          aria-pressed={paidDocument} disabled={!canExportPaid} onClick={() => setVariant("paid")}>Invoice Lunas</Button>
      </div>
      {!canExportPaid && <p className="no-print text-sm text-muted-foreground">Invoice Lunas tersedia setelah tagihan dibayar penuh.</p>}
    <DocumentQrExport
      kind="invoice"
      id={getRowId(row)}
      filename={`${valueAsText(row["invoice_number"])}-${paidDocument ? "lunas" : "tagihan"}`}
      {...(journal ? { journal } : {})}
      settings={data.settings}
      signer={invoiceSigner(items) ?? "Tim keuangan"}
      signingRole="Keuangan"
      afterSignature={<InvoiceIndexFooter journal={journalName} indexes={indexes} />}
    >
      <InvoiceExportLetter
        journal={journalName}
        publisher={journal?.publisher ?? undefined}
        address={journal?.address ?? undefined}
        email={journal?.email ?? undefined}
        website={journal?.website || journal?.ojs_url || undefined}
        phone={journal?.phone ?? undefined}
        number={valueAsText(row["invoice_number"])}
        date={[city, formatDate(row["issue_date"])].filter(Boolean).join(", ")}
        recipient={typeof row["bill_to"] === "string" ? row["bill_to"] : ""}
        affiliation={contact?.affiliation}
        title={valueAsText(row["title"])}
        edition={edition}
        items={invoiceDocumentItems(items, typeof row["subtotal"] === "number" && row["subtotal"] > 0 ? row["subtotal"] : total)}
        total={total}
        subtotal={typeof row["subtotal"] === "number" ? row["subtotal"] : undefined}
        tax={typeof row["tax"] === "number" ? row["tax"] : undefined}
        discount={typeof row["discount"] === "number" ? row["discount"] : undefined}
        currency={typeof row["currency"] === "string" ? row["currency"] : "IDR"}
        bankInfo={typeof row["bank_info"] === "string" && row["bank_info"].trim() ? row["bank_info"] : journal?.bank_info ?? undefined}
        dueDate={formatDate(row["due_date"])}
        cancelled={row["status"] === "Cancelled"}
        variant={paidDocument ? "paid" : "bill"}
        paidDate={formatDate(payment?.date)}
        paymentReference={payment?.ref_number ?? undefined}
        paid={typeof row["paid_amount"] === "number" ? row["paid_amount"] : undefined}
        remaining={typeof row["remaining_amount"] === "number" ? row["remaining_amount"] : undefined}
      />
    </DocumentQrExport>
    </>
  );
}
