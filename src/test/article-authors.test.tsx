import { useState } from "react";
import { fireEvent, render, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { ArticleAuthorFields, authorDrafts } from "@/components/ArticleAuthorFields";
import { getCorrespondingAuthor } from "@/lib/journal-domain";

it("menambahkan penulis dan memindahkan korespondensi tanpa mengubah urutan", () => {
  function Form() {
    const [authors, setAuthors] = useState(() =>
      authorDrafts([{ name: "Penulis lama", email: "lama@example.com", orcid: "0000" }]),
    );
    return <ArticleAuthorFields authors={authors} onChange={setAuthors} />;
  }

  const { getByRole, getAllByRole, getByLabelText, getAllByLabelText } = render(<Form />);
  fireEvent.click(getByRole("button", { name: "Tambah penulis" }));
  const options = getAllByRole("radio", { name: "Penulis korespondensi" });
  expect(options[0]).toBeChecked();
  fireEvent.click(options[1]!);
  expect(options[0]).not.toBeChecked();
  expect(options[1]).toBeChecked();
  expect(getByLabelText("Email korespondensi")).toBeRequired();
  expect(getAllByLabelText("Nama lengkap")[0]).toHaveValue("Penulis lama");

  fireEvent.click(getByRole("button", { name: "Hapus penulis 2" }));
  expect(within(getByRole("group", { name: "Penulis artikel" })).getByRole("radio")).toBeChecked();
});

it("menyediakan dan menyimpan isian afiliasi untuk setiap penulis", () => {
  function Form() {
    const [authors, setAuthors] = useState(() =>
      authorDrafts([
        { name: "Penulis pertama", affiliation: "Fakultas Hukum UMK" },
        { name: "Penulis kedua", affiliation: "Fakultas Hukum UNHAS" },
      ]),
    );
    return <ArticleAuthorFields authors={authors} onChange={setAuthors} />;
  }

  const { getAllByLabelText, getByRole } = render(<Form />);
  const fields = getAllByLabelText("Afiliasi");
  expect(fields).toHaveLength(2);
  expect(fields[0]).toHaveValue("Fakultas Hukum UMK");
  expect(fields[1]).toHaveValue("Fakultas Hukum UNHAS");

  fireEvent.change(fields[1]!, { target: { value: "Fakultas Hukum UHO" } });
  expect(getAllByLabelText("Afiliasi")[1]).toHaveValue("Fakultas Hukum UHO");

  fireEvent.click(getByRole("button", { name: "Tambah penulis" }));
  expect(getAllByLabelText("Afiliasi")).toHaveLength(3);
});

it("memilih kontak korespondensi dan mempertahankan data penulis lama", () => {
  const authors = [
    { name: "Penulis pertama", email: "pertama@example.com", orcid: "0000" },
    { name: "Penulis kedua", email: "kedua@example.com", corresponding: true },
  ];
  expect(getCorrespondingAuthor(authors).email).toBe("kedua@example.com");
  expect(getCorrespondingAuthor([authors[0]!]).email).toBe("pertama@example.com");
  expect(authorDrafts(authors)[0]?.source?.["orcid"]).toBe("0000");
});
