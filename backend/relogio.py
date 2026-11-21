"""Horário civil de Brasília, independente do fuso do servidor.

O banco existente guarda horários sem offset. Mantemos esse formato,
sempre em America/Sao_Paulo, para preservar os registros já cadastrados.
"""
from datetime import datetime
from zoneinfo import ZoneInfo

FUSO_BRASIL = ZoneInfo('America/Sao_Paulo')


def agora_brasilia():
    return datetime.now(FUSO_BRASIL).replace(tzinfo=None)
