"""FastAPI application entry point."""

from fastapi import FastAPI

from .api.auth import router as auth_router
from .api.courses import router as courses_router
from .api.health import router as health_router
from .api.plans import router as plans_router
from .api.programs import router as programs_router
from .api.user_courses import router as user_courses_router
from .config import settings
from .api.prerequisites import router as prerequisites_router

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    debug=settings.debug,
    description="Backend API for the SFU CS Course Planner.",
)

app.include_router(health_router)
app.include_router(courses_router)
app.include_router(auth_router)
app.include_router(plans_router)
app.include_router(programs_router)
app.include_router(prerequisites_router)
app.include_router(user_courses_router)
