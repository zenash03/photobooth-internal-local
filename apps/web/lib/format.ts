const idr = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });

/** "Rp 25.000" */
export function formatIdr(n: number): string {
  return idr.format(n);
}

/** Compact for chart axes: "Rp 1,2 jt", "Rp 250 rb". */
export function formatIdrShort(n: number): string {
  if (n >= 1_000_000) return `Rp ${(n / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;
  if (n >= 1_000) return `Rp ${(n / 1_000).toLocaleString("id-ID", { maximumFractionDigits: 0 })} rb`;
  return `Rp ${n}`;
}
