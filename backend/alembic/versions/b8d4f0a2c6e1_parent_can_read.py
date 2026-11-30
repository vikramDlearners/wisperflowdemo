"""say whether the parent can read and write

Revision ID: b8d4f0a2c6e1
Revises: a7c3e9d2f1b4
Create Date: 2026-11-30 18:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b8d4f0a2c6e1'
down_revision: Union[str, None] = 'a7c3e9d2f1b4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('parent_onboarding_profiles', sa.Column('can_read', sa.Boolean(), nullable=True))


def downgrade() -> None:
    op.drop_column('parent_onboarding_profiles', 'can_read')
