FROM postgres:16-alpine
RUN apk add --no-cache gnupg
COPY --chmod=755 docker/backup.sh /usr/local/bin/backup.sh
ENTRYPOINT ["backup.sh"]
