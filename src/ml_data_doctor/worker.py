"""Linux RQ entrypoint. The API and worker must agree on the JSON serializer."""

from rq import Worker
from rq.serializers import JSONSerializer

from .jobs import queue


def main() -> None:
    tasks = queue()
    Worker([tasks], connection=tasks.connection, serializer=JSONSerializer).work()


if __name__ == "__main__":
    main()
