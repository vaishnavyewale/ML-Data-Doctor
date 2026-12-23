from alembic import context
from ml_data_doctor.database import Base,engine
from ml_data_doctor.storage import HOME
HOME.mkdir(exist_ok=True,parents=True)
with engine.connect() as connection:
    context.configure(connection=connection,target_metadata=Base.metadata,compare_type=True)
    with context.begin_transaction():
        context.run_migrations()
