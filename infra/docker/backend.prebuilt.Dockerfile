# Lightweight runtime-only hardened Dockerfile (uses CI-built JAR in prebuilt/)
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

RUN apk add --no-cache wget tzdata \
    && addgroup -g 10001 -S appgroup \
    && adduser -u 10001 -S appuser -G appgroup \
    && mkdir -p /app/media /app/shared/contracts /app/seeds /tmp \
    && chown -R appuser:appgroup /app

COPY --chown=appuser:appgroup shared/contracts /app/shared/contracts
COPY --chown=appuser:appgroup backend/seeds /app/seeds
COPY --chown=appuser:appgroup prebuilt/app.jar /app/app.jar

USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -Djava.security.egd=file:/dev/./urandom -jar /app/app.jar"]
