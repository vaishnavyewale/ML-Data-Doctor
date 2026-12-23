FROM node:24-bookworm-slim AS ui
WORKDIR /ui
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.13-slim-bookworm
WORKDIR /app
ENV PYTHONPATH=/app/src PYTHONDONTWRITEBYTECODE=1 DOCTOR_HOME=/var/lib/doctor OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
COPY requirements.txt requirements.lock ./
RUN pip install --no-cache-dir -r requirements.lock && pip check && useradd -m doctor && install -d -o doctor /var/lib/doctor
COPY src/ ./src/
COPY alembic.ini ./
COPY migrations/ ./migrations/
COPY --from=ui /ui/dist ./frontend/dist
USER doctor
EXPOSE 8000
HEALTHCHECK --interval=20s --timeout=5s --start-period=60s CMD ["python","-c","import urllib.request;urllib.request.urlopen('http://127.0.0.1:8000/ready', timeout=4)"]
CMD ["python","-m","uvicorn","ml_data_doctor.api:app","--host","0.0.0.0","--no-access-log"]
