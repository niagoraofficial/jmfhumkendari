import { render, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  defaultTemplateTypes,
  ManualTemplateDocument,
  manualTemplateFields,
} from "@/components/ManualTemplateDocument";

describe("Template dokumen manual", () => {
  it.each([
    ["review", "FORMULIR REVIEW ARTIKEL/ARTICLE REVIEW FORM", "Rekomendasi"],
    ["invoice", "INVOICE ARTICLE PROCESSING CHARGE", "Ditagihkan kepada"],
    ["loa", "SURAT PENERIMAAN ARTIKEL", "Edisi"],
  ] as const)("merender tata letak %s dengan input yang sesuai", (type, title, label) => {
    expect(defaultTemplateTypes).toContain(type);
    expect(manualTemplateFields(type)).toContainEqual(expect.objectContaining({ label }));
    const { getByRole, getByText } = render(
      <ManualTemplateDocument
        type={type}
        journalName="Jurnal Uji"
        values={{ detail0: "<Judul aman>", signatory: "Editor Uji" }}
        exportName="Template uji"
      />,
    );
    expect(getByRole("heading", { name: title })).toBeInTheDocument();
    if (type === "loa") {
      expect(getByText("Letter of Acceptance")).toBeInTheDocument();
    }
    expect(getByText(/<Judul aman>/)).toBeInTheDocument();
    expect(getByText("Editor Uji")).toBeInTheDocument();
    expect(getByRole("button", { name: "Unduh DOC" })).toBeInTheDocument();
    expect(getByRole("button", { name: "Cetak / simpan PDF" })).toBeInTheDocument();
  });
});

it("menyertakan baris afiliasi setelah nama penulis pada LoA, baik kosong maupun terisi", () => {
  const { getByRole, getByText, rerender } = render(
    <ManualTemplateDocument
      type="loa"
      journalName="Jurnal Uji"
      values={{ detail0: "Artikel Uji", detail1: "Penulis Uji", affiliation: "" }}
    />,
  );
  const table = getByRole("table", { name: "Identitas artikel" });
  expect(within(table).getAllByRole("rowheader").map((cell) => cell.textContent)).toEqual([
    "Judul Artikel",
    "Nama Penulis",
    "Afiliasi",
  ]);
  expect(within(table).getByRole("rowheader", { name: "Afiliasi" }).closest("tr"))
    .toHaveTextContent("—");

  rerender(
    <ManualTemplateDocument
      type="loa"
      journalName="Jurnal Uji"
      values={{
        detail0: "Artikel Uji",
        detail1: "Penulis Uji",
        affiliation: "Fakultas Hukum UMK",
      }}
    />,
  );
  expect(getByText("Fakultas Hukum UMK")).toBeInTheDocument();
});

it("menampilkan pertanyaan tersimpan dan kolom penilaian pada template LoA", () => {
  const { getByText, queryByText } = render(
    <ManualTemplateDocument
      type="loa"
      journalName="Jurnal Uji"
      values={{ questions: ["Apakah penulis sudah menyetujui edisi?"] }}
    />,
  );
  expect(getByText(/Apakah penulis sudah menyetujui edisi/)).toBeInTheDocument();
  expect(getByText("Sangat Baik")).toBeInTheDocument();
  expect(getByText("Baik")).toBeInTheDocument();
  expect(getByText("Cukup")).toBeInTheDocument();
  expect(getByText("Keterangan")).toBeInTheDocument();
  expect(queryByText(/jadwal terbit sudah dikonfirmasi/)).not.toBeInTheDocument();
});

it("menampilkan tabel invoice dan menghitung total dari beberapa item", () => {
  const { getByRole, getByText } = render(
    <ManualTemplateDocument
      type="invoice"
      journalName="Jurnal Uji"
      values={{
        invoiceItems: [
          { description: "Biaya APC", quantity: "2", unitPrice: "100000" },
          { description: "Penyuntingan", quantity: "1", unitPrice: "15000" },
        ],
      }}
    />,
  );
  expect(getByRole("table", { name: "Rincian biaya invoice" })).toBeInTheDocument();
  expect(getByText("200.000")).toBeInTheDocument();
  expect(getByText("215.000")).toBeInTheDocument();
});
