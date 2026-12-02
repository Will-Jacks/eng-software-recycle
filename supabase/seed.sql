-- Ciclo – dados de demonstração.
-- Cria a função resetar_demo(), que apaga tudo e recria o seed com a data de hoje
-- (horário de Natal). Assim a coleta "Agendada para hoje" do UC05 sempre existe,
-- e o botão "Reiniciar demonstração" do app chama a mesma função.

create or replace function resetar_demo() returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  hoje date := (now() at time zone 'America/Fortaleza')::date;
  natal uuid := '00000000-0000-0000-0000-000000000001';
  lagoa uuid := '00000000-0000-0000-0000-000000000002';
  coop  uuid := '00000000-0000-0000-0000-000000000010';
  ag1   uuid := '00000000-0000-0000-0000-000000000011';
  ag2   uuid := '00000000-0000-0000-0000-000000000012';
  g1    uuid := '00000000-0000-0000-0000-000000000021';
  g2    uuid := '00000000-0000-0000-0000-000000000022';
  g3    uuid := '00000000-0000-0000-0000-000000000023';
  g4    uuid := '00000000-0000-0000-0000-000000000024';
  papel uuid := '00000000-0000-0000-0000-000000000031';
  plast uuid := '00000000-0000-0000-0000-000000000032';
  vidro uuid := '00000000-0000-0000-0000-000000000033';
  metal uuid := '00000000-0000-0000-0000-000000000034';
  s1 uuid := '00000000-0000-0000-0000-000000000041';
  s2 uuid := '00000000-0000-0000-0000-000000000042';
begin
  truncate pesagem, lote, coleta, item_solicitacao, solicitacao_coleta,
    endereco, participante, material, area_atendida, municipio restart identity cascade;

  insert into municipio (id, nome, uf, custo_tonelada_aterro) values (natal, 'Natal', 'RN', 120.00);
  insert into area_atendida (id, bairro, ativa, municipio_id) values (lagoa, 'Lagoa Nova', true, natal);

  insert into material (id, nome) values
    (papel, 'Papel/papelão'), (plast, 'Plástico'), (vidro, 'Vidro'), (metal, 'Metal');

  insert into participante (id, perfil, nome, email, telefone, cnpj) values
    (coop, 'cooperativa', 'Cooperativa Recicla Natal', 'contato@reciclanatal.exemplo', '(84) 3000-0000', '00.000.000/0001-00');
  insert into participante (id, perfil, nome, apelido, cooperativa_id) values
    (ag1, 'agente', 'José Ferreira', 'Zé', coop),
    (ag2, 'agente', 'Maria das Dores', 'Dora', coop);
  insert into participante (id, perfil, nome, email, tipo) values
    (g1, 'gerador', 'Condomínio Parque das Dunas', 'sindico@parquedunas.exemplo', 'condominio'),
    (g2, 'gerador', 'Condomínio Residencial Arena', 'sindico@arena.exemplo', 'condominio'),
    (g3, 'gerador', 'Mercadinho Lagoa Nova', 'contato@mercadinho.exemplo', 'comercio'),
    -- Gerador fora da área: serve para demonstrar o fluxo alternativo da RN01.
    (g4, 'gerador', 'Padaria Ponta Negra (fora da área)', 'contato@padaria.exemplo', 'comercio');

  insert into endereco (participante_id, logradouro, numero, cep, bairro, municipio, uf, area_id) values
    (g1, 'Av. Senador Salgado Filho', '1500', '59056-000', 'Lagoa Nova', 'Natal', 'RN', lagoa),
    (g2, 'Rua Raimundo Chaves', '220', '59064-390', 'Lagoa Nova', 'Natal', 'RN', lagoa),
    (g3, 'Av. Prudente de Morais', '3100', '59064-630', 'Lagoa Nova', 'Natal', 'RN', lagoa),
    (g4, 'Av. Engenheiro Roberto Freire', '800', '59090-000', 'Ponta Negra', 'Natal', 'RN', null);

  -- Solicitação 1: já agendada para HOJE com o agente Zé (demonstra o UC05).
  insert into solicitacao_coleta (id, gerador_id, endereco_id, data_preferida, turno, status)
    select s1, g1, e.id, hoje, 'manha', 'Agendada' from endereco e where e.participante_id = g1;
  insert into item_solicitacao (solicitacao_id, material_id, quantidade_sacos) values
    (s1, papel, 4), (s1, plast, 3), (s1, vidro, 1);
  insert into coleta (solicitacao_id, cooperativa_id, agente_id, data_agendada, status)
    values (s1, coop, ag1, hoje, 'Agendada');

  -- Solicitação 2: pendente, para a cooperativa agendar na demonstração.
  insert into solicitacao_coleta (id, gerador_id, endereco_id, data_preferida, turno, status)
    select s2, g2, e.id, hoje + 1, 'tarde', 'Solicitada' from endereco e where e.participante_id = g2;
  insert into item_solicitacao (solicitacao_id, material_id, quantidade_sacos) values
    (s2, metal, 2), (s2, plast, 5);

  -- Lote de papel já com 80 kg: a pesagem do UC05 faz ele passar de 100 kg (RN09).
  insert into lote (material_id, peso_total_kg, status) values (papel, 80, 'aberto');
end;
$$;

-- Só o servidor (service role) pode chamar a função.
revoke execute on function resetar_demo() from public, anon, authenticated;

select resetar_demo();
