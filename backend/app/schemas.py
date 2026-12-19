"""Request bodies. Health parameters are only checked for structure here; value rules live in the
Patient Intake agent so that bad values come back as a correction request, not a bare 422."""
from __future__ import annotations

from pydantic import BaseModel, EmailStr, Field

from .features import FEATURES


class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ForgotIn(BaseModel):
    email: EmailStr


class ResetIn(BaseModel):
    token: str = Field(min_length=10, max_length=200)
    password: str = Field(min_length=1, max_length=128)


class ProfileIn(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    preferred_model: str | None = None
    default_threshold: float | None = Field(default=None, ge=0.05, le=0.95)


class ChangePasswordIn(BaseModel):
    current_password: str
    new_password: str


class AssessmentIn(BaseModel):
    # None means "not provided"; the Patient Intake agent reports it as missing.
    parameters: dict[str, float | int | None]
    urgent_symptoms: list[str] = Field(default_factory=list, max_length=10)
    threshold: float = Field(default=0.5, ge=0.05, le=0.95)
    selected_model: str = "Logistic Regression"

    def cleaned(self) -> dict:
        return {k: self.parameters.get(k) for k in FEATURES}


class FeedbackIn(BaseModel):
    name: str = Field(default="", max_length=120)
    email: EmailStr
    message: str = Field(min_length=5, max_length=4000)
