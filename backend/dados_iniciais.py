"""Dados fictícios. Usados apenas quando DEMO_MODE=true."""
from datetime import datetime, timedelta
from relogio import agora_brasilia
from werkzeug.security import generate_password_hash


def preencher_banco_inicial(banco):
    if banco.execute('SELECT count(*) FROM users').fetchone()[0]:
        return
    agora = agora_brasilia()
    with banco:
        for nome, perfil, unidade in [('Gabriel Silveira', 'morador', 'B-304'), ('Adones Guimarães', 'sindico', 'Administração'), ('Portaria', 'portaria', 'Portaria')]:
            banco.execute('INSERT INTO users(name,email,password,role,unit) VALUES (?,?,?,?,?)', (nome, f'{perfil}@demo.local', generate_password_hash('CondoDemo2026!'), perfil, unidade))
        for nome, capacidade in [('Salão de festas', 50), ('Churrasqueira', 20), ('Quadra esportiva', 12)]:
            banco.execute('INSERT INTO areas(name,capacity,rules) VALUES (?,?,?)', (nome, capacidade, f'Até {capacidade} pessoas. Respeite os horários, mantenha o espaço limpo e evite som alto após 22h.'))
        banco.execute('INSERT INTO reservations(user_id,area_id,date,slot) VALUES (1,1,?,?)', ((agora + timedelta(days=4)).date().isoformat(), '19:00 – 23:00'))
        for titulo, local, situacao, categoria in [('Iluminação do corredor', 'Bloco B · 2º andar', 'Em atendimento', 'Manutenção'), ('Vazamento na garagem', 'Subsolo · vaga 42', 'Aguardando retorno', 'Manutenção'), ('Ruído fora do horário', 'Bloco A · 5º andar', 'Resolvida', 'Convivência'), ('Interfone sem funcionamento', 'Unidade 304', 'Resolvida', 'Manutenção')]:
            banco.execute('INSERT INTO occurrences(user_id,title,description,location,category,priority,status,created_at) VALUES (1,?,?,?,?,?,?,?)', (titulo, 'Solicitação de demonstração para acompanhamento da administração.', local, categoria, 'Média', situacao, agora.isoformat()))
        for titulo, conteudo, tipo in [('Limpeza da caixa d’água', 'Limpeza programada para o dia 30, a partir das 08h.', 'Aviso'), ('Assembleia mensal do condomínio', 'Participe da próxima assembleia no salão de reuniões, às 20h.', 'Aviso'), ('Manutenção emergencial no elevador', 'Amanhã, das 09h às 12h. Utilize o elevador de serviço durante a manutenção.', 'Urgente')]:
            banco.execute('INSERT INTO announcements(title,content,kind,created_at) VALUES (?,?,?,?)', (titulo, conteudo, tipo, agora.isoformat()))
        for tipo, conteudo in [('Dependente', 'Ana Silveira · Cônjuge'), ('Veículo', 'Honda City · QYZ-4F21 · Vaga 42 · Prata'), ('Animal', 'Nina · Cachorro · Porte pequeno')]:
            banco.execute('INSERT INTO resident_details(user_id,kind,content,created_at) VALUES (1,?,?,?)', (tipo, conteudo, agora.isoformat()))
        banco.execute('INSERT INTO visitors(user_id,name,document,starts_at,ends_at,code,confirmed) VALUES (1,?,?,?,?,?,1)', ('Marina Costa', 'DEMO-48209', (agora - timedelta(hours=1)).isoformat(), (agora + timedelta(hours=3)).isoformat(), 'VISITA-DEMO'))
