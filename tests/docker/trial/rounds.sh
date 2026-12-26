#!/bin/bash
# Alternating starts of the portal on several base images, all on one machine
set -u
b=tests/docker/trial/bench.sh
mkdir -p .gradle/tomcat/webapps/uPortal/WEB-INF/index .gradle/tomcat/conf/Catalina/localhost
uname -m; lscpu; grep -m 4 -E "implementer|part|variant|revision" /proc/cpuinfo; free -m
for v in 21 25; do $b train$v eclipse-temurin:$v-jre 4 3g "-XX:ArchiveClassesAtExit=/cds/a$v.jsa"; done
for r in 1 2 3; do
  echo "round $r"
  $b tem21jdk eclipse-temurin:21-jdk 2 2g
  $b tem21jre eclipse-temurin:21-jre 2 2g
  $b tem25jre eclipse-temurin:25-jre 2 2g
  $b tem21alpine eclipse-temurin:21-jre-alpine 2 2g
  $b lib21glibc bellsoft/liberica-runtime-container:jre-21-glibc 2 2g
  $b cor21al2023 amazoncorretto:21-al2023-headless 2 2g
  $b tem21cds eclipse-temurin:21-jre 2 2g "-XX:SharedArchiveFile=/cds/a21.jsa"
  $b tem25cds eclipse-temurin:25-jre 2 2g "-XX:SharedArchiveFile=/cds/a25.jsa"
done
