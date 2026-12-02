"use client";
// Formulário do UC01 em 3 etapas: preencher → resumo → confirmado.
// As validações rodam aqui para dar retorno rápido e de novo no servidor (acoes.ts).
import Link from "next/link";
import { useState, useTransition } from "react";
import { solicitarColeta, type ResultadoSolicitacao } from "@/app/acoes";
import type { Endereco, Material } from "@/lib/dados";
import { dataPreferidaValida, estaNaArea, validarSacos, type Area } from "@/lib/regras";
import { Alerta, PilulaMaterial, TURNO, chaveMaterial, dataBR } from "@/componentes/ui";

const BORDA_MATERIAL: Record<string, string> = {
  papel: "border-mat-papel text-mat-papel bg-[#eaf1fa]",
  plastico: "border-mat-plastico text-mat-plastico bg-[#fbecea]",
  vidro: "border-mat-vidro text-mat-vidro bg-[#e7f4ec]",
  metal: "border-mat-metal text-[#8a6500] bg-[#fbf3dc]",
};

type Props = {
  materiais: Material[];
  endereco: Endereco | null;
  enderecoNaArea: boolean;
  bairrosAtendidos: string;
  dataMinima: string;
  hoje: string;
  areas: Area[];
};

export function FormSolicitacao({ materiais, endereco, enderecoNaArea, bairrosAtendidos, dataMinima, hoje, areas }: Props) {
  // sacos[materialId] existe só para os materiais marcados.
  const [sacos, setSacos] = useState<Record<string, number>>({});
  const [data, setData] = useState(dataMinima);
  const [turno, setTurno] = useState<"manha" | "tarde">("manha");
  const [usarOutro, setUsarOutro] = useState(!enderecoNaArea);
  const [outro, setOutro] = useState({ logradouro: "", numero: "", cep: "", bairro: "" });
  const [etapa, setEtapa] = useState<"preencher" | "resumo" | "enviado">("preencher");
  const [erros, setErros] = useState<string[]>([]);
  const [resultado, setResultado] = useState<ResultadoSolicitacao | null>(null);
  const [enviando, iniciar] = useTransition();

  const itens = Object.entries(sacos).map(([materialId, q]) => ({ materialId, sacos: q }));
  const { total, grandeVolume } = validarSacos(itens.map((i) => i.sacos));
  const nome = (id: string) => materiais.find((m) => m.id === id)?.nome ?? "";

  function alternar(id: string) {
    setSacos((atual) => {
      const novo = { ...atual };
      if (id in novo) delete novo[id];
      else novo[id] = 1;
      return novo;
    });
  }

  // Passo 5: valida RN01, RN03 e a data antes de mostrar o resumo.
  function revisar() {
    const e = [...validarSacos(itens.map((i) => i.sacos)).erros];
    if (!dataPreferidaValida(data, hoje)) {
      e.push(`Escolha um dia útil a partir de ${dataBR(dataMinima)}.`);
    }
    if (usarOutro) {
      if (!outro.logradouro.trim() || !outro.numero.trim() || !outro.cep.trim() || !outro.bairro.trim()) {
        e.push("Preencha rua, número, CEP e bairro do endereço.");
      } else if (
        !estaNaArea({ bairro: outro.bairro, municipio: "Natal", uf: "RN" }, areas)
      ) {
        e.push(`Só atendemos o bairro ${bairrosAtendidos}. Verifique o endereço.`);
      }
    } else if (!endereco) {
      e.push("Você não tem endereço cadastrado. Informe um endereço.");
    }
    setErros(e);
    if (e.length === 0) setEtapa("resumo");
  }

  function confirmar() {
    iniciar(async () => {
      const r = await solicitarColeta({
        itens,
        dataPreferida: data,
        turno,
        outroEndereco: usarOutro ? outro : null,
      });
      setResultado(r);
      if (r.ok) setEtapa("enviado");
      else {
        setErros(r.erros);
        setEtapa("preencher");
      }
    });
  }

  // ---------------------------------------------------------- etapa 3: confirmado
  if (etapa === "enviado" && resultado?.ok) {
    return (
      <div className="space-y-4">
        <div className="cartao space-y-2 text-center">
          <p className="text-sm text-cinza-musgo">Solicitação registrada</p>
          <p className="font-titulo text-5xl font-bold text-musgo">nº {resultado.numero}</p>
          <p className="text-sm">Status: Solicitada. A cooperativa vai agendar a coleta.</p>
          {resultado.grandeVolume && (
            <Alerta tipo="aviso">Grande volume: a cooperativa vai confirmar a viabilidade.</Alerta>
          )}
        </div>
        <Link href="/gerador" className="btn-primario w-full">
          Ver minhas coletas
        </Link>
      </div>
    );
  }

  const enderecoTexto = usarOutro
    ? `${outro.logradouro}, ${outro.numero} – ${outro.bairro}, Natal/RN · CEP ${outro.cep}`
    : endereco
      ? `${endereco.logradouro}, ${endereco.numero} – ${endereco.bairro}, ${endereco.municipio}/${endereco.uf}`
      : "";

  // ---------------------------------------------------------- etapa 2: resumo
  if (etapa === "resumo") {
    return (
      <div className="space-y-4">
        <div className="cartao space-y-3">
          <h2 className="text-xl font-semibold">Confira a solicitação</h2>
          <div className="flex flex-wrap gap-2">
            {itens.map((i) => (
              <PilulaMaterial key={i.materialId} nome={nome(i.materialId)} extra={`${i.sacos} saco(s)`} />
            ))}
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-cinza-musgo">Volume</dt>
            <dd>{total} saco(s) de 100 L</dd>
            <dt className="text-cinza-musgo">Endereço</dt>
            <dd>{enderecoTexto}</dd>
            <dt className="text-cinza-musgo">Data</dt>
            <dd>{dataBR(data)}</dd>
            <dt className="text-cinza-musgo">Turno</dt>
            <dd>{TURNO[turno]}</dd>
          </dl>
          {grandeVolume && (
            <Alerta tipo="aviso">
              Mais de 20 sacos: a solicitação será marcada como grande volume e a cooperativa vai confirmar a
              viabilidade.
            </Alerta>
          )}
        </div>
        <button className="btn-primario w-full" onClick={confirmar} disabled={enviando}>
          {enviando ? "Enviando…" : "Confirmar solicitação"}
        </button>
        <button className="btn-secundario w-full" onClick={() => setEtapa("preencher")} disabled={enviando}>
          Voltar e corrigir
        </button>
        {/* Fluxo alternativo (6): desistência, nada é gravado. */}
        <Link href="/gerador" className="btn w-full text-cinza-musgo">
          Desistir
        </Link>
      </div>
    );
  }

  // ---------------------------------------------------------- etapa 1: preencher
  return (
    <div className="space-y-6">
      {erros.length > 0 && (
        <Alerta>
          <ul className="list-disc pl-4">
            {erros.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
          {resultado && !resultado.ok && resultado.abertas && (
            <p className="mt-2">
              Abertas: {resultado.abertas.map((a) => `nº ${a.numero} (${a.status})`).join(", ")}
            </p>
          )}
        </Alerta>
      )}

      <section>
        <h2 className="rotulo">Tipo de material</h2>
        <div className="grid grid-cols-2 gap-2">
          {materiais.map((m) => {
            const marcado = m.id in sacos;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={marcado}
                onClick={() => alternar(m.id)}
                className={`btn rounded-cartao border-2 ${
                  marcado ? BORDA_MATERIAL[chaveMaterial(m.nome)] : "border-linha bg-papel text-tinta"
                }`}
              >
                {marcado ? "✓ " : ""}
                {m.nome}
              </button>
            );
          })}
        </div>
        {/* Fluxo alternativo (3): material não aceito. */}
        <p className="mt-2 text-xs text-cinza-musgo">
          Orgânicos, eletrônicos, entulho e resíduos perigosos não são recolhidos no piloto. Leve-os ao ecoponto
          municipal.
        </p>
      </section>

      {itens.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-baseline justify-between">
            <h2 className="rotulo">Volume estimado</h2>
            <span className="text-xs text-cinza-musgo">sacos de 100 L</span>
          </div>
          {itens.map((i) => (
            <div key={i.materialId} className="cartao flex items-center justify-between gap-3 py-2">
              <PilulaMaterial nome={nome(i.materialId)} />
              <Contador
                valor={i.sacos}
                rotulo={`Sacos de ${nome(i.materialId)}`}
                aoMudar={(v) => setSacos((s) => ({ ...s, [i.materialId]: v }))}
              />
            </div>
          ))}
          <p className="text-sm">
            Total: <b>{total} saco(s)</b>
            {grandeVolume && <span className="ml-2 font-semibold text-aviso">· grande volume</span>}
          </p>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="rotulo">Endereço de coleta</h2>
        {endereco && !usarOutro && (
          <div className="cartao text-sm">
            {endereco.logradouro}, {endereco.numero} – {endereco.bairro}, {endereco.municipio}/{endereco.uf}
          </div>
        )}
        {endereco && !enderecoNaArea && (
          // Pré-condição RN01: endereço cadastrado fora da área.
          <Alerta>
            Seu endereço cadastrado ({endereco.bairro}) fica fora da área atendida. Só atendemos o bairro{" "}
            {bairrosAtendidos}.
          </Alerta>
        )}
        {usarOutro && (
          <div className="grid grid-cols-3 gap-2">
            <input className="campo col-span-3" placeholder="Rua / avenida" value={outro.logradouro}
              onChange={(e) => setOutro({ ...outro, logradouro: e.target.value })} />
            <input className="campo" placeholder="Número" value={outro.numero}
              onChange={(e) => setOutro({ ...outro, numero: e.target.value })} />
            <input className="campo col-span-2" placeholder="CEP" inputMode="numeric" value={outro.cep}
              onChange={(e) => setOutro({ ...outro, cep: e.target.value })} />
            <input className="campo col-span-3" placeholder="Bairro" value={outro.bairro}
              onChange={(e) => setOutro({ ...outro, bairro: e.target.value })} />
            <p className="col-span-3 text-xs text-cinza-musgo">Natal/RN · atendemos só {bairrosAtendidos}.</p>
          </div>
        )}
        {endereco && enderecoNaArea && (
          <button type="button" className="text-sm font-semibold text-musgo underline"
            onClick={() => setUsarOutro(!usarOutro)}>
            {usarOutro ? "Usar o endereço cadastrado" : "Usar outro endereço"}
          </button>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="rotulo">Data preferida e turno</h2>
        <input type="date" className="campo" min={dataMinima} value={data} onChange={(e) => setData(e.target.value)} />
        <div className="grid grid-cols-2 gap-2">
          {(["manha", "tarde"] as const).map((t) => (
            <button key={t} type="button" aria-pressed={turno === t} onClick={() => setTurno(t)}
              className={`btn border ${turno === t ? "border-folha bg-folha-clara text-musgo" : "border-linha bg-papel"}`}>
              {TURNO[t]}
            </button>
          ))}
        </div>
      </section>

      <button className="btn-primario w-full" onClick={revisar}>
        Revisar solicitação →
      </button>
    </div>
  );
}

function Contador({ valor, rotulo, aoMudar }: { valor: number; rotulo: string; aoMudar: (v: number) => void }) {
  return (
    <div className="flex items-center gap-1">
      <button type="button" className="btn-secundario w-12 px-0" aria-label="Menos um saco"
        onClick={() => aoMudar(Math.max(1, valor - 1))}>
        −
      </button>
      <input aria-label={rotulo} className="campo w-16 text-center" inputMode="numeric" value={valor}
        onChange={(e) => aoMudar(Number(e.target.value.replace(/\D/g, "")) || 0)} />
      <button type="button" className="btn-secundario w-12 px-0" aria-label="Mais um saco"
        onClick={() => aoMudar(valor + 1)}>
        +
      </button>
    </div>
  );
}

