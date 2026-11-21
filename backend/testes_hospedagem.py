"""Confere a entrega do PWA e a origem HTTPS usada na cloud."""
import tempfile
import unittest
from pathlib import Path

from aplicacao import criar_aplicacao


class TestesHospedagem(unittest.TestCase):
    def test_interface_e_api_no_mesmo_endereco(self):
        with tempfile.TemporaryDirectory() as temporario:
            pasta = Path(temporario)
            interface = pasta / 'interface'
            interface.mkdir()
            (interface / 'index.html').write_text('<html>CondoManager</html>', encoding='utf-8')
            (interface / 'sw.js').write_text('// service worker', encoding='utf-8')
            (pasta / 'segredo.txt').write_text('privado', encoding='utf-8')
            aplicacao = criar_aplicacao({
                'TESTING': True, 'DEMO_MODE': False, 'SECRET_KEY': 'teste',
                'DATABASE': str(pasta / 'teste.db'), 'PASTA_FRONTEND': str(interface),
                'ORIGEM_PUBLICA': 'https://condomanager.onrender.com',
            })
            with aplicacao.test_client() as cliente:
                with cliente.get('/') as resposta:
                    self.assertIn(b'CondoManager', resposta.data)
                with cliente.get('/sw.js') as resposta:
                    self.assertEqual(resposta.status_code, 200)
                    self.assertIn('javascript', resposta.content_type)
                self.assertEqual(cliente.get('/../segredo.txt').status_code, 404)
                self.assertEqual(cliente.get('/api/inexistente').status_code, 404)
                self.assertEqual(cliente.get('/api/health').json, {'status': 'ok'})
                cabecalhos = {'X-Condo-Request': '1', 'Origin': 'https://condomanager.onrender.com'}
                self.assertEqual(cliente.post('/api/logout', headers=cabecalhos).status_code, 200)
                self.assertEqual(cliente.post('/api/logout', headers={**cabecalhos, 'Origin': 'https://outro.example'}).status_code, 403)
