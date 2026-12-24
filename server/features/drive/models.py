"""
Drive request bodies.
"""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field

OnConflict = Literal["error", "rename", "replace"]


class Credentials(BaseModel):
    api_id: int = Field(gt=0)
    api_hash: str = Field(pattern=r"^\s*[0-9a-fA-F]{32}\s*$")


class Phone(BaseModel):
    phone: str = Field(min_length=1, max_length=40)


class Code(BaseModel):
    code: str = Field(min_length=1, max_length=20)


class Password(BaseModel):
    password: str = Field(min_length=1, max_length=1024)


class VaultPassword(Password):
    remember: bool = False


class NewPassword(BaseModel):
    current: str = Field(min_length=1, max_length=1024)
    new: str = Field(min_length=1, max_length=1024)


class Force(BaseModel):
    force: bool = False


class ChannelTitle(BaseModel):
    title: str = Field(min_length=1, max_length=128)
    force: bool = False


class ChannelChoice(BaseModel):
    id: str
    password: Optional[str] = None
    force: bool = False


class NewFolder(BaseModel):
    parent_id: str = "root"
    name: str
    exist_ok: bool = False


class NewName(BaseModel):
    name: str


class Selection(BaseModel):
    ids: list[str] = Field(min_length=1, max_length=10000)


class Placement(Selection):
    parent_id: str
    on_conflict: OnConflict = "error"


class Settings(BaseModel):
    part_size_mb: Optional[int] = Field(default=None, ge=1, le=1900)
    sync_schedule: Optional[Literal["off", "5m", "15m", "30m", "1h", "6h", "24h"]] = None
    preview_cache_mb: Optional[int] = Field(default=None, ge=0, le=10240)
    cache_dir: Optional[str] = Field(default=None, max_length=512)


class EncryptMode(BaseModel):
    encrypt_new: bool


class SyncRequest(BaseModel):
    resolve: Optional[Literal["remote", "local", "merge"]] = None
    password: Optional[str] = Field(default=None, min_length=1, max_length=1024)  # when the other version is encrypted


class ImportRequest(BaseModel):
    chat_id: str
    parent_id: str = "root"
    limit: int = Field(ge=1, le=5000)
    sort_categories: bool = False


class MountRequest(BaseModel):
    letter: Optional[str] = Field(default=None, max_length=2)
    label: Optional[str] = Field(default=None, max_length=64)
    cache_mode: Literal["off", "full"] = "off"
    cache_size_gb: int = Field(default=10, ge=1, le=500)
    cache_dir: Optional[str] = Field(default=None, max_length=512)
