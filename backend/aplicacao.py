"""API do CondoManager. Execute com: python aplicacao.py.

As rotas recebem JSON, validam os dados e gravam no SQLite. A sessão usa
cookie HttpOnly; nenhuma senha ou token fica no localStorage do navegador.
"""
import io
import json
import os
import secrets
import sqlite3
from datetime import datetime, timedelta
from relogio import agora_brasilia
from functools import wraps
from pathlib import Path

from flask import Flask, abort, g, jsonify, request, send_file, send_from_directory, session
from PIL import Image, UnidentifiedImageError
from werkzeug.exceptions import HTTPException
from werkzeug.security import check_password_hash, generate_password_hash


def criar_aplicacao(configuracao_teste=None):
    aplicacao = Flask(__name__)
    aplicacao.config.update(
        SECRET_KEY=os.environ.get('SECRET_KEY') or secrets.token_hex(32),
        DATABASE=os.environ.get('DATABASE', str(Path(__file__).parent / 'data' / 'condo.db')),
        DEMO_MODE=os.environ.get('DEMO_MODE', 'false').lower() == 'true',
        PASTA_FRONTEND=os.environ.get('PASTA_FRONTEND'),
        ORIGEM_PUBLICA=os.environ.get('RENDER_EXTERNAL_URL', '').rstrip('/'),
        SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE='Lax',
        SESSION_COOKIE_SECURE=os.environ.get('COOKIE_SECURE', 'false').lower() == 'true',
        PERMANENT_SESSION_LIFETIME=timedelta(hours=8), MAX_CONTENT_LENGTH=32 * 1024 * 1024,
    )
    if configuracao_teste:
        aplicacao.config.update(configuracao_teste)

    def banco():
        if 'db' not in g:
            g.db = sqlite3.connect(aplicacao.config['DATABASE'], timeout=10)
            g.db.row_factory = sqlite3.Row
            g.db.execute('PRAGMA foreign_keys = ON')
        return g.db

    @aplicacao.teardown_appcontext
    def fechar_banco(erro=None):
        conexao = g.pop('db', None)
        if conexao:
            conexao.close()

    def consultar(sql, argumentos=()):
        return [dict(linha) for linha in banco().execute(sql, argumentos).fetchall()]

    def corpo():
        dados = request.get_json(silent=True)
        if not isinstance(dados, dict):
            abort(400, 'Envie um objeto JSON válido.')
        return dados

    def obrigatorio(dados, chave, maximo=200):
        valor = dados.get(chave)
        if not isinstance(valor, str) or not valor.strip() or len(valor.strip()) > maximo:
            abort(400, f'Preencha {chave} (até {maximo} caracteres).')
        return valor.strip()

    def escolher(dados, chave, valores):
        valor = obrigatorio(dados, chave)
        if valor not in valores:
            abort(400, f'Valor inválido para {chave}.')
        return valor

    def interpretar_data_hora(valor):
        try:
            data = datetime.fromisoformat(valor)
            if data.tzinfo is not None:
                raise ValueError()
            return data
        except (TypeError, ValueError):
            abort(400, 'Data/hora inválida. Use o horário local do condomínio.')

    def autorizado(*perfis):
        def decorar(funcao):
            @wraps(funcao)
            def executar_com_autorizacao(*argumentos, **argumentos_nomeados):
                usuarios = consultar('SELECT * FROM users WHERE id=?', (session.get('user_id'),))
                if not usuarios:
                    abort(401, 'Entre na sua conta para continuar.')
                g.user = usuarios[0]
                if perfis and g.user['role'] not in perfis:
                    abort(403, 'Seu perfil não tem acesso a esta operação.')
                return funcao(*argumentos, **argumentos_nomeados)
            return executar_com_autorizacao
        return decorar

    def usuario_publico(usuario):
        resultado = {chave: usuario[chave] for chave in ('id', 'name', 'email', 'role', 'unit', 'phone', 'weekly')}
        complemento = consultar('SELECT management_period,photo_version FROM profile_details WHERE user_id=?', (usuario['id'],))
        resultado.update(complemento[0] if complemento else {'management_period': '', 'photo_version': None})
        return resultado

    @aplicacao.before_request
    def verificar_origem_requisicao():
        # O frontend envia este cabeçalho. Formulários de outros sites não conseguem enviá-lo.
        if request.method in ('POST', 'PUT', 'PATCH', 'DELETE') and request.headers.get('X-Condo-Request') != '1':
            abort(403, 'Requisição não autorizada.')
        origem = request.headers.get('Origin')
        origem_esperada = aplicacao.config['ORIGEM_PUBLICA'] or request.host_url.rstrip('/')
        if origem and origem != origem_esperada:
            abort(403, 'Origem não autorizada.')

    @aplicacao.after_request
    def cabecalhos(resposta):
        resposta.headers['Cache-Control'] = 'no-store'
        resposta.headers['X-Content-Type-Options'] = 'nosniff'
        return resposta

    @aplicacao.errorhandler(HTTPException)
    def erro_http(erro):
        return jsonify(error=erro.description), erro.code

    @aplicacao.errorhandler(sqlite3.IntegrityError)
    def conflito(erro):
        return jsonify(error='Este cadastro ou horário já existe.'), 409

    @aplicacao.get('/api/health')
    def verificar_saude():
        return jsonify(status='ok')

    @aplicacao.get('/api/config')
    def configuracao():
        return jsonify(demo=aplicacao.config['DEMO_MODE'], condominium='Condo Parque Azul')

    @aplicacao.post('/api/login')
    def entrar():
        dados = corpo()
        email = obrigatorio(dados, 'email').lower()
        senha = obrigatorio(dados, 'password')
        # Limite persistente por endereço: 10 falhas em 15 minutos.
        desde = (agora_brasilia() - timedelta(minutes=15)).isoformat()
        endereco = request.remote_addr or 'local'
        quantidade = consultar('SELECT count(*) n FROM login_attempts WHERE address=? AND created_at>?', (endereco, desde))[0]['n']
        if quantidade >= 10:
            abort(429, 'Muitas tentativas. Aguarde 15 minutos.')
        usuarios = consultar('SELECT * FROM users WHERE email=?', (email,))
        if not usuarios or not check_password_hash(usuarios[0]['password'], senha):
            with banco():
                banco().execute('INSERT INTO login_attempts VALUES (?,?)', (endereco, agora_brasilia().isoformat()))
            abort(401, 'E-mail ou senha incorretos.')
        session.clear()
        session['user_id'] = usuarios[0]['id']
        session.permanent = dados.get('remember') is True
        return jsonify(usuario_publico(usuarios[0]))

    @aplicacao.post('/api/demo')
    def demonstracao():
        if not aplicacao.config['DEMO_MODE']:
            abort(404)
        perfil = escolher(corpo(), 'role', ('morador', 'sindico', 'portaria'))
        usuario = consultar('SELECT * FROM users WHERE email=?', (f'{perfil}@demo.local',))[0]
        session.clear()
        session['user_id'] = usuario['id']
        return jsonify(usuario_publico(usuario))

    @aplicacao.post('/api/logout')
    def sair():
        session.clear()
        return jsonify(ok=True)

    @aplicacao.get('/api/me')
    @autorizado()
    def meu_perfil():
        return jsonify(usuario_publico(g.user))

    @aplicacao.patch('/api/me')
    @autorizado()
    def atualizar_meu_perfil():
        dados = corpo()
        nome, email = obrigatorio(dados, 'name'), obrigatorio(dados, 'email').lower()
        if '@' not in email:
            abort(400, 'E-mail inválido.')
        telefone = dados.get('phone', '')
        if not isinstance(telefone, str) or len(telefone) > 30:
            abort(400, 'Telefone inválido.')
        periodo = dados.get('management_period', '')
        if not isinstance(periodo, str) or len(periodo) > 80:
            abort(400, 'Período de gestão inválido.')
        with banco():
            banco().execute('UPDATE users SET name=?,email=?,phone=?,weekly=? WHERE id=?',
                         (nome, email, telefone, int(dados.get('weekly') is True), g.user['id']))
            if g.user['role'] == 'sindico':
                banco().execute('INSERT INTO profile_details(user_id,management_period) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET management_period=excluded.management_period', (g.user['id'], periodo))
        return jsonify(usuario_publico(consultar('SELECT * FROM users WHERE id=?', (g.user['id'],))[0]))

    @aplicacao.post('/api/password')
    @autorizado()
    def alterar_senha():
        dados = corpo()
        if not check_password_hash(g.user['password'], obrigatorio(dados, 'current')):
            abort(400, 'A senha atual não confere.')
        novo = obrigatorio(dados, 'new')
        if len(novo) < 10:
            abort(400, 'Use pelo menos 10 caracteres.')
        with banco():
            banco().execute('UPDATE users SET password=? WHERE id=?', (generate_password_hash(novo), g.user['id']))
        session.clear()
        return jsonify(ok=True)

    @aplicacao.get('/api/areas')
    @autorizado('morador', 'sindico')
    def areas():
        return jsonify(consultar('SELECT * FROM areas'))

    @aplicacao.get('/api/reservations')
    @autorizado('morador', 'sindico')
    def reservas():
        # Disponibilidade contém só área/data/horário; nomes de outros moradores ficam privados.
        return jsonify(consultar('SELECT id,area_id,date,slot FROM reservations WHERE status="Confirmada"'))

    @aplicacao.get('/api/my-reservations')
    @autorizado('morador', 'sindico')
    def minhas_reservas():
        return jsonify(consultar('SELECT r.*,a.name FROM reservations r JOIN areas a ON a.id=r.area_id WHERE user_id=? ORDER BY date,slot', (g.user['id'],)))

    @aplicacao.get('/api/admin-reservations')
    @autorizado('sindico')
    def reservas_gestor():
        return jsonify(consultar('SELECT r.*,a.name,u.name AS resident_name,u.unit FROM reservations r JOIN areas a ON a.id=r.area_id JOIN users u ON u.id=r.user_id ORDER BY r.date DESC,r.slot'))

    @aplicacao.post('/api/reservations')
    @autorizado('morador')
    def reservar():
        dados = corpo()
        data = obrigatorio(dados, 'date')
        try:
            interpretado = datetime.strptime(data, '%Y-%m-%d').date()
        except ValueError:
            abort(400, 'Data inválida.')
        if interpretado < agora_brasilia().date():
            abort(400, 'Escolha hoje ou uma data futura.')
        horario = escolher(dados, 'slot', ('09:00 – 13:00', '14:00 – 18:00', '19:00 – 23:00'))
        if dados.get('accepted') is not True:
            abort(400, 'Leia e aceite as regras da área.')
        if not consultar('SELECT id FROM areas WHERE id=?', (dados.get('area_id'),)):
            abort(400, 'Área inválida.')
        with banco():
            linha = banco().execute('INSERT INTO reservations(user_id,area_id,date,slot) VALUES (?,?,?,?)', (g.user['id'], dados['area_id'], data, horario))
        return jsonify(id=linha.lastrowid), 201

    @aplicacao.delete('/api/reservations/<int:identificador>')
    @autorizado('morador', 'sindico')
    def cancelar_reserva(identificador):
        with banco():
            if g.user['role'] == 'sindico':
                alterados = banco().execute('UPDATE reservations SET status="Cancelada" WHERE id=? AND status="Confirmada"', (identificador,)).rowcount
            else:
                alterados = banco().execute('UPDATE reservations SET status="Cancelada" WHERE id=? AND user_id=? AND status="Confirmada"', (identificador, g.user['id'])).rowcount
        if not alterados:
            abort(404)
        return jsonify(ok=True)

    def obter_ocorrencia(identificador):
        registros = consultar('SELECT * FROM occurrences WHERE id=?', (identificador,))
        if not registros or (g.user['role'] != 'sindico' and registros[0]['user_id'] != g.user['id']):
            abort(404)
        return registros[0]

    @aplicacao.get('/api/occurrences')
    @autorizado('morador', 'sindico')
    def ocorrencias():
        registros = consultar('SELECT * FROM occurrences ORDER BY id DESC') if g.user['role'] == 'sindico' else consultar('SELECT * FROM occurrences WHERE user_id=? ORDER BY id DESC', (g.user['id'],))
        for item in registros:
            item['messages'] = consultar('SELECT m.*,u.name FROM messages m JOIN users u ON u.id=m.user_id WHERE occurrence_id=? ORDER BY m.id', (item['id'],))
            item['photos'] = consultar('SELECT id FROM photos WHERE occurrence_id=?', (item['id'],))
        return jsonify(registros)

    @aplicacao.post('/api/occurrences')
    @autorizado('morador', 'sindico')
    def criar_ocorrencia():
        # Multipart permite enviar texto e fotos na mesma requisição e transação.
        dados = request.form.to_dict()
        titulo = obrigatorio(dados, 'title', 150)
        descricao = obrigatorio(dados, 'description', 4000)
        local = obrigatorio(dados, 'location')
        categoria = escolher(dados, 'category', ('Manutenção', 'Segurança', 'Convivência', 'Outros'))
        prioridade = escolher(dados, 'priority', ('Baixa', 'Média', 'Alta'))
        arquivos = [arquivo for arquivo in request.files.getlist('photos') if arquivo.filename]
        if len(arquivos) > 3:
            abort(400, 'Envie até 3 fotos.')
        fotos = []
        for arquivo in arquivos:
            dados_brutos = arquivo.read(10 * 1024 * 1024 + 1)
            if len(dados_brutos) > 10 * 1024 * 1024:
                abort(400, 'Cada foto deve ter até 10 MB.')
            try:
                with Image.open(io.BytesIO(dados_brutos)) as foto:
                    if foto.format not in ('JPEG', 'PNG') or foto.width * foto.height > 20_000_000:
                        raise ValueError()
                    foto.load()
                    saida_arquivo = io.BytesIO()
                    foto.convert('RGB').save(saida_arquivo, format='JPEG', quality=85)
                    fotos.append(saida_arquivo.getvalue())
            except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
                abort(400, 'Foto inválida. Use JPG ou PNG de até 20 megapixels.')
        with banco():
            linha = banco().execute('INSERT INTO occurrences(user_id,title,description,location,category,priority,created_at) VALUES (?,?,?,?,?,?,?)',
                               (g.user['id'], titulo, descricao, local, categoria, prioridade, agora_brasilia().isoformat()))
            identificador = linha.lastrowid
            for foto in fotos:
                banco().execute('INSERT INTO photos(occurrence_id,data) VALUES (?,?)', (identificador, foto))
        return jsonify(id=identificador), 201

    @aplicacao.get('/api/photos/<int:identificador>')
    @autorizado('morador', 'sindico')
    def obter_foto(identificador):
        linhas = consultar('SELECT * FROM photos WHERE id=?', (identificador,))
        if not linhas:
            abort(404)
        obter_ocorrencia(linhas[0]['occurrence_id'])
        return send_file(io.BytesIO(linhas[0]['data']), mimetype='image/jpeg')

    @aplicacao.post('/api/occurrences/<int:identificador>/messages')
    @autorizado('morador', 'sindico')
    def mensagem(identificador):
        obter_ocorrencia(identificador)
        conteudo = obrigatorio(corpo(), 'content', 2000)
        with banco():
            banco().execute('INSERT INTO messages(occurrence_id,user_id,content,created_at) VALUES (?,?,?,?)', (identificador, g.user['id'], conteudo, agora_brasilia().isoformat()))
        return jsonify(ok=True), 201

    @aplicacao.patch('/api/occurrences/<int:identificador>')
    @autorizado('sindico')
    def atualizar_situacao_ocorrencia(identificador):
        obter_ocorrencia(identificador)
        situacao = escolher(corpo(), 'status', ('Em aberto', 'Em atendimento', 'Aguardando retorno', 'Resolvida'))
        with banco():
            banco().execute('UPDATE occurrences SET status=? WHERE id=?', (situacao, identificador))
        return jsonify(ok=True)

    @aplicacao.get('/api/announcements')
    @autorizado()
    def comunicados():
        registros = consultar('SELECT * FROM announcements ORDER BY id DESC')
        for item in registros:
            item['options'] = json.loads(item['options'])
            item['votes'] = consultar('SELECT option_index,count(*) total FROM votes WHERE announcement_id=? GROUP BY option_index', (item['id'],))
            votou = consultar('SELECT option_index FROM votes WHERE announcement_id=? AND user_id=?', (item['id'], g.user['id']))
            item['my_vote'] = votou[0]['option_index'] if votou else None
        return jsonify(registros)

    @aplicacao.post('/api/announcements')
    @autorizado('sindico')
    def publicar():
        dados = corpo()
        titulo, conteudo = obrigatorio(dados, 'title', 150), obrigatorio(dados, 'content', 4000)
        tipo = escolher(dados, 'kind', ('Aviso', 'Urgente', 'Enquete'))
        opcoes = dados.get('options', []) if tipo == 'Enquete' else []
        if tipo == 'Enquete' and (not isinstance(opcoes, list) or not 2 <= len(opcoes) <= 6 or any(not isinstance(elemento, str) or not elemento.strip() or len(elemento) > 100 for elemento in opcoes)):
            abort(400, 'Uma enquete precisa de 2 a 6 opções válidas.')
        with banco():
            banco().execute('INSERT INTO announcements(title,content,kind,options,created_at) VALUES (?,?,?,?,?)', (titulo, conteudo, tipo, json.dumps(opcoes), agora_brasilia().isoformat()))
        return jsonify(ok=True), 201

    @aplicacao.post('/api/announcements/<int:identificador>/vote')
    @autorizado('morador', 'sindico')
    def votar(identificador):
        registros = consultar('SELECT * FROM announcements WHERE id=? AND kind="Enquete"', (identificador,))
        indice = corpo().get('option')
        if not registros or type(indice) is not int or not 0 <= indice < len(json.loads(registros[0]['options'])):
            abort(400, 'Opção inválida.')
        with banco():
            banco().execute('INSERT INTO votes VALUES (?,?,?)', (identificador, g.user['id'], indice))
        return jsonify(ok=True), 201

    @aplicacao.get('/api/residents')
    @autorizado('sindico')
    def moradores():
        registros = consultar('SELECT id,name,email,unit,phone FROM users WHERE role="morador"')
        for pessoa in registros:
            pessoa['details'] = consultar('SELECT * FROM resident_details WHERE user_id=? ORDER BY id DESC', (pessoa['id'],))
        return jsonify(registros)

    @aplicacao.post('/api/residents')
    @autorizado('sindico')
    def criar_morador():
        dados = corpo()
        nome, email, unidade = obrigatorio(dados, 'name'), obrigatorio(dados, 'email').lower(), obrigatorio(dados, 'unit', 30)
        senha = obrigatorio(dados, 'password')
        if '@' not in email or len(senha) < 10:
            abort(400, 'Informe um e-mail e uma senha com pelo menos 10 caracteres.')
        with banco():
            cursor = banco().execute('INSERT INTO users(name,email,password,role,unit) VALUES (?,?,?,?,?)', (nome, email, generate_password_hash(senha), 'morador', unidade))
        return jsonify(ok=True, id=cursor.lastrowid), 201

    @aplicacao.post('/api/residents/<int:identificador>/details')
    @autorizado('sindico')
    def detalhe(identificador):
        if not consultar('SELECT id FROM users WHERE id=? AND role="morador"', (identificador,)):
            abort(404)
        dados = corpo()
        tipo = escolher(dados, 'kind', ('Dependente', 'Veículo', 'Animal'))
        conteudo = obrigatorio(dados, 'content', 500)
        with banco():
            banco().execute('INSERT INTO resident_details(user_id,kind,content,created_at) VALUES (?,?,?,?)', (identificador, tipo, conteudo, agora_brasilia().isoformat()))
        return jsonify(ok=True), 201

    @aplicacao.get('/api/visitors')
    @autorizado('morador', 'sindico')
    def visitantes():
        return jsonify(consultar('SELECT * FROM visitors WHERE user_id=? ORDER BY id DESC', (g.user['id'],)))

    @aplicacao.post('/api/visitors')
    @autorizado('morador')
    def autorizar_visita():
        dados = corpo()
        nome, documento = obrigatorio(dados, 'name'), obrigatorio(dados, 'document', 40)
        inicio, fim = interpretar_data_hora(dados.get('starts_at')), interpretar_data_hora(dados.get('ends_at'))
        if fim <= inicio or fim <= agora_brasilia() or fim - inicio > timedelta(days=1):
            abort(400, 'Informe uma janela futura de até 24 horas.')
        codigo = secrets.token_hex(6).upper()
        with banco():
            banco().execute('INSERT INTO visitors(user_id,name,document,starts_at,ends_at,code,requires_confirmation) VALUES (?,?,?,?,?,?,?)', (g.user['id'], nome, documento, inicio.isoformat(), fim.isoformat(), codigo, int(dados.get('requires_confirmation') is True)))
        return jsonify(code=codigo), 201

    @aplicacao.post('/api/visitors/<int:identificador>/confirm')
    @autorizado('morador', 'sindico')
    def confirmar_chegada(identificador):
        with banco():
            banco().execute('BEGIN IMMEDIATE')
            registros = consultar('SELECT * FROM visitors WHERE id=? AND user_id=? AND status IN ("Autorizado", "Aguardando decisão")', (identificador, g.user['id']))
            if not registros:
                abort(404)
            item = registros[0]
            if not interpretar_data_hora(item['starts_at']) <= agora_brasilia() <= interpretar_data_hora(item['ends_at']):
                abort(409, 'A chegada só pode ser confirmada entre o início e o fim da visita.')
            banco().execute('UPDATE visitors SET confirmed=1 WHERE id=?', (identificador,))
        return jsonify(ok=True)

    @aplicacao.delete('/api/visitors/<int:identificador>')
    @autorizado('morador')
    def cancelar_visita(identificador):
        with banco():
            banco().execute('BEGIN IMMEDIATE')
            registros = consultar('SELECT status FROM visitors WHERE id=? AND user_id=?', (identificador, g.user['id']))
            if not registros:
                abort(404)
            if registros[0]['status'] not in ('Autorizado', 'Aguardando decisão'):
                abort(409, 'Esta visita já foi cancelada ou teve a análise concluída.')
            banco().execute('UPDATE visitors SET status="Cancelada" WHERE id=?', (identificador,))
            banco().execute('INSERT INTO gate_events(visitor_id,user_id,decision,created_at) VALUES (?,?,?,?)', (identificador, g.user['id'], 'cancel', agora_brasilia().isoformat()))
        return jsonify(ok=True)

    @aplicacao.get('/api/gate/lookup')
    @autorizado('portaria', 'sindico')
    def consultar_autorizacao():
        valor = request.args.get('q', '').strip()
        if not valor:
            abort(400, 'Informe o código ou documento.')
        registros = consultar('SELECT v.*,u.unit,u.name resident FROM visitors v JOIN users u ON u.id=v.user_id WHERE v.code=? OR v.document=? ORDER BY v.id DESC LIMIT 1', (valor, valor))
        if not registros:
            abort(404, 'Autorização não encontrada.')
        item = registros[0]
        item['within_window'] = interpretar_data_hora(item['starts_at']) <= agora_brasilia() <= interpretar_data_hora(item['ends_at'])
        atendimento = consultar('SELECT purpose FROM visitor_receptions WHERE visitor_id=?', (item['id'],))
        item['has_photo'] = bool(atendimento)
        item['purpose'] = atendimento[0]['purpose'] if atendimento else ''
        item['confirmation_notified'] = bool(consultar('SELECT id FROM notifications WHERE source_key=?', (f'visitor-confirmation:{item["id"]}',)))
        return jsonify(item)

    @aplicacao.post('/api/gate/<int:identificador>/decision')
    @autorizado('portaria', 'sindico')
    def decidir_acesso(identificador):
        dados = corpo()
        decisao = escolher(dados, 'decision', ('entry', 'deny', 'request_confirmation'))
        if decisao == 'request_confirmation' and g.user['role'] == 'sindico':
            abort(403, 'A confirmação da visita é feita pelo morador.')
        # BEGIN IMMEDIATE evita duas entradas simultâneas para o mesmo convite.
        with banco():
            banco().execute('BEGIN IMMEDIATE')
            linhas = consultar('SELECT * FROM visitors WHERE id=?', (identificador,))
            if not linhas:
                abort(404)
            item = linhas[0]
            if item['status'] not in ('Autorizado', 'Aguardando decisão'):
                abort(409, 'Convite já utilizado ou negado.')
            if decisao == 'entry':
                if g.user['role'] == 'sindico' and not consultar('SELECT visitor_id FROM visitor_receptions WHERE visitor_id=?', (identificador,)):
                    abort(400, 'Selecione o visitante e registre a foto primeiro.')
                if dados.get('document_checked') is not True or dados.get('identity_checked') is not True:
                    abort(400, 'Confira presencialmente o documento e a identidade.')
                if not interpretar_data_hora(item['starts_at']) <= agora_brasilia() <= interpretar_data_hora(item['ends_at']):
                    abort(409, 'Convite fora do horário autorizado.')
                if item['requires_confirmation'] and not item['confirmed']:
                    abort(409, 'Aguarde a confirmação do morador.')
                banco().execute('UPDATE visitors SET status="Entrada registrada" WHERE id=?', (identificador,))
                banco().execute('INSERT INTO visitor_attendance(visitor_id,entered_at) VALUES (?,?) ON CONFLICT(visitor_id) DO UPDATE SET entered_at=excluded.entered_at', (identificador, agora_brasilia().isoformat()))
            elif decisao == 'deny':
                banco().execute('UPDATE visitors SET status="Acesso negado" WHERE id=?', (identificador,))
            else:
                banco().execute('UPDATE visitors SET confirmed=0,requires_confirmation=1,confirmation_requested=1 WHERE id=?', (identificador,))
            banco().execute('INSERT INTO gate_events(visitor_id,user_id,decision,created_at) VALUES (?,?,?,?)', (identificador, g.user['id'], decisao, agora_brasilia().isoformat()))
        return jsonify(ok=True)

    # Módulos separados para manter as rotas fáceis de localizar e estudar.
    from servicos import registrar_servicos
    registrar_servicos(aplicacao, banco, consultar, autorizado, corpo, obrigatorio)

    # Na cloud, o mesmo serviço entrega o frontend compilado e a API.
    if aplicacao.config['PASTA_FRONTEND']:
        @aplicacao.get('/')
        def pagina_inicial():
            return send_from_directory(aplicacao.config['PASTA_FRONTEND'], 'index.html')

        @aplicacao.get('/<path:caminho>')
        def arquivo_frontend(caminho):
            return send_from_directory(aplicacao.config['PASTA_FRONTEND'], caminho)

    with aplicacao.app_context():
        Path(aplicacao.config['DATABASE']).parent.mkdir(parents=True, exist_ok=True)
        banco().executescript((Path(__file__).parent / 'estrutura.sql').read_text(encoding='utf-8'))
        if aplicacao.config['DEMO_MODE']:
            from dados_iniciais import preencher_banco_inicial
            preencher_banco_inicial(banco())
            from servicos import preencher_servicos_iniciais
            preencher_servicos_iniciais(banco())
    return aplicacao


if __name__ == '__main__':
    from waitress import serve
    serve(criar_aplicacao(), host='0.0.0.0', port=int(os.environ.get('PORT', '5000')))
