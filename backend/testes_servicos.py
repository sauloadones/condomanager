"""Regras de encomendas, cobranças e perfil, sem serviços externos."""
import io
import tempfile
import unittest
from datetime import datetime, timedelta
from relogio import agora_brasilia
from pathlib import Path
from PIL import Image
from aplicacao import criar_aplicacao

CABECALHOS = {'X-Condo-Request': '1'}


class TestesServicos(unittest.TestCase):
    def setUp(self):
        self.temporario = tempfile.TemporaryDirectory()
        self.aplicacao = criar_aplicacao({'TESTING': True, 'DEMO_MODE': True, 'DATABASE': str(Path(self.temporario.name) / 'test.db'), 'SECRET_KEY': 'test'})
        self.cliente = self.aplicacao.test_client()
        self.entrar('sindico')

    def tearDown(self):
        self.temporario.cleanup()

    def entrar(self, perfil):
        return self.enviar('/demo', {'role': perfil})

    def enviar(self, caminho, dados):
        return self.cliente.post('/api' + caminho, json=dados, headers=CABECALHOS)

    def cobranca(self, valor_monetario='100.10'):
        return {'user_id': 1, 'description': 'Cobrança teste', 'amount': valor_monetario, 'due_date': (agora_brasilia() - timedelta(days=2)).date().isoformat()}

    def test_valor_decimal_e_valores_invalidos(self):
        resultado = self.enviar('/charges', self.cobranca())
        self.assertEqual(resultado.status_code, 201)
        item = next(elemento for elemento in self.cliente.get('/api/charges').json if elemento['id'] == resultado.json['id'])
        self.assertEqual(item['amount_cents'], 10010)
        for valor in ('NaN', 'Infinity', '-1', '0', '1.001', '1000001', 'abc'):
            self.assertEqual(self.enviar('/charges', self.cobranca(valor)).status_code, 400)

    def test_pagamento_so_gestor_sem_duplicacao(self):
        identificador = self.enviar('/charges', self.cobranca()).json['id']
        self.entrar('morador')
        self.assertEqual(self.enviar(f'/charges/{identificador}/pay', {'note': 'Teste'}).status_code, 403)
        self.entrar('sindico')
        self.assertEqual(self.enviar(f'/charges/{identificador}/pay', {'note': 'Comprovante conferido'}).status_code, 200)
        self.assertEqual(self.enviar(f'/charges/{identificador}/pay', {'note': 'Duplicado'}).status_code, 409)
        self.entrar('portaria')
        self.assertEqual(self.cliente.get('/api/charges').status_code, 403)
        self.assertEqual(self.cliente.get(f'/api/charges/{identificador}/receipt').status_code, 403)

    def test_avisos_cobranca_privados_sem_duplicacao(self):
        identificador = self.enviar('/charges', self.cobranca()).json['id']
        self.assertEqual(self.enviar('/charges/remind', {'id': identificador}).status_code, 200)
        self.enviar('/charges/remind', {'id': identificador})
        self.assertEqual(self.cliente.get('/api/notifications').json, [])
        self.entrar('morador')
        avisos = self.cliente.get('/api/notifications').json
        correspondentes = [elemento for elemento in avisos if elemento['title'] == 'Cobrança em atraso']
        self.assertEqual(len(correspondentes), 1)
        self.assertIsNone(correspondentes[0]['read_at'])
        self.assertEqual(self.enviar('/notifications/read', {}).status_code, 200)
        self.assertTrue(all(elemento['read_at'] for elemento in self.cliente.get('/api/notifications').json))

    def test_recebimento_retirada_e_codigo_privado(self):
        resposta = self.cliente.post('/api/packages', data={'user_id': '1', 'carrier': 'Correios', 'notify': 'on', 'photo': (io.BytesIO(b''), '')}, headers=CABECALHOS)
        self.assertEqual(resposta.status_code, 201)
        identificador = resposta.json['id']
        registro_equipe = next(elemento for elemento in self.cliente.get('/api/packages').json if elemento['id'] == identificador)
        self.assertNotIn('pickup_code', registro_equipe)
        self.entrar('morador')
        registro_dono = next(elemento for elemento in self.cliente.get('/api/packages').json if elemento['id'] == identificador)
        codigo = registro_dono['pickup_code']
        self.assertEqual(self.enviar(f'/packages/{identificador}/collect', {'code':codigo,'recipient':'Teste'}).status_code, 403)
        self.entrar('portaria')
        self.assertEqual(self.enviar(f'/packages/{identificador}/collect', {'code':'WRONG','recipient':'Teste'}).status_code, 400)
        dados_envio = {'code':codigo,'recipient':'Gabriel'}
        self.assertEqual(self.enviar(f'/packages/{identificador}/collect', dados_envio).status_code, 200)
        self.assertEqual(self.enviar(f'/packages/{identificador}/collect', dados_envio).status_code, 409)
        self.assertEqual(self.enviar(f'/packages/{identificador}/notify', {}).status_code, 409)

    def test_outro_morador_nao_consulta_registros_privados(self):
        self.enviar('/residents', {'name':'Outro', 'email':'outro@test.local','unit':'A-10','password':'SenhaTeste123!'})
        self.enviar('/login', {'email':'outro@test.local','password':'SenhaTeste123!'})
        self.assertEqual(self.cliente.get('/api/packages').json, [])
        self.assertEqual(self.cliente.get('/api/charges').json, [])
        self.assertEqual(self.cliente.get('/api/charges/1/receipt').status_code, 404)
        self.assertEqual(self.cliente.get('/api/packages/1/photo').status_code, 404)

    def test_validacao_foto_e_persistencia_perfil(self):
        invalido = self.cliente.post('/api/me/photo', data={'photo':(io.BytesIO(b'bad'), 'x.png')}, headers=CABECALHOS)
        self.assertEqual(invalido.status_code, 400)
        imagem = io.BytesIO()
        Image.new('RGB', (10,10)).save(imagem, format='PNG')
        imagem.seek(0)
        self.assertEqual(self.cliente.post('/api/me/photo', data={'photo':(imagem,'x.png')}, headers=CABECALHOS).status_code, 200)
        resultado = self.cliente.patch('/api/me', json={'name':'Gestor','email':'sindico@demo.local','management_period':'2026 – 2028','weekly':True}, headers=CABECALHOS)
        self.assertEqual(resultado.status_code, 200)
        self.assertEqual(resultado.json['management_period'], '2026 – 2028')
        self.assertTrue(resultado.json['photo_version'])
        self.assertEqual(self.cliente.get('/api/me/photo').status_code, 200)
        self.entrar('morador')
        self.assertEqual(self.cliente.get('/api/me/photo').status_code, 404)

    def test_dados_iniciais_nao_duplicam_apos_reinicio(self):
        original = len(self.cliente.get('/api/packages').json)
        reiniciado = criar_aplicacao(dict(self.aplicacao.config)).test_client()
        reiniciado.post('/api/demo', json={'role':'sindico'}, headers=CABECALHOS)
        self.assertEqual(len(reiniciado.get('/api/packages').json), original)

    def test_lista_moradores_portaria_limitada(self):
        self.entrar('portaria')
        registro = self.cliente.get('/api/package-residents').json[0]
        self.assertEqual(set(registro), {'id','name','unit'})
        self.entrar('morador')
        self.assertEqual(self.cliente.get('/api/package-residents').status_code, 403)


if __name__ == '__main__':
    unittest.main()
