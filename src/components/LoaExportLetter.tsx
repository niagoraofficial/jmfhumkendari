import { ReviewRatingTable } from "./ReviewRatingTable";
import type { CSSProperties } from "react";

const cell: CSSProperties = { border: "1px solid #222", padding: "0.08rem 0.35rem" };

export function loaUsesReferenceBrand(journal: string) {
  return journal.trim().toLowerCase() === "legal advice journal of law";
}

function LetterTable({ rows, label }: { rows: [string, string][]; label: string }) {
  return (
    <table
      aria-label={label}
      style={{
        borderCollapse: "collapse",
        width: "100%",
        margin: "0.55rem 0",
        breakInside: "avoid",
      }}
    >
      <tbody>
        {rows.map(([name, value]) => (
          <tr key={name}>
            <th scope="row" style={{ ...cell, width: "6rem", fontWeight: 400, textAlign: "left" }}>
              {name}
            </th>
            <td aria-hidden="true" style={{ ...cell, width: "0.9rem", textAlign: "center" }}>
              :
            </td>
            <td style={cell}>{value || "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function LoaExportLetter({
  number,
  journal,
  title,
  addressee,
  authors,
  authorDetails = [],
  affiliations,
  volume,
  issue,
  doi,
  revoked = false,
  heading = "SURAT PENERIMAAN ARTIKEL",
  subheading = "Letter of Acceptance",
  statement,
  questions = [],
}: {
  number: string;
  journal: string;
  title: string;
  addressee: string;
  authors: string;
  authorDetails?: { name: string; affiliation: string }[];
  affiliations: string;
  volume: string;
  issue: string;
  doi: string;
  revoked?: boolean;
  heading?: string;
  subheading?: string;
  statement?: string;
  questions?: string[];
}) {
  const showSubheading =
    Boolean(subheading.trim()) && !heading.toLowerCase().includes("letter of acceptance");
  return (
    <div
      className="journal-export-document"
      style={{
        position: "relative",
        fontFamily: '"Times New Roman", Times, serif',
        fontSize: "11px",
        lineHeight: 1.18,
      }}
    >
      <style>{`.journal-export-document, .journal-export-document * { font-family: "Times New Roman", Times, serif !important; font-size: 11px !important; line-height: 1.4 !important; } .journal-export-document h1, .journal-export-document h2, .journal-export-document h3, .journal-export-document h4, .journal-export-document h5, .journal-export-document h6 { font-size: 12px !important; line-height: 1.25 !important; }`}</style>
      <div style={{ position: "relative" }}>
        <header style={{ textAlign: "center", marginBottom: "1.1rem" }}>
          <h3
            style={{
              fontSize: "12px",
              fontWeight: 700,
              marginBottom: showSubheading ? "0.12rem" : "0.35rem",
            }}
          >
            {heading}
          </h3>
          {showSubheading && (
            <p style={{ fontWeight: 700, fontStyle: "italic", marginBottom: "0.35rem" }}>
              {subheading}
            </p>
          )}
          <p style={{ fontWeight: 700, textDecoration: "underline" }}>Nomor : {number}</p>
          {revoked && (
            <p style={{ color: "#a50000", fontWeight: 700, marginTop: "0.45rem" }}>DICABUT</p>
          )}
        </header>
        <p>
          Yth. {addressee || "Penulis"}
          <br />
          Beserta seluruh penulis
        </p>
        <p style={{ margin: "0.65rem 0 1.25rem" }}>Dengan Hormat,</p>
        <p style={{ margin: "0.5rem 0" }}>
          Berdasarkan hasil proses editorial dan penelaahan sejawat (<em>peer review</em>) yamg
          telah dilakukan oleh Dewan Editor dan /atau Reviewer <strong>{journal}</strong>, dengan
          ini kami menyampaikan bahwa artikel dengan judul :
        </p>
        <LetterTable
          label="Identitas artikel"
          rows={[
            ["Judul Artikel", title] as [string, string],
            ...(authorDetails.length
              ? authorDetails.flatMap((author, index) => [
                  [`Nama Penulis ${index + 1}`, author.name || "—"] as [string, string],
                  [`Afiliasi ${index + 1}`, author.affiliation.trim() || "—"] as [string, string],
                ])
              : [
                  ["Nama Penulis", authors] as [string, string],
                  ["Afiliasi", affiliations] as [string, string],
                ]),
          ]}
        />
        <p style={{ margin: "0.9rem 0 0.55rem" }}>
          {statement || (
            <>
              Telah <strong>DITERIMA UNTUK DITERBITKAN (ACCEPTED FOR PUBLICATION)</strong> pada{" "}
              <strong>{journal}</strong>.
            </>
          )}
        </p>
        <p style={{ margin: "0.5rem 0" }}>
          Artikel tersebut telah melalui proses proses editorial dan penalaahan dengan kebijakan dan
          standar publikasi yang berlaku pada jurnal. Berdasarkan hasil evaluasi, artikel dinyatakan
          memenuhi persyaratan subtansi ilmiah, relevansi dan kelayakan publikasi
        </p>
        <p style={{ margin: "0.5rem 0" }}>Artikel tersebut direncanakan untuk diterbitkan pada :</p>
        <LetterTable
          label="Rencana penerbitan"
          rows={[
            ["Nama Jurnal", journal],
            ["Volume", volume || "Belum ditentukan"],
            ["Nomor", issue || "Belum ditentukan"],
            ...(doi.trim() ? [["DOI", doi] as [string, string]] : []),
          ]}
        />
        <p style={{ margin: "0.5rem 0" }}>
          Penerbitan artikel tetap mengikuti proses akhir penyuntingan, tata letak, pemeriksaan
          naskah, dan prosedur publikasi yang ditetapkan oleh <strong>{journal}</strong>.
        </p>
        <p style={{ margin: "0.5rem 0" }}>
          Demikian <strong>Surat Penerimaan Artikel (Letter of Acceptance)</strong> ini dibuat
          sebagai bukti resmi bahwa artikel tersebut telah diterima untuk diterbitkan pada{" "}
          <strong>{journal}</strong>. Kami mengucapkan terima kasih atas kontribusi penulis dalam
          pengembangan ilmu pengetahuan melalui publikasi ilmiah.
        </p>
        {questions.length > 0 && (
          <section style={{ marginTop: "1rem" }}>
            <h4 style={{ fontWeight: 700 }}>Poin konfirmasi LoA</h4>
            <ReviewRatingTable rows={questions.map((question) => ({ question }))} />
          </section>
        )}
      </div>
    </div>
  );
}
