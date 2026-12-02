-- Ciclo – esquema do banco (PostgreSQL / Supabase)
-- Rode este arquivo no SQL Editor do Supabase e depois o seed.sql.
-- Nomes seguem o diagrama de classes, em snake_case e sem acento.

drop table if exists pesagem, lote, coleta, item_solicitacao, solicitacao_coleta,
  endereco, participante, material, area_atendida, municipio cascade;

create table municipio (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  uf char(2) not null,
  custo_tonelada_aterro numeric(10,2) not null default 0
);

create table area_atendida (
  id uuid primary key default gen_random_uuid(),
  bairro text not null,
  ativa boolean not null default true,
  municipio_id uuid not null references municipio(id)
);

-- Participante é abstrata no diagrama: aqui vira uma tabela só, com a coluna
-- "perfil" dizendo qual subclasse é. Colunas específicas ficam nulas nos outros perfis.
create table participante (
  id uuid primary key default gen_random_uuid(),
  perfil text not null check (perfil in ('gerador','cooperativa','agente','industria','gestor')),
  nome text not null,
  email text,
  telefone text,
  situacao text not null default 'aprovado' check (situacao in ('pendente','aprovado','recusado')),
  tipo text check (tipo in ('condominio','comercio')),          -- Gerador
  cnpj text,                                                   -- Cooperativa / Industria
  apelido text,                                                -- AgenteColeta
  cooperativa_id uuid references participante(id)              -- AgenteColeta → Cooperativa
);

-- O endereço guarda bairro/município como texto (o que o gerador informou)
-- e area_id quando ele cai dentro de uma área atendida (RN01).
create table endereco (
  id uuid primary key default gen_random_uuid(),
  participante_id uuid not null references participante(id),
  logradouro text not null,
  numero text not null,
  cep text not null,
  bairro text not null,
  municipio text not null,
  uf char(2) not null,
  area_id uuid references area_atendida(id)
);

create table material (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique
);

create table solicitacao_coleta (
  id uuid primary key default gen_random_uuid(),
  numero serial unique,
  gerador_id uuid not null references participante(id),
  endereco_id uuid not null references endereco(id),
  data_preferida date not null,
  turno text not null check (turno in ('manha','tarde')),
  status text not null default 'Solicitada'
    check (status in ('Solicitada','Agendada','Realizada','Nao realizada','Cancelada')),
  grande_volume boolean not null default false,
  criada_em timestamptz not null default now()
);

create table item_solicitacao (
  id uuid primary key default gen_random_uuid(),
  solicitacao_id uuid not null references solicitacao_coleta(id) on delete cascade,
  material_id uuid not null references material(id),
  quantidade_sacos int not null check (quantidade_sacos >= 1)
);

-- 1 solicitação → 0..1 coleta (unique em solicitacao_id).
create table coleta (
  id uuid primary key default gen_random_uuid(),
  solicitacao_id uuid not null unique references solicitacao_coleta(id),
  cooperativa_id uuid not null references participante(id),
  agente_id uuid not null references participante(id),
  data_agendada date not null,
  status text not null default 'Agendada'
    check (status in ('Agendada','Realizada','Nao realizada','Cancelada')),
  rejeito_kg numeric(10,3),
  realizada_em timestamptz,
  motivo_nao_realizada text
);

create table lote (
  id uuid primary key default gen_random_uuid(),
  numero serial unique,
  material_id uuid not null references material(id),
  peso_total_kg numeric(10,3) not null default 0,
  status text not null default 'aberto' check (status in ('aberto','disponivel','destinado'))
);

create table pesagem (
  id uuid primary key default gen_random_uuid(),
  coleta_id uuid not null references coleta(id),
  material_id uuid not null references material(id),
  lote_id uuid not null references lote(id),
  peso_kg numeric(10,3) not null check (peso_kg > 0),
  data_hora timestamptz not null default now()
);

-- Segurança: RLS ligado e nenhuma policy. Assim a chave pública (anon) não lê nada;
-- só o servidor Next.js, com a service role key, acessa o banco.
alter table municipio enable row level security;
alter table area_atendida enable row level security;
alter table participante enable row level security;
alter table endereco enable row level security;
alter table material enable row level security;
alter table solicitacao_coleta enable row level security;
alter table item_solicitacao enable row level security;
alter table coleta enable row level security;
alter table lote enable row level security;
alter table pesagem enable row level security;
