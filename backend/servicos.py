"""Encomendas, cobranças locais, notificações internas e foto de perfil.

Não há comunicação com bancos, e-mail ou serviços de push neste módulo.
Valores financeiros são guardados em centavos inteiros para evitar arredondamento.
"""
import io
import secrets
from datetime import datetime, timedelta
from relogio import agora_brasilia
from decimal import Decimal, InvalidOperation

from flask import abort, g, jsonify, request, send_file
from PIL import Image, UnidentifiedImageError


def validar_foto(arquivo):
    if not arquivo or not arquivo.filename:
        return None
    dados_brutos = arquivo.read(10 * 1024 * 1024 + 1)
    if len(dados_brutos) > 10 * 1024 * 1024:
        abort(400, 'Envie uma foto de até 10 MB.')
    try:
        with Image.open(io.BytesIO(dados_brutos)) as foto:
            if foto.format not in ('JPEG', 'PNG') or foto.width * foto.height > 20_000_000:
                raise ValueError()
            foto.load()
            resultado = io.BytesIO()
            foto.convert('RGB').save(resultado, format='JPEG', quality=85)
            return resultado.getvalue()
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        abort(400, 'Foto inválida. Use JPG ou PNG de até 20 megapixels.')


def registrar_servicos(aplicacao, banco, consultar, autorizado, corpo, obrigatorio):
    def notificar(identificador_usuario, titulo, mensagem, origem_aviso):
        # A chave torna a operação idempotente: clicar duas vezes não duplica o aviso.
        banco().execute('INSERT OR IGNORE INTO notifications(user_id,title,message,created_at,source_key) VALUES (?,?,?,?,?)',
                     (identificador_usuario, titulo, mensagem, agora_brasilia().isoformat(), origem_aviso))

    def morador(valor):
        try:
            identificador = int(valor)
        except (ValueError, TypeError):
            abort(400, 'Selecione um morador.')
        if not consultar('SELECT id FROM users WHERE id=? AND role="morador"', (identificador,)):
            abort(400, 'Morador não encontrado.')
        return identificador

    def registro_permitido(tabela, identificador):
        # O nome da tabela é uma constante interna, nunca um parâmetro do usuário.
        registros = consultar(f'SELECT * FROM {tabela} WHERE id=?', (identificador,))
        if not registros or (g.user['role'] == 'morador' and registros[0]['user_id'] != g.user['id']):
            abort(404)
        return registros[0]

    @aplicacao.get('/api/package-residents')
    @autorizado('sindico', 'portaria')
    def moradores_encomendas():
        # A portaria só recebe nome e unidade, sem acessar o cadastro privado completo.
        return jsonify(consultar('SELECT id,name,unit FROM users WHERE role="morador" ORDER BY name'))

    @aplicacao.get('/api/visitor-receptions')
    @autorizado('sindico')
    def atendimentos_visitantes():
        registros = consultar('''SELECT v.*,u.name AS resident,u.unit,r.purpose,t.entered_at,t.exited_at,
                          r.visitor_id IS NOT NULL AS has_photo,
                          EXISTS(SELECT 1 FROM notifications n WHERE n.source_key='visitor-confirmation:' || v.id) AS confirmation_notified
                          FROM visitors v JOIN users u ON u.id=v.user_id
                          LEFT JOIN visitor_receptions r ON r.visitor_id=v.id
                          LEFT JOIN visitor_attendance t ON t.visitor_id=v.id
                          ORDER BY v.id DESC''')
        for item in registros:
            item['within_window'] = datetime.fromisoformat(item['starts_at']) <= agora_brasilia() <= datetime.fromisoformat(item['ends_at'])
        return jsonify(registros)

    @aplicacao.post('/api/visitors/<int:identificador>/notify-resident')
    @autorizado('sindico')
    def avisar_morador_da_visita(identificador):
        with banco():
            banco().execute('BEGIN IMMEDIATE')
            registros = consultar('SELECT * FROM visitors WHERE id=?', (identificador,))
            if not registros:
                abort(404)
            item = registros[0]
            if item['status'] not in ('Autorizado', 'Aguardando decisão'):
                abort(409, 'A análise deste acesso já foi concluída.')
            if item['confirmed']:
                abort(409, 'O morador já confirmou esta visita.')
            banco().execute('UPDATE visitors SET requires_confirmation=1,confirmation_requested=1 WHERE id=?', (identificador,))
            notificar(item['user_id'], 'Confirme a visita',
                   f'{item["name"]} aguarda sua confirmação. Acesse Visitantes e confirme a chegada.',
                   f'visitor-confirmation:{identificador}')
        return jsonify(ok=True)

    @aplicacao.post('/api/visitor-receptions')
    @autorizado('sindico')
    def registrar_atendimento_visitante():
        dados = request.form
        try:
            identificador = int(dados.get('visitor_id', ''))
        except (TypeError, ValueError):
            abort(400, 'Selecione um visitante.')
        agora = agora_brasilia()
        foto = validar_foto(request.files.get('photo'))
        if foto is None:
            abort(400, 'Adicione a foto do visitante.')
        with banco():
            banco().execute('BEGIN IMMEDIATE')
            registros = consultar('SELECT v.* FROM visitors v JOIN users u ON u.id=v.user_id WHERE v.id=? AND u.role="morador"', (identificador,))
            if not registros:
                abort(404, 'Visitante cadastrado pelo morador não encontrado.')
            item = registros[0]
            if item['status'] != 'Autorizado' or consultar('SELECT visitor_id FROM visitor_receptions WHERE visitor_id=?', (identificador,)):
                abort(409, 'Este visitante já foi atendido ou não está autorizado.')
            if not datetime.fromisoformat(item['starts_at']) <= agora <= datetime.fromisoformat(item['ends_at']):
                abort(400, 'Entrada fora do período autorizado pelo morador.')
            banco().execute('INSERT INTO visitor_receptions(visitor_id,registered_by,purpose,photo,created_at) VALUES (?,?,?,?,?)', (identificador, g.user['id'], '', foto, agora.isoformat()))
            banco().execute('INSERT INTO gate_events(visitor_id,user_id,decision,created_at) VALUES (?,?,?,?)', (identificador, g.user['id'], 'registration', agora.isoformat()))
        return jsonify(id=identificador), 201

    @aplicacao.patch('/api/visitor-receptions/<int:identificador>/exit')
    @autorizado('sindico')
    def registrar_saida_visitante(identificador):
        with banco():
            banco().execute('BEGIN IMMEDIATE')
            linhas = consultar('SELECT t.*,v.status FROM visitor_attendance t JOIN visitors v ON v.id=t.visitor_id WHERE t.visitor_id=?', (identificador,))
            if not linhas:
                abort(409, 'Entrada ainda não registrada.')
            item = linhas[0]
            if item['status'] != 'Entrada registrada' or item['exited_at']:
                abort(409, 'Saída já registrada ou entrada ainda não permitida.')
            saida = agora_brasilia()
            if saida < datetime.fromisoformat(item['entered_at']):
                abort(409, 'O relógio do servidor está anterior ao horário de entrada.')
            banco().execute('UPDATE visitor_attendance SET exited_at=? WHERE visitor_id=?', (saida.isoformat(), identificador))
            banco().execute('INSERT INTO gate_events(visitor_id,user_id,decision,created_at) VALUES (?,?,?,?)', (identificador, g.user['id'], 'exit', agora_brasilia().isoformat()))
        return jsonify(ok=True)

    @aplicacao.get('/api/visitor-receptions/<int:identificador>/photo')
    @autorizado('sindico', 'portaria')
    def foto_visitante(identificador):
        registros = consultar('SELECT photo FROM visitor_receptions WHERE visitor_id=?', (identificador,))
        if not registros:
            abort(404)
        resposta = send_file(io.BytesIO(registros[0]['photo']), mimetype='image/jpeg')
        resposta.headers['Cache-Control'] = 'no-store'
        return resposta

    @aplicacao.get('/api/packages')
    @autorizado()
    def encomendas():
        condicao = 'WHERE p.user_id=?' if g.user['role'] == 'morador' else ''
        argumentos = (g.user['id'],) if condicao else ()
        registros = consultar(f'''SELECT p.id,p.user_id,p.carrier,p.tracking,p.received_at,p.notified_at,
                           p.collected_at,p.recipient,p.pickup_code,p.photo IS NOT NULL AS has_photo,
                           u.name,u.unit FROM packages p JOIN users u ON u.id=p.user_id {condicao}
                           ORDER BY p.id DESC''', argumentos)
        for item in registros:
            item['status'] = 'Retirada' if item['collected_at'] else 'Notificado' if item['notified_at'] else 'Aguardando'
            if g.user['role'] != 'morador':
                item.pop('pickup_code')
        return jsonify(registros)

    @aplicacao.post('/api/packages')
    @autorizado('sindico', 'portaria')
    def receber_encomenda():
        dados = request.form.to_dict()
        identificador_usuario = morador(dados.get('user_id'))
        transportadora = obrigatorio(dados, 'carrier', 100)
        rastreamento = dados.get('tracking', '').strip()
        if len(rastreamento) > 100:
            abort(400, 'Rastreio deve ter até 100 caracteres.')
        foto = validar_foto(request.files.get('photo'))
        agora = agora_brasilia().isoformat()
        deve_notificar = dados.get('notify') == 'on'
        with banco():
            linha = banco().execute('''INSERT INTO packages(user_id,carrier,tracking,received_at,received_by,
                                notified_at,pickup_code,photo) VALUES (?,?,?,?,?,?,?,?)''',
                               (identificador_usuario, transportadora, rastreamento, agora, g.user['id'], agora if deve_notificar else None,
                                secrets.token_hex(4).upper(), foto))
            if deve_notificar:
                notificar(identificador_usuario, 'Encomenda recebida', f'{transportadora}: sua encomenda está na portaria. Consulte o código de retirada na tela de encomendas.', f'package:{linha.lastrowid}')
        return jsonify(id=linha.lastrowid), 201

    @aplicacao.get('/api/packages/<int:identificador>/photo')
    @autorizado()
    def foto_encomenda(identificador):
        item = registro_permitido('packages', identificador)
        if not item['photo']:
            abort(404)
        return send_file(io.BytesIO(item['photo']), mimetype='image/jpeg')

    @aplicacao.post('/api/packages/<int:identificador>/notify')
    @autorizado('sindico', 'portaria')
    def avisar_encomenda(identificador):
        item = registro_permitido('packages', identificador)
        if item['collected_at']:
            abort(409, 'Encomenda já retirada.')
        with banco():
            banco().execute('UPDATE packages SET notified_at=COALESCE(notified_at,?) WHERE id=?', (agora_brasilia().isoformat(), identificador))
            notificar(item['user_id'], 'Encomenda recebida', f'{item["carrier"]}: consulte o código de retirada na tela de encomendas.', f'package:{identificador}')
        return jsonify(ok=True)

    @aplicacao.post('/api/packages/<int:identificador>/collect')
    @autorizado('sindico', 'portaria')
    def retirar_encomenda(identificador):
        dados = corpo()
        codigo = obrigatorio(dados, 'code', 30).upper()
        destinatario = obrigatorio(dados, 'recipient', 150)
        with banco():
            banco().execute('BEGIN IMMEDIATE')
            item = registro_permitido('packages', identificador)
            if item['collected_at']:
                abort(409, 'A retirada já foi registrada.')
            if not secrets.compare_digest(codigo, item['pickup_code']):
                abort(400, 'Código de retirada incorreto.')
            banco().execute('UPDATE packages SET collected_at=?,collected_by=?,recipient=? WHERE id=?',
                         (agora_brasilia().isoformat(), g.user['id'], destinatario, identificador))
        return jsonify(ok=True)

    @aplicacao.get('/api/charges')
    @autorizado('morador', 'sindico')
    def cobrancas():
        condicao = 'WHERE c.user_id=?' if g.user['role'] == 'morador' else ''
        registros = consultar(f'SELECT c.*,u.name,u.unit FROM charges c JOIN users u ON u.id=c.user_id {condicao} ORDER BY c.due_date DESC,c.id DESC', (g.user['id'],) if condicao else ())
        hoje = agora_brasilia().date()
        for item in registros:
            item['days_overdue'] = max(0, (hoje - datetime.strptime(item['due_date'], '%Y-%m-%d').date()).days) if not item['paid_at'] else 0
            item['status'] = 'Pago' if item['paid_at'] else 'Em atraso' if item['days_overdue'] else 'A vencer'
        return jsonify(registros)

    @aplicacao.post('/api/charges')
    @autorizado('sindico')
    def criar_cobranca():
        dados = corpo()
        identificador_usuario = morador(dados.get('user_id'))
        descricao = obrigatorio(dados, 'description', 200)
        vencimento = obrigatorio(dados, 'due_date', 10)
        try:
            data = datetime.strptime(vencimento, '%Y-%m-%d').date()
            if data.isoformat() != vencimento:
                raise ValueError()
            valor_monetario = Decimal(obrigatorio(dados, 'amount', 20).replace(',', '.'))
            if not valor_monetario.is_finite() or valor_monetario <= 0 or valor_monetario > 1_000_000 or valor_monetario != valor_monetario.quantize(Decimal('.01')):
                raise ValueError()
        except (ValueError, InvalidOperation):
            abort(400, 'Informe uma data válida e um valor positivo com até duas casas decimais.')
        with banco():
            linha = banco().execute('INSERT INTO charges(user_id,description,amount_cents,due_date,created_at) VALUES (?,?,?,?,?)', (identificador_usuario, descricao, int(valor_monetario * 100), vencimento, agora_brasilia().isoformat()))
        return jsonify(id=linha.lastrowid, bank_slip=False), 201

    @aplicacao.post('/api/charges/<int:identificador>/pay')
    @autorizado('sindico')
    def registrar_pagamento(identificador):
        # Esta ação registra uma conferência manual. Não movimenta dinheiro.
        observacao = obrigatorio(corpo(), 'note', 300)
        with banco():
            alterados = banco().execute('UPDATE charges SET paid_at=?,paid_by=?,payment_note=? WHERE id=? AND paid_at IS NULL', (agora_brasilia().isoformat(), g.user['id'], observacao, identificador)).rowcount
            if not alterados:
                abort(409, 'Cobrança inexistente ou já registrada como paga.')
        return jsonify(ok=True)

    @aplicacao.post('/api/charges/remind')
    @autorizado('sindico')
    def lembrar_cobrancas():
        dados = corpo()
        identificador = dados.get('id')
        if identificador is not None and type(identificador) is not int:
            abort(400, 'Cobrança inválida.')
        hoje = agora_brasilia().date().isoformat()
        sql = 'SELECT * FROM charges WHERE paid_at IS NULL AND due_date<?'
        argumentos = [hoje]
        if identificador is not None:
            sql += ' AND id=?'
            argumentos.append(identificador)
        registros = consultar(sql, argumentos)
        if not registros:
            abort(400, 'Nenhuma cobrança em atraso para notificar.')
        with banco():
            for item in registros:
                notificar(item['user_id'], 'Cobrança em atraso', f'{item["description"]}, vencimento {item["due_date"]}. Consulte o financeiro e fale com a administração.', f'charge:{item["id"]}:{hoje}')
        return jsonify(ok=True, count=len(registros), channel='Aplicativo')

    @aplicacao.get('/api/charges/<int:identificador>/receipt')
    @autorizado('morador', 'sindico')
    def comprovante(identificador):
        item = registro_permitido('charges', identificador)
        pessoa = consultar('SELECT name,unit FROM users WHERE id=?', (item['user_id'],))[0]
        titulo = 'RECIBO DE REGISTRO MANUAL' if item['paid_at'] else 'DEMONSTRATIVO DE COBRANÇA'
        conteudo = f'''CondoManager — {titulo}
Referência: {item['id']}
Morador: {pessoa['name']} · Unidade: {pessoa['unit']}
Descrição: {item['description']}
Valor: R$ {item['amount_cents'] / 100:.2f}
Vencimento: {item['due_date']}
Pagamento registrado em: {item['paid_at'] or 'Pendente'}
Observação da conferência: {item['payment_note'] or '—'}

Documento informativo do controle local. Não é boleto bancário nem comprovação bancária.
'''
        return send_file(io.BytesIO(conteudo.encode('utf-8')), mimetype='text/plain; charset=utf-8', as_attachment=True, download_name=f'cobranca-{identificador}.txt')

    @aplicacao.get('/api/notifications')
    @autorizado()
    def notificacoes():
        return jsonify(consultar('SELECT id,title,message,created_at,read_at FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 100', (g.user['id'],)))

    @aplicacao.post('/api/notifications/read')
    @autorizado()
    def marcar_notificacoes_lidas():
        with banco():
            banco().execute('UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL', (agora_brasilia().isoformat(), g.user['id']))
        return jsonify(ok=True)

    @aplicacao.post('/api/me/photo')
    @autorizado()
    def alterar_foto():
        foto = validar_foto(request.files.get('photo'))
        if foto is None:
            abort(400, 'Selecione uma foto.')
        versao = secrets.token_hex(6)
        with banco():
            banco().execute('INSERT INTO profile_details(user_id,photo,photo_version) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET photo=excluded.photo,photo_version=excluded.photo_version', (g.user['id'], foto, versao))
        return jsonify(photo_version=versao)

    @aplicacao.get('/api/me/photo')
    @autorizado()
    def foto_perfil():
        linhas = consultar('SELECT photo FROM profile_details WHERE user_id=?', (g.user['id'],))
        if not linhas or not linhas[0]['photo']:
            abort(404)
        return send_file(io.BytesIO(linhas[0]['photo']), mimetype='image/jpeg')


def preencher_servicos_iniciais(banco):
    """Adiciona exemplos uma única vez, inclusive numa base demo já existente."""
    def sincronizar_avisos_demonstracao():
        banco.execute('''INSERT OR IGNORE INTO notifications(user_id,title,message,created_at,source_key)
                      SELECT user_id,'Encomenda recebida',carrier || ': consulte sua encomenda no aplicativo.',
                             notified_at,'package:' || id FROM packages WHERE notified_at IS NOT NULL''')
    if banco.execute('SELECT 1 FROM seed_versions WHERE name="services-v1"').fetchone():
        with banco:
            sincronizar_avisos_demonstracao()
        return
    usuario = banco.execute('SELECT id FROM users WHERE email="morador@demo.local"').fetchone()
    gestor = banco.execute('SELECT id FROM users WHERE email="sindico@demo.local"').fetchone()
    if not usuario or not gestor:
        return
    agora = agora_brasilia()
    with banco:
        for transportadora, rastreamento, deslocamento, notificado, retirado in [('Mercado Livre', 'ML84291', 0, True, False), ('Correios', 'BR129482', 0, False, False), ('Amazon', 'AZ77810', 1, True, False), ('Shopee', 'SP33019', 1, True, True)]:
            recebido = (agora - timedelta(days=deslocamento)).isoformat()
            banco.execute('INSERT INTO packages(user_id,carrier,tracking,received_at,received_by,notified_at,pickup_code,collected_at,collected_by,recipient) VALUES (?,?,?,?,?,?,?,?,?,?)',
                       (usuario['id'], transportadora, rastreamento, recebido, gestor['id'], recebido if notificado else None, secrets.token_hex(4).upper(), agora.isoformat() if retirado else None, gestor['id'] if retirado else None, 'Gabriel Silveira' if retirado else None))
        for descricao, centavos, deslocamento, pago in [('Cota condominial — demonstração', 85000, 10, False), ('Cota anterior — demonstração', 85000, -20, True), ('Rateio extraordinário — demonstração', 91540, -40, False), ('Manutenção — demonstração', 30000, 0, False)]:
            banco.execute('INSERT INTO charges(user_id,description,amount_cents,due_date,created_at,paid_at,paid_by,payment_note) VALUES (?,?,?,?,?,?,?,?)',
                       (usuario['id'], descricao, centavos, (agora + timedelta(days=deslocamento)).date().isoformat(), agora.isoformat(), agora.isoformat() if pago else None, gestor['id'] if pago else None, 'Exemplo fictício' if pago else None))
        banco.execute('INSERT OR IGNORE INTO profile_details(user_id,management_period) VALUES (?,?)', (gestor['id'], 'Jan 2026 – Dez 2027'))
        banco.execute('INSERT INTO seed_versions VALUES ("services-v1")')
        sincronizar_avisos_demonstracao()
