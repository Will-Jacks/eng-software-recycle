// Pequenos componentes visuais reaproveitados nas telas.

const COR_MATERIAL: Record<string, string> = {
  papel: "bg-mat-papel",
  plastico: "bg-mat-plastico",
  vidro: "bg-mat-vidro",
  metal: "bg-mat-metal",
};

export function chaveMaterial(nome: string) {
  return nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split("/")[0];
}

export function PilulaMaterial({ nome, extra }: { nome: string; extra?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-linha bg-papel px-2.5 py-1 text-sm font-medium">
      <span className={`size-2.5 rounded-full ${COR_MATERIAL[chaveMaterial(nome)] ?? "bg-cinza-musgo"}`} />
      {nome}
      {extra && <span className="text-cinza-musgo">· {extra}</span>}
    </span>
  );
}

const COR_STATUS: Record<string, string> = {
  Solicitada: "bg-[#e8eefb] text-mat-papel",
  Agendada: "bg-aviso-claro text-aviso",
  Realizada: "bg-folha-clara text-musgo",
  "Nao realizada": "bg-erro-claro text-erro",
  Cancelada: "bg-nevoa text-cinza-musgo",
};

export function PilulaStatus({ status }: { status: string }) {
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${COR_STATUS[status] ?? ""}`}>
      {status === "Nao realizada" ? "Não realizada" : status}
    </span>
  );
}

export function Alerta({
  tipo = "erro",
  children,
}: {
  tipo?: "erro" | "aviso" | "ok";
  children: React.ReactNode;
}) {
  const cores = {
    erro: "border-erro/30 bg-erro-claro text-erro",
    aviso: "border-aviso/30 bg-aviso-claro text-aviso",
    ok: "border-musgo/20 bg-folha-clara text-musgo",
  }[tipo];
  return (
    <div role={tipo === "erro" ? "alert" : "status"} className={`rounded-controle border p-3 text-sm ${cores}`}>
      {children}
    </div>
  );
}

export function dataBR(iso: string) {
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

export const TURNO: Record<string, string> = { manha: "Manhã (8h–12h)", tarde: "Tarde (13h–17h)" };

export function kg(valor: number) {
  return `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} kg`;
}
