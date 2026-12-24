"""Track immutable originals, deferred removal and worker claim time."""

import sqlalchemy as sa
from alembic import op

revision = "8c93e1154f02"
down_revision = "3752431279f8"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "object_receipts",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("checksum", sa.String(), nullable=True),
        sa.Column("delete_from", sa.String(), nullable=True),
    )
    op.create_index(
        "ix_object_receipts_delete_from", "object_receipts", ["delete_from"]
    )
    op.create_table(
        "job_starts",
        sa.Column(
            "id",
            sa.String(),
            sa.ForeignKey("jobs.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("started", sa.Double(), nullable=False),
    )


def downgrade():
    if op.get_bind().scalar(
        sa.text("SELECT count(*) FROM object_receipts WHERE delete_from IS NOT NULL")
    ):
        raise RuntimeError("Finish pending object removal before downgrade.")
    op.drop_table("job_starts")
    op.drop_table("object_receipts")
