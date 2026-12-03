export OTEL_SERVICE_NAME=ords
export OTEL_EXPORTER_OTLP_ENDPOINT=http://<opentelemetry_hostname_or_ip_address>:4318
export OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
export OTEL_TRACES_EXPORTER=otlp
export OTEL_METRICS_EXPORTER=otlp
export OTEL_LOGS_EXPORTER=otlp
export OTEL_METRIC_EXPORT_INTERVAL="15000"
export OTEL_TRACES_SAMPLER=always_on
export OTEL_INSTRUMENTATION_JAVA_UTIL_LOGGING_ENABLED="true"
ords --java-options "-javaagent:/home/oracle/otel/opentelemetry-javaagent.jar"  serve