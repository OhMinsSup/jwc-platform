import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import {
	BatchLogRecordProcessor,
	LoggerProvider,
} from "@opentelemetry/sdk-logs";

import type { PostHogConfig } from "./posthog";
import type { ScopeLogLevel, ScopeLogRecord, TelemetryScope } from "./scope";

const SEVERITY_TEXT: Record<ScopeLogLevel, "INFO" | "WARN" | "ERROR"> = {
	info: "INFO",
	warn: "WARN",
	error: "ERROR",
};

interface PostHogLogs {
	configKey: string;
	logger: ReturnType<LoggerProvider["getLogger"]>;
	provider: LoggerProvider;
}

let posthogLogs: PostHogLogs | null = null;

function logsFor(config: PostHogConfig, serviceName: string): PostHogLogs {
	const configKey = `${serviceName}:${config.host}:${config.apiKey}`;
	if (posthogLogs?.configKey === configKey) {
		return posthogLogs;
	}
	const previous = posthogLogs;
	const provider = new LoggerProvider({
		resource: resourceFromAttributes({ "service.name": serviceName }),
		processors: [
			new BatchLogRecordProcessor({
				exporter: new OTLPLogExporter({
					url: `${config.host}/i/v1/logs`,
					headers: { Authorization: `Bearer ${config.apiKey}` },
				}),
			}),
		],
	});
	posthogLogs = {
		configKey,
		logger: provider.getLogger(`${serviceName}-posthog-log-exporter`),
		provider,
	};
	if (previous) {
		void previous.provider.shutdown().catch(() => false);
	}
	return posthogLogs;
}

function emitRecord(
	config: PostHogConfig | null,
	serviceName: string,
	record: ScopeLogRecord,
): void {
	if (!config) {
		return;
	}
	logsFor(config, serviceName).logger.emit({
		severityText: SEVERITY_TEXT[record.level],
		body: record.body,
		attributes: record.attributes,
	});
}

export type ScopeLogEmitter = (
	level: ScopeLogLevel,
	body: string,
	attributes: Record<string, string | number | boolean>,
) => void;

/** 현재 관측 범위의 카탈로그 로그와 진입점 로그를 PostHog OTLP Logs로 연결한다 */
export function bindScopeLogs(
	scope: TelemetryScope,
	config: PostHogConfig | null,
	serviceName: string,
): ScopeLogEmitter {
	const emit = (record: ScopeLogRecord) =>
		emitRecord(config, serviceName, record);
	if (config) {
		scope.emitLog = emit;
	}
	return (level, body, attributes) =>
		emit({
			level,
			body,
			timestamp: new Date().toISOString(),
			attributes: { "request.id": scope.requestId, ...attributes },
		});
}

export async function flushPostHogLogs(
	config: PostHogConfig,
	serviceName: string,
): Promise<void> {
	try {
		await logsFor(config, serviceName).provider.forceFlush();
	} catch {
		// Logging delivery must not change the request or task outcome.
	}
}
