try {
	process.loadEnvFile('.env');
} catch {
	// TEST_DATABASE_URL or DATABASE_URL may be supplied by the process.
}
