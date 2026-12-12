from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator


class Login(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class Registration(Login):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=10, max_length=128)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value):
        if not value.strip():
            raise ValueError("Enter a name.")
        return value.strip()


class Profile(BaseModel):
    name: str = Field(min_length=1, max_length=100, pattern=r"\S")


class Preferences(BaseModel):
    theme: Literal["light", "dark"]


class RoleChange(BaseModel):
    role: Literal["admin", "manager", "analyst", "viewer"]


class Filters(BaseModel):
    start: date | None = None
    end: date | None = None
    region: str | None = Field(None, max_length=160)
    category: str | None = Field(None, max_length=160)

    @model_validator(mode="after")
    def order_dates(self):
        if self.start and self.end and self.start > self.end:
            raise ValueError("Start date must precede end date.")
        return self


class Question(BaseModel):
    question: str = Field(min_length=3, max_length=500)
