import { Hono } from "hono"
import { serveStatic } from "hono/bun"
import { logger } from "hono/logger"
import { secureHeaders } from "hono/secure-headers"
import { setupGoogleAuth } from "./auth/google-provider"
import { type AppEnv, sessionMiddleware } from "./auth/session"
import { registerRoutes } from "./routes"

export interface CreateAppOptions {
	/** Enable Hono request logging middleware. Defaults to true. */
	enableLogger?: boolean
	/** Serve built SPA assets from `./dist/public`. Defaults to `NODE_ENV === "production"`. */
	serveSpa?: boolean
}

export async function createApp(options: CreateAppOptions = {}): Promise<Hono<AppEnv>> {
	const { enableLogger = true, serveSpa = process.env.NODE_ENV === "production" } = options
	const app = new Hono<AppEnv>()

	app.use(
		"*",
		secureHeaders({
			contentSecurityPolicy: serveSpa
				? {
						defaultSrc: ["'self'"],
						scriptSrc: ["'self'"],
						styleSrc: ["'self'", "https://fonts.googleapis.com", "'unsafe-inline'"],
						fontSrc: ["'self'", "https://fonts.gstatic.com"],
						imgSrc: ["'self'", "data:"],
						connectSrc: ["'self'"],
						frameAncestors: ["'none'"],
					}
				: undefined,
		}),
	)

	if (enableLogger) app.use("*", logger())
	app.use("*", sessionMiddleware)
	app.get("/api/health", (c) => c.json({ ok: true }))

	await setupGoogleAuth(app)
	await registerRoutes(app)

	app.onError((err, c) => {
		const error = err as Error & { status?: number; statusCode?: number }
		const status = error.status || error.statusCode || 500
		const message = error.message || "Internal Server Error"
		console.error(`[${c.req.method} ${c.req.path}] ${status}:`, err)
		const isClient = status >= 400 && status < 500
		return c.json(
			{ message: isClient ? message : "Internal Server Error" },
			status as Parameters<typeof c.json>[1],
		)
	})

	if (serveSpa) {
		app.use("/*", serveStatic({ root: "./dist/public" }))
		app.get("*", async (c, next) => {
			if (c.req.path.startsWith("/api")) return await next()
			return serveStatic({ path: "./dist/public/index.html" })(c, next)
		})
	}

	return app
}
