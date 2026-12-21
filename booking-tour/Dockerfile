FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -q dependency:go-offline
COPY src ./src
RUN mvn -q package -DskipTests

FROM eclipse-temurin:17-jre
WORKDIR /app
COPY --from=build /app/target/*.jar app.jar
# Giới hạn RAM cho vừa máy 512 MB của gói free
ENV JAVA_OPTS="-Xmx300m -Xss512k -XX:+UseSerialGC -XX:MaxMetaspaceSize=150m -XX:TieredStopAtLevel=1 -Duser.timezone=Asia/Ho_Chi_Minh"
CMD ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]
