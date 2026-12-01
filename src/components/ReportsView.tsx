import { useMemo, useState } from "react";

type Product = { codigo: string; nombre: string; cantidad: number; precio: number };
type Sale = { id: string; fecha: string; codigo: string; nombre: string; cantidad: number; importe: number; regalo: boolean };

const money = (n: number) => n.toLocaleString("es-AR", { style: "currency", currency: "ARS" });
const fmtDate = (f: string) => f.split("-").reverse().join("/");
const th = "border border-grid bg-header-cell px-2 py-1.5 text-left font-semibold";
const td = "border border-grid px-2 py-1.5 whitespace-nowrap";

export function ReportsView({ products, sales }: { products: Product[]; sales: Sale[] }) {
  const [busy, setBusy] = useState(false);

  const byProduct = useMemo(() => {
    const m = new Map<string, { codigo: string; nombre: string; vendidas: number; regaladas: number; total: number }>();
    sales.forEach((s) => {
      const r = m.get(s.codigo) ?? { codigo: s.codigo, nombre: s.nombre, vendidas: 0, regaladas: 0, total: 0 };
      if (s.regalo) r.regaladas += s.cantidad;
      else r.vendidas += s.cantidad;
      r.total += s.importe;
      m.set(s.codigo, r);
    });
    return [...m.values()].sort((a, b) => b.vendidas - a.vendidas);
  }, [sales]);
  const stockOf = (c: string) => products.find((p) => p.codigo === c)?.cantidad;
  const history = useMemo(() => [...sales].sort((a, b) => b.fecha.localeCompare(a.fecha)), [sales]);
  const totUnits = byProduct.reduce((a, r) => a + r.vendidas, 0);
  const totGifts = byProduct.reduce((a, r) => a + r.regaladas, 0);
  const totMoney = byProduct.reduce((a, r) => a + r.total, 0);

  const makePdf = async () => {
    setBusy(true);
    try {
      const { jsPDF } = await import("jspdf");
      const autoTable = (await import("jspdf-autotable")).default;
      const doc = new jsPDF();
      const hoy = new Date().toLocaleDateString("es-AR");
      doc.setFontSize(16);
      doc.text("Creadores de Fantasías — Planilla de ventas", 14, 16);
      doc.setFontSize(10);
      doc.text(`Generado el ${hoy}  ·  Total recaudado: ${money(totMoney)}  ·  Unidades vendidas: ${totUnits}`, 14, 23);
      const styles = { headStyles: { fillColor: [60, 90, 70] as [number, number, number] }, styles: { fontSize: 9 } };
      doc.setFontSize(12);
      doc.text("Total por producto", 14, 32);
      autoTable(doc, {
        ...styles,
        startY: 35,
        head: [["Código", "Producto", "Vendidas", "Regaladas", "Recaudado", "Stock actual"]],
        body: byProduct.map((r) => [r.codigo, r.nombre, r.vendidas, r.regaladas, money(r.total), stockOf(r.codigo) ?? "—"]),
        foot: [["", "TOTAL", totUnits, totGifts, money(totMoney), ""]],
      });
      const y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
      doc.text("Historial de todas las ventas", 14, y);
      autoTable(doc, {
        ...styles,
        startY: y + 3,
        head: [["Fecha", "Código", "Producto", "Cantidad", "Importe"]],
        body: history.map((s) => [fmtDate(s.fecha), s.codigo, s.nombre, s.cantidad, s.regalo ? "Regalo" : money(s.importe)]),
      });
      const blob = doc.output("blob");
      const name = `planilla-ventas-${new Date().toISOString().slice(0, 10)}.pdf`;
      const file = new File([blob], name, { type: "application/pdf" });
      if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: name });
          return;
        } catch (e) {
          if ((e as DOMException).name === "AbortError") return;
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">📊 Informes y planilla</h1>
      <div className="grid gap-3 sm:grid-cols-3">
        <Card label="Total recaudado" value={money(totMoney)} />
        <Card label="Unidades vendidas" value={String(totUnits)} />
        <Card label="Ventas registradas" value={String(sales.length)} />
      </div>
      <button
        onClick={makePdf}
        disabled={busy}
        className="w-full rounded bg-primary px-4 py-3 text-base font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
      >
        {busy ? "Armando PDF…" : "📄 Descargar / Compartir PDF"}
      </button>

      <section>
        <h2 className="mb-2 font-semibold">Total por producto</h2>
        <div className="overflow-x-auto rounded border border-grid bg-card">
          <table className="w-full border-collapse font-mono text-sm">
            <thead>
              <tr>{["Código", "Producto", "Vendidas", "Regaladas", "Recaudado", "Stock actual"].map((h) => <th key={h} className={th}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {byProduct.length === 0 && <tr><td colSpan={6} className={`${td} text-center text-muted-foreground`}>Sin ventas todavía</td></tr>}
              {byProduct.map((r) => (
                <tr key={r.codigo} className="even:bg-muted">
                  <td className={td}>{r.codigo}</td><td className={td}>{r.nombre}</td><td className={td}>{r.vendidas}</td>
                  <td className={td}>{r.regaladas}</td><td className={td}>{money(r.total)}</td><td className={td}>{stockOf(r.codigo) ?? "—"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-secondary font-bold">
                <td className={td} /><td className={td}>TOTAL</td><td className={td}>{totUnits}</td><td className={td}>{totGifts}</td><td className={td}>{money(totMoney)}</td><td className={td} />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section>
        <h2 className="mb-2 font-semibold">Historial de todas las ventas</h2>
        <div className="max-h-[480px] overflow-auto rounded border border-grid bg-card">
          <table className="w-full border-collapse font-mono text-sm">
            <thead>
              <tr>{["Fecha", "Código", "Producto", "Cantidad", "Importe"].map((h) => <th key={h} className={th}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {history.map((s) => (
                <tr key={s.id} className="even:bg-muted">
                  <td className={td}>{fmtDate(s.fecha)}</td><td className={td}>{s.codigo}</td><td className={td}>{s.nombre}</td>
                  <td className={td}>{s.cantidad}</td><td className={td}>{s.regalo ? "🎁 Regalo" : money(s.importe)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Card({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-grid bg-card p-4">
      <div className="text-sm text-muted-foreground">{label}</div>
      <div className="text-2xl font-bold">{value}</div>
    </div>
  );
}
