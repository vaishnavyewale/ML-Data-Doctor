"""Keep test metadata and source blobs out of local workspaces."""

import os
import tempfile

_test_home = tempfile.TemporaryDirectory()
os.environ["DOCTOR_HOME"] = _test_home.name
for key in [
    "DOCTOR_DATABASE",
    "DOCTOR_BUCKET",
    "DOCTOR_REDIS",
    "DOCTOR_MODEL",
    "DOCTOR_REQUIRE_LOGIN",
    "DOCTOR_HTTPS",
]:
    os.environ.pop(key, None)
os.environ["DOCTOR_REGISTRATION"] = "1"
