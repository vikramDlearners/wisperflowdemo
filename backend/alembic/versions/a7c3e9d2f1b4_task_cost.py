"""add a cost to each task

Revision ID: a7c3e9d2f1b4
Revises: 6b5b7a62f20f
Create Date: 2026-11-30 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a7c3e9d2f1b4'
down_revision: Union[str, None] = '6b5b7a62f20f'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('tasks', sa.Column('cost', sa.Numeric(10, 2), nullable=True))


def downgrade() -> None:
    op.drop_column('tasks', 'cost')
