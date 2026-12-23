FROM node:24-bookworm-slim AS ui
WORKDIR /ui
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd --create-home doctor
COPY src/ ./src/
COPY --from=ui /ui/dist ./frontend/dist
USER doctor
EXPOSE 8000
CMD ["python","-m","uvicorn","ml_data_doctor.api:app","--app-dir","src","--host","0.0.0.0","--no-access-log"]
