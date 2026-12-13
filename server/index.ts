import { createApp } from "./app"
import { startCron } from "./cron"
import { reapOrphanedSyncRuns } from "./scripts/lib/shared"

async function main(): Promise<void> {
	// Any sync_runs row in 'running' state at startup is an orphan — its runner died with the
	// previous process. Mark them failed so the UI stops showing them as in-flight.
	try {
		const reaped = await reapOrphanedSyncRuns()
		if (reaped > 0) console.log(`reaped ${reaped} orphaned sync_runs row(s)`)
	} catch (err) {
		console.error("[boot] sync_runs reaper failed (non-fatal):", err)
	}

	const app = await createApp()
	startCron()

	const port = parseInt(process.env.PORT || "3003", 10)
	console.log(`serving on http://localhost:${port}`)

	Bun.serve({
		fetch: app.fetch,
		port,
	})
}

main().catch((err) => {
	console.error("Server startup failed:", err)
	process.exit(1)
})
