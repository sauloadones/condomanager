"""Testes de regras de negócio: python -m unittest discover -s backend -v."""
import io
import tempfile
import unittest
from unittest.mock import patch
from datetime import datetime, timedelta
from relogio import agora_brasilia
from pathlib import Path
from PIL import Image
from aplicacao import criar_aplicacao

CABECALHOS = {'X-Condo-Request': '1'}


class TestesCondominio(unittest.TestCase):
    def setUp(self):
        self.temporario = tempfile.TemporaryDirectory()
        self.aplicacao = criar_aplicacao({'TESTING': True, 'DEMO_MODE': True, 'DATABASE': str(Path(self.temporario.name) / 'test.db'), 'SECRET_KEY': 'test-key'})
        self.cliente = self.aplicacao.test_client()
        self.entrar('morador')

    def tearDown(self):
        self.temporario.cleanup()

    def entrar(self, perfil):
        return self.cliente.post('/api/demo', json={'role': perfil}, headers=CABECALHOS)

    def enviar(self, caminho, dados):
        return self.cliente.post('/api' + caminho, json=dados, headers=CABECALHOS)

    def reserva(self):
        return {'area_id': 1, 'date': (agora_brasilia() + timedelta(days=8)).date().isoformat(), 'slot': '19:00 – 23:00', 'accepted': True}

    def test_autenticacao_e_saida(self):
        self.assertEqual(self.cliente.get('/api/me').json['role'], 'morador')
        self.enviar('/logout', {})
        self.assertEqual(self.cliente.get('/api/occurrences').status_code, 401)
        self.assertEqual(self.enviar('/login', {'email': 'morador@demo.local', 'password': 'wrong'}).status_code, 401)
        self.assertEqual(self.enviar('/login', {'email': 'morador@demo.local', 'password': 'CondoDemo2026!'}).status_code, 200)

    def test_protecao_contra_origem_externa(self):
        self.assertEqual(self.cliente.post('/api/logout').status_code, 403)
        self.assertEqual(self.cliente.post('/api/logout', headers={**CABECALHOS, 'Origin': 'https://evil.example'}).status_code, 403)

    def test_conflito_e_cancelamento_reserva(self):
        dados_envio = self.reserva()
        primeiro = self.enviar('/reservations', dados_envio)
        self.assertEqual(primeiro.status_code, 201)
        self.assertEqual(self.enviar('/reservations', dados_envio).status_code, 409)
        self.assertEqual(self.cliente.delete(f'/api/reservations/{primeiro.json["id"]}', headers=CABECALHOS).status_code, 200)
        self.assertEqual(self.enviar('/reservations', dados_envio).status_code, 201)

    def test_validacao_reserva(self):
        self.assertEqual(self.enviar('/reservations', {**self.reserva(), 'accepted': False}).status_code, 400)
        self.assertEqual(self.enviar('/reservations', {**self.reserva(), 'date': '2000-01-01'}).status_code, 400)
        self.assertEqual(self.enviar('/reservations', {**self.reserva(), 'slot': 'invalid'}).status_code, 400)

    def test_gestor_consulta_cancela_mas_nao_reserva(self):
        criado = self.enviar('/reservations', self.reserva())
        identificador = criado.json['id']
        self.assertEqual(self.cliente.get('/api/admin-reservations').status_code, 403)
        self.entrar('sindico')
        self.assertEqual(self.enviar('/reservations', self.reserva()).status_code, 403)
        registros = self.cliente.get('/api/admin-reservations').json
        item = next(item for item in registros if item['id'] == identificador)
        self.assertTrue(item['resident_name'])
        self.assertTrue(item['unit'])
        self.assertEqual(self.cliente.delete(f'/api/reservations/{identificador}', headers=CABECALHOS).status_code, 200)
        self.entrar('morador')
        item = next(item for item in self.cliente.get('/api/my-reservations').json if item['id'] == identificador)
        self.assertEqual(item['status'], 'Cancelada')
        self.assertEqual(self.enviar('/reservations', self.reserva()).status_code, 201)

    def test_morador_nao_cancela_reserva_alheia(self):
        identificador = self.enviar('/reservations', self.reserva()).json['id']
        self.entrar('sindico')
        self.enviar('/residents', {'name': 'Outro', 'email': 'other@test.local', 'unit': 'A-2', 'password': 'TesteSenha123!'})
        self.enviar('/logout', {})
        self.enviar('/login', {'email': 'other@test.local', 'password': 'TesteSenha123!'})
        self.assertEqual(self.cliente.delete(f'/api/reservations/{identificador}', headers=CABECALHOS).status_code, 404)
        self.assertEqual(self.cliente.get('/api/admin-reservations').status_code, 403)

    def test_permissoes_perfis(self):
        self.assertEqual(self.cliente.get('/api/residents').status_code, 403)
        self.assertEqual(self.enviar('/announcements', {'title': 'Aviso'}).status_code, 403)
        self.entrar('portaria')
        self.assertEqual(self.cliente.get('/api/occurrences').status_code, 403)
        self.assertEqual(self.cliente.get('/api/residents').status_code, 403)
        self.assertEqual(self.cliente.get('/api/reservations').status_code, 403)

    def test_ocorrencias_privadas(self):
        self.entrar('sindico')
        self.assertEqual(self.enviar('/residents', {'name': 'Outro Morador', 'email': 'outro@example.test', 'unit': 'A-1', 'password': 'SenhaNova123!'}).status_code, 201)
        self.enviar('/logout', {})
        self.enviar('/login', {'email': 'outro@example.test', 'password': 'SenhaNova123!'})
        self.assertEqual(self.cliente.get('/api/occurrences').json, [])
        self.assertEqual(self.enviar('/occurrences/1/messages', {'content': 'Tentativa indevida'}).status_code, 404)

    def test_envio_e_acesso_a_foto(self):
        imagem = io.BytesIO()
        Image.new('RGB', (10, 10)).save(imagem, format='PNG')
        imagem.seek(0)
        resposta = self.cliente.post('/api/occurrences', data={'title': 'Lâmpada', 'description': 'Apagada', 'location': 'Bloco B', 'category': 'Manutenção', 'priority': 'Média', 'photos': (imagem, 'photo.png')}, headers=CABECALHOS)
        self.assertEqual(resposta.status_code, 201)
        item = self.cliente.get('/api/occurrences').json[0]
        identificador_foto = item['photos'][0]['id']
        self.assertEqual(self.cliente.get(f'/api/photos/{identificador_foto}').status_code, 200)
        self.entrar('portaria')
        self.assertEqual(self.cliente.get(f'/api/photos/{identificador_foto}').status_code, 403)

    def test_foto_invalida_rejeitada(self):
        resposta = self.cliente.post('/api/occurrences', data={'title': 'Foto', 'description': 'Teste', 'location': 'B', 'category': 'Manutenção', 'priority': 'Média', 'photos': (io.BytesIO(b'not an image'), 'fake.png')}, headers=CABECALHOS)
        self.assertEqual(resposta.status_code, 400)

    def test_ocorrencia_sem_foto_opcional(self):
        resposta = self.cliente.post('/api/occurrences', data={'title': 'Sem foto', 'description': 'Teste', 'location': 'B', 'category': 'Manutenção', 'priority': 'Média', 'photos': (io.BytesIO(b''), '')}, headers=CABECALHOS)
        self.assertEqual(resposta.status_code, 201)

    def test_conferencia_documento_e_entrada_unica(self):
        self.entrar('portaria')
        item = self.cliente.get('/api/gate/lookup?q=VISITA-DEMO').json
        caminho = f'/gate/{item["id"]}/decision'
        self.assertEqual(self.enviar(caminho, {'decision': 'entry'}).status_code, 400)
        dados_envio = {'decision': 'entry', 'document_checked': True, 'identity_checked': True}
        self.assertEqual(self.enviar(caminho, dados_envio).status_code, 200)
        self.assertEqual(self.enviar(caminho, dados_envio).status_code, 409)
        self.assertEqual(self.enviar(caminho, {'decision': 'deny'}).status_code, 409)
        self.assertEqual(self.enviar(caminho, {'decision': 'request_confirmation'}).status_code, 409)

    def atendimento(self, foto=True, exige_confirmacao=False):
        self.entrar('morador')
        self.enviar('/visitors', {'name': 'Visitante do morador', 'document': 'DOC-ORIGINAL', 'starts_at': (agora_brasilia() - timedelta(hours=1)).isoformat(), 'ends_at': (agora_brasilia() + timedelta(hours=2)).isoformat(), 'requires_confirmation': exige_confirmacao})
        identificador = self.cliente.get('/api/visitors').json[0]['id']
        self.entrar('sindico')
        dados = {'visitor_id': str(identificador), 'entered_at': agora_brasilia().isoformat(), 'name': 'Tentativa de alteração', 'document': 'INVALIDO'}
        if foto:
            imagem = io.BytesIO()
            Image.new('RGB', (10, 10)).save(imagem, format='PNG')
            imagem.seek(0)
            dados['photo'] = (imagem, 'visitor.png')
        return self.cliente.post('/api/visitor-receptions', data=dados, headers=CABECALHOS)

    def test_atendimento_foto_e_entrada(self):
        self.entrar('sindico')
        self.assertEqual(self.enviar('/visitors', {}).status_code, 403)
        criado = self.atendimento()
        self.assertEqual(criado.status_code, 201)
        identificador = criado.json['id']
        item = next(elemento for elemento in self.cliente.get('/api/visitor-receptions').json if elemento['id'] == identificador)
        self.assertEqual(item['status'], 'Autorizado')
        self.assertEqual(item['name'], 'Visitante do morador')
        self.assertEqual(item['document'], 'DOC-ORIGINAL')
        self.assertIsNone(item['entered_at'])
        self.assertTrue(item['has_photo'])
        foto = self.cliente.get(f'/api/visitor-receptions/{identificador}/photo')
        self.assertEqual(foto.mimetype, 'image/jpeg')
        self.assertEqual(foto.headers['Cache-Control'], 'no-store')
        caminho = f'/gate/{identificador}/decision'
        self.assertEqual(self.enviar(caminho, {'decision': 'entry'}).status_code, 400)
        dados_envio = {'decision': 'entry', 'document_checked': True, 'identity_checked': True}
        self.assertEqual(self.enviar(caminho, dados_envio).status_code, 200)
        self.assertEqual(self.enviar(caminho, dados_envio).status_code, 409)
        self.entrar('morador')
        self.assertEqual(self.cliente.get('/api/visitor-receptions').status_code, 403)
        self.assertEqual(self.cliente.get(f'/api/visitor-receptions/{identificador}/photo').status_code, 403)
        self.assertEqual(self.enviar('/visitor-receptions', {}).status_code, 403)

    def test_atendimento_exige_visitante_e_foto(self):
        self.entrar('sindico')
        self.assertEqual(self.cliente.post('/api/visitor-receptions', data={'name': 'Avulso'}, headers=CABECALHOS).status_code, 400)
        self.assertEqual(self.enviar('/gate/1/decision', {'decision': 'entry', 'document_checked': True, 'identity_checked': True}).status_code, 400)

    def test_saida_exige_entrada_e_e_unica(self):
        identificador = self.atendimento().json['id']
        caminho = f'/api/visitor-receptions/{identificador}/exit'
        dados_envio = {'exited_at': '2000-01-01T10:00:00'}
        self.assertEqual(self.cliente.patch(caminho, json=dados_envio, headers=CABECALHOS).status_code, 409)
        antes = agora_brasilia()
        self.enviar(f'/gate/{identificador}/decision', {'decision': 'entry', 'document_checked': True, 'identity_checked': True, 'entered_at': '2000-01-01T10:00:00'})
        self.assertEqual(self.cliente.patch(caminho, json=dados_envio, headers=CABECALHOS).status_code, 200)
        self.assertEqual(self.cliente.patch(caminho, json=dados_envio, headers=CABECALHOS).status_code, 409)
        registro = next(elemento for elemento in self.cliente.get('/api/visitor-receptions').json if elemento['id'] == identificador)
        self.assertGreaterEqual(datetime.fromisoformat(registro['entered_at']), antes)
        self.assertGreaterEqual(datetime.fromisoformat(registro['exited_at']), datetime.fromisoformat(registro['entered_at']))
        self.assertLessEqual(datetime.fromisoformat(registro['exited_at']), agora_brasilia())

    def test_foto_obrigatoria_e_acesso_negado(self):
        self.entrar('sindico')
        self.assertEqual(self.atendimento(foto=False).status_code, 400)
        identificador = self.atendimento().json['id']
        caminho = f'/gate/{identificador}/decision'
        self.assertEqual(self.enviar(caminho, {'decision': 'deny'}).status_code, 200)
        self.assertEqual(self.enviar(caminho, {'decision': 'entry', 'document_checked': True, 'identity_checked': True}).status_code, 409)
        self.assertEqual(self.enviar(caminho, {'decision': 'request_confirmation'}).status_code, 403)

    def test_morador_confirma_sem_pedido_gestor(self):
        self.entrar('sindico')
        identificador = self.atendimento(exige_confirmacao=True).json['id']
        caminho = f'/gate/{identificador}/decision'
        self.assertEqual(self.enviar(caminho, {'decision': 'request_confirmation'}).status_code, 403)
        dados_envio = {'decision': 'entry', 'document_checked': True, 'identity_checked': True}
        self.assertEqual(self.enviar(caminho, dados_envio).status_code, 409)
        self.entrar('morador')
        self.assertEqual(self.enviar(f'/visitors/{identificador}/confirm', {}).status_code, 200)
        self.entrar('sindico')
        registro = next(item for item in self.cliente.get('/api/visitor-receptions').json if item['id'] == identificador)
        self.assertTrue(registro['confirmed'])
        self.assertEqual(self.enviar(caminho, {'decision': 'request_confirmation'}).status_code, 403)
        self.assertEqual(self.enviar(caminho, dados_envio).status_code, 200)

    def test_portaria_exige_confirmacao_morador(self):
        self.entrar('portaria')
        caminho = '/gate/1/decision'
        self.assertEqual(self.enviar(caminho, {'decision': 'request_confirmation'}).status_code, 200)
        dados_envio = {'decision': 'entry', 'document_checked': True, 'identity_checked': True}
        self.assertEqual(self.enviar(caminho, dados_envio).status_code, 409)
        self.entrar('morador')
        self.assertEqual(self.enviar('/visitors/1/confirm', {}).status_code, 200)
        self.entrar('portaria')
        self.assertEqual(self.enviar(caminho, dados_envio).status_code, 200)

    def test_cancelamento_bloqueia_entrada_preserva_historico(self):
        identificador = self.atendimento().json['id']
        caminho = f'/api/visitors/{identificador}'
        self.assertEqual(self.cliente.delete(caminho, headers=CABECALHOS).status_code, 403)
        self.entrar('morador')
        self.assertEqual(self.cliente.delete(caminho, headers=CABECALHOS).status_code, 200)
        self.assertEqual(self.cliente.delete(caminho, headers=CABECALHOS).status_code, 409)
        item = next(elemento for elemento in self.cliente.get('/api/visitors').json if elemento['id'] == identificador)
        self.assertEqual(item['status'], 'Cancelada')
        self.assertEqual(self.enviar(f'/visitors/{identificador}/confirm', {}).status_code, 404)
        self.entrar('sindico')
        self.assertEqual(self.enviar(f'/gate/{identificador}/decision', {'decision': 'entry', 'document_checked': True, 'identity_checked': True}).status_code, 409)
        self.assertEqual(self.enviar(f'/visitors/{identificador}/notify-resident', {}).status_code, 409)

    def test_cancelamento_visita_so_dono_antes_entrada(self):
        identificador = self.atendimento().json['id']
        caminho = f'/api/visitors/{identificador}'
        self.enviar('/residents', {'name': 'Outro', 'email': 'cancel@test.local', 'unit': 'C-1', 'password': 'SenhaTeste123!'})
        self.enviar('/logout', {})
        self.enviar('/login', {'email': 'cancel@test.local', 'password': 'SenhaTeste123!'})
        self.assertEqual(self.cliente.delete(caminho, headers=CABECALHOS).status_code, 404)
        self.entrar('sindico')
        self.enviar(f'/gate/{identificador}/decision', {'decision': 'entry', 'document_checked': True, 'identity_checked': True})
        self.entrar('morador')
        self.assertEqual(self.cliente.delete(caminho, headers=CABECALHOS).status_code, 409)

    def test_aviso_privado_sem_duplicacao_preserva_confirmacao(self):
        identificador = self.atendimento().json['id']
        caminho = f'/visitors/{identificador}/notify-resident'
        self.assertEqual(self.enviar(caminho, {}).status_code, 200)
        self.assertEqual(self.enviar(caminho, {}).status_code, 200)
        visitante = next(item for item in self.cliente.get('/api/visitor-receptions').json if item['id'] == identificador)
        self.assertTrue(visitante['confirmation_notified'])
        self.assertEqual(self.cliente.get('/api/notifications').json, [])
        self.assertEqual(self.enviar(f'/gate/{identificador}/decision', {'decision': 'entry', 'document_checked': True, 'identity_checked': True}).status_code, 409)
        self.entrar('morador')
        avisos = [item for item in self.cliente.get('/api/notifications').json if item['title'] == 'Confirme a visita']
        self.assertEqual(len(avisos), 1)
        self.assertEqual(self.enviar(caminho, {}).status_code, 403)
        self.assertEqual(self.enviar(f'/visitors/{identificador}/confirm', {}).status_code, 200)
        self.entrar('sindico')
        self.assertEqual(self.enviar(caminho, {}).status_code, 409)
        item = next(item for item in self.cliente.get('/api/visitor-receptions').json if item['id'] == identificador)
        self.assertTrue(item['confirmed'])
        self.assertEqual(self.enviar(f'/gate/{identificador}/decision', {'decision': 'entry', 'document_checked': True, 'identity_checked': True}).status_code, 200)
        self.assertEqual(self.enviar(caminho, {}).status_code, 409)

    def test_acesso_fora_do_periodo_rejeitado(self):
        inicio = agora_brasilia() + timedelta(days=1)
        resposta = self.enviar('/visitors', {'name': 'Teste', 'document': 'TESTE-1', 'starts_at': inicio.isoformat(), 'ends_at': (inicio + timedelta(hours=1)).isoformat(), 'requires_confirmation': False})
        self.assertEqual(resposta.status_code, 201)
        self.entrar('portaria')
        item = self.cliente.get('/api/gate/lookup?q=' + resposta.json['code']).json
        self.assertEqual(self.enviar(f'/gate/{item["id"]}/decision', {'decision': 'entry', 'document_checked': True, 'identity_checked': True}).status_code, 409)

    def test_confirmacao_respeita_periodo_da_visita(self):
        inicio = agora_brasilia() + timedelta(days=1)
        fim = inicio + timedelta(hours=1)
        resposta = self.enviar('/visitors', {'name': 'Visita com prazo', 'document': 'PRAZO-1', 'starts_at': inicio.isoformat(), 'ends_at': fim.isoformat(), 'requires_confirmation': True})
        self.assertEqual(resposta.status_code, 201)
        identificador = next(item['id'] for item in self.cliente.get('/api/visitors').json if item['code'] == resposta.json['code'])
        for instante, esperado in [(inicio - timedelta(seconds=1), 409), (inicio, 200), (fim, 200), (fim + timedelta(seconds=1), 409)]:
            with self.subTest(instante=instante), patch('aplicacao.agora_brasilia', return_value=instante):
                self.assertEqual(self.enviar(f'/visitors/{identificador}/confirm', {}).status_code, esperado)
        self.entrar('portaria')
        with patch('aplicacao.agora_brasilia', return_value=fim + timedelta(seconds=1)):
            self.assertEqual(self.enviar(f'/gate/{identificador}/decision', {'decision': 'entry', 'document_checked': True, 'identity_checked': True}).status_code, 409)

    def test_voto_unico_enquete(self):
        self.entrar('sindico')
        self.assertEqual(self.enviar('/announcements', {'title': 'Horário', 'content': 'Escolha', 'kind': 'Enquete', 'options': ['Manhã', 'Noite']}).status_code, 201)
        item = self.cliente.get('/api/announcements').json[0]
        self.entrar('morador')
        caminho = f'/announcements/{item["id"]}/vote'
        self.assertEqual(self.enviar(caminho, {'option': 0}).status_code, 201)
        self.assertEqual(self.enviar(caminho, {'option': 1}).status_code, 409)

    def test_perfil_nao_pode_elevar_permissao(self):
        resposta = self.cliente.patch('/api/me', json={'name': 'Gabriel', 'email': 'morador@demo.local', 'role': 'sindico', 'phone': ''}, headers=CABECALHOS)
        self.assertEqual(resposta.status_code, 200)
        self.assertEqual(resposta.json['role'], 'morador')

    def test_json_invalido(self):
        self.assertEqual(self.cliente.post('/api/reservations', json=[], headers=CABECALHOS).status_code, 400)

    def test_demonstracao_pode_ser_desativada(self):
        self.aplicacao.config['DEMO_MODE'] = False
        self.assertEqual(self.entrar('sindico').status_code, 404)


if __name__ == '__main__':
    unittest.main()
