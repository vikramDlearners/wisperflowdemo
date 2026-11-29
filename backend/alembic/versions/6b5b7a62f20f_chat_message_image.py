"""keep the photo a parent sends in the chat

Revision ID: 6b5b7a62f20f
Revises: c9e5a1b3d7f4
Create Date: 2026-11-30 01:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '6b5b7a62f20f'
down_revision: Union[str, None] = 'c9e5a1b3d7f4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('chat_messages', sa.Column('image_data', sa.LargeBinary(), nullable=True))
    op.add_column('chat_messages', sa.Column('image_content_type', sa.String(length=100), nullable=True))


def downgrade() -> None:
    op.drop_column('chat_messages', 'image_content_type')
    op.drop_column('chat_messages', 'image_data')
