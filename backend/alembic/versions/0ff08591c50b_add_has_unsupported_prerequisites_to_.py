"""add has_unsupported_prerequisites to courses

Revision ID: 0ff08591c50b
Revises: a7c2e9d41b58
Create Date: 2026-12-17 16:43:10.549231

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '0ff08591c50b'
down_revision: Union[str, Sequence[str], None] = 'a7c2e9d41b58'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column(
        'courses',
        sa.Column('has_unsupported_prerequisites', sa.Boolean(), server_default=sa.false(), nullable=False),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('courses', 'has_unsupported_prerequisites')
