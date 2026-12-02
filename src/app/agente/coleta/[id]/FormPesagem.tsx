"use client";
// Formulário do UC05: pesos por material + rejeito → resumo com total → confirmado.
import Link from "next/link";
import { useState, useTransition } from "react";
import { marcarNaoRealizada, registrarPesagem, type ResultadoPesagem } from "@/app/acoes";
import type { Material } from "@/lib/dados";
import { salvarPendente } from "@/lib/offline";
import { rejeitoValido, validarPesos } from "@/lib/regras";
import { Alerta, PilulaMaterial, kg } from "@/componentes/ui";

type Linha = { materialId: string; nome: string; sacos: number | null; texto: string };

const MOTIVOS = ["Gerador ausente", "Não havia material", "Acesso impedido", "Material fora do padrão"];

// Aceita "12,5" ou "12.5" (teclado de celular brasileiro usa vírgula).
function numero(texto: string) {
  const t = texto.trim().replace(",", ".");
  return t === "" ? NaN : Number(t);
}

export function FormPesagem({
  coletaId,
  descricao,
  solicitados,
  materiais,
}: {
  coletaId: string;
  descricao: string;
  solicitados: { materialId: string; nome: string; sacos: number }[];
  materiais: Material[];
}) {
  const [linhas, setLinhas] = useState<Linha[]>(solicitados.map((s) => ({ ...s, texto: "" })));
  const [rejeito, setRejeito] = useState("0");
  const [semInternet, setSemInternet] = useState(false);
  const [etapa, setEtapa] = useState<"preencher" | "resumo" | "feito" | "guardado" | "nao-realizada">("preencher");
  const [confirmou500, setConfirmou500] = useState(false);
  const [erros, setErros] = useState<string[]>([]);
  const [resultado, setResultado] = useState<ResultadoPesagem | null>(null);
  const [motivo, setMotivo] = useState("");
  const [mostrarNaoRealizada, setMostrarNaoRealizada] = useState(false);
  const [enviando, iniciar] = useTransition();

  const pesos = linhas.map((l) => ({ materialId: l.materialId, material: l.nome, pesoKg: numero(l.texto) }));
  const rejeitoKg = numero(rejeito);
  const totalMateriais = pesos.reduce((s, p) => s + (Number.isFinite(p.pesoKg) ? p.pesoKg : 0), 0);
  const v = validarPesos(pesos);
  const naoSolicitados = materiais.filter((m) => !linhas.some((l) => l.materialId === m.id));

  // Passo 5: valida RN07 e RN08 e mostra o total.
  function revisar() {
    const e = [...v.erros];
    if (!rejeitoValido(rejeitoKg)) e.push("Informe o rejeito em kg (use 0 se não houver).");
    setErros(e);
    setConfirmou500(false);
    if (e.length === 0) setEtapa("resumo");
  }

  function confirmar() {
    const dados = {
      coletaId,
      pesos: pesos.map((p) => ({ materialId: p.materialId, pesoKg: p.pesoKg })),
      rejeitoKg,
      confirmouAcima500: confirmou500,
      registradaEm: new Date().toISOString(),
    };
    if (semInternet) {
      // RN14 simulada: guarda no aparelho com o horário do registro.
      salvarPendente({ ...dados, descricao });
      setEtapa("guardado");
      return;
    }
    iniciar(async () => {
      const r = await registrarPesagem(dados);
      setResultado(r);
      if (r.ok) setEtapa("feito");
      else {
        setErros(r.erros);
        setEtapa("preencher");
      }
    });
  }

  function naoRealizada() {
    iniciar(async () => {
      const r = await marcarNaoRealizada(coletaId, motivo);
      if (r.ok) setEtapa("nao-realizada");
      else setErros(r.erros);
    });
  }

  // ---------------------------------------------------------- finais
  if (etapa === "feito" && resultado?.ok) {
    return (
      <div className="space-y-4">
        <Alerta tipo="ok">
          <p className="font-semibold">Coleta realizada! Pesos registrados.</p>
        </Alerta>
        <div className="cartao space-y-2">
          <h2 className="font-semibold">Lotes atualizados</h2>
          {resultado.lotes.map((l) => (
            <div key={l.numero} className="flex items-center justify-between text-sm">
              <PilulaMaterial nome={l.material} extra={`lote ${l.numero}`} />
              <span>
                {kg(l.antes)} → <b>{kg(l.depois)}</b>
                {l.status === "disponivel" && <span className="ml-1 font-semibold text-musgo">· disponível</span>}
              </span>
            </div>
          ))}
          <p className="text-xs text-cinza-musgo">
            Rejeito de {kg(rejeitoKg)} somado ao total destinado ao aterro. O lote fica disponível para a indústria a
            partir de 100 kg.
          </p>
        </div>
        <Link href="/agente" className="btn-primario w-full">Voltar às coletas do dia</Link>
      </div>
    );
  }
  if (etapa === "guardado") {
    return (
      <div className="space-y-4">
        <Alerta tipo="aviso">
          Sem internet: a pesagem ficou salva no aparelho como <b>pendente de envio</b>. Ela vale com o horário de
          agora e será enviada quando a conexão voltar.
        </Alerta>
        <Link href="/agente" className="btn-primario w-full">Voltar às coletas do dia</Link>
      </div>
    );
  }
  if (etapa === "nao-realizada") {
    return (
      <div className="space-y-4">
        <Alerta tipo="aviso">Coleta marcada como não realizada ({motivo}). Ela voltou para a agenda da cooperativa.</Alerta>
        <Link href="/agente" className="btn-primario w-full">Voltar às coletas do dia</Link>
      </div>
    );
  }

  // ---------------------------------------------------------- resumo
  if (etapa === "resumo") {
    return (
      <div className="space-y-4">
        <div className="cartao space-y-2">
          <h2 className="text-xl font-semibold">Confira os pesos</h2>
          {pesos.map((p) => (
            <div key={p.materialId} className="flex items-center justify-between">
              <PilulaMaterial nome={p.material} />
              <b>{kg(p.pesoKg)}</b>
            </div>
          ))}
          <div className="flex items-center justify-between border-t border-linha pt-2 text-sm">
            <span>Recicláveis</span>
            <b>{kg(totalMateriais)}</b>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span>Rejeito (vai para o aterro)</span>
            <b>{kg(rejeitoKg)}</b>
          </div>
          <div className="flex items-center justify-between font-titulo text-lg">
            <span>Total pesado</span>
            <b>{kg(totalMateriais + rejeitoKg)}</b>
          </div>
        </div>
        {v.precisaConfirmacao.length > 0 && (
          // Fluxo alternativo (3): peso fora da faixa (RN07).
          <Alerta tipo="aviso">
            <p>Peso acima de 500 kg em: <b>{v.precisaConfirmacao.join(", ")}</b>. Confira na balança.</p>
            <label className="mt-2 flex items-center gap-2 font-semibold">
              <input type="checkbox" className="size-5" checked={confirmou500}
                onChange={(e) => setConfirmou500(e.target.checked)} />
              Confirmo que o peso está correto
            </label>
          </Alerta>
        )}
        <button className="btn-primario w-full" onClick={confirmar}
          disabled={enviando || (v.precisaConfirmacao.length > 0 && !confirmou500)}>
          {enviando ? "Salvando…" : semInternet ? "Confirmar e guardar no aparelho" : "Confirmar pesagem"}
        </button>
        <button className="btn-secundario w-full" onClick={() => setEtapa("preencher")} disabled={enviando}>
          Corrigir valores
        </button>
      </div>
    );
  }

  // ---------------------------------------------------------- preencher
  return (
    <div className="space-y-6">
      <label className="flex items-center justify-between rounded-controle bg-folha-clara p-3 text-sm font-semibold text-musgo">
        <span>{semInternet ? "● Modo sem internet (simulado)" : "● Online"}</span>
        <span className="flex items-center gap-2 font-normal">
          Simular sem internet
          <input type="checkbox" className="size-5" checked={semInternet} onChange={(e) => setSemInternet(e.target.checked)} />
        </span>
      </label>

      {erros.length > 0 && (
        <Alerta>
          <ul className="list-disc pl-4">{erros.map((e) => <li key={e}>{e}</li>)}</ul>
        </Alerta>
      )}

      <section className="space-y-2">
        <h2 className="rotulo">Peso por material (kg)</h2>
        {linhas.map((l, i) => (
          <div key={l.materialId} className="cartao space-y-2 py-3">
            <div className="flex items-center justify-between">
              <PilulaMaterial nome={l.nome} extra={l.sacos ? `estimado ${l.sacos} saco(s)` : "não solicitado"} />
              {linhas.length > 1 && (
                <button type="button" className="text-xs text-cinza-musgo underline"
                  onClick={() => setLinhas(linhas.filter((_, j) => j !== i))}>
                  remover
                </button>
              )}
            </div>
            <div className="relative">
              <input aria-label={`Peso de ${l.nome} em kg`} className="campo pr-10 text-lg font-semibold"
                inputMode="decimal" placeholder="0,0" value={l.texto}
                onChange={(e) => setLinhas(linhas.map((x, j) => (j === i ? { ...x, texto: e.target.value } : x)))} />
              <span className="absolute right-3 top-3 text-cinza-musgo">kg</span>
            </div>
          </div>
        ))}

        {/* Fluxo alternativo (3): material não solicitado encontrado na triagem. */}
        {naoSolicitados.length > 0 && (
          <select className="campo text-sm" value="" aria-label="Adicionar material não solicitado"
            onChange={(e) => {
              const m = materiais.find((x) => x.id === e.target.value);
              if (m) setLinhas([...linhas, { materialId: m.id, nome: m.nome, sacos: null, texto: "" }]);
            }}>
            <option value="">+ Adicionar material não solicitado…</option>
            {naoSolicitados.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
        )}
      </section>

      <section>
        <label>
          <span className="rotulo">Rejeito (kg) – material não reciclável, vai para o aterro</span>
          <input className="campo" inputMode="decimal" value={rejeito} onChange={(e) => setRejeito(e.target.value)} />
        </label>
      </section>

      <button className="btn-primario w-full" onClick={revisar}>Revisar pesagem →</button>

      {/* Fluxo alternativo (1): coleta não realizada. */}
      <section className="border-t border-linha pt-4">
        {!mostrarNaoRealizada ? (
          <button className="btn w-full text-erro" onClick={() => setMostrarNaoRealizada(true)}>
            Não consegui fazer esta coleta
          </button>
        ) : (
          <div className="space-y-2">
            <label>
              <span className="rotulo">Motivo</span>
              <select className="campo" value={motivo} onChange={(e) => setMotivo(e.target.value)}>
                <option value="">Escolha…</option>
                {MOTIVOS.map((m) => <option key={m}>{m}</option>)}
              </select>
            </label>
            <button className="btn w-full border border-erro text-erro" disabled={!motivo || enviando} onClick={naoRealizada}>
              Marcar como não realizada
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
