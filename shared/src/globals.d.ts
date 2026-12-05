// Web-platform globals that exist in every browser and in Node 24. Declared here because the shared package
// type-checks without the DOM or Node type libraries (it must not depend on either).
declare var performance: { now(): number };
declare var crypto: { randomUUID?: () => string } | undefined;
