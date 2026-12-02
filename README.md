# Ciclo – coleta de recicláveis (protótipo)

Protótipo executável do projeto **Gestão de Resíduos e Economia Circular**, da disciplina Engenharia de Software 2026.2 (UFRN).

Ele implementa os dois casos de uso com maior prioridade na matriz GUT:

- **UC01 – Solicitar coleta** (Gerador)
- **UC05 – Registrar pesagem** (Agente de coleta)

Para ligar os dois, existe também um **agendamento mínimo** feito pela Cooperativa. O login foi substituído por um seletor **“Entrar como…”** no topo da tela.

## Stack

- [Next.js](https://nextjs.org) (React + servidor Node.js) com TypeScript e Tailwind CSS
- [Supabase](https://supabase.com) (PostgreSQL) como banco de dados
- Testes das regras de negócio com o executor nativo do Node (`node:test`)

## Como rodar

1. Crie um projeto no Supabase.
2. No **SQL Editor** do Supabase, rode `supabase/schema.sql` e depois `supabase/seed.sql`.
3. Copie `.env.example` para `.env.local` e preencha `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`. Os dois ficam em *Project Settings → API*.
4. Instale as dependências e rode:

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # testes das regras de negócio (RN01–RN09)
```

## Roteiro de demonstração

1. **Gerador** (ex.: Condomínio Residencial Arena): *Solicitar coleta* → marcar materiais e sacos → data e turno → revisar → confirmar. O número da solicitação aparece na tela.
2. **Cooperativa**: agendar a solicitação para um agente. A data padrão é hoje.
3. **Agente José Ferreira (Zé)**: já tem uma coleta agendada para hoje. *Registrar peso* → kg por material + rejeito → confirmar. O lote de papel passa de 100 kg e fica **disponível** (RN09).

Casos para mostrar as regras:

| Regra | Como ver |
|---|---|
| RN01 – área atendida | Entrar como “Padaria Ponta Negra (fora da área)” |
| RN03 – grande volume | Pedir mais de 20 sacos |
| RN04 – 2 solicitações abertas | Fazer uma 2ª solicitação com o Parque das Dunas e tentar uma 3ª |
| RN07 – acima de 500 kg | Digitar 600 kg em um material |
| RN14 – sem internet (simulado) | Marcar “Simular sem internet” antes de confirmar a pesagem |
| Coleta não realizada | “Não consegui fazer esta coleta” na tela de pesagem |

O botão **Reiniciar dados de demonstração** (na tela inicial, sem usuário escolhido) recria o seed com a data de hoje.

## Estrutura

```
src/
├── lib/regras.ts          # regras de negócio (RN01–RN09) como funções puras
├── lib/dados.ts           # leituras do banco
├── lib/supabase.ts        # cliente Supabase (só no servidor)
├── lib/offline.ts         # simulação da pesagem sem internet (RN14)
├── app/acoes.ts           # Server Actions: gravações, sempre validadas por regras.ts
├── app/gerador/           # T1 – Minhas coletas + UC01
├── app/cooperativa/       # agendamento mínimo
└── app/agente/            # coletas do dia + UC05
supabase/schema.sql        # tabelas (baseadas no diagrama de classes)
supabase/seed.sql          # dados de demonstração + função resetar_demo()
tests/regras.test.ts       # um teste para cada regra
```

## Links

- Repositório: https://github.com/Will-Jacks/eng-software-recycle
- Protótipo publicado: *a preencher após o deploy*
