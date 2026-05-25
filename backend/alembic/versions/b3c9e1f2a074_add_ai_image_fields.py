"""add_ai_image_fields

Revision ID: b3c9e1f2a074
Revises: 46527c1b4825
Create Date: 2026-05-15 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'b3c9e1f2a074'
down_revision: Union[str, None] = '46527c1b4825'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('generation_sessions', sa.Column('ai_image_urls', sa.JSON(), nullable=True))
    op.add_column('generation_sessions', sa.Column('image_gen_status', sa.String(20), nullable=True))
    op.add_column('published_contents', sa.Column('ai_image_urls', sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column('generation_sessions', 'image_gen_status')
    op.drop_column('generation_sessions', 'ai_image_urls')
    op.drop_column('published_contents', 'ai_image_urls')
