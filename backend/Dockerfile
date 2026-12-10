FROM python:3.13-slim
WORKDIR /app/backend
RUN apt-get update && apt-get install -y --no-install-recommends build-essential libpq-dev && rm -rf /var/lib/apt/lists/*
COPY backend/requirements.txt backend/constraints.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ /app/backend/
COPY database/ /app/database/
COPY seed/ /app/seed/
EXPOSE 8000
CMD ["python", "manage.py", "runserver", "0.0.0.0:8000"]
