// Public journal identity shown on the sign-in home. It mirrors the journal record
// stored in the database and is kept as static copy so the public home page does not
// need read access to journal rows.
export const JOURNAL_IDENTITY = {
  name: "Legal Advice Journal of Law",
  publisher: "Universitas Muhammadiyah Kendari",
  address: "Jl. K.H. Ahmad Dahlan No. 10 Kendari Sulawesi Tenggara",
  email: "magister.hukum@umkendari.ac.id",
  website: "jurnal.fhumkendari.ac.id/index/JLA",
  eIssn: "3064-5107",
} as const;
