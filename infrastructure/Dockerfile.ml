FROM python:3.14-slim AS dependencies
COPY ml-service/requirements.txt /tmp/requirements.txt
RUN python -m pip install --no-cache-dir --only-binary=:all: --target /vendor -r /tmp/requirements.txt

FROM ubuntu:26.04
RUN apt-get update && apt-get upgrade -y --no-install-recommends \
    && apt-get install -y --no-install-recommends ca-certificates python3.14 libgomp1 \
    && ln -s /usr/bin/python3.14 /usr/local/bin/python \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system research
WORKDIR /app
COPY --from=dependencies /vendor /vendor
ENV PYTHONPATH=/vendor
COPY ml-service/app ./app
COPY ml-service/artifacts/model.json ./artifacts/model.json
USER research
EXPOSE 8001
CMD ["python","-m","uvicorn","app.main:app","--host","0.0.0.0","--port","8001"]
