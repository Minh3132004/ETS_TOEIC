# Stage 1: Build Spring Boot fat JAR using Maven + Java 21
FROM maven:3.9.9-eclipse-temurin-21-alpine AS builder
WORKDIR /workspace/backend

COPY backend/pom.xml ./pom.xml
RUN mvn -B -q dependency:go-offline

COPY backend/src ./src
RUN mvn -B -q clean package -DskipTests

# Stage 2: Minimal Java 21 JRE Alpine runtime
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

RUN apk add --no-cache wget tzdata && mkdir -p /app/media /app/shared/config

COPY shared/config /app/shared/config
COPY --from=builder /workspace/backend/target/*.jar /app/app.jar

EXPOSE 8080
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -Djava.security.egd=file:/dev/./urandom -jar /app/app.jar"]
