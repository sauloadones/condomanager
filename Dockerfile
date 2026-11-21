FROM node:22-alpine AS interface
WORKDIR /interface
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 TZ=America/Sao_Paulo PASTA_FRONTEND=/app/interface PORT=10000
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt && useradd --create-home aplicativo
COPY backend/ ./
COPY --from=interface /interface/dist /app/interface
RUN mkdir -p /app/data && chown -R aplicativo:aplicativo /app
USER aplicativo
EXPOSE 10000
CMD ["python", "aplicacao.py"]
