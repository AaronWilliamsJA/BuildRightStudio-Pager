import asyncio
import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.core.config import logger, CORS_ORIGINS
from backend.core.database import init_db
from backend.services.email_service import daily_digest_scheduler
from rate_limiter import RateLimitMiddleware

# Import Routers
from backend.routes import auth, dispatch, admin, public, websocket

app = FastAPI(title="Build Right Studios Pager API", version="1.0.0")

# Run database setup & migrations
init_db()

# Attach Middlewares
app.add_middleware(RateLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Routers
app.include_router(public.router)
app.include_router(auth.router)
app.include_router(dispatch.router)
app.include_router(admin.router)
app.include_router(websocket.router)

@app.on_event("startup")
async def startup_event():
    logger.info("FastAPI service boot complete. Launching scheduler tasks.")
    asyncio.create_task(daily_digest_scheduler())

if __name__ == "__main__":
    uvicorn.run("app:app", host="0.0.0.0", port=8000, reload=True)