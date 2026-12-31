# Stage 1: Build Spring Boot fat JAR using Maven + Java 21
FROM maven:3.10.2-eclipse-temurin-27-alpine AS builder
WORKDIR /workspace/backend

COPY backend/pom.xml ./pom.xml
RUN mvn -B -q dependency:go-offline

COPY backend/src ./src
RUN mvn -B -q clean package -DskipTests

# Stage 2: Minimal hardened Java 21 JRE Alpine runtime (non-root UID 10001)
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

RUN apk add --no-cache wget tzdata \
    && addgroup -g 10001 -S appgroup \
    && adduser -u 10001 -S appuser -G appgroup \
    && mkdir -p /app/media /app/shared/contracts /app/seeds /tmp \
    && chown -R appuser:appgroup /app

COPY --chown=appuser:appgroup shared/contracts /app/shared/contracts
COPY --chown=appuser:appgroup backend/seeds /app/seeds
COPY --chown=appuser:appgroup --from=builder /workspace/backend/target/*.jar /app/app.jar

USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -Djava.security.egd=file:/dev/./urandom -jar /app/app.jar"]
